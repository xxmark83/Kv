// Render-only vertical visibility atlas. One column per eight world units.
// Rasterize actual triangles, including sloping roofs, bridges and liquids.
const Storm = {
  // Light rig presets for functional areas. Classification affects rendering only.
  zones:[
    ['Intake',2,170,[1.34,.59,.22]],
    ['Transfer bridge',3,150,[1.35,.72,.36]],
    ['Flooded works',3,156,[.3,.83,1.18]],
    ['Lift and switchback',2,195,[1.35,.53,.19]],
    ['Control gallery',2,124,[1.48,.23,.09]],
    ['Reactor well',3,168,[1.25,.65,.31]],
    ['Lower galleries',3,145,[.74,.87,1.1]],
    ['Gate chamber',2,152,[1.4,.58,.19]]
  ].map(([label,spacing,range,rgb])=>({label,spacing,range,rgb,lamp:rgb.map(c=>c*1.72),count:0,faces:0})),
  zone([x,y,z]){
    return this.zones[y<400?0:x>1100&&y<920?7:y<1450?(z<-120?2:1):
      x<340?3:x<750?4:z< -300?6:5];
  },
  step:8, width:384, height:512, minX:-1024, minY:-768,
  flash:0, quality:2, reduced:false, events:[],
  build(model,end){
    const {width:w,height:h,minX:ox,minY:oy,step:s}=this;
    const top=new Float32Array(w*h).fill(-Infinity), sky=top.slice();
    const portals=[];
    for(const z of this.zones)z.count=z.faces=0;
    for(const f of model.faces.slice(0,end)){
      const name=model.textures[f.texture].name;
      if(f.verts.length)this.zone(f.verts[0]).faces++;
      if(name==='slip1'||name==='*teleport')portals.push(...f.verts);
      if(!f.verts.length || Math.abs(f.plane.normal[2])<.001)continue;
      const layer=f.sky?sky:top;
      for(let j=0;j<f.verts.length;j+=3){
        const [a,b,c]=f.verts.slice(j,j+3);
        const bx=b[0]-a[0],by=b[1]-a[1],cx=c[0]-a[0],cy=c[1]-a[1],det=bx*cy-cx*by;
        if(Math.abs(det)<.001)continue;
        const x0=Math.max(0,Math.floor((Math.min(a[0],b[0],c[0])-ox)/s));
        const y0=Math.max(0,Math.floor((Math.min(a[1],b[1],c[1])-oy)/s));
        const x1=Math.min(w,(Math.max(a[0],b[0],c[0])-ox)/s);
        const y1=Math.min(h,(Math.max(a[1],b[1],c[1])-oy)/s);
        for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
          const dx=ox+(x+.5)*s-a[0],dy=oy+(y+.5)*s-a[1];
          const u=(dx*cy-dy*cx)/det,v=(dy*bx-dx*by)/det;
          if(u<0||v<0||u+v>1)continue;
          const i=y*w+x;
          layer[i]=Math.max(layer[i],a[2]+(b[2]-a[2])*u+(c[2]-a[2])*v);
        }
      }
    }
    this.events=[];this.gates=[];this.floor=new Float32Array(w*h).fill(4096);
    for(const y of new Set(portals.map(v=>v[1]))){
      const p=portals.filter(v=>v[1]===y);
      const mid=k=>(Math.min(...p.map(v=>v[k]))+Math.max(...p.map(v=>v[k])))*.5;
      this.gates.push([mid(0),y,mid(2)]);
    }
    const drops=[];
    for(let i=0;i<top.length;i++){
      if(!Number.isFinite(top[i])||sky[i]-top[i]<12)continue;
      const x=ox+(i%w+.5)*s,y=oy+(Math.floor(i/w)+.5)*s;
      if(Mod.PointInLeaf([x,y,sky[i]-3],model).contents!==Mod.contents.empty)continue;
      this.floor[i]=top[i];
      const seed=((Math.imul(i,1664525)+1013904223)>>>0)/4294967296;
      drops.push([x,y,top[i]+.7,sky[i]-.7,(seed*3713)%1]);
    }
    drops.sort((a,b)=>a[4]-b[4]);
    // Shuffle deterministically so lower LODs still cover every opening.
    for(let i=drops.length-1;i>0;i--){
      const k=(Math.imul(i,2654435761)>>>0)%(i+1);
      [drops[k],drops[i]]=[drops[i],drops[k]];
    }
    this.columns=drops.length;
    this.dropBuffer??=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,this.dropBuffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(drops.flatMap(d=>[...d,0,...d,1])),gl.STATIC_DRAW);
  },
  exposure([x,y,z]){
    const i=Math.floor((x-this.minX)/this.step),j=Math.floor((y-this.minY)/this.step);
    return Number(i>=0 && i<this.width && j>=0 && j<this.height && z>=this.floor[j*this.width+i]-4);
  },
  update(eye){
    const t=CL.state.time, phase=t%13.7;
    this.flash=this.reduced?0:Math.exp(-phase*9)+.52*Math.exp(-Math.abs(phase-.24)*17);
    this.rain=.78+.21*Math.sin(t*.38);
    this.outside=this.exposure(eye);
    let distance=Infinity;
    for(const point of this.gates){
      const d=Math.hypot(...point.map((v,i)=>eye[i]-v));
      if(d<distance){distance=d;this.gate=point;}
    }
    this.gateDistance=distance;
    if(t<this.lastAudio || !this.lastAudio || t-this.lastAudio>.12){
      const side=this.gate?Vec.DotProduct(this.gate.map((v,i)=>v-eye[i]),R.vright)/Math.max(1,distance):0;
      notify('weather',{wet:this.outside*this.rain,gate:Math.max(0,1-distance/400),side,phase});
      this.lastAudio=t;
    }
  },
  initFX(){
    GL.CreateProgram('Embers',['uViewOrigin','uViewAngles','uPerspective','uBurst','uSize'],[['aRandom',gl.FLOAT,4]],[]);
    this.particles=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,this.particles);
    const seeds=new Float32Array(112*4);
    for(let i=0;i<112;i++){
      const a=i*2.399963, r=Math.sqrt((i*.754877)%1);
      seeds.set([Math.sin(a)*r,Math.cos(a)*r,Math.sin(i*3.93)*.78+.22,(i*.618034)%1],i*4);
    }
    gl.bufferData(gl.ARRAY_BUFFER,seeds,gl.STATIC_DRAW);
  },
  burst(pos,blast){
    if(!LevelArt.enabled)return;
    const time=CL.state.time;
    if(this.events.length===20)this.events.shift();
    this.events.push({pos:pos.slice(),blast,time});
  },
  drawFX(){
    if(!LevelArt.enabled||!this.events.length)return;
    const t=CL.state.time;
    this.events=this.events.filter(e=>t>=e.time && t-e.time<(e.blast?1.4:.46));
    const p=GL.UseProgram('Embers');
    gl.bindBuffer(gl.ARRAY_BUFFER,this.particles);
    gl.vertexAttribPointer(p.aRandom.location,4,gl.FLOAT,false,16,0);
    gl.enable(gl.BLEND);gl.depthMask(false);
    gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    for(const {pos,blast,time} of this.events){
      gl.uniform4f(p.uBurst,...pos,t-time);
      gl.uniform2f(p.uSize,Number(blast),gl.drawingBufferHeight*R.perspective[5]*.5);
      gl.drawArrays(gl.POINTS,0,blast?48+16*this.quality:9+this.quality*3);
    }
    gl.depthMask(true);gl.disable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE);
  },
  draw(){
    if(!LevelArt.enabled||!R.drawsky||!this.columns)return;
    const p=GL.UseProgram('Rain');
    gl.bindBuffer(gl.ARRAY_BUFFER,this.dropBuffer);
    gl.vertexAttribPointer(p.aColumn.location,4,gl.FLOAT,false,24,0);
    gl.vertexAttribPointer(p.aSeed.location,2,gl.FLOAT,false,24,16);
    gl.uniform2f(p.uWeather,CL.state.time%1024,this.flash);
    gl.enable(gl.BLEND);gl.depthMask(false);
    gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    const count=Math.floor(this.columns*this.rain*[.21,.36,.56,.78,1][this.quality]);
    gl.drawArrays(gl.LINES,0,count*2);
    gl.depthMask(true);gl.disable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE);
  }
};
