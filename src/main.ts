import './style.css';
import {chamber} from './chamber';
import {inspectShareware,readPak,type Entry} from './archive';
import {unpack} from './distribution';
const el=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const dialog=el<HTMLDialogElement>('panel'),body=el('body'),frame=el<HTMLIFrameElement>('runtime'),file=el<HTMLInputElement>('file');
type Runtime=Window & {startEpisode:(buf:ArrayBuffer,entries:Map<string,Entry>,s:typeof settings,resume:boolean)=>Promise<void>,episodeAction:(s:string)=>void};
const runtime=()=>frame.contentWindow as Runtime;
const settings={skill:1,fov:90,volume:.65,sensitivity:3,scale:1,motion:true,nativeWorld:true};
try{Object.assign(settings,JSON.parse(localStorage.getItem('reborn.settings')||'{}'));}catch{}
const persist=()=>localStorage.setItem('reborn.settings',JSON.stringify(settings));
let render:Awaited<ReturnType<typeof chamber>>|undefined,inspect=false,buffer:ArrayBuffer|undefined,resume=false,gaming=false;
function modal(html:string){body.innerHTML=html;if(!dialog.open)dialog.showModal();}
function close(){dialog.close();}
function error(message:string){modal('<h2>Unable to start</h2><p id="reason"></p><button class="secondary" id="pick">Choose local file</button>');el('reason').textContent=message;el('pick').onclick=()=>file.click();}
function leave(){gaming=false;frame.onload=null;frame.src='about:blank';el('game').hidden=true;render?.setActive(true);close();refresh();}
function refresh(){el('continue').hidden=!localStorage.getItem('Quake.id1/reborn.sav');}
function pauseMenu(){modal('<h2>Paused</h2><button class="primary" id="back">Resume →</button><button class="secondary" id="save">Save game</button><button class="secondary" id="load">Load saved game</button><button class="secondary" id="restart">Restart level</button><button class="secondary" id="leave">Main menu</button><p id="msg" role="status"></p>');
  el('back').onclick=()=>{close();runtime().episodeAction('resume');};el('save').onclick=()=>runtime().episodeAction('save');
  el('load').hidden=!localStorage.getItem('Quake.id1/reborn.sav');for(const action of ['load','restart'])el(action).onclick=()=>{close();runtime().episodeAction(action);};el('leave').onclick=leave;
}
function toggleInspect(){inspect=!inspect;document.body.classList.toggle('inspection',inspect);render?.inspect(inspect);el('inspect').textContent=inspect?'Return to campaign  ↙':'Inspect chamber  ↗';el('caption').textContent=inspect?'Drag to orbit · Independent renderer study':'Slipgate chamber';}
el('inspect').onclick=toggleInspect;el('nav-game').onclick=()=>{if(inspect)toggleInspect();el('new').focus();};
el('close').onclick=()=>{if(gaming){if(el('back'))el('back').click();else leave();}else close();};
dialog.addEventListener('cancel',e=>{if(gaming){e.preventDefault();el('close').click();}});
el('credits').onclick=()=>modal('<h2>Credits</h2><p>Quake and The Slipgate Complex by id Software. Single-player reference runtime by the WebQuake contributors, licensed under GPL.</p><p>The industrial chamber, materials and energy field were created for this independent renderer study. The episode runs from the original shareware data with WebGPU world surfaces where supported. The reference renderer draws entities, liquids and HUD.</p>');
el('options').onclick=()=>{
  modal('<h2>Settings</h2><label>Difficulty<select id="skill"><option>Easy</option><option>Normal</option><option>Hard</option><option>Nightmare</option></select></label><label>WebGPU world surfaces<input type="checkbox" id="nativeWorld"></label><label>Chamber resolution<select id="scale"><option value=".65">Performance · 65%</option><option value="1">Native</option><option value="1.25">Showcase · 125%</option></select></label><label>Camera drift<input type="checkbox" id="motion"></label><label>Game sound<input id="volume" type="range" min="0" max="1" step=".05"></label><label>Field of view<input id="fov" type="range" min="70" max="115"></label><label>Mouse sensitivity<input id="sensitivity" type="range" min="1" max="10"></label><p>WASD to move, mouse to aim, left click to fire, Space to jump, number keys to switch weapons. Esc pauses the episode.</p><p id="stats"></p>');
  el<HTMLSelectElement>('skill').selectedIndex=settings.skill;el<HTMLSelectElement>('scale').value=String(settings.scale);el<HTMLInputElement>('motion').checked=settings.motion;
  for(const key of ['volume','sensitivity','fov'] as const){const input=el<HTMLInputElement>(key);input.value=String(settings[key]);input.oninput=()=>{settings[key]=Number(input.value);persist();};}
  el<HTMLInputElement>('nativeWorld').checked=settings.nativeWorld;el('nativeWorld').onchange=()=>{settings.nativeWorld=el<HTMLInputElement>('nativeWorld').checked;persist();};
  el('skill').onchange=()=>{settings.skill=el<HTMLSelectElement>('skill').selectedIndex;persist();};
  el('scale').onchange=()=>{settings.scale=Number(el<HTMLSelectElement>('scale').value);render?.setScale(settings.scale);persist();};
  el('motion').onchange=()=>{settings.motion=el<HTMLInputElement>('motion').checked;render?.setMotion(settings.motion);persist();};
  const stat=render?.stats();if(stat?.p95)el('stats').textContent='Chamber frame interval p95 '+stat.p95.toFixed(1)+' ms · '+stat.calls+' draws · GPU time N/A';
};
async function launch(data:ArrayBuffer){
  await inspectShareware(data);buffer=data;const entries=readPak(data);gaming=true;
  render?.setActive(false);el('game').hidden=false;
  frame.onload=async()=>{try{await runtime().startEpisode(data,entries,settings,resume);}catch(err){gaming=false;el('game').hidden=true;render?.setActive(true);error(String(err));}};
  frame.src='/runtime/index.htm?-nocdaudio';
}
async function start(load:boolean){
  resume=load;
  modal('<h2>Loading E1M1</h2><p>Verifying the shareware archive and map…</p>');
  try{
    if(buffer){await launch(buffer);return;}
    modal('<h2>Load shareware data</h2><p>Select the original <b>quake106.zip</b> or <b>pak0.pak</b> from version 1.06. The episode reads the file locally in this browser.</p><button class="primary" id="pick">Choose local file →</button><p><a href="https://www.gamers.org/pub/idgames/idstuff/quake/quake106.zip">Download the original distribution</a></p>');el('pick').onclick=()=>file.click();
  }catch(err){error(String(err));}
}
file.onchange=async()=>{if(!file.files?.[0])return;try{modal('<h2>Loading E1M1</h2><p>Reading local data…</p>');await launch(await unpack(file.files[0]));}catch(err){error(String(err));}finally{file.value='';}};
el('new').onclick=()=>start(false);el('continue').onclick=()=>start(true);el('pause').onclick=()=>runtime().episodeAction('pause');
window.addEventListener('message',e=>{
  if(e.origin!==location.origin||e.source!==frame.contentWindow||!gaming)return;
  switch(e.data.type){case 'graphics':el('pause').title=e.data.name;break;case 'playing':close();frame.focus();break;case 'paused':pauseMenu();break;case 'saved':if(el('msg')){el('msg').textContent=e.data.ok?'Game saved.':'Save unavailable.';el('load').hidden=!localStorage.getItem('Quake.id1/reborn.sav');}break;
    case 'fault':gaming=false;el('game').hidden=true;render?.setActive(true);error(e.data.message);break;}
});
let chamberGeneration=0;
async function setupChamber(compatibility=false){
  const generation=++chamberGeneration;
  try{
    const r=await chamber(el<HTMLCanvasElement>('chamber'),compatibility);
    if(generation!==chamberGeneration)return;
    render=r;r.setMotion(settings.motion);r.setScale(settings.scale);r.setActive(!gaming);r.inspect(inspect);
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
