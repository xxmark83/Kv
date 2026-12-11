import * as T from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Fn, sin, cos, vec3, float, positionLocal, time, length, atan } from 'three/tsl';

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
  scene.background=new T.Color(0x121b1f);scene.fog=new T.FogExp2(0x202c30,.030);
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.toneMapping=T.ACESFilmicToneMapping; renderer.toneMappingExposure=1.28;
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
  const orange=new T.MeshBasicMaterial({color:new T.Color(4.5,.63,.12)});
  const blue=new T.MeshBasicMaterial({color:new T.Color(1.0,2.1,2.3)});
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
    box(ground,i*2.35,-.18,j*2.35,2.325,.28,2.32);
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
  box(concrete,0,4.7,-9.6,20,9.4,.65);box(dark,0,9.52,0,20,.36,35);
  for(let i=-5;i<=5;i++){
    box(steel,i*1.8,4.2,-9.14,.11,8.3,.5);
    for(let j=0;j<3;j++) part(bevel,concrete,i*1.8,1.45+j*2.85,-9.18,1.66,2.68,.37);
  }
  const cx=1.4,cy=3.64,cz=-4.5;
  function ring(rad:number,tube:number,z:number,mat:Material){
    part(new T.TorusGeometry(rad,tube,10,96),mat,cx,cy,z);
  }
  for(let k=0;k<6;k++) ring(3.21,.2,cz-k*.32,k%2?dark:steel);
  ring(2.65,.095,cz+.34,bronze);ring(2.57,.026,cz+.40,orange);ring(3.63,.068,cz-.24,bronze);
  for(let i=0;i<32;i++){
    const a=2*Math.PI*i/32, x=Math.cos(a),y=Math.sin(a);
    const radial=(g:T.BufferGeometry,m:Material,r:number,z:number,w:number,h:number,d:number)=>part(g,m,cx+x*r,cy+y*r,z,w,h,d,a-Math.PI/2);
    radial(bevel,steel,3.17,cz,.57,.99,1.18);radial(bevel,i%4===0?bronze:armor,3.12,cz+.6,.53,.80,.24);
    radial(cube,dark,3.28,cz+.74,.30,.23,.08);
    radial(cube,orange,2.79,cz+.75,.29,.085,.075);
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
  // A segmented service bridge over the recessed floor.
  for(let j=0;j<28;j++){
    const z=cz+1.2+j*.28;
    box(steel,cx,.27,z,3.7,.28,.225);
    for(const s of [-1,1]){
      box(bronze,cx+s*1.76,.43,z,.11,.025,.21);
      if(j%6===0){
        box(dark,cx+s*2.13,.7,z,.14,1.4,.14);
        box(orange,cx+s*2.13,1.43,z,.17,.07,.17);
      }
    }
  }
  for(const s of [-1,1]) for(const y of [.7,1.22])rod(V(cx+s*2.13,y,cz+1.2),V(cx+s*2.13,y,cz+7.92),.047,steel);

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
    const p=positionLocal.xy, r=length(p).div(2.56), t=time.mul(.18);
    const noise=sin(p.x.mul(2.4).add(t).add(cos(p.y.mul(2.1).sub(t)))).mul(.26).add(cos(p.y.mul(3.2).add(p.x)).mul(.12));
    const curl=sin(r.mul(23).add(noise.mul(13)).sub(t.mul(3))).mul(.5).add(.5);
    const swirl=atan(p.y,p.x).mul(3).add(r.mul(14)).add(noise.mul(5)).sub(t);
    const veins=curl.pow(16).mul(r.pow(2.6)).mul(.65).add(sin(swirl).abs().pow(55).mul(r.pow(1.4)).mul(.62));
    const rim=float(1).sub(r).max(.001).pow(-.47).mul(.095);
    return vec3(.004,.009,.012).add(vec3(2.3,.34,.052).mul(veins.add(rim.mul(r.pow(3))))).add(vec3(.013,.035,.04).mul(cos(noise.mul(12)).mul(.5).add(.5)));
  })();
  const portal=new T.Mesh(new T.CircleGeometry(2.58,112),membrane); portal.position.set(cx,cy,cz-.08);scene.add(portal);
  scene.add(new T.HemisphereLight(0xc8e4ed,0x5c4235,1.8));
  function light(color:number,power:number,x:number,y:number,z:number,range:number){
    const l=new T.PointLight(color,power,range,2);l.position.set(x,y,z);scene.add(l);return l;
  }
  const heat=light(0xff7639,155,cx,cy,cz+1.85,13);
  light(0xff7541,110,cx,.8,cz+2.55,9);light(0xa6e9ff,375,-4,6,1,22);light(0xaccbd6,580,6,7,-4,21);
  const key=new T.DirectionalLight(0xeddbbd,2.4);key.position.set(-5,7.8,5);key.target.position.set(cx,1,cz);
  key.castShadow=true;key.shadow.mapSize.set(1024,1024);Object.assign(key.shadow.camera,{left:-10,right:10,top:9,bottom:-9,near:.25,far:35});key.shadow.normalBias=.023;
  key.shadow.autoUpdate=false;key.shadow.needsUpdate=true;scene.add(key,key.target);
  // Soft radial sprite for the lamp halos and drifting motes.
  const spr=document.createElement('canvas'); spr.width=spr.height=128;
  const ctx=spr.getContext('2d')!,grad=ctx.createRadialGradient(64,64,0,64,64,64);
  grad.addColorStop(0,'rgba(255,255,255,.9)');grad.addColorStop(.15,'rgba(255,255,255,.36)');grad.addColorStop(.5,'rgba(255,255,255,.055)');grad.addColorStop(1,'rgba(255,255,255,0)');ctx.fillStyle=grad;ctx.fillRect(0,0,128,128);
  const halo=new T.DataTexture(new Uint8Array(ctx.getImageData(0,0,128,128).data.buffer),128,128);halo.magFilter=T.LinearFilter;halo.needsUpdate=true;
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6, s=new T.Sprite(new T.SpriteMaterial({map:halo,color:0xff8047,transparent:true,opacity:.32,blending:T.AdditiveBlending,depthWrite:false}));
    s.position.set(cx+2.75*Math.cos(a),cy+2.75*Math.sin(a),cz+.82);s.scale.setScalar(1.25);scene.add(s);
  }
  // The lens has depth: fine current filaments wrap forward from the membrane into the housing.
  const current=new T.Group();current.position.set(cx,cy,cz);scene.add(current);
  const filament=new T.MeshBasicMaterial({color:new T.Color(1.7,.32,.05),transparent:true,opacity:.46,blending:T.AdditiveBlending,depthWrite:false});
  const fibers:T.BufferGeometry[]=[];
  for(let strand=0;strand<8;strand++){
    const points:T.Vector3[]=[];
    for(let i=0;i<=36;i++){
      const u=i/36,angle=strand*Math.PI/4+u*2.7+.12*Math.sin(u*11+strand);
      const radius=.45+u*2.05;
      points.push(V(Math.cos(angle)*radius,Math.sin(angle)*radius,.04+.19*Math.sin(u*Math.PI)+.04*Math.sin(angle*3)));
    }
    fibers.push(new T.TubeGeometry(new T.CatmullRomCurve3(points),64,.008,4,false));
  }
  current.add(new T.Mesh(mergeGeometries(fibers),filament));fibers.forEach(g=>g.dispose());
  const steam:T.Sprite[]=[];
  const mist=new T.SpriteMaterial({map:halo,color:0xb9cbd0,transparent:true,opacity:.11,depthWrite:false});
  for(let i=0;i<16;i++){
    const s=new T.Sprite(mist);steam.push(s);scene.add(s);
  }
  const pos=new Float32Array(180*3);
  for(let i=0;i<180;i++) {const a=i*2.39996,r=2.6*(.45+.55*Math.sin(i*17)**2);pos.set([r*Math.cos(a),r*Math.sin(a),Math.sin(i*4.79)*.95],i*3);}
  const pg=new T.BufferGeometry();pg.setAttribute('position',new T.BufferAttribute(pos,3));
  const dust=new T.Points(pg,new T.PointsMaterial({color:0xffac60,size:.025,transparent:true,blending:T.AdditiveBlending,depthWrite:false}));dust.position.set(cx,cy,cz+.3);scene.add(dust);
  let mode=0,active=true,motion=true,scale=1,phase=0,last=0;
  let azimuth=0,elevation=0,dragging=false,prevX=0,prevY=0;
  canvas.addEventListener('pointerdown',e=>{if(mode){dragging=true;prevX=e.clientX;prevY=e.clientY;canvas.setPointerCapture(e.pointerId);}});
  canvas.addEventListener('pointermove',e=>{if(dragging){azimuth=T.MathUtils.clamp(azimuth+(e.clientX-prevX)*.005,-1.2,1.2);elevation=T.MathUtils.clamp(elevation+(e.clientY-prevY)*.02,-1,3);prevX=e.clientX;prevY=e.clientY;}});
  canvas.addEventListener('lostpointercapture',()=>dragging=false);
  function resize(){const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.6)*scale);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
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
    if(mode){camera.position.set(cx+Math.sin(azimuth)*9,3.1+elevation,cz+Math.cos(azimuth)*9);camera.lookAt(cx,cy,cz);}
    else{camera.position.set(-4.2+Math.sin(t)*.24,2.35,wide?7.4:10.3);camera.lookAt(wide?cx-3.85:cx-.35,wide?3.2:1.55,cz);}
    current.rotation.z=-phase*.035;
    steam.forEach((s,i)=>{const u=(phase*.13+i*.117)%1,side=i%2?1:-1;
      s.position.set(cx+side*(3.25+u*.8),.16+u*2.35,cz+.75+.2*Math.sin(i+u*3));
      s.scale.set(1.05+u*2.0,.38+u*.65,1);
    });
    dust.rotation.z=phase*.085;heat.intensity=155+Math.sin(phase*1.35)*5;
    renderer.render(scene,camera);
    drawCalls=renderer.info.render.drawCalls;triangles=renderer.info.render.triangles;
    if(device){inFlight++;device.queue.onSubmittedWorkDone().then(()=>inFlight--,()=>inFlight--);}
  });
  return {backend:native?'WebGPU':'WebGL 2',setActive:(v:boolean)=>active=v,setMotion:(v:boolean)=>motion=v,setScale:(v:number)=>{scale=v;resize();},inspect:(v:boolean)=>mode=Number(v),
    stats:()=>{const sorted=[...times].sort((a,b)=>a-b);return {p95:sorted[Math.floor(sorted.length*.95)],calls:drawCalls,triangles};}};
}
