import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readPak,inspectBsp,inspectShareware} from '../src/archive.ts';
function pack(name='maps/e1m1.bsp') {
  const b=new ArrayBuffer(76),v=new DataView(b);v.setUint32(0,0x5041434b);
  v.setUint32(4,12,true);v.setUint32(8,64,true);new Uint8Array(b,12,name.length).set(new TextEncoder().encode(name));
  return b;
}
test('reads a bounded 64-byte PACK record',()=>assert.equal(readPak(pack()).size,1));
test('rejects truncated headers, bad signatures and directory lengths',()=>{
  for(const size of [0,4,11,45])assert.throws(()=>readPak(pack().slice(0,size)));
  const b=pack(),v=new DataView(b);v.setUint32(8,63,true);assert.throws(()=>readPak(b));v.setUint32(0,0);assert.throws(()=>readPak(b));
});
test('rejects invalid entry ranges and relative traversal',()=>{
  assert.throws(()=>readPak(pack('../test')));const b=pack();new DataView(b).setUint32(68,0xfffffffc,true);assert.throws(()=>readPak(b));
});
test('rejects corrupt BSP directories before reading model bounds',()=>{
  const b=new ArrayBuffer(124),v=new DataView(b);assert.throws(()=>inspectBsp(b));v.setInt32(0,29,true);
  v.setInt32(8,256,true);assert.throws(()=>inspectBsp(b));v.setInt32(8,0,true);assert.throws(()=>inspectBsp(b));
});
test('matches the complete baseline manifest of a supplied 1.06 PAK',{skip:!process.env.QUAKE_TEST_PAK},async()=>{
  const b=Uint8Array.from(readFileSync(process.env.QUAKE_TEST_PAK!)).buffer;
  const actual=JSON.parse(JSON.stringify(await inspectShareware(b)));
  assert.deepEqual(actual,JSON.parse(readFileSync(new URL('./baseline.json',import.meta.url),'utf8')));
});
