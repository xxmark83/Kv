// Bundle matching QA captures for private review without uploading level data.
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
const [dir,file]=process.argv.slice(2);
if(!dir || !file)throw Error('Usage: node qa/iron-gallery.mjs capture-directory output.html');
const cameras=[
  ['spawn','Vstup'],['fractures','Schodisko'],['bridge','Most'],['courtyard','Nádvorie'],
  ['water','Voda'],['stairs','Nádrž'],['stair-detail','Hrany schodov'],['service','Galéria'],
  ['teleporter','Teleport'],['gate','Brána'],['exit','Východ']
];
const images=cameras.map(([key])=>['before','after'].map(state=>
  'data:image/jpeg;base64,'+readFileSync(join(dir,key+'-'+state+'.jpg')).toString('base64')));
writeFileSync(file,`<!doctype html><html lang="sk"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Ironstorm · E1M1</title>
<style>
*{box-sizing:border-box}body{max-width:1010px;margin:auto;padding:2vw 20px;background:#0d1015;color:#f4efe6;font:15px/1.5 system-ui,sans-serif}
header,nav,footer{display:flex;align-items:center;gap:7px;flex-wrap:wrap}header,footer{justify-content:space-between}
h1{font-size:clamp(28px,6vw,48px);margin:0;text-transform:uppercase;letter-spacing:-.05em}
small{font:12px monospace;letter-spacing:.13em;color:#e5a464}
button{color:#c3ceda;font:inherit;font-size:13px;border:1px solid #384451;background:#161c25;padding:6px 11px;cursor:pointer;border-radius:4px}
button[aria-pressed=true]{background:#f7b578;color:#1b1005;border-color:#ffc88d}nav{margin:16px 0}
figure{margin:0;position:relative;overflow:hidden;--split:38%}img{display:block;width:100%;aspect-ratio:8/5}
#original{position:absolute;inset:0;clip-path:inset(0 calc(100% - var(--split)) 0 0)}
i{position:absolute;top:0;bottom:0;left:var(--split);background:white;width:2px;box-shadow:0 0 6px #000}
i:after{content:'↔';font:20px/36px system-ui;position:absolute;top:48%;left:-17px;border-radius:50%;text-align:center;width:36px;background:white;color:#101419}
input{position:absolute;inset:0;width:100%;height:100%;margin:0;cursor:ew-resize;opacity:0}
figure:focus-within{outline:2px solid #ffc88d}footer{margin-top:12px}p{color:#a7b3bf;font-size:14px}
</style>
<header><h1>Ironstorm</h1><small>E1M1 &nbsp; / &nbsp; WEBGPU + WEBGL</small></header>
<nav aria-label="Kamera">${cameras.map(([,label])=>'<button>'+label+'</button>').join('')}</nav>
<figure><img id="upgrade" alt="Ironstorm"><img id="original" alt="Bez efektov prostredia"><i></i><input aria-label="Podiel záberu bez efektov" type="range" min="0" max="100" value="38"></figure>
<footer><button id="before">Bez efektov</button><button id="both">Porovnať</button><button id="after">Ironstorm</button></footer>
<p>Potiahni deliacu čiaru alebo vyber pohľad hore. Zábery z rovnakého buildu v Chromium pri rozlíšení 960 × 600 ukazujú rozdiel pri vypnutej a zapnutej vrstve prostredia. Kamery mimo štartu majú skrytý model hráča. Profil Cinematic Reference.</p>
<script>
const frames=${JSON.stringify(images)};
const buttons=document.querySelectorAll('nav button'),slider=document.querySelector('input');
function show(n){
 document.querySelector('#original').src=frames[n][0];
 document.querySelector('#upgrade').src=frames[n][1];
 buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===n)));
}
function move(v){slider.value=v;document.querySelector('figure').style.setProperty('--split',v+'%')}
buttons.forEach((b,i)=>b.onclick=()=>show(i));
slider.oninput=()=>move(slider.value);
for(const [id,value] of [['before',100],['both',50],['after',0]])document.getElementById(id).onclick=()=>move(value);
show(0);
</script></html>`);
