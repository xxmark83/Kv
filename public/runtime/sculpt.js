// Render mesh for static BSP faces. Texture and lightmap coordinates are sampled on the original plane.
const Sculpt = (() => {
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const sub=(a,b)=>a.map((v,i)=>v-b[i]);
  const plus=(a,b,k)=>a.map((v,i)=>v+k*b[i]);
  const unit=a=>a.map(v=>v/(Math.hypot(...a)||1));
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const area=p=>p.reduce((s,a,i)=>{const b=p[(i+1)%p.length];return s+a[0]*b[1]-a[1]*b[0];},0)*.5;
  const mean=p=>p[0].map((_,i)=>p.reduce((s,a)=>s+a[i],0)/p.length);
  function seed(x,y){
    let h=Math.imul(x^0x51f2,1597334677)^Math.imul(y,3812015801);
    h=Math.imul(h^(h>>>16),2246822519);
    return ((h^(h>>>13))>>>0)/4294967296;
  }
  // Sutherland-Hodgman in the face's tangent plane. The other coordinates are interpolants.
  function clip(shape,distance){
    const out=[];
    let a=shape.at(-1), da=a?distance(a):0;
    for(const b of shape){
      const db=distance(b);
      if((da<0)!==(db<0))out.push(plus(a,sub(b,a),da/(da-db)));
      if(db>=0)out.push(b);
      a=b;da=db;
    }
    return out;
  }
  function topology(model){
    const count=model.submodels[0]?.firstface??model.faces.length;
    return model.faces.slice(0,count).map((f,id)=>{
      const tex=model.textures[f.texture];
      if(f.sky||f.turbulent||!f.verts.length||!/^(sfloor|tech|twall|ecop|uwall|ground)/.test(tex.name))return;
      const edges=Array.from({length:f.numedges},(_,i)=>model.surfedges[f.firstedge+i]);
      const points=edges.map(e=>model.vertexes[model.edges[Math.abs(e)][e>=0?0:1]]);
      const normal=f.backSide?f.plane.normal.map(x=>-x):f.plane.normal;
      return {id,f,tex,normal,edges,points};
    });
  }
  function chippedEdges(surfaces){
    const tops=new Set();
    for(const f of surfaces)if(f?.normal[2]>.98)for(const e of f.edges)tops.add(Math.abs(e));
    const lips=[];
    for(const f of surfaces){
      if(!f||Math.abs(f.normal[2])>.03)continue;
      const zs=f.points.map(p=>p[2]),top=Math.max(...zs),rise=top-Math.min(...zs);
      if(rise<6||rise>20)continue;
      f.edges.forEach((signed,i)=>{
        const id=Math.abs(signed),a=f.points[i],b=f.points[(i+1)%f.points.length];
        const span=Math.hypot(...sub(a,b));
        if(tops.has(id)&&a[2]===top&&b[2]===top&&span>=28){
          lips.push({id,a,b,span,n:f.normal,mid:mean([a,b]),rise});
        }
      });
    }
    const result=new Map();
    for(const l of lips){
      // A low ledge is a step only if a parallel lip continues the flight at another elevation.
      const flight=lips.some(o=>{
        const dz=o.mid[2]-l.mid[2],delta=sub(o.mid,l.mid),run=dot(delta,l.n);
        const across=Math.abs(delta[0]*l.n[1]-delta[1]*l.n[0]);
        return dot(l.n,o.n)>.99 && Math.abs(dz)>=6 && Math.abs(dz)<=20 &&
          run*dz<0 && Math.abs(run)>=7 && Math.abs(run)<=40 && across<(o.span+l.span)*.48;
      });
      if(!flight||seed(l.id,7)<.19)continue;
      const t=.28+.44*seed(l.id,9),half=Math.min(.18,12/l.span);
      const depth=Math.min(3.9,l.rise*.27);
      l.notch=[[t-half,0],[t-half*.48,.74],[t+.15*half,1],[t+half*.77,.37],[t+half,0]].map(([p,d])=>{
        const source=plus(l.a,sub(l.b,l.a),p),world=plus(source,l.n,-depth*d);
        world[2]-=depth*.88*d;
        return {source,world,shade:1+d*.19};
      });
      result.set(l.id,l);
    }
    return result;
  }

  function build(model,buffer){
    const started=performance.now();
    const surfaces=topology(model),chips=chippedEdges(surfaces);
    const ranges=new Map(),stats={chippedEdges:chips.size,wallPanels:0,arches:0,buttresses:0,slabs:0,splitSlabs:0,wallFractures:0,reinforcedSplits:0,rockFaces:0};
    const base=buffer.length/12;
    for(const face of surfaces){
      if(!face)continue;
      const {f,tex,normal:n,points,id}=face;
      const start=buffer.length/12;
      const s=model.texinfo[f.texinfo].vecs;
      const styles=[0,1,2,3].map(i=>f.styles[i]===undefined?0:(f.styles[i]+.5)/64);
      function write(world,src,shade){
        const u=dot(src,s[0])+s[0][3],v=dot(src,s[1])+s[1][3];
        buffer.push(...world,u/tex.width,v/tex.height,(u-f.texturemins[0]+f.light_s*16+8)/16384,
          (v-f.texturemins[1]+f.light_t*16+8)/16384,...styles,shade);
      }
      if(face.edges.some(e=>chips.has(Math.abs(e)))){
        const center=mean(points),rim=[];
        face.edges.forEach((e,i)=>{
          const a=points[i],lip=chips.get(Math.abs(e));
          rim.push({source:a,world:a,shade:.98});
          if(lip)rim.push(...(a===lip.a?lip.notch:lip.notch.slice().reverse()));
        });
        for(let i=0;i<rim.length;i++){
          write(center,center,.91);
          for(const p of [rim[i],rim[(i+1)%rim.length]])write(p.world,p.source,p.shade);
        }
      }else{
        const floor=n[2]>.96,wall=Math.abs(n[2])<.16,rock=/^(ground|uwall)/.test(tex.name);
        if(!floor&&!wall)continue;
        if(!rock && !/^(sfloor|tech04|tech07|tech10|tech08|ecop|twall[135])/.test(tex.name))continue;
        const u=unit(floor?cross([0,1,0],n):cross([0,0,1],n)),v=cross(n,u);
        const origin=n.map(t=>t*dot(points[0],n));
        const fromPlane=p=>plus(plus(origin,u,p[0]),v,p[1]);
        const outline=points.map(p=>[dot(p,u),dot(p,v)]);
        const signed=area(outline),winding=Math.sign(signed);
        const bounds=[0,1].map(i=>[Math.min(...outline.map(p=>p[i])),Math.max(...outline.map(p=>p[i]))]);
        const [[x0,x1],[y0,y1]]=bounds,w=x1-x0,h=y1-y0;
        if(Math.abs(signed)<1000 || Math.min(w,h)<17)continue;
        const center=mean(outline);
        function ring(poly,scale,z,shade,pivot=mean(poly)){
          return poly.map(p=>[pivot[0]+(p[0]-pivot[0])*scale,pivot[1]+(p[1]-pivot[1])*scale,z,shade]);
        }
        // Authored polygons use the same front winding as the original BSP surface.
        function patch(poly,cut=false){
          if(cut)for(let i=0;i<outline.length&&poly.length;i++){
            const a=outline[i],b=outline[(i+1)%outline.length];
            poly=clip(poly,p=>winding*((b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0])));
          }
          if(poly.length<3 || Math.abs(area(poly))<.002)return;
          if(area(poly)*winding<0)poly=poly.slice().reverse();
          for(let i=1;i<poly.length-1;i++)for(const p of [poly[0],poly[i],poly[i+1]]){
            const src=fromPlane(p);write(plus(src,n,p[2]),src,p[3]);
          }
        }
        function band(a,b,cut=false){
          for(let i=0;i<a.length;i++){
            const j=(i+1)%a.length;patch([a[i],a[j],b[j],b[i]],cut);
          }
        }
        if(floor&&!rock){
          // Recess the bed and close its perimeter, including at stairs and door thresholds.
          const bed=ring(outline,.985,-1.15,.42);
          band(ring(outline,1,0,.67),bed);patch(bed);
          const sx=64,sy=42;
          for(let row=Math.floor(y0/sy);row<=Math.floor(y1/sy);row++){
            const shift=(row&1)*sx*.5;
            for(let col=Math.floor((x0-shift)/sx);col<=Math.floor((x1-shift)/sx);col++){
              const x=col*sx+shift,y=row*sy,weather=seed(col,row),nick=1+weather*6;
              const slab=[[x+1.5+nick,y+1],[x+sx-3,y+1],[x+sx-1,y+4],[x+sx-1,y+sy-3],
                [x+sx-4,y+sy-1],[x+3,y+sy-1],[x+1,y+sy-4],[x+1,y+nick+1]];
              const broken=weather>.82;
              const pieces=[];
              if(broken){
                // Two segments of one fault share a kink. Each side is a single simple outline.
                const foot=x+sx*(.21+.53*seed(row,col+7)),crown=x+sx*(.22+.56*seed(col+3,row));
                const bendY=y+sy*(.32+.34*seed(col+5,row)),bendX=(foot+crown)*.5+(seed(col,row+8)-.5)*16;
                const line=[[foot,y+1],[bendX,bendY],[crown,y+sy-1]];
                const right=line.map(([u,v])=>[u+.52,v]),left=line.map(([u,v])=>[u-.52,v]);
                pieces.push([slab[0],...left,slab[5],slab[6],slab[7]]);
                pieces.push([right[0],slab[1],slab[2],slab[3],slab[4],right[2],right[1]]);
              }else pieces.push(slab);
              let visible=false;
              for(const [j,piece] of pieces.entries()){
                const foot=ring(piece,1,-1.02,.52),bevel=ring(piece,.946,.40+j*.36,.82);
                const crown=ring(piece,.91,.84+j*.55,.95+weather*.12);
                for(const p of crown)p[2]+=(p[1]-y)*.012*(weather-.3);
                const prev=buffer.length;
                band(foot,bevel,true);band(bevel,crown,true);
                if(broken){
                  const pivot=mean(crown);
                  for(let i=0;i<crown.length;i++)patch([pivot,crown[i],crown[(i+1)%crown.length]],true);
                }else patch(crown,true);
                visible ||=buffer.length>prev;
              }
              if(visible){stats.slabs++;if(broken)stats.splitSlabs++;}
            }
          }
        }else if(rock){
          // Faceted strata pin their outer vertices to the adjacent source faces.
          const rim=ring(outline,1,0,.90),inner=ring(outline,.68,0,1.02);
          for(let i=0;i<inner.length;i++)inner[i][2]=(seed(id,i)-.42)*(floor?3.5:15);
          band(rim,inner);
          for(let i=0;i<inner.length;i++)patch([inner[i],inner[(i+1)%inner.length],[...center,floor?.4:-2,.9]]);
          stats.rockFaces++;
        }else{
          const lip=ring(outline,1,0,.94),rebate=ring(outline,.94,-2.2,.54);
          const field=ring(outline,.87,-3.6,.77);
          band(lip,rebate);band(rebate,field);patch(field);
          // Blind lancets have a recessed field, voussoirs, an apex stone and stepped jambs.
          const cx=center[0],cy=center[1],half=Math.min(w*.38,42),height=Math.min(h*.74,116);
          const inside=(x,y)=>outline.every((a,i)=>{
            const b=outline[(i+1)%outline.length];
            return winding*((b[0]-a[0])*(y-a[1])-(b[1]-a[1])*(x-a[0]))>=0;
          });
          const arch=seed(id,18)>.59 && w>=52 && h>=68 && [[-1,-.5],[-1,.09],[0,.51],[1,.09],[1,-.5]].every(([x,y])=>inside(cx+x*half,cy+y*height));
          if(arch){
            const path=[[-1,-.49],[-1,.06],[-.9,.18],[-.66,.31],[-.33,.42],[0,.51],[.33,.42],[.66,.31],[.9,.18],[1,.06],[1,-.49]];
            const outer=path.map(([x,y])=>[cx+x*half,cy+y*height]);
            const inner=path.map(([x,y])=>[cx+x*half*.74,cy+(y-.055)*height]);
            // Shadowed central niche and a narrow, faceted spine within the blind opening.
            const recess=ring(inner,.99,-3.18,.45);
            patch(recess);
            const spine=[[cx,cy+height*.31],[cx+half*.073,cy+height*.22],
              [cx+half*.073,cy-height*.36],[cx,cy-height*.42],[cx-half*.073,cy-height*.36],[cx-half*.073,cy+height*.22]];
            const spineFoot=ring(spine,1,-2.95,.49),spineTop=ring(spine,.72,.35,.86);
            band(spineFoot,spineTop);patch(spineTop);
            for(let j=0;j<outer.length-1;j++){
              const block=[outer[j],outer[j+1],inner[j+1],inner[j]];
              const cap=j===4||j===5?5.8:4.2;
              const foot=ring(block,.99,-3.45,.48),ridge=ring(block,.94,cap*.72,.88),top=ring(block,.83,cap,j===4||j===5?1.12:1.04);
              band(foot,ridge);band(ridge,top);patch(top);
            }
            // Projecting plinths tie the jambs into the base of their panel.
            for(const sign of [-1,1]){
              const x=cx+sign*half*.86,bottom=Math.max(y0+1,cy-height*.54-7);
              const plinth=[[x-half*.21,bottom],[x+half*.21,bottom],[x+half*.16,cy-height*.38],[x-half*.16,cy-height*.38]];
              const skirt=ring(plinth,1,-2.7,.58),cap=ring(plinth,.83,5.1,.99);
              band(skirt,cap,true);patch(cap,true);
            }
            stats.arches++;
          }else{
            // A buckled armor panel exposes a dark reveal around the face.
            const panel=ring(outline,.78,.8,.99);
            const fractured=w>=62 && h>=60 && seed(id,25)>.73;
            const reinforced=fractured && w>=72 && h>=93;
            panel.forEach((p,i)=>{
              p[2]+=(seed(id,i)-.36)*3.2;
              if(reinforced)p[2]+=p[0]<cx?3.7:1.9;
            });
            band(field,panel);
            if(fractured){
              // Cut through the panel in three staggered sections. Each section has two broken edges
              // and a recessed core. The outer collar stays attached to the original BSP surface.
              const cuts=[
                [y0, cx-w*.15, .55],
                [cy-h*.22, cx-w*.075, 1.65],
                [cy+h*.13, cx+w*.10, 2.45],
                [y1, cx+w*.025, .48]
              ];
              for(let i=1;i<cuts.length;i++){
                const [bottom,xBottom,widthBottom]=cuts[i-1], [top,xTop,widthTop]=cuts[i];
                const section=clip(clip(panel,p=>p[1]-bottom),p=>top-p[1]);
                if(section.length<3)continue;
                const span=p=>(p[1]-bottom)/(top-bottom);
                const centerline=p=>xBottom+(xTop-xBottom)*span(p);
                const gap=p=>(widthBottom+(widthTop-widthBottom)*span(p))*(reinforced?2.45:1);
                const left=p=>p[0]-centerline(p)+gap(p),right=p=>p[0]-centerline(p)-gap(p);
                patch(clip(section,p=>-left(p)));
                patch(clip(section,right));
                const core=clip(clip(section,left),p=>-right(p));
                if(core.length<3)continue;
                const bottomCore=ring(core,.8,-2.8,.24);
                const brokenRim=core.map(p=>[p[0],p[1],p[2],p[0]<centerline(p)?1.12:.84]);
                band(brokenRim,bottomCore);
                patch(bottomCore);
                if(reinforced && i!==1){
                  // The broken face reveals two twisted ties behind its outer lip.
                  for(const offset of [.34,.68]){
                    const y=bottom+(top-bottom)*offset;
                    const x=centerline([0,y]);
                    const width=gap([0,y])+.7;
                    const shape=[[x-width,y-2.4],[x-.4,y+.1],[x+width,y+2.9],
                      [x+width,y+4.4],[x-.4,y+1.6],[x-width,y-.9]];
                    const base=ring(shape,1,-1.7,.67),edge=ring(shape,.87,-.2,1.3);
                    band(base,edge,true);patch(edge,true);
                  }
                }
              }
              if(reinforced)stats.reinforcedSplits++;
              stats.wallFractures++;
            }else{
              for(let i=0;i<panel.length;i++)patch([panel[i],panel[(i+1)%panel.length],[...center,1.4,.95]]);
            }
          }
          if(!arch && h>=58 && w>=32 && seed(id,21)>.46 && !(w>=62 && h>=60 && seed(id,25)>.73)){
            const width=Math.min(13,w*.19);
            const toe=Math.max(y0+1,cy-h*.47),head=Math.min(y1-1,cy+h*.47);
            const buttress=[[cx-width,toe],[cx+width,toe],[cx+width*.53,head-12],
              [cx+width*.82,head],[cx-width*.82,head],[cx-width*.53,head-12]];
            const foot=ring(buttress,1,1.1,.55),arrises=ring(buttress,.86,3,.78);
            const central=ring(buttress,.68,5.0,.97);
            for(const p of central)p[2]+=4.0*(head-p[1])/(head-toe);
            band(foot,arrises,true);band(arrises,central,true);patch(central,true);
            stats.buttresses++;
          }
          stats.wallPanels++;
        }
      }
      ranges.set(id,[start,buffer.length/12-start]);
    }
    stats.sculptTriangles=(buffer.length/12-base)/3;
    stats.sculptBytes=stats.sculptTriangles*3*48;
    stats.buildMs=Math.round(performance.now()-started);
    return {ranges,chips,stats};
  }
  return {build};
})();
