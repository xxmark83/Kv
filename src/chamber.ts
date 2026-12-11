import * as T from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Fn, sin, vec3, float, positionLocal, time, length, mx_fractal_noise_float, mx_fractal_noise_vec2, texture, positionWorld, reflector, screenUV, attribute } from 'three/tsl';

export async function chamber(canvas:HTMLCanvasElement,forceWebGL=false) {
  const renderer=new T.WebGPURenderer({canvas,forceWebGL:forceWebGL || sessionStorage.getItem("reborn.compat")==="1",antialias:true,alpha:false});
  renderer.onDeviceLost=()=>{
    renderer.setAnimationLoop(null);
    sessionStorage.setItem('reborn.compat','1');
    window.dispatchEvent(new Event('chamber-device-lost'));
  };
  await renderer.init();
  const native=renderer.backend.constructor.name==='WebGPUBackend' || !!(renderer.backend as unknown as {isWebGPUBackend?:boolean}).isWebGPUBackend;
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(43,1,.08,120);
  scene.background=new T.Color(0x5479ad);scene.fog=new T.FogExp2(0x273a59,.032);
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.toneMapping=T.ACESFilmicToneMapping; renderer.toneMappingExposure=1.14;
  const textures=new Map<string,T.DataTexture>();
  await Promise.all(['alloy','concrete'].flatMap(type=>['base','normal','rough'].map(async suffix=>{
    const key=type+'-'+suffix, response=await fetch('/materials/'+key+'.jpg');
    if(!response.ok)throw Error('Missing material '+key);
    const bitmap=await createImageBitmap(await response.blob());
    const pixels=document.createElement('canvas');pixels.width=bitmap.width;pixels.height=bitmap.height;
    const context=pixels.getContext('2d',{willReadFrequently:true})!;context.drawImage(bitmap,0,0);bitmap.close();
    const rgba=context.getImageData(0,0,pixels.width,pixels.height);
    const tex=new T.DataTexture(new Uint8Array(rgba.data.buffer),pixels.width,pixels.height);
    tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;tex.generateMipmaps=true;
    if(suffix==='base')tex.colorSpace=T.SRGBColorSpace;
    tex.needsUpdate=true;textures.set(key,tex);
  })));
  function surface(type:string,color:number,metalness:number,roughness:number,repeat=1) {
    const maps=['base','normal','rough'].map(suffix=>textures.get(type+'-'+suffix)!);
    maps.forEach(t=>t.repeat.set(repeat,repeat));
    return new T.MeshStandardMaterial({color,map:maps[0],normalMap:maps[1],roughnessMap:maps[2],normalScale:new T.Vector2(.29,.29),metalness,roughness});
  }
  const steel=surface('alloy',0x839294,.82,.92), armor=surface('alloy',0xb7b9ac,.7,.96);
  const dark=surface('alloy',0x4c595c,.72,1), bronze=surface('alloy',0xbc7048,.65,.95);
  const concrete=surface('concrete',0x89857a,.05,.97,2);
  const ground=surface('alloy',0x646e6e,.68,.78,2);
  const mirror=reflector({resolutionScale:.52,bounces:false});
  mirror.target.rotation.x=-Math.PI/2;mirror.target.position.y=-.04;scene.add(mirror.target);
  const wet=new T.MeshPhysicalNodeMaterial({map:ground.map,normalMap:ground.normalMap,normalScale:new T.Vector2(.29,.29),color:0x565960,metalness:.55,clearcoat:.6,clearcoatRoughness:.18});
  const tileUV=positionWorld.xz.mul(.135);
  const film=texture(textures.get('alloy-rough')!,tileUV).r.smoothstep(.22,.46);
  const scatter=texture(textures.get('alloy-normal')!,tileUV.mul(.67)).rg.sub(.5);
  const ripple=sin(positionWorld.x.mul(41).add(time.mul(5))).mul(.001);
  mirror.uvNode=screenUV.flipX().add(scatter.mul(.065).add(ripple));
  wet.roughnessNode=film.mul(.42).add(.14);
  wet.emissiveNode=mirror.rgb.mul(float(.51).sub(film.mul(.37)));
  const orange=new T.MeshBasicMaterial({color:new T.Color(5.2,2.1,.83)});
  const blue=new T.MeshBasicMaterial({color:new T.Color(.21,1.1,5.2)});
  const group=new T.Group();scene.add(group);
  type Material=T.Material;
  const cube=new T.BoxGeometry(), bevel=new RoundedBoxGeometry(1,1,1,1,.045);
  function part(geo:T.BufferGeometry,mat:Material,x:number,y:number,z:number,sx=1,sy=1,sz=1,rz=0){
    const m=new T.Mesh(geo,mat);m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.rotation.z=rz;group.add(m);return m;
  }
  const box=(mat:Material,x:number,y:number,z:number,w:number,h:number,d:number,r=0)=>part(cube,mat,x,y,z,w,h,d,r);
  const cylinder=new T.CylinderGeometry(1,1,1,16), rivet=new T.CylinderGeometry(1,1,1,6);
  function rod(a:T.Vector3,b:T.Vector3,r:number,mat:Material,geo=cylinder){
    const d=b.clone().sub(a),center=a.clone().lerp(b,.5);
    const m=part(geo,mat,center.x,center.y,center.z,r,d.length(),r);
    m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());return m;
  }
  const V=(x:number,y:number,z:number)=>new T.Vector3(x,y,z);
  for(let i=-5;i<=5;i++) for(let j=-5;j<=6;j++){
    box(wet,i*2.35,-.18,j*2.35,2.325,.28,2.32);
    if((i+j)%3===0) box(dark,i*2.35,.002,j*2.35,1.9,.008,.032);
  }
  for(const s of [-1,1]) {
    box(concrete,s*10,5,0,.7,10,35);
    for(let i=-4;i<=4;i++) {
      const z=i*3.1;
      box(steel,s*9.51,4.6,z,.6,9.2,.38);
      box(dark,s*9.12,2.4,z,.65,4.9,.7);
      box(steel,0,9.1,z,20,.36,.38);
      rod(V(s*9.2,6.6,z),V(s*6.8,8.9,z),.18,steel);
      for(let j=0;j<4;j++) box(dark,s*9.24,2.5+j*.29,z+1.4,.28,.14,2.05);
      if(i%2===0) box(blue,s*9.12,5.6,z+1.15,.12,.12,1.85);
    }
    for(let y=0;y<4;y++) rod(V(s*8.9,6.5+y*.33,-13),V(s*8.9,6.5+y*.33,13),.115,bronze);
  }
  box(concrete,0,4.7,-9.6,20,9.4,.65);
  for(let i=-5;i<=5;i++){
    box(steel,i*1.8,4.2,-9.14,.11,8.3,.5);
    for(let j=0;j<3;j++) part(bevel,concrete,i*1.8,1.45+j*2.85,-9.18,1.66,2.68,.37);
  }
  const cx=1.4,cy=3.64,cz=-4.5;
  function ring(rad:number,tube:number,z:number,mat:Material){
    part(new T.TorusGeometry(rad,tube,10,96),mat,cx,cy,z);
  }
  for(let k=0;k<4;k++) ring(3.21,.2,cz-k*.32,k%2?dark:steel);
  ring(2.65,.095,cz+.34,bronze);ring(2.57,.026,cz+.40,blue);ring(3.63,.068,cz-.24,bronze);
  for(let i=0;i<32;i++){
    const a=2*Math.PI*i/32, x=Math.cos(a),y=Math.sin(a);
    const radial=(g:T.BufferGeometry,m:Material,r:number,z:number,w:number,h:number,d:number)=>part(g,m,cx+x*r,cy+y*r,z,w,h,d,a-Math.PI/2);
    radial(bevel,steel,3.17,cz,.57,.99,1.18);radial(bevel,i%4===0?bronze:armor,3.12,cz+.6,.53,.80,.24);
    radial(cube,dark,3.28,cz+.74,.30,.23,.08);
    radial(cube,blue,2.79,cz+.75,.29,.085,.075);
    for(let j=-1;j<=1;j+=2){
      const vx=cx+x*3.46-y*j*.167,vy=cy+y*3.46+x*j*.167;
      rod(V(vx,vy,cz+.69),V(vx,vy,cz+.78),.054,steel,rivet);
    }
    if(i%4===0){
      radial(bevel,dark,3.75,cz-.35,.73,.68,1.35);
      radial(bevel,bronze,3.76,cz+.36,.49,.42,.13);
    }
  }
  for(const sign of [-1,1]){
    const x=cx+sign*3.12;
    part(bevel,steel,x,.64,cz,1.13,1.3,2.5);
    rod(V(x+sign*.82,.36,cz+.89),V(x,2.1,cz+.24),.2,armor);
    for(let j=0;j<5;j++){
      const path=new T.CatmullRomCurve3([V(x+sign*.14,3.9+j*.16,cz-.62),V(x+sign*1.15,3.2+j*.24,cz-1.6),V(x+sign*2.3,1.5+j*.25,cz-2.7),V(sign*8.8,3+j*.23,-8.6)]);
      part(new T.TubeGeometry(path,28,.085,7,false),j%2?dark:bronze,0,0,0);
    }
  }
  // Skylight trusses, paired heat exchangers and maintenance decks.
  for(const s of [-1,1]){
    box(dark,s*6.6,9.52,0,6.8,.36,35);
    box(steel,s*3.25,9.26,0,.24,.62,30);
    for(let i=0;i<6;i++)box(steel,0,9.45,-8+i*3.3,6.6,.24,.14);
    const x=cx+s*4.85,z=-5.4;
    rod(V(x,0,z),V(x,9.3,z),1.01,steel);
    for(let k=0;k<18;k++){
      const a=k*Math.PI/9;
      const X=x+Math.sin(a)*1.02,Z=z+Math.cos(a)*1.02;
      rod(V(X,.24,Z),V(X,8.94,Z),.04,bronze);
      for(const h of [2.4,6.5]){
        const bulb=box(k%3?orange:steel,X,h,Z,.119,.69,.08);
        bulb.rotation.y=a;
        for(const y of [-.26,-.1,.1,.26])box(dark,X,h+y,Z,.15,.025,.13).rotation.y=a;
      }
    }
    for(const y of [.23,.52,1.9,2,2.82,3.05,4.92,5.2,6,6.88,7.1,8.7]){
      rod(V(x,y,z),V(x,y+.13,z),1.16,armor);
    }
    for(let j=0;j<3;j++){
      const path=new T.CatmullRomCurve3([V(x+(j-1)*.34,7.4,z),V(x+(j-1)*.34,7.75,z+1.5),V(x+s*1.35,8.45,z+2),V(x+s*1.7,8.5,6.8)]);
      part(new T.TubeGeometry(path,34,.15,10,false),j===1?bronze:steel,0,0,0);
    }
    box(dark,x,4.42,z+1.64,4,.32,1.35);
    for(const h of [4.85,5.22])rod(V(x-2,h,z+2.25),V(x+2,h,z+2.25),.035,steel);
    for(let j=-2;j<=2;j++)box(steel,x+j,4.86,z+2.25,.06,.85,.06);
    for(let j=-3;j<=3;j++){
      const z=j*3.1;
      box(dark,s*8.46,3.74,z,2.1,.24,3.11);
      box(steel,s*7.42,4.26,z,.085,1.07,.08);
      for(const h of [4.39,4.77])box(armor,s*7.42,h,z,.064,.057,3.1);
      box(orange,s*7.39,3.75,z,.055,.11,.44);
      box(dark,s*8.8,1.1,z,.7,2.3,.75);
      for(let k=0;k<7;k++)box(orange,s*8.43,1.14+k*.086,z,.06,.063,.39);
    }
  }
  // Lit stair edges and slotted drains lead to the lens.
  for(let i=0;i<6;i++){
    const z=cz+1.17+i*.39,h=.91-i*.154;
    box(steel,cx,h*.5,z,5.3,h,.4);
    box(armor,cx,h,z+.19,5.29,.032,.048);
    for(const s of [-1,1])box(orange,cx+s*2.36,h-.06,z+.203,.29,.043,.01);
  }
  for(const s of [-1,1]){
    const x=cx+s*3;
    box(dark,x,-.036,3,.44,.03,15);
    for(let j=0;j<145;j++)box(steel,x,-.017,-4+j*.1,.38,.023,.042);
    for(const z of [-1,2.8,6.6]){
      part(bevel,steel,x+s*.65,.36,z,.54,.79,.51);
      for(let j=0;j<6;j++)box(orange,x+s*.65,.23+j*.069,z+.261,.24,.05,.024);
    }
  }
  // Merge immutable details by material, preserving the original silhouettes.
  group.updateMatrixWorld(true);
  const batches=new Map<Material,T.BufferGeometry[]>();
  for(const child of group.children as T.Mesh[]){
    const g=child.geometry.index?child.geometry.toNonIndexed():child.geometry.clone();
    g.applyMatrix4(child.matrixWorld); const m=child.material as Material;
    if(!batches.has(m))batches.set(m,[]);batches.get(m)!.push(g);
  }
  scene.remove(group);
  for(const [m,gs] of batches){ const batch=new T.Mesh(mergeGeometries(gs,false),m);batch.castShadow=m!==orange&&m!==blue;batch.receiveShadow=true;scene.add(batch);gs.forEach(g=>g.dispose()); }
  const membrane=new T.MeshBasicNodeMaterial();
  membrane.colorNode=Fn(()=>{
    const p=positionLocal.xy.div(2.58),t=time.mul(.26);
    const r=length(p);
    const drift=mx_fractal_noise_vec2(vec3(p.mul(2.1),t),3,2,.49);
    const curl=p.mul(3.2).add(drift.mul(.92));
    const a=mx_fractal_noise_float(vec3(curl,t.negate()),4,2.1,.53).abs();
    const b=mx_fractal_noise_float(vec3(curl.mul(2.6),t),3,2.18,.55).abs();
    const rim=r.pow(8).mul(.7);
    const arc=float(1).div(a.mul(38).add(1)).mul(float(1).div(b.mul(6).add(1)));
    const nebula=drift.x.add(.44).max(.08).pow(2);
    return vec3(.003,.012,.052).add(vec3(.024,.135,.78).mul(nebula.add(rim)))
      .add(vec3(.45,1.75,6.2).mul(arc)).add(vec3(6,7,9).mul(arc.pow(3)));
  })();
  const portal=new T.Mesh(new T.CircleGeometry(2.58,112),membrane); portal.position.set(cx,cy,cz-.08);scene.add(portal);
  scene.add(new T.HemisphereLight(0xb3d1ff,0x695447,.95));
  function light(color:number,power:number,x:number,y:number,z:number,range:number){
    const l=new T.PointLight(color,power,range,2);l.position.set(x,y,z);scene.add(l);return l;
  }
  const heat=light(0x4583ff,164,cx,cy,cz+1.85,13);
  light(0x396bff,62,cx,.8,cz+2.55,9);light(0xffad74,61,-4,3.2,-2.5,10);light(0xffad73,74,5,4,-2.5,12);
  const key=new T.DirectionalLight(0x96bfff,2.8);key.position.set(-5,7.8,5);key.target.position.set(cx,1,cz);
  key.castShadow=true;key.shadow.mapSize.set(1024,1024);Object.assign(key.shadow.camera,{left:-10,right:10,top:9,bottom:-9,near:.25,far:35});key.shadow.normalBias=.023;
  key.shadow.autoUpdate=false;key.shadow.needsUpdate=true;scene.add(key,key.target);
  // Soft radial sprite for the lamp halos and drifting motes.
  const spr=document.createElement('canvas'); spr.width=spr.height=128;
  const ctx=spr.getContext('2d')!,grad=ctx.createRadialGradient(64,64,0,64,64,64);
  grad.addColorStop(0,'rgba(255,255,255,.9)');grad.addColorStop(.15,'rgba(255,255,255,.36)');grad.addColorStop(.5,'rgba(255,255,255,.055)');grad.addColorStop(1,'rgba(255,255,255,0)');ctx.fillStyle=grad;ctx.fillRect(0,0,128,128);
  const halo=new T.DataTexture(new Uint8Array(ctx.getImageData(0,0,128,128).data.buffer),128,128);halo.magFilter=T.LinearFilter;halo.needsUpdate=true;
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6, s=new T.Sprite(new T.SpriteMaterial({map:halo,color:0x387fff,transparent:true,opacity:.32,blending:T.AdditiveBlending,depthWrite:false}));
    s.position.set(cx+2.75*Math.cos(a),cy+2.75*Math.sin(a),cz+.82);s.scale.setScalar(1.25);scene.add(s);
  }
  // The lens has depth: fine current filaments wrap forward from the membrane into the housing.
  const current=new T.Group();current.position.set(cx,cy,cz);scene.add(current);
  const filament=new T.MeshBasicMaterial({color:new T.Color(.3,1.1,3.5),transparent:true,opacity:.46,blending:T.AdditiveBlending,depthWrite:false});
  const fibers:T.BufferGeometry[]=[];
  for(let strand=0;strand<8;strand++){
    const points:T.Vector3[]=[];
    for(let i=0;i<=36;i++){
      const u=i/36,angle=strand*Math.PI/4+u*1.8+.12*Math.sin(u*11+strand)+.068*Math.sin(i*44+strand);
      const radius=.45+u*2.05;
      points.push(V(Math.cos(angle)*radius,Math.sin(angle)*radius,.04+.19*Math.sin(u*Math.PI)+.04*Math.sin(angle*3)));
    }
    fibers.push(new T.TubeGeometry(new T.CatmullRomCurve3(points),64,.004,4,false));
  }
  current.add(new T.Mesh(mergeGeometries(fibers),filament));fibers.forEach(g=>g.dispose());
  const steam:T.Sprite[]=[];
  const mist=new T.SpriteMaterial({map:halo,color:0xb9cbd0,transparent:true,opacity:.24,depthWrite:false});
  for(let i=0;i<16;i++){
    const s=new T.Sprite(mist);steam.push(s);scene.add(s);
  }
  // Low-lying fog from the relief valves. One instanced draw for diffuse lamp halos.
  const pools=new T.InstancedMesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({
    map:halo,color:0xffae79,transparent:true,opacity:.46,blending:T.AdditiveBlending,depthWrite:false
  }),16);
  let lampIndex=0;
  for(const s of [-1,1]){
    for(const z of [-1,2.8,6.6])pools.setMatrixAt(lampIndex++,new T.Matrix4().makeScale(1.38,1.42,1).setPosition(cx+s*3.65,.42,z+.29));
    for(const h of [2.4,6.5])pools.setMatrixAt(lampIndex++,new T.Matrix4().makeScale(3.9,2.4,1).setPosition(cx+s*4.85,h,-4.18));
    for(let i=0;i<3;i++)pools.setMatrixAt(lampIndex++,new T.Matrix4().makeScale(1,.48,1).setPosition(cx+s*2.36,.84-i*.31,cz+1.41+i*.78));
  }
  scene.add(pools);
  const pos=new Float32Array(180*3);
  for(let i=0;i<180;i++) {const a=i*2.39996,r=2.6*(.45+.55*Math.sin(i*17)**2);pos.set([r*Math.cos(a),r*Math.sin(a),Math.sin(i*4.79)*.95],i*3);}
  const pg=new T.BufferGeometry();pg.setAttribute('position',new T.BufferAttribute(pos,3));
  const dust=new T.Points(pg,new T.PointsMaterial({color:0x8dcfff,size:.025,transparent:true,blending:T.AdditiveBlending,depthWrite:false}));dust.position.set(cx,cy,cz+.3);scene.add(dust);
  // GPU vertex animation, confined to the open central roof span.
  const rainGeometry=new T.BufferGeometry(),drops=new Float32Array(1800*6);
  for(let i=0;i<1800;i++){
    const x=((i*.3541)%1-.5)*5.75,y=(i*.618034%1)*9,z=-2.85+(i*.754877%1)*10.8;
    drops.set([x,y,z,x+.018,y,z],i*6);
  }
  rainGeometry.setAttribute('position',new T.BufferAttribute(drops,3));
  const ends=Float32Array.from({length:3600},(_,i)=>(i%2)*.153);
  rainGeometry.setAttribute('tip',new T.BufferAttribute(ends,1));
  const rainMaterial=new T.LineBasicNodeMaterial({color:0x95bdff,transparent:true,opacity:.22,depthWrite:false,blending:T.AdditiveBlending});
  const h=positionLocal.y.sub(time.mul(10)).div(9).fract().mul(9);
  rainMaterial.positionNode=vec3(positionLocal.x.add(h.mul(.027)),h.add(attribute("tip","float")),positionLocal.z);
  const rain=new T.LineSegments(rainGeometry,rainMaterial);scene.add(rain);
  let profile=2,reduced=false;
  let mode=0,active=true,motion=true,scale=1,phase=0,last=0;
  let azimuth=0,elevation=0,dragging=false,prevX=0,prevY=0;
  canvas.addEventListener('pointerdown',e=>{if(mode){dragging=true;prevX=e.clientX;prevY=e.clientY;canvas.setPointerCapture(e.pointerId);}});
  canvas.addEventListener('pointermove',e=>{if(dragging){azimuth=T.MathUtils.clamp(azimuth+(e.clientX-prevX)*.005,-1.2,1.2);elevation=T.MathUtils.clamp(elevation+(e.clientY-prevY)*.02,-1,3);prevX=e.clientX;prevY=e.clientY;}});
  canvas.addEventListener('lostpointercapture',()=>dragging=false);
  function resize(){const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;renderer.setPixelRatio(Math.min(window.devicePixelRatio,[.85,1.1,1.5,1.8,2][profile])*scale);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
  new ResizeObserver(resize).observe(canvas);resize();
  const times:number[]=[];
  const device=(renderer.backend as unknown as {device?:GPUDevice}).device;
  let inFlight=0,drawCalls=0,triangles=0;
  renderer.setAnimationLoop((now:number)=>{
    if(!active||document.hidden||inFlight>=2)return;
    const dt=last?(now-last)*.001:0;last=now;
    if(dt>0 && dt<1){times.push(dt*1000);if(times.length>120)times.shift();}
    if(motion)phase+=Math.min(.08,dt);
    const wide=camera.aspect>1.1,t=phase*.105;
    const stormTime=now*.001%13.7;
    key.intensity=2.8+(reduced?0:6*Math.exp(-stormTime*8));
    heat.intensity=163+Math.sin(now*.004)*22;
    if(mode){camera.position.set(cx+Math.sin(azimuth)*9,3.1+elevation,cz+Math.cos(azimuth)*9);camera.lookAt(cx,cy,cz);}
    else{camera.position.set(-3.85+Math.sin(t)*.52,1.25,wide?11.2:12.45);camera.lookAt(wide?cx-Math.min(5.6,camera.aspect*2.53):cx-.25,wide?2.54:.52,cz);}
    current.rotation.z=-phase*.035;
    steam.forEach((s,i)=>{const u=(phase*.13+i*.117)%1,side=i%2?1:-1;
      s.position.set(cx+side*(3.25+u*.8),.16+u*2.35,cz+.75+.2*Math.sin(i+u*3));
      s.scale.set(2.5+u*3.2,.72+u*.87,1);
    });
    dust.rotation.z=phase*.085;
    renderer.render(scene,camera);
    drawCalls=renderer.info.render.drawCalls;triangles=renderer.info.render.triangles;
    if(device){inFlight++;device.queue.onSubmittedWorkDone().then(()=>inFlight--,()=>inFlight--);}
  });
  return {configure:(p:number,reduce:boolean)=>{
    profile=p;reduced=reduce;
    mirror.reflector.resolutionScale=[.22,.36,.52,.7,1][p];
    rainGeometry.setDrawRange(0,[650,1300,2200,3000,3600][p]);resize();
  },backend:native?'WebGPU':'WebGL 2',setActive:(v:boolean)=>active=v,setMotion:(v:boolean)=>motion=v,setScale:(v:number)=>{scale=v;resize();},inspect:(v:boolean)=>mode=Number(v),
    stats:()=>{const sorted=[...times].sort((a,b)=>a-b);return {p95:sorted[Math.floor(sorted.length*.95)],calls:drawCalls,triangles};}};
}
