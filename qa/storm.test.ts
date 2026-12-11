import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

function fixture() {
  const script=readFileSync(new URL('../public/runtime/storm.js',import.meta.url),'utf8');
  const storm=runInNewContext(script+'\nStorm;',{
    Mod:{PointInLeaf:()=>({contents:0}),contents:{empty:0}},
    gl:{createBuffer(){return {};},bindBuffer(){},bufferData(){}},
    CL:{state:{time:1}},LevelArt:{enabled:true}
  });
  const tile=(x:number,z:number,sky=false)=>({
    plane:{normal:[0,0,1]},texture:0,sky,
    verts:[[x,0,z],[x+16,0,z],[x+16,16,z],[x,0,z],[x+16,16,z],[x,16,z]]
  });
  const faces=[tile(0,104,true),tile(0,0),tile(16,104,true),tile(16,0),tile(16,48),tile(32,0)];
  storm.build({faces,textures:[{name:'test'}]},faces.length);
  return storm;
}
test('rain lands on the upper deck and never under it or in a sealed area',()=>{
  const storm=fixture();
  assert.equal(storm.columns,8);
  assert.equal(storm.exposure([4,4,0]),1);
  assert.equal(storm.exposure([20,4,0]),0);
  assert.equal(storm.exposure([20,4,48]),1);
  assert.equal(storm.exposure([36,4,0]),0);
  assert.equal(storm.exposure([-9999,4,0]),0);
});
test('effect queue is bounded and retains independent copies of positions',()=>{
  const storm=fixture(),origin=[1,2,3];
  for(let i=0;i<80;i++){origin[0]=i;storm.burst(origin,false);}
  assert.equal(storm.events.length,20);
  assert.equal(storm.events[0].pos[0],60);
  assert.equal(storm.events.at(-1).pos[0],79);
});
