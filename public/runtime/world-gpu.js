// GPL-2.0-or-later. The authoritative engine supplies the PVS, camera and draw ranges.
// Other scene layers keep the reference depth buffer, including the near-range weapon.
class WorldGPU {
  static async create(){
    if(!navigator.gpu)return;
    const adapter=await navigator.gpu.requestAdapter();
    if(!adapter)return;
    const device=await adapter.requestDevice();
    const world=new WorldGPU(device);
    try{
      const response=await fetch('world.wgsl');
      if(!response.ok)throw Error('Missing world shader');
      const shader=device.createShaderModule({code:await response.text()});
      world.pipeline=await device.createRenderPipelineAsync({
        layout:'auto',vertex:{module:shader,entryPoint:'vertex',buffers:[{arrayStride:48,attributes:[
          {shaderLocation:0,offset:0,format:'float32x3'},{shaderLocation:1,offset:12,format:'float32x4'},{shaderLocation:2,offset:28,format:'float32x4'},{shaderLocation:3,offset:44,format:'float32'}]}]},
        fragment:{module:shader,entryPoint:'fragment',targets:[{format:'rgba16float'},{format:'rgba8unorm'}]},
        primitive:{topology:'triangle-list',cullMode:'front'},
        depthStencil:{format:'depth24plus',depthWriteEnabled:true,depthCompare:'less-equal'}
      });
      world.hardware=await device.createRenderPipelineAsync({
        layout:'auto',vertex:{module:shader,entryPoint:'equipment',buffers:[{arrayStride:36,attributes:
          [0,1,2].map(i=>({shaderLocation:i,offset:i*12,format:'float32x3'}))}]},
        fragment:{module:shader,entryPoint:'metal',targets:[{format:'rgba16float'},{format:'rgba8unorm'}]},
        depthStencil:{format:'depth24plus',depthWriteEnabled:true,depthCompare:'less'}
      });
      world.integrate=await device.createComputePipelineAsync({layout:'auto',compute:{module:shader,entryPoint:'integrate'}});
      world.resolve=await device.createRenderPipelineAsync({
        layout:'auto',vertex:{module:shader,entryPoint:'screen'},
        fragment:{module:shader,entryPoint:'resolve',targets:[{format:world.format}]}
      });
      return world;
    } catch(err){world.dispose();throw err;}
  }
  constructor(device){
    this.device=device;this.format=navigator.gpu.getPreferredCanvasFormat();this.frames=0;
    this.canvas=document.createElement('canvas');this.canvas.id='world-gpu';this.canvas.style.pointerEvents='none';
    document.querySelector('#mainwindow').before(this.canvas);
    this.context=this.canvas.getContext('webgpu');
    this.context.configure({device,format:this.format,alphaMode:'opaque'});
    device.lost.then(()=>{this.lost=true;this.canvas.hidden=true;notify('graphics',{name:'WebGL reference · GPU disconnected'});});
    device.addEventListener('uncapturederror',e=>{this.lost=true;this.canvas.hidden=true;console.error(e.error.message);notify('graphics',{name:'WebGL reference'});});
    this.uniform=device.createBuffer({size:368,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
    this.styles=device.createBuffer({size:256,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST});
    this.styleValues=new Float32Array(64);this.view=new Float32Array(92);this.pending=0;
    this.sampler=device.createSampler({addressModeU:'repeat',addressModeV:'repeat',minFilter:'linear',magFilter:'linear',mipmapFilter:'linear'});
    this.assets=[];
  }
  texture(width,height,format,levels=1){
    const t=this.device.createTexture({size:[width,height],format,mipLevelCount:levels,usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING});
    this.assets.push(t);return t;
  }
  load(model){
    this.assets.forEach(a=>a.destroy());this.assets=[];this.model=model;this.history=false;
    this.mesh=this.device.createBuffer({size:model.gpuVertices.byteLength,usage:GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST});this.assets.push(this.mesh);
    this.device.queue.writeBuffer(this.mesh,0,model.gpuVertices);
    const chart=this.texture(1024,1024,'rgba8unorm');
    this.device.queue.writeTexture({texture:chart},R.lightmaps,{bytesPerRow:4096},[1024,1024]);
    this.dynamic=this.texture(1024,1024,'r8unorm');
    this.updateLights(model,0,1024,R.dlightmaps);
    const exposure=this.texture(Storm.width,Storm.height,'r32sint');
    this.device.queue.writeTexture({texture:exposure},new Int32Array(Storm.floor??Storm.width*Storm.height),{bytesPerRow:4*Storm.width},[Storm.width,Storm.height]);
    const grain=LevelArt.micro;
    const micro=grain?this.texture(Math.sqrt(grain[0].length/4),Math.sqrt(grain[0].length/4),'rgba8unorm',grain.length):chart;
    grain?.forEach((rgba,mipLevel)=>{
      const side=Math.sqrt(rgba.length/4);
      this.device.queue.writeTexture({texture:micro,mipLevel},rgba,{bytesPerRow:4*side},[side,side]);
    });
    this.fittings=null;
    const geometry=LevelArt.hardware;
    if(geometry?.length){
      this.fittings=this.device.createBuffer({size:geometry.byteLength,usage:GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST});
      this.assets.push(this.fittings);
      this.device.queue.writeBuffer(this.fittings,0,geometry);
      LevelArt.hardware=null;
      this.hardwareGroup=this.device.createBindGroup({layout:this.hardware.getBindGroupLayout(0),entries:[
        {binding:0,resource:{buffer:this.uniform}},{binding:1,resource:this.sampler},{binding:9,resource:micro.createView()}]});
    }
    this.common=this.device.createBindGroup({layout:this.pipeline.getBindGroupLayout(0),entries:[
      {binding:0,resource:{buffer:this.uniform}},{binding:1,resource:this.sampler},{binding:2,resource:chart.createView()},
      {binding:3,resource:{buffer:this.styles}},{binding:4,resource:this.dynamic.createView()},{binding:5,resource:exposure.createView()},{binding:9,resource:micro.createView()}]});
    this.materials=new Map();
    const finishes=new Map();
    for(const [name,tile] of LevelArt.tiles){
      finishes.set(name,[tile.color,tile.surface].map(levels=>{
        const size=Math.sqrt(levels[0].length/4);
        const map=this.texture(size,size,'rgba8unorm',levels.length);
        levels.forEach((rgba,level)=>{
          const width=size>>level;
          this.device.queue.writeTexture({texture:map,mipLevel:level},rgba,{bytesPerRow:width*4},[width,width]);
        });
        return map.createView();
      }));
    }
    for(const tex of model.textures){
      if(!tex.gpuMips)continue;
      const t=this.texture(tex.width,tex.height,'rgba8unorm',4);
      tex.gpuMips.forEach((indices,level)=>{
        const w=tex.width>>level,h=tex.height>>level,rgba=new Uint32Array(w*h);
        for(let i=0;i<rgba.length;i++){const idx=indices[i];rgba[i]=VID.d_8to24table[idx]|(idx<224?0xff000000:0);}
        this.device.queue.writeTexture({texture:t,mipLevel:level},rgba,{bytesPerRow:w*4},[w,h]);
      });
      const view=t.createView();
      const [family,blend]=LevelArt.profile(tex.name);
      const [tile,relief]=finishes.get(family)??[view,view];
      const params=this.device.createBuffer({size:16,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
      this.assets.push(params);
      this.device.queue.writeBuffer(params,0,new Float32Array([tex.width/112,tex.height/112,blend,tex.name==='slip1'?2:Number(family!=='rock')]));
      this.materials.set(tex,this.device.createBindGroup({layout:this.pipeline.getBindGroupLayout(1),entries:[
        {binding:0,resource:view},{binding:1,resource:tile},{binding:2,resource:relief},{binding:3,resource:{buffer:params}}]}));
    }
  }
  updateLights(model,first,count,rows){
    if(this.model===model && !this.lost){
      this.device.queue.writeTexture({texture:this.dynamic,origin:[0,first]},rows,{bytesPerRow:1024},[1024,count]);
    }
  }
  render(model,ranges){
    if(this.lost || R.dowarp || R.fullbright.value || !model.gpuVertices){this.history=false;this.canvas.style.display='none';return false;}
    if(this.model!==model)this.load(model);
    const rect=R.refdef.vrect,w=Math.max(1,Math.floor(rect.width*SCR.devicePixelRatio)),h=Math.max(1,Math.floor(rect.height*SCR.devicePixelRatio));
    if(!this.depth || this.canvas.width!==w || this.canvas.height!==h){
      this.depth?.destroy();this.hdr?.destroy();this.fog?.forEach(t=>t.destroy());this.normal?.destroy();this.canvas.width=w;this.canvas.height=h;
      const target=format=>this.device.createTexture({size:[w,h],format,usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING});
      this.depth=target('depth24plus');this.hdr=target('rgba16float');this.normal=target('rgba8unorm');
      this.depthView=this.depth.createView();this.hdrView=this.hdr.createView();this.normalView=this.normal.createView();
      this.history=false;
      this.fog=[0,1].map(()=>this.device.createTexture({
        size:[Math.ceil(w/4),Math.ceil(h/4)],format:'rgba16float',
        usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.TEXTURE_BINDING
      }));
      const views=this.fog.map(t=>t.createView());
      this.volume=views.map((view,i)=>this.device.createBindGroup({layout:this.integrate.getBindGroupLayout(0),entries:[
        {binding:0,resource:{buffer:this.uniform}},{binding:8,resource:this.depthView},
        {binding:10,resource:view},{binding:12,resource:views[1-i]}]}));
      this.post=views.map(view=>this.device.createBindGroup({layout:this.resolve.getBindGroupLayout(0),entries:[
        {binding:0,resource:{buffer:this.uniform}},{binding:1,resource:this.sampler},
        {binding:6,resource:this.hdrView},{binding:7,resource:this.normalView},{binding:8,resource:this.depthView},{binding:11,resource:view}]}));
    }
    Object.assign(this.canvas.style,{display:'block',left:rect.x+'px',top:rect.y+'px',width:rect.width+'px',height:rect.height+'px'});
    this.view.copyWithin(72,0,20);
    this.view[90]=Number(this.history && this.model===model && this.view[21]<=CL.state.time%1024);
    this.view[91]=(this.frames%8)*.375;
    this.history=Storm.quality>0 && LevelArt.enabled;
    this.view.set(R.refdef.vieworg,0);this.view.set(R.vright,4);this.view.set(R.vup,8);this.view.set(R.vpn,12);
    this.view.set([R.perspective[0],R.perspective[5],V.gamma.value,Number(!R.flashblend.value)],16);
    this.view.set([Number(LevelArt.enabled),CL.state.time%1024,Storm.flash,Storm.quality],20);
    this.view.set(LevelArt.lights,24);this.view.set(LevelArt.colors,40);
    this.view.set(LevelArt.wetMin,56);this.view.set(LevelArt.wetMax,64);
    for(let i=0;i<64;i++)this.styleValues[i]=R.lightstylevalue[i]*43.828125/255;
    const q=this.device.queue;q.writeBuffer(this.uniform,0,this.view);q.writeBuffer(this.styles,0,this.styleValues);
    const encoder=this.device.createCommandEncoder();
    const pass=encoder.beginRenderPass({colorAttachments:[this.hdrView,this.normalView].map(view=>({view,loadOp:'clear',storeOp:'store',clearValue:[0,0,0,0]})),
      depthStencilAttachment:{view:this.depthView,depthLoadOp:'clear',depthClearValue:1,depthStoreOp:'store'}});
    pass.setPipeline(this.pipeline);pass.setBindGroup(0,this.common);pass.setVertexBuffer(0,this.mesh);
    R.currententity=CL.entities[0];
    let previousTexture=-1, group;
    for(const [index,first,count] of ranges){
      if(index!==previousTexture){
        group=this.materials.get(R.TextureAnimation(model.textures[index]));
        if(group)pass.setBindGroup(1,group);
        previousTexture=index;
      }
      if(group)pass.draw(count,1,first);
    }
    if(LevelArt.enabled && this.fittings){
      pass.setPipeline(this.hardware);pass.setBindGroup(0,this.hardwareGroup);pass.setVertexBuffer(0,this.fittings);
      for(const c of LevelArt.visible)pass.draw(c.count,1,c.first);
    }
    pass.end();
    if(Storm.quality>0 && LevelArt.enabled){
      const compute=encoder.beginComputePass();
      compute.setPipeline(this.integrate);compute.setBindGroup(0,this.volume[this.frames%2]);
      compute.dispatchWorkgroups(Math.ceil(w/32),Math.ceil(h/32));
      compute.end();
    }
    const post=encoder.beginRenderPass({colorAttachments:[{view:this.context.getCurrentTexture().createView(),loadOp:'clear',storeOp:'store',clearValue:[0,0,0,1]}]});
    post.setPipeline(this.resolve);post.setBindGroup(0,this.post[this.frames%2]);post.draw(3);post.end();
    q.submit([encoder.finish()]);this.frames++;
    this.pending++;
    const done=()=>this.pending--;
    q.onSubmittedWorkDone().then(done,done);
    if(this.frames===1)notify('graphics',{name:'WebGPU world · WebGL entities'});
    return true;
  }
  dispose(){this.canvas.remove();this.device.destroy();}
}
