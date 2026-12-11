// Adapt the GPL WebQuake port to an in-memory, verified, unmodified shareware pack.
const boot = window.onload;
window.onload = null;
const notify = (type,extra={})=>parent.postMessage({type,...extra},location.origin);
window.addEventListener('error', e=>notify('fault',{message:e.message}));
window.alert = message=>notify('fault',{message:String(message)});
window.startEpisode = async (buffer, entries, settings, resume) => {
  notify('loading',{message:'Initializing graphics…'});
  const view=new DataView(buffer);
  const directory=new Uint8Array(buffer,view.getUint32(4,true),view.getUint32(8,true));
  COM.LoadPackFile = name => {
    if(name!=='id1/pak0.pak')return;
    if(entries.size!==339 || CRC.Block(directory)!==32981) COM.modified=true;
    return Array.from(entries.values());
  };
  COM.LoadFile = name => {
    name=name.toLowerCase();
    if(name==='reborn.sav' || name==='config.cfg'){
      const v=localStorage.getItem('Quake.id1/'+name);
      if(v!==null)return Q.strmem(v);
    }
    const e=entries.get(name);
    if(e)return buffer.slice(e.filepos,e.filepos+e.filelen);
  };
  Host.Startdemos_f=()=>{};
  const startServer=SV.SpawnServer;
  SV.SpawnServer=name=>{if(name==='e1m1')return startServer(name);};
  Vec.AngleVectors([0,0,0], R.vpn, R.vright, R.vup);
  if(settings.nativeWorld!==false && sessionStorage.getItem('reborn.compat')!=='1'){
    try{window.worldGPU=await WorldGPU.create();}catch(e){console.warn('WorldGPU initialization:',e);}
  }
  Storm.quality=Storm.profile=settings.profile;Storm.reduced=settings.reduced;
  LevelArt.enabled=settings.environmentDetail!==false;
  LevelArt.sculpted=settings.sculptedWorld!==false;
  if(LevelArt.enabled){
    try{await LevelArt.prepare();}catch(e){LevelArt.enabled=false;console.warn('Environment materials:',e);}
  }
  notify('loading',{message:'Building the level…'});
  boot();
  clearInterval(Sys.frame);
  IN.freelook=true;
  window.onbeforeunload=null;
  Cmd.text+='\nbind w +forward\nbind s +back\nbind a +moveleft\nbind d +moveright\nbind SPACE +jump\nbind MOUSE1 +attack\nviewsize 100\ncrosshair 1\nsensitivity '+settings.sensitivity+'\nvolume '+settings.volume+'\nfov '+settings.fov+'\nskill '+settings.skill+'\n'+(resume?'load reborn':'map e1m1')+'\n';
  let paused=false, clock=Sys.FloatTime(), last=performance.now(), carry=0, notified=false;
  const step=1/72;
  Sys.FloatTime=()=>clock;
  const draw=SCR.UpdateScreen;
  // Host.Frame advances the simulation. The display has its own cadence.
  let simulating=false;
  SCR.UpdateScreen=()=>{if(!simulating)draw();};
  const adaptive=Storm.profile!==4;
  const goal=[60,38,60,60,0][Storm.profile];
  const cap=Math.min(devicePixelRatio||1,[1,1.35,1.6,2,2.5][Storm.profile]);
  const mobileScales=[.72,.86,1].map(s=>cap*s);
  let scaleIndex=mobileScales.length-1, slowWindows=0, fastWindows=0;
  SCR.pixelRatioLimit=mobileScales[scaleIndex];
  const fps=document.querySelector('#frame-rate');
  fps.hidden=settings.showFps===false;
  let frames=0, sampleStart=0;
  let from,to, offset=[0,0,0];
  const renderView=R.RenderView;
  R.RenderView=()=>{
    if(!to || CL.state.intermission || CL.state.paused || Chase.active.value!==0)return renderView();
    const camera=R.refdef.vieworg, weapon=CL.state.viewent.origin;
    for(let i=0;i<3;i++){camera[i]+=offset[i];weapon[i]+=offset[i];}
    try{renderView();}
    finally{for(let i=0;i<3;i++){camera[i]-=offset[i];weapon[i]-=offset[i];}}
  };
  function position(){
    const entity=CL.entities[CL.state.viewentity];
    return CL.cls.signon===4 && entity?.origin.slice();
  }
  function pause(){
    if(!paused && CL.cls.signon===4){paused=true;
      for(let i=0;i<256;i++)if(Key.down[i])Key.Event(i,false);
      for(const [element,id] of touches)if(element.hasPointerCapture(id))element.releasePointerCapture(id);
      axis.fill(0);knob.style.transform='';IN.mouse_x=IN.mouse_y=0;
      frames=sampleStart=slowWindows=fastWindows=0;fps.textContent='';
      S.StopAllSounds(); document.exitPointerLock?.(); notify('paused');
    }
  }
  const lockChange=IN.pointerlockchange;
  if(lockChange)document[lockChange]=()=>{
    IN.mouse_x=IN.mouse_y=IN.old_mouse_x=IN.old_mouse_y=0;
    if(document[IN.pointerLockElement]!==VID.mainwindow)pause();
  };
  document.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();pause();}},true);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
  window.addEventListener('blur',pause);
  window.episodeAction=(action)=>{
    if(action==='pause')return pause();
    if(action==='save'){
      const before=localStorage.getItem('Quake.id1/reborn.sav');
      Cmd.ExecuteString('save reborn');
      const after=localStorage.getItem('Quake.id1/reborn.sav');
      notify('saved',{ok:after!==null && (after!==before || CL.state.stats[Def.stat.health]>0)});return;
    }
    if(action==='restart')Cmd.text+='restart\n';
    if(action==='load' && localStorage.getItem('Quake.id1/reborn.sav'))Cmd.text+='load reborn\n';
    paused=false;last=performance.now();carry=0;from=to=null;window.focus();
  };
  const touches=new Map();
  function track(element,start,move,end){
    element.onpointerdown=event=>{
      if(paused || touches.has(element))return;
      event.preventDefault();
      touches.set(element,event.pointerId);
      element.setPointerCapture(event.pointerId);
      start(event);
    };
    element.onpointermove=event=>{if(touches.get(element)===event.pointerId)move?.(event);};
    element.onlostpointercapture=event=>{
      if(touches.get(element)!==event.pointerId)return;
      touches.delete(element);
      end?.();
    };
  }
  const aimAnchors=new WeakMap();
  function dragAim(event){
    const [lookX,lookY]=aimAnchors.get(event.currentTarget);
    IN.mouse_x+=(event.clientX-lookX)*2;
    IN.mouse_y+=(event.clientY-lookY)*2;
    setAimOrigin(event);
  }
  function setAimOrigin(event){aimAnchors.set(event.currentTarget,[event.clientX,event.clientY]);}
  const pads=[...document.querySelectorAll('[data-cmd]')];
  for (const pad of pads){
    const cmd=pad.dataset.cmd;
    const fire=cmd==='+attack';
    track(pad,event=>{
      if(fire)setAimOrigin(event);
      Cmd.text+=cmd+'\n';
    },fire?dragAim:null,()=>{if(cmd.startsWith('+'))Cmd.text+='-'+cmd.slice(1)+'\n';});
  }
  const moveStick=document.querySelector('#pad'),knob=moveStick.firstElementChild;
  const axis=[0,0];
  const move=IN.Move;
  IN.Move=()=>{
    move();
    CL.state.cmd.sidemove+=axis[0]*CL.sidespeed.value;
    CL.state.cmd.forwardmove-=axis[1]*CL.forwardspeed.value;
  };
  function positionStick(event){
    const bounds=moveStick.getBoundingClientRect();
    const x=(event.clientX-bounds.left-bounds.width/2)/(bounds.width*.38);
    const y=(event.clientY-bounds.top-bounds.height/2)/(bounds.height*.38);
    const norm=Math.max(1,Math.hypot(x,y));
    axis[0]=x/norm;axis[1]=y/norm;
    knob.style.transform='translate('+axis[0]*22+'px,'+axis[1]*22+'px)';
  }
  track(moveStick,positionStick,positionStick,()=>{axis.fill(0);knob.style.transform='';});
  track(document.querySelector('#look'),setAimOrigin,dragAim);
  // Feed standard gamepads into the same button and look state as keyboard/mouse.
  const padKeys=[['+forward',false],['+back',false],['+moveleft',false],['+moveright',false],['+attack',false],['+jump',false]];
  let previousWeapon=false,previousMenu=false;
  function pollPad(dt){
    const pad=Array.from(navigator.getGamepads?.()??[]).find(p=>p?.mapping==='standard');
    const x=pad?.axes[0]??0,y=pad?.axes[1]??0;
    const down=[y<-.22,y>.22,x<-.22,x>.22,!!pad?.buttons[7]?.pressed,!!pad?.buttons[0]?.pressed];
    padKeys.forEach((key,i)=>{
      if(key[1]===down[i])return;
      key[1]=down[i];Cmd.text+=(down[i]?key[0]:'-'+key[0].slice(1))+' 310'+i+'\n';
    });
    if(!pad)return;
    const look=(v)=>Math.abs(v)<.15?0:v;
    IN.mouse_x+=look(pad.axes[2]??0)*dt*1950;
    IN.mouse_y+=look(pad.axes[3]??0)*dt*1550;
    if(pad.buttons[5]?.pressed&&!previousWeapon)Cmd.text+='impulse 10\n';
    previousWeapon=pad.buttons[5]?.pressed;
    if(pad.buttons[9]?.pressed&&!previousMenu)pause();
    previousMenu=pad.buttons[9]?.pressed;
  }
  VID.mainwindow.addEventListener('webglcontextlost',event=>{
    event.preventDefault();paused=true;sessionStorage.setItem('reborn.compat','1');
    notify('fault',{message:'Graphics device disconnected. Restart the episode to restore its renderer.'});
  });
  function tick(now){
    if(!paused&&!document.hidden){
      const elapsed=Math.min(.1,(now-last)/1000);pollPad(elapsed);carry+=elapsed;
      while(carry>=step){
        carry-=step;clock+=step;
        const map=CL.state.worldmodel;
        from=position();
        simulating=true;
        try{Host.Frame();}finally{simulating=false;}
        to=map===CL.state.worldmodel && position();
      }
      offset=[0,0,0];
      if(from && to && Math.hypot(...to.map((value,i)=>value-from[i]))<24){
        offset=from.map((value,i)=>(value-to[i])*(1-carry/step));
      }
      // Keep input and server ticks responsive without building an unbounded graphics queue.
      const submit=!window.worldGPU || worldGPU.lost || worldGPU.pending<2;
      if(submit)SCR.UpdateScreen();
      if(submit && notified && (adaptive || !fps.hidden)){
        if(!sampleStart)sampleStart=now;
        else frames++;
        if(now-sampleStart>=750){
          const rate=frames*1000/(now-sampleStart);
          if(!fps.hidden)fps.textContent=Math.round(rate)+' FPS';
          if(adaptive){
            slowWindows=rate<goal*.8?slowWindows+1:0;
            fastWindows=rate>goal*.96?fastWindows+1:0;
            if(slowWindows>=2 && Storm.quality>0){
              Storm.quality--;slowWindows=0;
            }else if(slowWindows>=2 && scaleIndex>0){
              SCR.pixelRatioLimit=mobileScales[--scaleIndex];
              slowWindows=0;
            }else if(fastWindows>=4 && scaleIndex<mobileScales.length-1){
              SCR.pixelRatioLimit=mobileScales[++scaleIndex];
              fastWindows=0;
            }else if(fastWindows>=4 && Storm.quality<Storm.profile){
              Storm.quality++;
              fastWindows=0;
            }
          }
          frames=0;sampleStart=now;
        }
      }
      if(!notified && CL.cls.signon===4){notified=true; notify('playing');}
    }
    last=now;requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
};
