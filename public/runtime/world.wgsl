// Port of the WebQuake BSP surface shader. Units and lightstyle weights match the reference.
struct View {
  eye: vec4f, right: vec4f, up: vec4f, forward: vec4f,
  lens: vec4f
}
@group(0) @binding(0) var<uniform> camera:View;
@group(0) @binding(1) var linearSampler:sampler;
@group(0) @binding(2) var chart:texture_2d<f32>;
@group(0) @binding(3) var<storage,read> brightness:array<f32>;
@group(0) @binding(4) var dynamicChart:texture_2d<f32>;
@group(1) @binding(0) var surface:texture_2d<f32>;
struct MeshVertex {
 @location(0) position:vec3f, @location(1) uv:vec4f, @location(2) styles:vec4f
}
struct Fragment {
 @builtin(position) clip:vec4f, @location(0) uv:vec4f, @location(1) weights:vec4f
}
@vertex fn vertex(input:MeshVertex)->Fragment {
 let pos=input.position-camera.eye.xyz;
 let z=dot(pos,camera.forward.xyz);
 var output:Fragment;
 output.clip=vec4f(dot(pos,camera.right.xyz)*camera.lens.x,dot(pos,camera.up.xyz)*camera.lens.y,
                   (z-4.0)*(65536.0/65532.0),z);
 output.uv=input.uv;
 let s=vec4u(clamp(input.styles*64.0,vec4f(0),vec4f(63)));
 output.weights=vec4f(brightness[s.x],brightness[s.y],brightness[s.z],brightness[s.w]);
 return output;
}
@fragment fn fragment(input:Fragment)->@location(0) vec4f {
 let color=textureSample(surface,linearSampler,input.uv.xy);
 let baked=dot(textureSample(chart,linearSampler,input.uv.zw),input.weights);
 let dynamic=textureSample(dynamicChart,linearSampler,input.uv.zw).r*camera.lens.w;
 return vec4f(pow(color.rgb*mix(1.0,baked+dynamic,color.a),vec3f(camera.lens.z)),1.0);
}
