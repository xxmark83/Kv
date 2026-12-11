// Headless-only swap-chain stand-in for software Vulkan drivers that cannot share
// display images with Chromium's compositor. All draws still run on the GPU API.
(() => {
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function(kind,...args) {
    if(kind!=='webgpu')return getContext.call(this,kind,...args);
    const canvas=this;
    let config, texture, width=0, height=0;
    const context={
      canvas,configure(value){config=value;},unconfigure(){texture?.destroy();texture=null;},
      getCurrentTexture(){
        if(!texture || canvas.width!==width || canvas.height!==height){
          texture?.destroy();width=canvas.width;height=canvas.height;
          texture=config.device.createTexture({size:[width,height],format:config.format,usage:(config.usage??GPUTextureUsage.RENDER_ATTACHMENT)|GPUTextureUsage.COPY_SRC});
        }
        return texture;
      }
    };
    window.captureGPUFrame=async()=>{
      if(!texture)throw Error('No submitted WebGPU frame');
      const device=config.device, pitch=Math.ceil(width*4/256)*256;
      const buffer=device.createBuffer({size:pitch*height,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
      const encoder=device.createCommandEncoder();
      encoder.copyTextureToBuffer({texture},{buffer,bytesPerRow:pitch},[width,height]);
      device.queue.submit([encoder.finish()]);await buffer.mapAsync(GPUMapMode.READ);
      const raw=new Uint8Array(buffer.getMappedRange()), pixels=new Uint8ClampedArray(width*height*4);
      for(let y=0;y<height;y++) pixels.set(raw.subarray(y*pitch,y*pitch+width*4),y*width*4);
      if(config.format.startsWith('bgra'))for(let i=0;i<pixels.length;i+=4){const r=pixels[i];pixels[i]=pixels[i+2];pixels[i+2]=r;}
      buffer.unmap();buffer.destroy();
      getContext.call(canvas,'2d').putImageData(new ImageData(pixels,width,height),0,0);
    };
    return context;
  };
})();
