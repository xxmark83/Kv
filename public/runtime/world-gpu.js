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
        fragment:{module:shader,entryPoint:'fragment',targets:[{format:world.format}]},
        primitive:{topology:'triangle-list',cullMode:'front'},
        depthStencil:{format:'depth24plus',depthWriteEnabled:true,depthCompare:'less-equal'}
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
    this.uniform=device.createBuffer({size:288,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
    this.styles=device.createBuffer({size:256,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST});
    this.styleValues=new Float32Array(64);this.view=new Float32Array(72);
    this.sampler=device.createSampler({addressModeU:'repeat',addressModeV:'repeat',minFilter:'linear',magFilter:'linear',mipmapFilter:'linear'});
    this.assets=[];
  }
  texture(width,height,format,levels=1){
    const t=this.device.createTexture({size:[width,height],format,mipLevelCount:levels,usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING});
    this.assets.push(t);return t;
  }
  load(model){
    this.assets.forEach(a=>a.destroy());this.assets=[];this.model=model;
    this.mesh=this.device.createBuffer({size:model.gpuVertices.byteLength,usage:GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST});this.assets.push(this.mesh);
    this.device.queue.writeBuffer(this.mesh,0,model.gpuVertices);
    const chart=this.texture(1024,1024,'rgba8unorm');
    this.device.queue.writeTexture({texture:chart},R.lightmaps,{bytesPerRow:4096},[1024,1024]);
    this.dynamic=this.texture(1024,1024,'r8unorm');
    this.common=this.device.createBindGroup({layout:this.pipeline.getBindGroupLayout(0),entries:[
      {binding:0,resource:{buffer:this.uniform}},{binding:1,resource:this.sampler},{binding:2,resource:chart.createView()},
      {binding:3,resource:{buffer:this.styles}},{binding:4,resource:this.dynamic.createView()}]});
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
      this.device.queue.writeBuffer(params,0,new Float32Array([tex.width/112,tex.height/112,blend,Number(family!=='rock')]));
      this.materials.set(tex,this.device.createBindGroup({layout:this.pipeline.getBindGroupLayout(1),entries:[
        {binding:0,resource:view},{binding:1,resource:tile},{binding:2,resource:relief},{binding:3,resource:{buffer:params}}]}));
    }
  }
  render(model){
    if(this.lost || R.dowarp || R.fullbright.value || !model.gpuVertices){this.canvas.style.display='none';return false;}
    if(this.model!==model)this.load(model);
    const rect=R.refdef.vrect,w=Math.max(1,Math.floor(rect.width*SCR.devicePixelRatio)),h=Math.max(1,Math.floor(rect.height*SCR.devicePixelRatio));
    if(!this.depth || this.canvas.width!==w || this.canvas.height!==h){
      this.depth?.destroy();this.canvas.width=w;this.canvas.height=h;
      this.depth=this.device.createTexture({size:[w,h],format:'depth24plus',usage:GPUTextureUsage.RENDER_ATTACHMENT});
    }
    Object.assign(this.canvas.style,{display:'block',left:rect.x+'px',top:rect.y+'px',width:rect.width+'px',height:rect.height+'px'});
    this.view.set(R.refdef.vieworg,0);this.view.set(R.vright,4);this.view.set(R.vup,8);this.view.set(R.vpn,12);
    this.view.set([R.perspective[0],R.perspective[5],V.gamma.value,Number(!R.flashblend.value)],16);
    this.view[20]=Number(LevelArt.enabled);
    this.view.set(LevelArt.lights,24);this.view.set(LevelArt.colors,40);
    this.view.set(LevelArt.wetMin,56);this.view.set(LevelArt.wetMax,64);
    for(let i=0;i<64;i++)this.styleValues[i]=R.lightstylevalue[i]*43.828125/255;
    const q=this.device.queue;q.writeBuffer(this.uniform,0,this.view);q.writeBuffer(this.styles,0,this.styleValues);
    if(!R.flashblend.value)q.writeTexture({texture:this.dynamic},R.dlightmaps,{bytesPerRow:1024},[1024,1024]);
    const encoder=this.device.createCommandEncoder();
    const pass=encoder.beginRenderPass({colorAttachments:[{view:this.context.getCurrentTexture().createView(),loadOp:'clear',storeOp:'store',clearValue:{r:0,g:0,b:0,a:1}}],
      depthStencilAttachment:{view:this.depth.createView(),depthLoadOp:'clear',depthClearValue:1,depthStoreOp:'discard'}});
    pass.setPipeline(this.pipeline);pass.setBindGroup(0,this.common);pass.setVertexBuffer(0,this.mesh);
    R.currententity=CL.entities[0];
    for(const leaf of model.leafs){
      if(!leaf.skychain || leaf.visframe!==R.visframecount)continue;
      const sculpt=LevelArt.enabled && LevelArt.sculpted && leaf.sculptRanges;
      if(R.CullBox(sculpt?leaf.sculptMins:leaf.mins,sculpt?leaf.sculptMaxs:leaf.maxs))continue;
      const ranges=sculpt||leaf.cmds, end=sculpt?ranges.length:leaf.skychain;
      for(let j=0;j<end;j++){
        const [index,first,count]=ranges[j],group=this.materials.get(R.TextureAnimation(model.textures[index]));
        if(group){pass.setBindGroup(1,group);pass.draw(count,1,first);}
      }
    }
    pass.end();q.submit([encoder.finish()]);this.frames++;
    if(this.frames===1)notify('graphics',{name:'WebGPU world · WebGL entities'});
    return true;
  }
  dispose(){this.canvas.remove();this.device.destroy();}
}
