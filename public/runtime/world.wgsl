// Port of the WebQuake BSP surface shader. Units and lightstyle weights match the reference.
struct View {
  eye: vec4f, right: vec4f, up: vec4f, forward: vec4f,
  lens: vec4f, options: vec4f, lights: array<vec4f,4>, colors: array<vec4f,4>, wetMin: array<vec4f,2>, wetMax: array<vec4f,2>,
  oldEye:vec4f, oldRight:vec4f, oldUp:vec4f, oldForward:vec4f, oldLens:vec4f
}
@group(0) @binding(0) var<uniform> camera:View;
@group(0) @binding(1) var linearSampler:sampler;
@group(0) @binding(2) var chart:texture_2d<f32>;
@group(0) @binding(3) var<storage,read> brightness:array<f32>;
@group(0) @binding(4) var dynamicChart:texture_2d<f32>;
@group(1) @binding(0) var surface:texture_2d<f32>;
@group(1) @binding(1) var coating:texture_2d<f32>;
@group(1) @binding(2) var reliefMap:texture_2d<f32>;
@group(1) @binding(3) var<uniform> finish:vec4f;
struct MeshVertex {
 @location(0) position:vec3f, @location(1) uv:vec4f, @location(2) styles:vec4f, @location(3) cavity:f32
}
struct Fragment {
 @builtin(position) clip:vec4f, @location(0) uv:vec4f, @location(1) weights:vec4f, @location(2) world:vec3f, @location(3) cavity:f32
}
@vertex fn vertex(input:MeshVertex)->Fragment {
 let pos=input.position-camera.eye.xyz;
 let z=dot(pos,camera.forward.xyz);
 var output:Fragment;
 output.clip=vec4f(dot(pos,camera.right.xyz)*camera.lens.x,dot(pos,camera.up.xyz)*camera.lens.y,
                   (z-4.0)*(65536.0/65532.0),z);
 output.uv=input.uv;
 output.world=input.position;
 output.cavity=input.cavity;
 let s=vec4u(clamp(input.styles*64.0,vec4f(0),vec4f(63)));
 output.weights=vec4f(brightness[s.x],brightness[s.y],brightness[s.z],brightness[s.w]);
 return output;
}
@group(0) @binding(5) var roofs:texture_2d<i32>;
@group(0) @binding(9) var grain:texture_2d<f32>;
struct Targets { @location(0) color:vec4f, @location(1) specular:vec4f }
fn seed(p:vec2f)->f32{
 let a=fract(vec3f(p.xyx)*.1031);
 let b=a+dot(a,a.yzx+33.33);
 return fract((b.x+b.y)*b.z);
}
fn field(p:vec2f)->f32{
 let cell=floor(p);
 let f=fract(p);
 let u=f*f*(3.-2.*f);
 return mix(mix(seed(cell),seed(cell+vec2f(1,0)),u.x),mix(seed(cell+vec2f(0,1)),seed(cell+1.),u.x),u.y);
}
fn ion(q:vec2f,t:f32)->vec3f{
 let warp=vec2f(field(q*2.7+t*.21),field(q*3.1-t*.27));
 var p=q*4.+warp*2.;
 var f=0.;
 for(var i=0u;i<5u;i++){
   let d=field(p+vec2f(.28,-.48)*t);
   f+=abs(d-.5)*exp2(-f32(i)*.78);
   p=mat2x2f(1.7,-1.23,1.23,1.7)*p+warp;
 }
 let rim=pow(clamp(max(abs(q.x),abs(q.y)),0.,1.),7.);
 let arcs=exp(-f*10.);
 return vec3f(.018,.056,.21)+vec3f(.22,1.,3.4)*(arcs*5.+rim*.38)+vec3f(2.2,2.4,3.)*pow(arcs,2.);
}
@fragment fn fragment(input:Fragment)->Targets {
 var g=vec4f(0.);

 let color=textureSample(surface,linearSampler,input.uv.xy);
 let baked=dot(textureSample(chart,linearSampler,input.uv.zw),input.weights);
 let dynamic=textureSample(dynamicChart,linearSampler,input.uv.zw).r*camera.lens.w;
 var result=color.rgb*mix(1.0,baked+dynamic,color.a);
 if(camera.options.x>0.5){
   let uv=input.uv.xy*finish.xy;
   let tile=textureSample(coating,linearSampler,uv).rgb;
   let relief=textureSample(reliefMap,linearSampler,uv).rgb;
   let eye=normalize(camera.eye.xyz-input.world);
   let face=normalize(cross(dpdx(input.world),dpdy(input.world)));
   let n=select(-face,face,dot(face,eye)>=0.);
   let tangent=normalize(cross(select(vec3f(0,0,1),vec3f(0,1,0),abs(n.z)>.9),n));
   let bitangent=cross(n,tangent);
   var normal=normalize(n+(tangent*(relief.r*2.-1.)+bitangent*(relief.g*2.-1.))*(.16+.64*finish.z));
   let lum=dot(color.rgb,vec3f(.299,.587,.114));
   var base=mix(color.rgb,tile*(.27+1.23*sqrt(lum)),finish.z);
   var wet=0.;
   for(var w=0u;w<2;w++){
     let gap=max(max(camera.wetMin[w].xyz-input.world,input.world-camera.wetMax[w].xyz),vec3f(0.));
     let reach=1.-smoothstep(4.,62.,length(gap*vec3f(1.,1.,1.35)));
     wet=max(wet,reach*camera.wetMin[w].w);
   }
   wet*=smoothstep(.15,.80,tile.g+.10*sin(input.world.z*.15));
   let t=camera.options.y;
   let pos=input.world;
   let cell=vec2i(floor((pos.xy+vec2f(1024,768))*.125));
   let drop=smoothstep(-6.,1.,pos.z-f32(textureLoad(roofs,cell,0).r));
   // Sample at the exposed side of a wall. Fade the sharp footprint on slopes.
   let faceCell=vec2i(floor((pos.xy+n.xy*12.+vec2f(1024,768))*.125));
   let skyVisibility=smoothstep(-22.,2.,pos.z-f32(textureLoad(roofs,faceCell,0).r));
   let outdoor=mix(skyVisibility*.58,drop,smoothstep(.72,.97,n.z));
   let floorMask=smoothstep(.72,.96,n.z);
   let projected=mix(vec2f(pos.x+pos.y,pos.z),pos.xy,floorMask);
   let coord=pos/134.;
   var micro:vec3f;
   if(camera.options.w<.5){
     // One projected sample replaces the three blended projections on mobile.
     micro=textureSample(grain,linearSampler,projected/134.).rgb;
   }else{
     let tri=pow(abs(n),vec3f(6.));
     let weights=tri/(tri.x+tri.y+tri.z);
     micro=textureSample(grain,linearSampler,coord.yz).rgb*weights.x
       +textureSample(grain,linearSampler,coord.xz).rgb*weights.y
       +textureSample(grain,linearSampler,coord.xy).rgb*weights.z;
   }
   let scale=max(0.,1.-distance(camera.eye.xyz,pos)/390.);
   let slope=vec2f(dpdx(micro.b),dpdy(micro.b));
   normal=normalize(normal-(camera.right.xyz*slope.x+camera.up.xyz*slope.y)*scale*.95);
   // Warm sheltered iron gives way to colder, exposed bridge and basin surfaces.
   let shelter=(1.-smoothstep(-170.,60.,pos.y))*(1.-smoothstep(80.,160.,abs(pos.x-480.)));
   var weather=micro.g;
   if(camera.options.w>.5){weather=field(projected*.025);}
   let oxidation=smoothstep(.22,.74,micro.r*.65+weather*.5);
   let rust=oxidation*min(1.,finish.w)*(.85-.52*floorMask);
   let warmth=clamp(.38+.62*shelter-.32*floorMask-.36*outdoor,0.,1.)*min(1.,finish.w);
   base*=mix(vec3f(.85,.94,1.08),vec3f(1.19,.92,.72),warmth);
   base*=clamp(.86+2.35*(micro.b-.45),.23,1.58);
   base=mix(base,base*vec3f(1.29,.70,.41),rust);
   let pool=weather*.35+micro.g*.65;
   let puddles=smoothstep(.32,.54,pool+.035*sin(t*.4));
   wet=max(wet,(.25+.75*puddles)*(.14+.99*floorMask+.42*outdoor));
   wet=min(1.,wet);
   let ringCell=pos.xy*.093;
   let age=fract(seed(floor(ringCell))+t*1.35);
   let offset=fract(ringCell)-.5;
   let ripple=sin((length(offset)-age*.46)*65.)*(1.-age)*(1.-smoothstep(.21,.5,length(offset)));
   normal=normalize(mix(normal,n,.68*wet)+vec3f(offset*ripple*.15*outdoor*floorMask,0.));
   let rough=mix(relief.b,.085,wet)*(1.-rust)+.76*rust;
   let vNormal=vec3f(dot(normal,camera.right.xyz),dot(normal,camera.up.xyz),dot(normal,camera.forward.xyz));
   let fres=pow(max(0.,1.-max(0.,dot(eye,normal))),3.);
   g=vec4f(vNormal*.5+.5,wet*(1.-rough)*(.22+.78*floorMask)*(.64+fres));
   base*=1.-.33*wet;
   var shaded=base*(vec3f(.86,.87,.92)*(baked+dynamic)+mix(vec3f(.075,.105,.17),vec3f(.19,.155,.132),shelter));
   let sky=vec3f(.14,.28,.52)*outdoor*(.65+.65*max(0.,normal.z));
   shaded+=sky*(base*(1.+camera.options.z*2.)+.19*wet);
   for(var i=0u;i<4;i++){
     let delta=camera.lights[i].xyz-input.world;
     let dist=length(delta);
     let light=delta/max(dist,.01);
     let att=max(0.,1.-dist/max(camera.lights[i].w,1.));
     let diffuse=max(0.,dot(normal,light));
     let spec=pow(max(0.,dot(normal,normalize(eye+light))),mix(78.,10.,rough))*(1.-rough)*finish.w;
     shaded+=camera.colors[i].rgb*att*att*(base*(.115+1.18*diffuse)+spec*(1.15+1.6*wet));
   }
   // Broken reflection of blue skylight on damp metal. SSR adds visible geometry.
   let reflection=reflect(-eye,normal);
   let catchLight=pow(max(0.,dot(reflection,normalize(vec3f(-.15,.88,.56)))),21.);
   let skyBand=smoothstep(.08,.38,reflection.z)*(.53+.47*micro.g);
   let sheen=smoothstep(.29,.62,pool+micro.b*.14);
   shaded=mix(shaded,vec3f(.08,.138,.235)*skyBand,wet*floorMask*.36);
   shaded+=vec3f(.074,.142,.239)*skyBand*wet*floorMask*sheen;
   shaded+=vec3f(.19,.42,.78)*catchLight*wet*floorMask*(.28+outdoor+camera.options.z*outdoor)*sheen;
   let grazing=fres;
   shaded+=mix(vec3f(.18,.32,.55),vec3f(.43,.23,.11),shelter)*grazing*(1.-rough)*max(wet,finish.w);
   shaded*=.93+.18*dot(normal,normalize(vec3f(-.4,.28,.8)));
   let dist=distance(camera.eye.xyz,pos);
   var vapor=.3;
   if(camera.options.w>.5){vapor=.18+.24*field(pos.xy*.005+vec2f(t*.032,0.));}
   let haze=1.-exp(-dist*(.00044+.00112*outdoor)*(.78+vapor));
   shaded=mix(shaded,mix(vec3f(.18,.283,.46),vec3f(.28,.14,.08),shelter)+sky*.32,haze);
   for(var i=0u;i<4u;i++){
     let diff=camera.lights[i].xyz-camera.eye.xyz;
     let rho=length(diff+eye*clamp(-dot(diff,eye),0.,dist));
     let radius=camera.lights[i].w;
     shaded+=camera.colors[i].rgb*exp(-rho*5./max(1.,radius))*vapor*.29*smoothstep(0.,85.,dist);
   }
   let worn=smoothstep(1.02,1.18,input.cavity);
   shaded*=input.cavity*mix(vec3f(1.),vec3f(1.20,.95,.73),worn);
   result=mix(color.rgb*vec3f(1.36,1.08,.82),shaded,color.a);
   if(finish.w>1.5){
     let q=(pos.xz-vec2f(1312,-184))/vec2f(48,80);
     result=ion(q,t);
   }
 }
 return Targets(vec4f(result,1.),g);
}

