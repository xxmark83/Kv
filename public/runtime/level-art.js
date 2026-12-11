// Original render-only fittings and finishes. Never insert decorative geometry into a BSP hull.
const LevelArt = {
  enabled:true, sculpted:true, tiles:new Map(), lights:new Float32Array(16), colors:new Float32Array(16), wetMin:new Float32Array(8), wetMax:new Float32Array(8),
  profile(name){
    if(/^(ground|uwall)/.test(name))return ['rock',.70];
    if(/^sfloor/.test(name))return ['deck',.53];
    if(/^(tech04|tech10|tech07|ecop|plat_side)/.test(name))return ['bulkhead',.47];
    if(/^(comp|tech01|twall|tech08)/.test(name))return ['machine',.29];
    return ['bulkhead',.09]; // Signs, keys, switches and animated trim keep their graphic.
  },
  liquidKind(name){return name.startsWith('*water')?0:name.startsWith('*slime')?1:2;},
  async prepare(){
    if(this.tiles.size)return;
    const load=async path=>{
      const response=await fetch(path==='weathering'?'/materials/weathering.jpg':'/materials/world/'+path+'.png');
      if(!response.ok)throw Error('Missing world material '+path);
      const bitmap=await createImageBitmap(await response.blob());
      const canvas=document.createElement('canvas'), levels=[];
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      // One shared CPU mip pyramid, used by both graphics backends.
      for(let size=path==='weathering'&&Storm.profile<2?512:bitmap.width;size>=1;size>>=1){
        canvas.width=canvas.height=size;
        ctx.drawImage(bitmap,0,0,size,size);
        levels.push(new Uint8Array(ctx.getImageData(0,0,size,size).data.buffer));
      }
      bitmap.close();return levels;
    };
    const sets=await Promise.all(['rock','bulkhead','machine','deck'].map(async name=>{
      const [color,surface]=await Promise.all([load(name),load(name+'-surface')]);
      return [name,{color,surface}];
    }));
    if(window.worldGPU){
      this.micro=await load('weathering');
    }
    this.tiles=new Map(sets);
  },
  initGL(){
    for(const tile of this.tiles.values()){
      tile.glMaps=[tile.color,tile.surface].map(levels=>{
        const t=gl.createTexture();GL.Bind(0,t);
        levels.forEach((rgba,i)=>{
          const size=Math.sqrt(rgba.length/4);
          gl.texImage2D(gl.TEXTURE_2D,i,gl.RGBA,size,size,0,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
        });
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);return t;
      });
    }
    GL.CreateProgram('Fittings',['uDepthOnly','uViewOrigin','uViewAngles','uPerspective'],
      [['aPosition',gl.FLOAT,3],['aNormal',gl.FLOAT,3],['aColor',gl.FLOAT,3]],[]);
    GL.CreateProgram('Air',['uViewOrigin','uViewAngles','uPerspective','uTime'],
      [['aPosition',gl.FLOAT,3],['aCoord',gl.FLOAT,2],['aTint',gl.FLOAT,4]],[]);
    GL.CreateProgram('Rain',['uViewOrigin','uViewAngles','uPerspective','uWeather'],
      [['aColumn',gl.FLOAT,4],['aSeed',gl.FLOAT,2]],[]);
    Storm.initFX();
    this.airBuffer=gl.createBuffer();
  },
  bindBrush(p,texture){
    // All samplers need complete textures even in the reference branch.
    if(!texture.finish){
      const [family,mix]=this.profile(texture.name);
      texture.finish={tile:this.tiles.get(family),params:[texture.width/112,texture.height/112,mix,texture.name==='slip1'?2:Number(family!=='rock')]};
    }
    const {tile,params}=texture.finish;
    GL.Bind(p.tDetail,tile?.glMaps[0]??R.fullbright_texture);
    GL.Bind(p.tSurface,tile?.glMaps[1]??R.fullbright_texture);
    gl.uniform4fv(p.uFinish,params);
  },
  setLighting(p){
    gl.uniform1f(p.uClock,CL.state.time%1024);
    gl.uniform1f(p.uEnhanced,Number(this.enabled));
    gl.uniform4fv(p.uLights,this.lights);gl.uniform4fv(p.uColors,this.colors);
    gl.uniform4fv(p.uWetMin,this.wetMin);gl.uniform4fv(p.uWetMax,this.wetMax);
  },
  reset(model){
    if(this.buffer)gl.deleteBuffer(this.buffer);
    this.visible=[];this.hardware=null;this.batches=[];this.emitters=[];this.waterBoundaries=[];this.basins=[];this.submergedPVS=new Map();this.buffer=null;
    this.counts={corners:0,conduits:0,fixtures:0,triangles:0};
    if(!this.enabled)return;
    const add=(a,b,k=1)=>a.map((v,i)=>v+b[i]*k);
    const diff=(a,b)=>a.map((v,i)=>v-b[i]);
    const unit=a=>{const len=Math.hypot(...a)||1;return a.map(v=>v/len);};
    const dot=Vec.DotProduct;
    const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
    const cells=new Map(),edges=new Map();
    const cell=(pos,face)=>{
      const key=pos.map(v=>Math.floor(v/192)).join(',');
      if(!cells.has(key))cells.set(key,{data:[],faces:new Set(),leaves:new Set(),min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]});
      const c=cells.get(key);c.faces.add(face);return c;
    };
    function vertex(c,p,n,col){
      c.data.push(...p,...n,...col);
      for(let i=0;i<3;i++){c.min[i]=Math.min(p[i],c.min[i]);c.max[i]=Math.max(p[i],c.max[i]);}
    }
    function strip(c,a,b,profile,col){
      for(let k=1;k<profile.length;k++){
        const [p,n]=profile[k-1],[q,m]=profile[k];
        for(const [base,offset,normal] of [[a,p,n],[b,p,n],[b,q,m],[a,p,n],[b,q,m],[a,q,m]])vertex(c,add(base,offset),normal,col);
      }
    }
    function tube(c,a,b,rad,col){
      const axis=unit(diff(b,a)),u=unit(cross(axis,Math.abs(axis[2])>.8?[1,0,0]:[0,0,1])),v=cross(axis,u);
      const profile=Array.from({length:9},(_,i)=>{
        const angle=i*Math.PI/4,n=add(u.map(x=>x*Math.cos(angle)),v,Math.sin(angle));
        return [n.map(x=>x*rad),n];
      });
      strip(c,a,b,profile,col);
    }
    const fittings=ironwork({cell,vertex,tube,unit,add,diff,cross,model,emitters:this.emitters,counts:this.counts});
    const facesByCell=new Map();
    const end=model.submodels.length?model.submodels[0].firstface:model.faces.length;
    Storm.build(model,end);
    const authored=this.sculpted && model.name==='maps/e1m1.bsp';
    if(authored){fittings.intake();fittings.bridge();fittings.gate();}
    // Eight-unit height quantization is sufficient for the liquid disturbance mask.
    const mask=Uint8Array.from(Storm.floor,z=>Math.min(255,Math.round((z+768)/8)));
    Storm.wetMask??=gl.createTexture();
    GL.Bind(0,Storm.wetMask);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.LUMINANCE,Storm.width,Storm.height,0,gl.LUMINANCE,gl.UNSIGNED_BYTE,mask);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    for(let id=0;id<end;id++){
      const f=model.faces[id];if(f.sky||!f.verts?.length)continue;
      if(f.turbulent){
        const kind=this.liquidKind(model.textures[f.texture].name);
        if(kind<2 && f.plane.normal[2]*(f.backSide?-1:1)>.9){
          const lo=[0,1,2].map(j=>Math.min(...f.verts.map(v=>v[j])));
          const hi=[0,1,2].map(j=>Math.max(...f.verts.map(v=>v[j])));
          this.basins.push({lo,hi,kind});
        }
        continue;
      }
      const tex=model.textures[f.texture],name=tex.name;
      const corners=Array.from({length:f.numedges},(_,i)=>{
        const se=model.surfedges[f.firstedge+i];return model.vertexes[model.edges[Math.abs(se)][se>=0?0:1]];
      });
      const center=[0,1,2].map(j=>corners.reduce((sum,v)=>sum+v[j],0)/corners.length);
      const n=f.backSide?f.plane.normal.map(v=>-v):f.plane.normal;
      const lightOffset=f.lightofs;
      const level=lightOffset<0?.42:Math.min(.95,.23+model.lightdata[lightOffset]/220);
      const col=[.38,.42,.42].map(v=>v*level);
      if(/^tlight|^sliplite/.test(name)){
        // Find an emitted texel inside a real face, even when BSP splits a lamp into fragments.
        const pixels=tex.gpuMips?.[0];let sum=[0,0,0],weight=0;
        if(pixels)for(let t=0;t<f.verts.length;t+=3){
          const a=f.verts[t],b=f.verts[t+1],d=f.verts[t+2];
          const area=Math.hypot(...cross(diff(b.slice(0,3),a),diff(d.slice(0,3),a)));
          for(let u=0;u<8;u++)for(let v=0;v<8-u;v++){
            const s=(u+.33)/8,r=(v+.33)/8;
            const interp=j=>a[j]+(b[j]-a[j])*s+(d[j]-a[j])*r;
            const wrap=(value,size)=>((Math.floor(value*size)%size)+size)%size;
            const ix=pixels[wrap(interp(4),tex.height)*tex.width+wrap(interp(3),tex.width)];
            const rgb=VID.d_8to24table[ix];
            if(Math.max(rgb&255,(rgb>>8)&255,(rgb>>16)&255)<183)continue;
            for(let j=0;j<3;j++)sum[j]+=interp(j)*area;
            weight+=area;
          }
        }
        if(weight>0){
          const pos=add(sum.map(v=>v/weight),n,2.4);
          if(!this.emitters.some(e=>Math.hypot(...diff(e.pos,pos))<14)){
            const slip=name==='sliplite',cool=/08|11/.test(name);
            const rgb=slip?[.12,.4,1.35]:cool?[.53,.77,1.14]:[1.32,.68,.30];
            this.emitters.push({pos,n,rgb,range:slip?92:143,leaf:Mod.PointInLeaf(pos,model),steam:false});
          }
        }
      }
      if(!/^(tech|sfloor|twall|comp|ecop)/.test(name))continue;
      let longest=0,longDir=null;
      for(let j=0;j<corners.length;j++){
        const a=corners[j],b=corners[(j+1)%corners.length],axis=diff(b,a),len=Math.hypot(...axis);
        if(len>longest){longest=len;longDir=unit(axis);}
        if(len<32)continue;
        const key=Math.abs(model.surfedges[f.firstedge+j]);
        if(model.chippedEdges?.has(key))continue;
        const old=edges.get(key);
        if(!old){edges.set(key,{id,n,center});continue;}
        if(Math.abs(dot(old.n,n))>.27)continue;
        const mid=add(a,axis,.5),concave=dot(diff(center,mid),old.n)>0;
        const c=cell(mid,id);c.faces.add(old.id);
        const rad=concave?Math.min(7,len*.06):1.9;
        const profile=[];
        for(let k=0;k<=6;k++){
          const theta=k*Math.PI/12,cos=Math.cos(theta),sin=Math.sin(theta);
          const normal=unit(add(n.map(v=>v*cos),old.n,sin));
          const offset=concave?add(n.map(v=>v*(1-cos)*rad),old.n,(1-sin)*rad):normal.map(v=>v*rad);
          profile.push([offset,normal]);
        }
        if(this.sculpted && !concave){
          // Return both lips onto the parent faces so a convex molding cannot float beside a chipped tread.
          profile.unshift([old.n.map(v=>-v*rad*1.35),n]);
          profile.push([n.map(v=>-v*rad*1.35),old.n]);
          for(const [end,normal] of [[a,unit(diff(a,b))],[b,unit(diff(b,a))]]){
            for(let k=1;k<profile.length;k++){
              vertex(c,end,normal,col);
              vertex(c,add(end,profile[k-1][0]),normal,col);
              vertex(c,add(end,profile[k][0]),normal,col);
            }
          }
        }
        strip(c,a,b,profile,col);this.counts.corners++;
      }
      // Build caged work lights flush with broad industrial faces, never across an opening.
      if(Math.abs(n[2])<.01 && longest>=54 && !/comp/.test(name)){
        const zone=Storm.zone(center);
        const horizontal=[-n[1],n[0],0],vertical=[0,0,1];
        const clearance=Math.min(...corners.map((a,i)=>{
          const axis=unit(diff(corners[(i+1)%corners.length],a));
          return Math.hypot(...cross(diff(center,a),axis));
        }));
        const inEntry=authored && center[1]<0 && center[0]>=384 && center[0]<=576;
        if(!inEntry && this.sculpted && clearance>26 && id%5===1 && id!==3872){
          // Extend the vocabulary of the intake to suitable uninterrupted wall panels.
          const fitting=fittings.wall(id,center,n);
          const hot=zone===Storm.zones[3] || zone===Storm.zones[4] || zone===Storm.zones[5];
          if((zone===Storm.zones[7] || zone===Storm.zones[6]) && id%3===0){
            fitting.plate(0,0,42,38,3, [.16,.12,.099]);
            fitting.crest();
            fitting.chain([-18,13,6],[18,13,6],28);
          }else if(zone===Storm.zones[2] || zone===Storm.zones[1]){
            for(const x of [-9,9]){
              fitting.pipe([x,-21,4],[x,21,4],4.6,[.26,.19,.143]);
              for(const z of [-18,18]){
                fitting.pipe([x,z-2,4],[x,z+2,4],6,[.38,.35,.30]);
                fitting.bolt(x,z,10,1.3);
              }
            }
          }else fitting.vent(40,23,hot);
        }else if(!inEntry && id!==3872 && clearance>18 && (id%zone.spacing===0 || center[1]<0) &&
          !this.emitters.some(e=>Math.hypot(...diff(e.pos,center))<75)){
          const c=cell(center,id),origin=(x,y,d)=>add(add(add(center,horizontal,x),vertical,y),n,d);
          const casing=[.135,.145,.16], trim=[.34,.32,.3];
          const panel=(x,y,w,h,d,col)=>{
            const a=origin(x-w,y-h,d),b=origin(x+w,y-h,d),e=origin(x+w,y+h,d),f=origin(x-w,y+h,d);
            for(const p of [a,b,e,a,e,f])vertex(c,p,n,col);
            if(d<5)return;
            for(const [a0,b0] of [[a,b],[b,e],[e,f],[f,a]]){
              const side=unit(cross(diff(b0,a0),n));
              strip(c,a0,b0,[[[0,0,0],side],[n.map(v=>-v*d),side]],casing);
            }
          };
          panel(0,0,5.6,15,5.2,casing);
          panel(0,0,4.35,13.7,5.55,trim);
          panel(0,0,3.8,13.1,5.8,[.04,.05,.06]);
          panel(0,0,2.38,10.5,6.1,zone.lamp);
          for(let k=-4;k<=4;k++)panel(0,k*2.35,2.92,.18,6.35,casing);
          for(const x of [-3.34,3.34]){
            tube(c,origin(x,-11,6),origin(x,11,6),.35,trim);
            for(const y of [-12,12])tube(c,origin(x,y,5.8),origin(x,y,6.75),.7,trim);
          }
          const pos=origin(0,0,8);
          this.emitters.push({pos,n,rgb:zone.rgb,range:zone.range,leaf:Mod.PointInLeaf(pos,model),steam:false,work:true});
          zone.count++;
        }
      }
      if(n[2]<-.96 && longest>=96 && /^tech|^comp/.test(name) && id%3===0){
        const c=cell(center,id),side=unit(cross(n,longDir));
        // Stay inside the convex face, including triangular BSP subdivisions.
        const clearance=Math.min(...corners.map((a,i)=>{
          const axis=unit(diff(corners[(i+1)%corners.length],a));return Math.hypot(...cross(diff(center,a),axis));
        }));
        if(clearance<15)continue;
        const reach=Math.min(clearance*.78,54),base=add(center,n,3.8);
        for(const off of [-3.1,3.1]){
          const line=add(base,side,off),a=add(line,longDir,-reach),b=add(line,longDir,reach);
          tube(c,a,b,1.65,col.map((v,i)=>v*[1.23,.84,.64][i]));
          for(const k of [-.84,.84]){
            const end=add(line,longDir,reach*k);tube(c,add(end,longDir,-1.3),add(end,longDir,1.3),2.35,col);
          }
        }
        this.counts.conduits++;
        if(id%5===0)this.emitters.push({pos:base,n,rgb:[.67,.76,.76],leaf:Mod.PointInLeaf(base,model),steam:true});
      }
    }
    // Pack directly into the shared GPU upload. Avoid another large JS number array.
    let length=0;
    for(const c of cells.values())length+=c.data.length;
    const data=new Float32Array(length);
    let offset=0;
    for(const c of cells.values()){
      if(!c.data.length)continue;
      c.first=offset/9;c.count=c.data.length/9;
      data.set(c.data,offset);offset+=c.data.length;
      delete c.data;
      for(const face of c.faces){if(!facesByCell.has(face))facesByCell.set(face,[]);facesByCell.get(face).push(c);}
      delete c.faces;this.batches.push(c);
    }
    for(const l of model.leafs)delete l.waterNeighbors;
    for(const l of model.leafs)for(let i=0;i<l.nummarksurfaces;i++){
      const f=model.faces[model.marksurfaces[l.firstmarksurface+i]];
      if(l.contents===Mod.contents.empty && f.turbulent && model.textures[f.texture].name.startsWith('*water') && f.verts.length){
        // Record the actual water volume on the other side of a visible surface.
        // Test a point beneath every triangle to cover split BSP faces.
        if(!l.waterNeighbors){l.waterNeighbors=new Map();this.waterBoundaries.push(l);}
        const below=l.waterNeighbors.get(f.texture)??[];
        for(let j=0;j<f.verts.length;j+=3){
          const pt=[0,1,2].map(k=>(f.verts[j][k]+f.verts[j+1][k]+f.verts[j+2][k])/3);
          pt[2]-=2;const other=Mod.PointInLeaf(pt,model);if(!below.includes(other))below.push(other);
        }
        l.waterNeighbors.set(f.texture,below);
      }
      const groups=facesByCell.get(model.marksurfaces[l.firstmarksurface+i]);if(groups)for(const c of groups)c.leaves.add(l);
    }
    for(const c of this.batches)c.leaves=[...c.leaves];
    this.counts.triangles=data.length/27;this.counts.fixtures=this.emitters.filter(e=>!e.steam).length;
    this.hardware=data;
    this.buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);gl.bufferData(gl.ARRAY_BUFFER,this.hardware,gl.STATIC_DRAW);
    if(!window.worldGPU)this.hardware=null;
  },
  markSubmerged(model){
    if(!this.enabled || R.viewleaf.contents!==Mod.contents.empty)return;
    for(const boundary of this.waterBoundaries){
      if(boundary.markvisframe!==R.visframecount)continue;
      for(const neighbors of boundary.waterNeighbors.values())for(const water of neighbors){
        if(water.contents!==Mod.contents.water)continue;
        if(!this.submergedPVS.has(water)){
          const vis=Mod.LeafPVS(water,model);
          const submerged=model.leafs.filter((leaf,i)=>i>0 && leaf.contents===Mod.contents.water &&
            (vis[(i-1)>>3]&(1<<((i-1)&7))));
          this.submergedPVS.set(water,submerged);
        }
        // Only the world drawing pass consumes these stamps. Solid hulls and server visibility stay original.
        for(const leaf of this.submergedPVS.get(water))leaf.markvisframe=R.visframecount;
      }
    }
  },
  update(){
    this.lights.fill(0);this.colors.fill(0);this.wetMin.fill(0);this.wetMax.fill(0);this.near=[];
    if(!this.enabled)return;
    const eye=R.refdef.vieworg;
    Storm.update(eye);
    this.visible=this.batches.filter(c=>c.leaves.some(l=>l.visframe===R.visframecount)&&!R.CullBox(c.min,c.max));
    for(const basin of this.basins){
      basin.distance=Math.hypot(...eye.map((v,i)=>Math.max(0,basin.lo[i]-v,v-basin.hi[i])));
    }
    this.basins.sort((a,b)=>a.distance-b.distance);
    for(let i=0;i<Math.min(2,this.basins.length);i++){
      const b=this.basins[i];
      this.wetMin.set([...b.lo,1],i*4);this.wetMax.set([...b.hi,b.kind],i*4);
    }
    for(const e of this.emitters){
      if(e.leaf.markvisframe!==R.visframecount)continue;
      e.distance=Math.hypot(eye[0]-e.pos[0],eye[1]-e.pos[1],eye[2]-e.pos[2]);
      if(e.distance<700)this.near.push(e);
    }
    this.near.sort((a,b)=>a.distance-b.distance);
    let slot=0;
    // Short muzzle flashes go through the surface shader. Reserve one slot for the
    // closest visible flash so shooting does not rebuild or upload the lightmap atlas.
    let nearestFlash,flashDistance=Infinity;
    if(!R.flashblend.value){
      for(const light of CL.dlights){
        if(!light.muzzle || light.die<CL.state.time || !light.radius)continue;
        const distance=Math.hypot(...light.origin.map((value,i)=>value-eye[i]));
        if(distance<flashDistance){nearestFlash=light;flashDistance=distance;}
      }
    }
    if(nearestFlash){
      this.lights.set([...nearestFlash.origin,nearestFlash.radius]);
      const fade=Math.min(1,(nearestFlash.die-CL.state.time)*18);
      this.colors.set([fade,fade*.57,fade*.25,1]);
      slot++;
    }
    if(Storm.gateDistance<460){
      const [x,y,z]=Storm.gate;
      this.lights.set([x,y+(eye[1]<y?-39:39),z,260],slot*4);
      this.colors.set([.11,.45,1.58+.22*Math.sin(CL.state.time*5),1],slot*4);slot++;
    }
    // Rank by projected influence. A small strip behind the player should not
    // displace a visible work light or the warm spill from a furnace.
    const candidates=this.near.filter(e=>!e.steam);
    for(const e of candidates){
      const facing=((e.pos[0]-eye[0])*R.vpn[0]+(e.pos[1]-eye[1])*R.vpn[1]+(e.pos[2]-eye[2])*R.vpn[2])/Math.max(1,e.distance);
      e.weight=e.range*(.82+.45*facing)/(e.distance+80)*(e.work||e.furnace?1.35:1);
    }
    candidates.sort((a,b)=>b.weight-a.weight);
    for(const e of candidates){
      this.lights.set([...e.pos,e.range],slot*4);const intensity=e.furnace?.97+.08*Math.sin(CL.state.time*17)+.04*Math.sin(CL.state.time*31):1;
      this.colors.set([e.rgb[0]*intensity,e.rgb[1]*intensity,e.rgb[2]*intensity,1],slot*4);
      if(++slot===4)break;
    }
  },
  drawFittings(){
    if(!this.enabled||!this.buffer)return;
    const p=GL.UseProgram('Fittings');gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
    for(const [attr,off] of [[p.aPosition,0],[p.aNormal,12],[p.aColor,24]])gl.vertexAttribPointer(attr.location,3,gl.FLOAT,false,36,off);
    gl.disable(gl.CULL_FACE);
    gl.uniform1f(p.uDepthOnly,Number(this.native));
    for(const c of this.visible)gl.drawArrays(gl.TRIANGLES,c.first,c.count);
    gl.enable(gl.CULL_FACE);
  },
  drawAir(){
    if(!this.enabled || (!this.near?.length && !(Storm.gateDistance<455)))return;
    const data=[],now=CL.state.time;
    // Depth-tested translucent billboards. Farthest first for alpha compositing.
    for(const e of this.near.slice(0,28).reverse()){
      const fade=Math.min(1,Math.max(0,(700-e.distance)/120));
      for(let k=0;k<(e.steam?3:1);k++){
        const age=(now*.32+k/3)%1;
        const size=e.steam?(4+age*12):e.work?30:16;
        const pos=e.pos.map((v,i)=>v+(e.steam?[age*4,Math.sin(age*5)*2,-age*13][i]:0));
        for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]){
          const q=pos.map((v,j)=>v+R.vright[j]*x*size+R.vup[j]*y*size*(e.steam?.52:1));
          const alpha=e.steam?-.16*Math.sin(age*Math.PI):e.work?.47:.34;
          data.push(...q,x,y,...e.rgb,alpha*fade);
        }
      }
    }
    // Spiral around the existing gate plane. The shared Air pass depth-tests the sparks.
    if(Storm.gateDistance<455){
      const [x,y,z]=Storm.gate;
      const count=16+9*Storm.quality;
      const sign=R.refdef.vieworg[1]<y?-1:1;
      const half=z<-300?35:43;
      for(let j=0;j<count;j++){
        const age=(now*.32+j*.61803)%1;
        const theta=age*5+j*2.39996;
        const radius=half*(.38+.63*age);
        const pos=[x+Math.cos(theta)*radius,y+sign*(3+Math.sin(age*3.14159)*21),z+Math.sin(theta)*radius*(z<-300?1:1.55)];
        const size=.8+1.6*age;
        for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]){
          const q=pos.map((value,k)=>value+R.vright[k]*u*size+R.vup[k]*v*size);
          data.push(...q,u,v,.57,.86,1.,Math.sin(age*Math.PI)*.91);
        }
      }
    }
    const p=GL.UseProgram('Air');gl.uniform1f(p.uTime,now%1024);
    gl.bindBuffer(gl.ARRAY_BUFFER,this.airBuffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.DYNAMIC_DRAW);
    gl.vertexAttribPointer(p.aPosition.location,3,gl.FLOAT,false,36,0);gl.vertexAttribPointer(p.aCoord.location,2,gl.FLOAT,false,36,12);
    gl.vertexAttribPointer(p.aTint.location,4,gl.FLOAT,false,36,20);
    gl.enable(gl.BLEND);gl.depthMask(false);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLES,0,data.length/9);
    gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE);gl.depthMask(true);gl.disable(gl.BLEND);
  }
};
