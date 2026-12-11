// Port of the WebQuake BSP surface shader. Units and lightstyle weights match the reference.
struct View {
  eye: vec4f, right: vec4f, up: vec4f, forward: vec4f,
  lens: vec4f, options: vec4f, lights: array<vec4f,4>, colors: array<vec4f,4>, wetMin: array<vec4f,2>, wetMax: array<vec4f,2>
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
@fragment fn fragment(input:Fragment)->@location(0) vec4f {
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
   let normal=normalize(n+(tangent*(relief.r*2.-1.)+bitangent*(relief.g*2.-1.))*(.16+.64*finish.z));
   let lum=dot(color.rgb,vec3f(.299,.587,.114));
   var base=mix(color.rgb,tile*(.27+1.23*sqrt(lum)),finish.z);
   var wet=0.;
   for(var w=0u;w<2;w++){
     let gap=max(max(camera.wetMin[w].xyz-input.world,input.world-camera.wetMax[w].xyz),vec3f(0.));
     let reach=1.-smoothstep(4.,62.,length(gap*vec3f(1.,1.,1.35)));
     wet=max(wet,reach*camera.wetMin[w].w);
   }
   wet*=smoothstep(.15,.80,tile.g+.10*sin(input.world.z*.15));
   let rough=mix(relief.b,.16,wet);
   base*=1.-.33*wet;
   var shaded=base*(vec3f(.77,.85,.91)*(baked+dynamic)+vec3f(.055,.078,.09));
   for(var i=0u;i<4;i++){
     let delta=camera.lights[i].xyz-input.world;
     let dist=length(delta);
     let light=delta/max(dist,.01);
     let att=max(0.,1.-dist/max(camera.lights[i].w,1.));
     let diffuse=max(0.,dot(normal,light));
     let spec=pow(max(0.,dot(normal,normalize(eye+light))),mix(78.,10.,rough))*(1.-rough)*finish.w;
     shaded+=camera.colors[i].rgb*att*att*(base*(.25+1.4*diffuse)+spec*.85);
   }
   let grazing=pow(max(0.,1.-max(0.,dot(eye,normal))),3.);
   shaded+=vec3f(.11,.15,.17)*grazing*(1.-rough)*max(wet,finish.w);
   shaded*=.93+.18*dot(normal,normalize(vec3f(-.4,.28,.8)));
   shaded=mix(shaded,vec3f(.062,.092,.098),.22*smoothstep(220.,1200.,distance(camera.eye.xyz,input.world)));
   let worn=smoothstep(1.02,1.18,input.cavity);
   shaded*=input.cavity*mix(vec3f(1.),vec3f(1.20,.95,.73),worn);
   result=mix(color.rgb,shaded,color.a);
 }
 return vec4f(pow(result,vec3f(camera.lens.z)),1.0);
}