// Resolve only the BSP layer. The separate entity canvas owns its own depth.
@group(0) @binding(6) var radiance:texture_2d<f32>;
@group(0) @binding(7) var normals:texture_2d<f32>;
@group(0) @binding(8) var depth:texture_depth_2d;
@vertex fn screen(@builtin(vertex_index) i:u32)->@builtin(position) vec4f {
 return vec4f(f32((i<<1u)&2u)*2.-1.,f32(i&2u)*2.-1.,0.,1.);
}
fn distanceAt(pixel:vec2i)->f32 {
 return 4./(1.-textureLoad(depth,pixel,0)*.99993896484375);
}
fn viewPoint(uv:vec2f,z:f32)->vec3f {
 return vec3f((uv*2.-1.)*vec2f(1.,-1.)/camera.lens.xy,1.)*z;
}
@fragment fn resolve(@builtin(position) p:vec4f)->@location(0) vec4f {
 let pixel=vec2i(p.xy);
 var lit=textureLoad(radiance,pixel,0).rgb;
 if(camera.options.x<.5){return vec4f(pow(lit,vec3f(camera.lens.z)),1.);}
 let z=distanceAt(pixel);
 if(z>60000.){return vec4f(0.,0.,0.,1.);}
 let size=vec2f(textureDimensions(depth));
 let uv=p.xy/size;
 let point=viewPoint(uv,z);
 let packed=textureLoad(normals,pixel,0);
 let n=normalize(packed.xyz*2.-1.);
 let quality=camera.options.w;
 let steps=u32(quality*7.);
 var glow=vec3f(0.);
 var occlusion=0.;
 if(quality>0.){
   let fog=textureSampleLevel(mist,linearSampler,clamp(uv,vec2f(.005),vec2f(.995)),0.);
   lit+=fog.rgb*(1.-smoothstep(.05,.4,abs(fog.a-z)/z));
   let span=clamp(size.y*6./z,2.,18.);
   for(var i=0u;i<8u;i++){
     let a=f32(i)*2.399963;
     let dir=vec2f(cos(a),sin(a));
     let q=clamp(p.xy+dir*span*(.22+f32(i)*.11),vec2f(.5),size-.5);
     let d=viewPoint((floor(q)+.5)/size,distanceAt(vec2i(q)))-point;
     occlusion+=max(0.,dot(n,d)/max(.001,length(d))-.14)*(1.-smoothstep(4.,24.,length(d)));
     let c=textureSampleLevel(radiance,linearSampler,clamp(uv+dir*(2.+f32(i)*1.75)/size,vec2f(.002),vec2f(.998)),0.).rgb;
     glow+=max(c-vec3f(.64),vec3f(0.));
   }
 }
 lit*=max(.42,1.-occlusion*.172);
 if(packed.a>.055 && steps>0u){
   let ray=reflect(normalize(point),n);
   // March in view space, reject background, fade at screen edges and at grazing hits.
   var last=0.;
   for(var i=1u;i<=steps;i++){
     let t=f32(i)/f32(steps);
     let walk=t*(55.+t*365.);
     let samplePoint=point+n*1.6+ray*walk;
     if(samplePoint.z<4.){break;}
     let st=.5+samplePoint.xy*camera.lens.xy*vec2f(.5,-.5)/samplePoint.z;
     let edge=min(st,1.-st);
     let border=min(edge.x,edge.y);
     if(border<.003){break;}
     let delta=samplePoint.z-distanceAt(vec2i(st*size));
     if(delta>=0. && delta<4.+(walk-last)*1.4){
       let fade=smoothstep(.002,.13,border)*(1.-t*.7);
       let blur=vec2f(0.,(1.-packed.a)*.005*t);
       let hit=textureSampleLevel(radiance,linearSampler,st,0.).rgb*.5+
          (textureSampleLevel(radiance,linearSampler,st+blur,0.).rgb+textureSampleLevel(radiance,linearSampler,st-blur,0.).rgb)*.25;
       lit=mix(lit,hit,min(.85,packed.a*fade*1.38));
       break;
     }
     last=walk;
   }
 }
 lit+=glow*.077;
 let high=max(lit-vec3f(.64),vec3f(0.));
 let film=min(lit,vec3f(.64))+.36*(1.-exp(-high*2.78));
 return vec4f(pow(max(film,vec3f(0.)),vec3f(camera.lens.z)),1.);
}

