import {Archive} from 'libarchive.js';
Archive.init({workerUrl:'/decoder/worker-bundle.js'});
async function member(file:File,name:string){
  const archive=await Archive.open(file);
  try{
    const rows=await archive.getFilesArray();
    const entry=rows.find(e=>(e.path+e.file.name).toLowerCase().replaceAll('\\','/')===name);
    if(!entry)throw Error('Missing archive member '+name);
    return await entry.file.extract() as File;
  }finally{await archive.close();}
}
export async function unpack(file:File){
  if(file.size===18689235)return file.arrayBuffer();
  if(file.size!==9094045)throw Error('Expected quake106.zip or the original 1.06 pak0.pak.');
  const bytes=await file.arrayBuffer();
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
  if(hash!=='ec6c9d34b1ae0252ac0066045b6611a7919c2a0d78a3a66d9387a8f597553239')throw Error('Shareware archive hash mismatch.');
  const resource=await member(file,'resource.1');
  // Known LHA header position in the verified v1.06 self-extracting resource.
  const pak=await member(new File([resource.slice(1945)],'resource.lha'),'id1/pak0.pak');
  return pak.arrayBuffer();
}
