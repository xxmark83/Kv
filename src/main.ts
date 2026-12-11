import './style.css';
import {atmosphere} from './sound';
const profiles=['Mobile Performance','Mobile Ultra','M4 Pro Ultra','Desktop Extreme','Cinematic Reference'];
let sound:ReturnType<typeof atmosphere>|undefined;

import {chamber} from './chamber';
import {inspectShareware,readPak,type Entry} from './archive';
import {unpack} from './distribution';
const el=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const dialog=el<HTMLDialogElement>('panel'),body=el('body'),frame=el<HTMLIFrameElement>('runtime'),file=el<HTMLInputElement>('file');
type Runtime=Window & {startEpisode:(buf:ArrayBuffer,entries:Map<string,Entry>,s:typeof settings,resume:boolean)=>Promise<void>,episodeAction:(s:string)=>void};
const runtime=()=>frame.contentWindow as Runtime;
const settings={profile:matchMedia("(pointer: coarse)").matches?0:2,reduced:matchMedia("(prefers-reduced-motion: reduce)").matches,skill:1,fov:90,volume:.65,sensitivity:3,scale:1,motion:true,nativeWorld:true,environmentDetail:true,sculptedWorld:true,showFps:true};
try{Object.assign(settings,JSON.parse(localStorage.getItem('reborn.settings')||'{}'));}catch{}
if(!Number.isInteger(settings.profile)||!profiles[settings.profile])settings.profile=2;
const mix=()=>sound?.volume(document.hidden||loading||gaming&&dialog.open?0:settings.volume);
function wake(){
  if(!window.AudioContext)return;
  if(!sound){sound=atmosphere();sound.mix(.39,.73,.45,0);}
  void sound.resume();mix();
}
window.addEventListener('pointerdown',wake);
window.addEventListener('keydown',wake);
document.addEventListener('visibilitychange',mix);
const persist=()=>localStorage.setItem('reborn.settings',JSON.stringify(settings));
let render:Awaited<ReturnType<typeof chamber>>|undefined,inspect=false,buffer:ArrayBuffer|undefined,resume=false,gaming=false;
function modal(html:string){body.innerHTML=html;if(!dialog.open)dialog.showModal();mix();}
let loading:AbortController|undefined;
function close(){loading?.abort();dialog.close();mix();if(!gaming)render?.setActive(true);}
function error(message:string){modal('<h2>Unable to start</h2><p id="reason"></p><button class="primary" id="retry">Try again</button><button class="secondary" id="pick">Choose local file</button>');el('reason').textContent=message;el('retry').onclick=()=>start(resume);el('pick').onclick=()=>file.click();}
function leave(){gaming=false;sound?.mix(.39,.73,.45,0);frame.onload=null;frame.src='about:blank';el('game').hidden=true;render?.setActive(true);close();refresh();}
function refresh(){el('continue').hidden=!localStorage.getItem('Quake.id1/reborn.sav');}
function pauseMenu(){modal('<h2>Paused</h2><button class="primary" id="back">Resume →</button><button class="secondary" id="save">Save game</button><button class="secondary" id="load">Load saved game</button><button class="secondary" id="restart">Restart level</button><button class="secondary" id="leave">Main menu</button><p id="msg" role="status"></p>');
  el('back').onclick=()=>{close();runtime().episodeAction('resume');};el('save').onclick=()=>runtime().episodeAction('save');
  el('load').hidden=!localStorage.getItem('Quake.id1/reborn.sav');for(const action of ['load','restart'])el(action).onclick=()=>{close();runtime().episodeAction(action);};el('leave').onclick=leave;
}
function toggleInspect(){inspect=!inspect;document.body.classList.toggle('inspection',inspect);render?.inspect(inspect);el('inspect').textContent=inspect?'Return to campaign  ↙':'Inspect chamber  ↗';el('caption').textContent=inspect?'Drag to orbit · Cinematic Storm':'Slipgate chamber';}
el('inspect').onclick=toggleInspect;el('nav-game').onclick=()=>{if(inspect)toggleInspect();el('new').focus();};
el('close').onclick=()=>{if(gaming){if(el('back'))el('back').click();else leave();}else close();};
dialog.addEventListener('cancel',e=>{e.preventDefault();el('close').click();});
el('credits').onclick=()=>modal('<h2>Credits</h2><p>Quake and The Slipgate Complex by id Software. Single-player reference runtime by the WebQuake contributors, licensed under GPL.</p><p>The industrial chamber, materials and energy field were created for the independent Cinematic Storm renderer. The episode runs from the original shareware data with WebGPU world surfaces where supported. The reference renderer draws entities, liquids and HUD.</p><p><a href="/shareware/slicnse.txt" target="_blank" rel="noopener">Quake Shareware license</a></p>');
el('options').onclick=()=>{
  modal('<h2>Settings</h2><label>Graphics<select id="profile"></select></label><label>Reduce lightning<input type="checkbox" id="reduced"></label><label>Difficulty<select id="skill"><option>Easy</option><option>Normal</option><option>Hard</option><option>Nightmare</option></select></label><label>Enhanced level materials and effects<input type="checkbox" id="environmentDetail"></label><label>Sculpted architecture and damage<input type="checkbox" id="sculptedWorld"></label><label>WebGPU world surfaces<input type="checkbox" id="nativeWorld"></label><label>Chamber resolution<select id="scale"><option value=".65">Performance · 65%</option><option value="1">Native</option><option value="1.25">Showcase · 125%</option></select></label><label>Show in-game FPS<input type="checkbox" id="showFps"></label><label>Camera drift<input type="checkbox" id="motion"></label><label>Game sound<input id="volume" type="range" min="0" max="1" step=".05"></label><label>Field of view<input id="fov" type="range" min="70" max="115"></label><label>Mouse sensitivity<input id="sensitivity" type="range" min="1" max="10"></label><p>WASD to move, mouse to aim, left click to fire, Space to jump, number keys to switch weapons. Esc pauses the episode.</p><p id="stats"></p>');
  const quality=el<HTMLSelectElement>('profile'),reduced=el<HTMLInputElement>('reduced');
  profiles.forEach(name=>quality.add(new Option(name)));
  quality.selectedIndex=settings.profile;reduced.checked=settings.reduced;
  quality.onchange=reduced.onchange=()=>{
    settings.profile=quality.selectedIndex;settings.reduced=reduced.checked;
    render?.configure(settings.profile,settings.reduced);persist();
  };
  el<HTMLSelectElement>('skill').selectedIndex=settings.skill;el<HTMLSelectElement>('scale').value=String(settings.scale);el<HTMLInputElement>('motion').checked=settings.motion;
  for(const key of ['volume','sensitivity','fov'] as const){const input=el<HTMLInputElement>(key);input.value=String(settings[key]);input.oninput=()=>{settings[key]=Number(input.value);mix();persist();};}
  el<HTMLInputElement>('environmentDetail').checked=settings.environmentDetail;
  el('environmentDetail').onchange=()=>{
    settings.environmentDetail=el<HTMLInputElement>('environmentDetail').checked;
    el<HTMLInputElement>('sculptedWorld').disabled=!settings.environmentDetail;
    persist();
  };
  el<HTMLInputElement>('sculptedWorld').checked=settings.sculptedWorld;
  el<HTMLInputElement>('sculptedWorld').disabled=!settings.environmentDetail;
  el('sculptedWorld').onchange=()=>{settings.sculptedWorld=el<HTMLInputElement>('sculptedWorld').checked;persist();};
  el<HTMLInputElement>('showFps').checked=settings.showFps;
  el('showFps').onchange=()=>{settings.showFps=el<HTMLInputElement>('showFps').checked;persist();};
  el<HTMLInputElement>('nativeWorld').checked=settings.nativeWorld;el('nativeWorld').onchange=()=>{settings.nativeWorld=el<HTMLInputElement>('nativeWorld').checked;persist();};
  el('skill').onchange=()=>{settings.skill=el<HTMLSelectElement>('skill').selectedIndex;persist();};
  el('scale').onchange=()=>{settings.scale=Number(el<HTMLSelectElement>('scale').value);render?.setScale(settings.scale);persist();};
  el('motion').onchange=()=>{settings.motion=el<HTMLInputElement>('motion').checked;render?.setMotion(settings.motion);persist();};
  const stat=render?.stats();if(stat?.p95)el('stats').textContent='Chamber frame interval p95 '+stat.p95.toFixed(1)+' ms · '+stat.calls+' draws · GPU time N/A';
};
async function launch(data:ArrayBuffer,signal:AbortSignal){
  loadingStage(3,'Verifying game data…');
  await inspectShareware(data);signal.throwIfAborted();buffer=data;const entries=readPak(data);gaming=true;
  render?.setActive(false);el('game').hidden=false;
  frame.onload=async()=>{try{await runtime().startEpisode(data,entries,settings,resume);}catch(err){gaming=false;el('game').hidden=true;render?.setActive(true);error(String(err));}};
  loadingStage(4,'Starting the engine…');
  frame.src='/runtime/index.htm?-nocdaudio';
}
function loadingStage(value:number,message:string){
  const progress=document.querySelector<HTMLProgressElement>('#load-progress');
  if(progress)progress.value=value;
  const label=document.getElementById('load-stage');
  if(label)label.textContent=message;
}
async function start(load:boolean,localFile?:File){
  loading?.abort();
  const controller=new AbortController();
  loading=controller;
  render?.setActive(false);
  resume=load;
  modal('<h2>Loading E1M1</h2><progress id="load-progress" max="7" value="1" aria-label="Loading stage"></progress><p id="load-stage" role="status">Downloading game archive…</p>');
  try{
    let data=buffer;
    if(localFile){
      loadingStage(2,'Reading game archive…');
      data=await unpack(localFile);
    }else if(!data){
      const response=await fetch('/shareware/quake106.zip',{signal:controller.signal});
      if(!response.ok)throw Error('Could not load Quake Shareware (HTTP '+response.status+').');
      const archive=new File([await response.blob()],'quake106.zip');
      controller.signal.throwIfAborted();
      loadingStage(2,'Reading game archive…');
      data=await unpack(archive);
    }
    controller.signal.throwIfAborted();
    await launch(data,controller.signal);
  }catch(err){
    if(!controller.signal.aborted)error(String(err));
  }finally{
    if(loading===controller){
      loading=undefined;
      if(!gaming)render?.setActive(true);
    }
  }
}
file.onchange=()=>{
  const selected=file.files?.[0];
  file.value='';
  if(selected)void start(resume,selected);
};
el('new').onclick=()=>start(false);el('continue').onclick=()=>start(true);el('pause').onclick=()=>runtime().episodeAction('pause');
window.addEventListener('message',e=>{
  if(e.origin!==location.origin||e.source!==frame.contentWindow||!gaming)return;
  switch(e.data.type){case 'weather':sound?.mix(e.data.wet,e.data.gate,e.data.side,e.data.phase);break;case 'loading':loadingStage(e.data.message==='Building the level…'?6:5,e.data.message);break;case 'graphics':el('pause').title=e.data.name;break;case 'playing':close();frame.focus();break;case 'paused':pauseMenu();break;case 'saved':if(el('msg')){el('msg').textContent=e.data.ok?'Game saved.':'Save unavailable.';el('load').hidden=!localStorage.getItem('Quake.id1/reborn.sav');}break;
    case 'fault':gaming=false;el('game').hidden=true;render?.setActive(true);error(e.data.message);break;}
});
let chamberGeneration=0;
async function setupChamber(compatibility=false){
  const generation=++chamberGeneration;
  try{
    const r=await chamber(el<HTMLCanvasElement>('chamber'),compatibility);
    if(generation!==chamberGeneration)return;
    render=r;r.configure(settings.profile,settings.reduced);r.setMotion(settings.motion);r.setScale(settings.scale);r.setActive(!gaming && !loading);r.inspect(inspect);
    el('backend').textContent=r.backend;
  }catch(err){
    el('backend').textContent='Renderer unavailable';el('live').textContent=String(err);
  }
}
window.addEventListener('chamber-device-lost',()=>{
  render?.setActive(false);el('chamber').replaceWith(el('chamber').cloneNode(false));
  el('backend').textContent='Restoring graphics';setupChamber(true);
});
refresh();setupChamber();