// Integrate local incident light up to the nearest opaque surface, at quarter resolution.
// The alpha channel carries view depth for bilateral upsampling.
@group(0) @binding(10) var scattering:texture_storage_2d<rgba16float,write>;
@group(0) @binding(11) var mist:texture_2d<f32>;
@group(0) @binding(12) var previousFog:texture_2d<f32>;
@compute @workgroup_size(8,8)
fn integrate(@builtin(global_invocation_id) id:vec3u){
 let dims=textureDimensions(scattering);
 if(any(id.xy>=dims)){return;}
 let uv=(vec2f(id.xy)+.5)/vec2f(dims);
 let z=min(2048.,distanceAt(vec2i(uv*vec2f(textureDimensions(depth)))));
 let end=viewPoint(uv,z);
 let ray=normalize(end.x*camera.right.xyz+end.y*camera.up.xyz+end.z*camera.forward.xyz);
 let span=min(length(end),640.);
 let samples=4+3*i32(camera.options.w);
 let ds=span/f32(samples);
 var sum=vec3f(0.);
 let jitter=fract(seed(vec2f(id.xy))+camera.oldLens.w);
 for(var j=0;j<samples;j++){
   let d=(f32(j)+jitter)*ds;
   let p=camera.eye.xyz+ray*d;
   let vapor=field(p.xy*.012+vec2f(camera.options.y*.064,p.z*.011));
   let density=.00084*(.22+vapor*vapor)*ds;
   for(var k=0u;k<4u;k++){
     let delta=camera.lights[k].xyz-p;
     let radius=max(camera.lights[k].w,1.);
     let att=max(0.,1.-length(delta)/radius);
     let phase=1.+.48*dot(ray,delta/max(.001,length(delta)));
     sum+=camera.colors[k].rgb*phase*density*att*att;
   }
 }
 // Reproject the opaque endpoint. Reject disocclusion and limit stale light trails.
 let old=camera.eye.xyz+ray*length(end)-camera.oldEye.xyz;
 let prevZ=dot(old,camera.oldForward.xyz);
 if(camera.oldLens.z>.5 && prevZ>4.){
   let coord=vec2f(dot(old,camera.oldRight.xyz),dot(old,camera.oldUp.xyz));
   let prevUV=.5+vec2f(.5,-.5)*coord*camera.oldLens.xy/prevZ;
   if(all(prevUV>vec2f(0.)) && all(prevUV<vec2f(1.))){
     let history=textureLoad(previousFog,vec2i(prevUV*vec2f(dims)),0);
     if(abs(history.a-prevZ)<max(1.,prevZ*.027)){
       sum=mix(sum,clamp(history.rgb,sum-.017,sum+.017),.78);
     }
   }
 }
 textureStore(scattering,vec2i(id.xy),vec4f(sum,z));
}

