import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('../public/runtime/ironstorm.js',import.meta.url),'utf8');
type V=number[];
const add=(a:V,b:V,k=1)=>a.map((v,i)=>v+k*b[i]);
const diff=(a:V,b:V)=>add(a,b,-1);
const cross=([x,y,z]:V,[u,v,w]:V)=>[y*w-z*v,z*u-x*w,x*v-y*u];
const unit=(v:V)=>v.map(x=>x/Math.hypot(...v));

test('Ironstorm fittings have finite normals, bounded mesh cost and a clear walking route',()=>{
  const make=runInNewContext(source+'\nironwork;', {Mod:{PointInLeaf:()=>({})}});
  const model=Object.freeze({}),emitters:unknown[]=[],counts:Record<string,number>={};
  let pieces=0;
  let section='';
  function check(p:V){
    assert.ok(p.length===3&&p.every(Number.isFinite));
    const [x,y,z]=p;
    if(section==='intake')assert.ok(Math.abs(x-480)>57||z>140);
    if(section==='bridge')assert.ok(y>=1040&&y<=1370 && (z>=0||Math.abs(x-128)>=64));
    if(section==='gate')assert.ok(Math.abs(x-1312)>=33||Math.abs(z+184)>=70);
  }
  const fittings=make({model,counts,emitters,unit,add,diff,cross,
    cell:(p:V,id:number)=>{assert.ok(id>=0&&id<5059);return id;},
    vertex:(_:number,p:V,n:V)=>{check(p);assert.ok(Math.abs(Math.hypot(...n)-1)<1e-5);pieces++;},
    tube:(_:number,a:V,b:V,r:number)=>{check(a);check(b);assert.ok(r>0&&Math.hypot(...diff(a,b))>0);pieces+=48;}
  });
  for(section of ['intake','bridge','gate'])fittings[section]();
  assert.ok(pieces>0&&pieces<75000,pieces+' vertices');
  assert.equal(counts.crests,2);
  assert.equal(counts.grilles,2);
  assert.equal(emitters.length,8);
});
