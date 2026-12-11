// All sources synthesized locally. Game events and original game audio stay in the iframe.
export function atmosphere(){
  const ctx=new AudioContext(), master=ctx.createGain();
  master.gain.value=0;master.connect(ctx.destination);
  const noise=ctx.createBuffer(2,ctx.sampleRate*3,ctx.sampleRate);
  for(let i=0;i<2;i++){
    const data=noise.getChannelData(i);
    for(let j=0;j<data.length;j++)data[j]=Math.random()*2-1;
  }
  function wind(frequency:number){
    const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
    source.buffer=noise;source.loop=true;filter.frequency.value=frequency;
    gain.gain.value=0;source.connect(filter).connect(gain).connect(master);source.start();
    return gain.gain;
  }
  const rain=wind(4600), thunder=wind(105),hum=ctx.createGain(),pan=ctx.createStereoPanner();
  hum.gain.value=0;hum.connect(pan).connect(master);
  for(const frequency of [48,48.6,96.2]){
    const osc=ctx.createOscillator();osc.frequency.value=frequency;osc.connect(hum);osc.start();
  }
  let previous=0;
  return {
    resume:()=>ctx.resume(),
    volume(value:number){master.gain.setTargetAtTime(value,ctx.currentTime,.055);},
    mix(wet:number,gate:number,side:number,phase:number){
      const t=ctx.currentTime;
      rain.setTargetAtTime(.006+wet*.089,t,.25);
      pan.pan.setTargetAtTime(Math.max(-1,Math.min(1,side)),t,.15);
      hum.gain.setTargetAtTime(.004+gate*.034,t,.15);
      if(phase>.65&&previous<=.65&&wet>.1){
        thunder.cancelScheduledValues(t);thunder.setTargetAtTime(.82*wet,t,.06);
        thunder.setTargetAtTime(0,t+.21,.69);
      }
      previous=phase;
    }
  };
}
