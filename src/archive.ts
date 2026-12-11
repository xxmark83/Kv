const ascii = new TextDecoder('ascii');
export const SHAREWARE_HASH = '35a9c55e5e5a284a159ad2a62e0e8def23d829561fe2f54eb402dbc0a9a946af';
export type Entry = {name:string, filepos:number, filelen:number};
function range(offset:number, length:number, end:number) {
  if (offset < 0 || length < 0 || offset > end - length) throw Error('File section out of bounds');
}
export function readPak(data:ArrayBuffer) {
  const view = new DataView(data);
  if (data.byteLength < 12 || view.getUint32(0) !== 0x5041434b) throw Error('Invalid PACK header');
  const start = view.getUint32(4,true), length = view.getUint32(8,true);
  range(start,length,data.byteLength);
  if (start<12 || length%64 || length/64 > 8192) throw Error('Invalid PAK directory');
  const entries = new Map<string,Entry>();
  for (let i=start;i<start+length;i+=64) {
    const name=ascii.decode(new Uint8Array(data,i,56)).split('\0')[0].toLowerCase();
    const filepos=view.getUint32(i+56,true),filelen=view.getUint32(i+60,true);
    range(filepos,filelen,data.byteLength);
    if (!/^[\w.+*/-]+$/.test(name) || name.startsWith('/') || name.split('/').includes('..') || entries.has(name)) throw Error('Invalid PAK entry');
    entries.set(name,{name,filepos,filelen});
  }
  return entries;
}
const sections = ['entities','planes','textures','vertices','visibility','nodes','texinfo','faces','lightmaps','clipnodes','leaves','marksurfaces','edges','surfedges','models'];
const strides = [1,20,1,12,1,24,40,20,1,8,28,2,4,4,64];
export function inspectBsp(data:ArrayBuffer) {
  const v=new DataView(data);
  if (data.byteLength<124 || v.getInt32(0,true)!==29) throw Error('Expected Quake BSP29');
  const lumps=sections.map((name,i)=>{
    const offset=v.getInt32(4+i*8,true),length=v.getInt32(8+i*8,true);
    range(offset,length,data.byteLength);
    if ((length && offset<124) || length%strides[i]) throw Error('Invalid BSP '+name);
    return {name,offset,length,count:length/strides[i]};
  });
  const entities=ascii.decode(new Uint8Array(data,lumps[0].offset,lumps[0].length));
  const classes:Record<string,number>=Object.create(null);
  for(const [,name] of entities.matchAll(/"classname"\s+"([^"]+)"/g)) classes[name]=(classes[name]??0)+1;
  const model=lumps[14];
  if(!model.count) throw Error('Missing world model');
  const bounds=Array.from({length:6},(_,i)=>v.getFloat32(model.offset+i*4,true));
  return {version:29,lumps,classes,bounds};
}
export async function inspectShareware(data:ArrayBuffer) {
  const entries=readPak(data);
  const digest=async (buf:ArrayBuffer)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buf)),v=>v.toString(16).padStart(2,'0')).join('');
  if(await digest(data)!==SHAREWARE_HASH) throw Error('Select the original shareware 1.06 pak0.pak.');
  const e=entries.get('maps/e1m1.bsp');
  if(!e) throw Error('Missing E1M1');
  const bsp=data.slice(e.filepos,e.filepos+e.filelen);
  return {archive:SHAREWARE_HASH,entries:entries.size,bsp:await digest(bsp),...inspectBsp(bsp)};
}
