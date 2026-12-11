// Original render-only fittings and finishes. Never insert decorative geometry into a BSP hull.
const LevelArt = {
  enabled:true, sculpted:true, tiles:new Map(), lights:new Float32Array(16), colors:new Float32Array(16), wetMin:new Float32Array(8), wetMax:new Float32Array(8),
  profile(name){
    if(/^(ground|uwall)/.test(name))return ['rock',.70];
    if(/^sfloor/.test(name))return ['deck',.62];
    if(/^(tech04|tech10|tech07|ecop|plat_side)/.test(name))return ['bulkhead',.69];
    if(/^(comp|tech01|twall|tech08)/.test(name))return ['machine',.29];
    return ['bulkhead',.09]; // Signs, keys, switches and animated trim keep their graphic.
  },
  liquidKind(name){return name.startsWith('*water')?0:name.startsWith('*slime')?1:2;},
  async prepare(){
    if(this.tiles.size)return;
    const load=async path=>{
      const response=await fetch('/materials/world/'+path+'.png');
      if(!response.ok)throw Error('Missing world material '+path);
      const bitmap=await createImageBitmap(await response.blob());
      const canvas=document.createElement('canvas'), levels=[];
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      // One shared CPU mip pyramid, used by both graphics backends.
      for(let size=bitmap.width;size>=1;size>>=1){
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
    GL.CreateProgram('Fittings',['uViewOrigin','uViewAngles','uPerspective'],
      [['aPosition',gl.FLOAT,3],['aNormal',gl.FLOAT,3],['aColor',gl.FLOAT,3]],[]);
    GL.CreateProgram('Air',['uViewOrigin','uViewAngles','uPerspective','uTime'],
      [['aPosition',gl.FLOAT,3],['aCoord',gl.FLOAT,2],['aTint',gl.FLOAT,4]],[]);
    this.airBuffer=gl.createBuffer();
  },
  bindBrush(p,texture){
    // All samplers need complete textures even in the reference branch.
    if(!texture.finish){
      const [family,mix]=this.profile(texture.name);
      texture.finish={tile:this.tiles.get(family),params:[texture.width/112,texture.height/112,mix,Number(family!=='rock')]};
    }
    const {tile,params}=texture.finish;
    GL.Bind(p.tDetail,tile?.glMaps[0]??R.fullbright_texture);
    GL.Bind(p.tSurface,tile?.glMaps[1]??R.fullbright_texture);
    gl.uniform4fv(p.uFinish,params);
  },
  setLighting(p){
    gl.uniform1f(p.uEnhanced,Number(this.enabled));
    gl.uniform4fv(p.uLights,this.lights);gl.uniform4fv(p.uColors,this.colors);
    gl.uniform4fv(p.uWetMin,this.wetMin);gl.uniform4fv(p.uWetMax,this.wetMax);
  },
  reset(model){
    if(this.buffer)gl.deleteBuffer(this.buffer);
    this.batches=[];this.emitters=[];this.waterBoundaries=[];this.basins=[];this.submergedPVS=new Map();this.buffer=null;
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
    const facesByCell=new Map();
    const end=model.submodels.length?model.submodels[0].firstface:model.faces.length;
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
            const rgb=slip?[1,.19,.075]:cool?[.55,.82,1]:[1,.64,.29];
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
    const data=[];
    for(const c of cells.values()){
      if(!c.data.length)continue;
      c.first=data.length/9;c.count=c.data.length/9;
      for(const value of c.data)data.push(value);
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
    this.buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);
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
    for(const e of this.near){
      if(e.steam)continue;
      this.lights.set([...e.pos,e.range],slot*4);this.colors.set([...e.rgb,1],slot*4);
      if(++slot===4)break;
    }
  },
  drawFittings(){
    if(!this.enabled||!this.buffer)return;
    const p=GL.UseProgram('Fittings');gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
    for(const [attr,off] of [[p.aPosition,0],[p.aNormal,12],[p.aColor,24]])gl.vertexAttribPointer(attr.location,3,gl.FLOAT,false,36,off);
    gl.disable(gl.CULL_FACE);
    for(const c of this.batches){
      if(c.leaves.some(l=>l.visframe===R.visframecount)&&!R.CullBox(c.min,c.max))gl.drawArrays(gl.TRIANGLES,c.first,c.count);
    }
    gl.enable(gl.CULL_FACE);
  },
  drawAir(){
    if(!this.enabled || !this.near?.length)return;
    const data=[],now=CL.state.time;
    // Depth-tested translucent billboards. Farthest first for alpha compositing.
    for(const e of this.near.slice(0,28).reverse()){
      const fade=Math.min(1,Math.max(0,(700-e.distance)/120));
      for(let k=0;k<(e.steam?3:1);k++){
        const age=(now*.32+k/3)%1;
        const size=e.steam?(4+age*12):13;
        const pos=e.pos.map((v,i)=>v+(e.steam?[age*4,Math.sin(age*5)*2,-age*13][i]:0));
        for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]){
          const q=pos.map((v,j)=>v+R.vright[j]*x*size+R.vup[j]*y*size*(e.steam?.52:1));
          const alpha=e.steam?-.12*Math.sin(age*Math.PI):.32;
          data.push(...q,x,y,...e.rgb,alpha*fade);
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
