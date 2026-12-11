"""Make an offline, private A/B viewer from real qa/environment.py and qa/menu.py captures."""
import argparse
import base64
import json
from pathlib import Path

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("world", type=Path)
parser.add_argument("menu", type=Path)
parser.add_argument("output", type=Path)
args = parser.parse_args()
labels = {
    'spawn': 'Vstup', 'gate': 'Výstupní brána', 'bridge': 'Most',
    'service': 'Servisní ochoz', 'courtyard': 'Nádvoří', 'stairs': 'Schody',
    'stair-detail': 'Detail schodů', 'fractures': 'Trhliny', 'water': 'Nádrž',
    'teleporter': 'Teleport', 'exit': 'Šachta',
}

def url(path):
    data = path.read_bytes()
    assert data.startswith(b'\xff\xd8') and data.endswith(b'\xff\xd9'), path
    return 'data:image/jpeg;base64,' + base64.b64encode(data).decode('ascii')

pictures = [[label, url(args.world / f"{stem}-before.jpg"), url(args.world / f"{stem}-after.jpg")]
            for stem, label in labels.items()]
pictures.extend([["Menu", None, url(args.menu / "menu.jpg")],
                 ["Menu na výšku", None, url(args.menu / "portrait.jpg")],
                 ["Test částic", None, url(args.world / "fx-fixture.jpg")]])
doc = """<!doctype html><html lang="cs"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Cinematic Storm · Snímky rendereru</title>
<style>
*{box-sizing:border-box}body{margin:0 auto;padding:3vh 4vw;background:#090e15;color:#eaf2ff;font:16px system-ui;max-width:1190px}
header,nav,.controls{display:flex;align-items:center;gap:8px;flex-wrap:wrap}header{justify-content:space-between}
h1{font-size:clamp(26px,4vw,48px);letter-spacing:-.045em;margin:8px 0}small{font:12px monospace;letter-spacing:.1em;color:#ffb273}
nav{margin:17px 0}button{background:#121e2d;border:1px solid #314159;padding:9px 12px;color:#d5e6ff;cursor:pointer;font:inherit;font-size:14px}
button[aria-pressed=true]{background:#ffb273;color:#111;border-color:#ffb273}
figure{margin:0 auto;position:relative;width:fit-content;max-width:100%;overflow:hidden;--split:36%}
img{display:block;max-width:100%;height:auto;max-height:65vh}
#enhanced{position:absolute;inset:0;clip-path:inset(0 0 0 var(--split))}
i{position:absolute;top:0;bottom:0;left:var(--split);width:2px;background:#f6e3d0}
.controls{margin:12px 0;color:#ffbd8b;font:12px monospace;text-transform:uppercase}input{flex:1;accent-color:#ffa966;min-width:70px}
p{font-size:14px;color:#acbed3;line-height:1.55} [hidden]{display:none}
</style>
<header><h1>Cinematic Storm</h1><small>WEBGPU + WEBGL · E1M1</small></header>
<nav aria-label="Kamera"></nav>
<figure><img id="base" alt="Původní povrchy"><img id="enhanced" alt="Cinematic Storm"><i></i></figure>
<label class="controls">Bez úprav<input type="range" aria-label="Rozhraní pohledů" min="0" max="100" value="36">Cinematic Storm</label>
<p></p>
<script>
const data=__DATA__, figure=document.querySelector('figure'), bar=document.querySelector('input');
function slide(){figure.style.setProperty('--split',bar.value+'%')}
bar.oninput=slide;
const tabs=data.map(([label,original,current],i)=>{
  const button=document.createElement('button');
  button.textContent=label;
  button.onclick=()=>{
    tabs.forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
    document.querySelector('#base').src=original||current;
    document.querySelector('#enhanced').src=current;
    document.querySelectorAll('label,i,#enhanced').forEach(el=>el.hidden=!original);
    document.querySelector('p').textContent=original?
      'Posuvník porovnává dvě vykreslení stejné kamery v pozastavené hře. Vlevo je vypnutá vrstva detailů prostředí. Ovládání i vykreslení modelů jsou v obou snímcích ze stejného buildu.':
      i===data.length-1?'Izolovaný test částic v E1M1. Test vložil do rendereru událost s časem 140 ms od začátku efektu.':'Snímek živé nabídky Three.js s planárním odrazem.';
  };
  document.querySelector('nav').append(button);return button;
});
tabs[0].click();
</script></html>"""
args.output.write_text(doc.replace('__DATA__', json.dumps(pictures)), encoding='utf8')