// Tubes, castings and work lights participate in the same HDR/depth buffers as the BSP.
struct HardwareVertex {
 @builtin(position) clip:vec4f, @location(0) pos:vec3f,
 @location(1) normal:vec3f, @location(2) tint:vec3f
}
@vertex fn equipment(@location(0) pos:vec3f,@location(1) normal:vec3f,@location(2) tint:vec3f)->HardwareVertex {
 let p=pos-camera.eye.xyz;
 let z=dot(p,camera.forward.xyz);
 let clip=vec4f(dot(p,camera.right.xyz)*camera.lens.x,dot(p,camera.up.xyz)*camera.lens.y,
                (z-4.)*(65536./65532.),z);
 return HardwareVertex(clip,pos,normal,tint);
}
@fragment fn metal(f:HardwareVertex)->Targets {
 let n=normalize(f.normal);
 let eye=normalize(camera.eye.xyz-f.pos);
 let key=normalize(vec3f(-.35,.48,.78));
 let glint=pow(max(0.,dot(n,normalize(eye+key))),25.);
 let color=f.tint;
 // Position-only skew projection keeps a stationary grain across rounded joints.
 let local=vec2f(f.pos.x+.53*f.pos.y,f.pos.z-.74*f.pos.y)/54.;
 let wear=textureSample(grain,linearSampler,local).rgb;
 let shelter=(1.-smoothstep(-170.,60.,f.pos.y))*(1.-smoothstep(80.,160.,abs(f.pos.x-480.)));
 var lit=color*(.48+.65*max(dot(n,key),0.))*mix(vec3f(.94,.94,1.04),vec3f(1.19,.99,.84),shelter)+vec3f(.15,.21,.31)*glint;
 for(var i=0u;i<4;i++){
   let d=camera.lights[i].xyz-f.pos;
   let att=max(0.,1.-length(d)/max(1.,camera.lights[i].w));
   let l=d/max(.01,length(d));
   lit+=camera.colors[i].rgb*att*att*(color*(.15+.83*max(0.,dot(n,l)))+.38*pow(max(0.,dot(n,normalize(l+eye))),32.));
 }
 let ridge=pow(1.-clamp(abs(dot(n,eye)),0.,1.),4.);
 lit+=vec3f(.14,.19,.28)*ridge*(.2+wear.g);
 lit*=vec3f(clamp(3.2*wear.b-.52,.18,1.57))*(1.-vec3f(.09,.32,.49)*wear.r);
 if(max(color.r,color.b)>1.){lit=color*1.65;}
 let viewN=vec3f(dot(n,camera.right.xyz),dot(n,camera.up.xyz),dot(n,camera.forward.xyz));
 return Targets(vec4f(lit,1.),vec4f(viewN*.5+.5,0.));
}
