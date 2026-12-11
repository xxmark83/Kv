// Render-only dressing. All pieces share the fittings vertex layout, depth and PVS batches.
// The local axes on a wall are right, up and distance out of the surface.
function ironwork({cell,vertex,tube,unit,add,diff,cross,model,emitters,counts}){
  const iron=[.26,.17,.12], black=[.078,.06,.053], brass=[.57,.344,.162],
        edge=[.45,.37,.295], steel=[.235,.248,.26], fire=[1.55,.29,.034];
  const tint=(a,k)=>a.map(v=>v*k);
  counts.rivets=counts.grilles=counts.links=counts.crests=0;
  function wall(id,center,n){
    const c=cell(center,id), r=[-n[1],n[0],0];
    const point=([x,z,d])=>add(add([center[0],center[1],center[2]+z],r,x),n,d);
    const pipe=(a,b,radius,color)=>tube(c,point(a),point(b),radius,color);
    function face(points,color){
      const p=points.map(point);
      const normal=unit(cross(diff(p[1],p[0]),diff(p[2],p[0])));
      for(let i=2;i<p.length;i++)for(const v of [p[0],p[i-1],p[i]])vertex(c,v,normal,color);
    }
    function plate(x,z,w,h,d,color,bevel=.6){
      const ring=(inset,depth)=>{
        const a=w/2-inset,b=h/2-inset,k=Math.min(1.7,a*.4,b*.4);
        return [[-a+k,-b],[a-k,-b],[a,-b+k],[a,b-k],[a-k,b],[-a+k,b],[-a,b-k],[-a,-b+k]]
          .map(([i,j])=>[x+i,z+j,depth]);
      };
      const border=(a,b,col)=>a.forEach((v,i)=>face([v,a[(i+1)%8],b[(i+1)%8],b[i]],col));
      const lip=ring(0,d-bevel),front=ring(bevel,d);
      border(ring(0,-1),lip,tint(color,.5));border(lip,front,tint(color,1.42));face(front,color);
    }
    function bolt(x,z,d,radius=1.6){
      const rim=Array.from({length:6},(_,i)=>[Math.cos(i*Math.PI/3)*radius,Math.sin(i*Math.PI/3)*radius]);
      const loop=(scale,h)=>rim.map(([a,b])=>[x+a*scale,z+b*scale,d+h*radius]);
      const rings=[loop(1.44,-.38),loop(1.28,.12),loop(1,.15),loop(1,.68),loop(.82,.83)];
      for(let j=1;j<5;j++)for(let i=0;i<6;i++){
        const a=rings[j-1],b=rings[j],k=(i+1)%6;
        face([a[i],a[k],b[k],b[i]],[black,iron,steel,edge][j-1]);
      }
      face(rings[4],iron);counts.rivets++;
    }
    function vent(w,h,hot){
      plate(0,0,w,h,4.2,iron);plate(0,0,w-4,h-4,4.6,black,.36);
      plate(0,0,w-7,h-8,4.9,hot?fire:[.045,.07,.092],.3);
      for(let x=-w/2+4;x<w/2-2;x+=3.8){
        pipe([x,3-h/2,5.6],[x,h/2-3,5.6],1.28,hot?iron:steel);
      }
      for(const s of [-1,1]){
        pipe([2-w/2,s*(h/2-3),6],[w/2-2,s*(h/2-3),6],1.1,steel);
        for(const y of [-1,1])bolt(s*(w/2-2),y*(h/2-2),4.3,.85);
      }
      if(hot){
        const pos=point([0,0,10]);
        emitters.push({pos,n,rgb:[1.23,.42,.12],range:105,leaf:Mod.PointInLeaf(pos,model),furnace:true});
      }
      counts.grilles++;
    }
    function chain(a,b,sag){
      const span=Math.hypot(...diff(b,a)),num=Math.round(span/4.15);
      const path=t=>add(add(a,diff(b,a),t),[0,-4*sag,0],t*(1-t));
      for(let i=0;i<num;i++){
        const p=path((i+.5)/num),dir=unit(diff(path((i+1)/num),path(i/num)));
        const side=i%2?[0,0,1]:[-dir[1],dir[0],0];
        const link=Array.from({length:8},(_,j)=>{
          const angle=j*Math.PI/4;
          return add(add(p,dir,3.15*Math.cos(angle)),side,1.65*Math.sin(angle));
        });
        link.forEach((v,j)=>pipe(v,link[(j+1)%8],.57,i%2?edge:iron));
        counts.links++;
      }
      for(const [x,z,d] of [a,b]){pipe([x,z,0],[x,z,d],2.55,iron);bolt(x,z,d,2.1);}
    }
    function crest(){
      counts.crests++;
      // A folded iron mask with recessed eyes and swept, tapering horns.
      for(const s of [-1,1]){
        const facet=(p,col)=>{
          const half=p.map(([x,z,d])=>[s*x,z,d]);
          face(s<0?half.reverse():half,col);
        };
        const brow=[11,5,7],ridge=[0,3,14],nose=[0,-6,16],cheek=[8,-4,8];
        facet([[0,11,6],brow,ridge],brass);
        facet([ridge,brow,[7,1,13]],edge);
        facet([ridge,[7,1,13],nose],black);
        facet([[7,1,13],brow,cheek],iron);
        facet([nose,[7,1,13],cheek],iron);
        facet([nose,cheek,[0,-14,8]],brass);
        facet([[0,-14,8],cheek,[0,-18,2]],steel);
        pipe([s*2,.15,14.4],[s*6,1.8,13.6],.63,fire);
        const horn=[[7,5,4],[12,3,8],[17,6,9],[19,10,9],[17,14,9],[14,16,10]];
        const ring=(p,i)=>Array.from({length:8},(_,j)=>{
          const d=unit(diff(horn[Math.min(5,i+1)],horn[Math.max(0,i-1)]));
          const rad=[4.2,3.65,2.8,1.9,1,.08][i],a=j*Math.PI/4;
          return add(add(p,[-d[1],d[0],0],Math.cos(a)*rad),[0,0,1],Math.sin(a)*rad);
        });
        const rings=horn.map(ring);
        for(let i=1;i<6;i++)for(let j=0;j<8;j++){
          const a=rings[i-1],b=rings[i],k=(j+1)%8;
          facet([a[j],a[k],b[k],b[j]],i===1?brass:edge);
        }
      }
    }
    return {pipe,point,bolt,plate,vent,chain,crest};
  }

  function intake(){
    for(const [id,y] of [[4972,-224],[4981,-96]]){
      const {plate,bolt,chain,pipe}=wall(id,[480,y,176],[0,-1,0]);
      const front=y===-224;
      plate(0,0,188,30,3.5,iron,1.5);
      plate(0,0,132,22,4.3,[.245,.143,.078]);
      for(const s of [-1,1]){
        plate(s*84,-61,21,front?128:151,4.1,iron,1.2);
        for(let k=0;k<6;k++)bolt(s*84,-10-k*20,4.2,2.3);
        for(let k=1;k<=3;k++)for(const z of [-6,6])bolt(s*k*19,z,4.5,1.8);
        pipe([s*40,-14,3],[s*74,-48,3],2,edge);
        pipe([s*74,-48,3],[s*74,front?-126:-150,3],1.65,brass);
        if(!front)chain([s*28,1,7],[s*86,-26,8],23);
      }
      if(front){for(const z of [-6,6])bolt(0,z,4.5,1.8);}
      else wall(id,[480,y,163],[0,-1,0]).crest();
    }
    const left=wall(5016,[384,-272,48],[1,0,0]);
    for(const z of [14,32]){
      left.pipe([-48,z,6],[48,z,6],6.9,iron);
      for(const x of [-45,-17,23,45]){
        left.pipe([x-1.6,z,6],[x+1.6,z,6],8.4,edge);
        left.bolt(x,z+3,13.8,.85);
      }
    }
    const pos=left.point([23,36,14]);
    emitters.push({pos,rgb:[.86,.75,.66],leaf:Mod.PointInLeaf(pos,model),steam:true});
    wall(5015,[576,-263,69],[-1,0,0]).vent(66,31,true);
    for(const [id,x,n] of [[5015,576,-1],[5016,384,1]]){
      const {plate,bolt}=wall(id,[x,-272,125],[n,0,0]);
      plate(0,0,95,9,3.7,[.56,.32,.073]);
      for(const p of [-42,-21,0,21,42])bolt(p,0,3.9,1.1);
    }
    // Warm grazers at the arch feet, clear of the stairway.
    for(const s of [-1,1]){
      const x=480+s*80;
      const {plate,pipe}=wall(s<0?4979:4982,[x,-96,63],[0,-1,0]);
      plate(0,0,14,31,6,black);
      plate(0,0,10,24,7,[1.52,.83,.31]);
      for(let i=-2;i<=2;i++)pipe([-6,i*5,7.6],[6,i*5,7.6],.59,iron);
      for(const x of [-4,0,4])pipe([x,-12,7.6],[x,12,7.6],.42,iron);
      const pos=[x,-107,63];
      emitters.push({pos,rgb:[1.65,.9,.42],range:166,leaf:Mod.PointInLeaf(pos,model),work:true});
    }
  }
  function gate(){
    // Clamp the luminous membrane to its existing rim. Keep the centre unobstructed.
    const {plate,pipe,bolt}=wall(3348,[1312,512,-184],[0,1,0]);
    for(const s of [-1,1]){
      plate(s*58,0,12,190,4.2,black);
      for(let j=-2;j<=2;j++){
        const z=36*j;
        plate(s*58,z,11,34,6.6,iron,1.3);
        plate(s*58,z,5,21,7.2,steel);
        for(const zOff of [-13,13])bolt(s*58,z+zOff,6.8,1.35);
        for(const zOff of [-5,0,5])pipe([s*56,z+zOff,8],[s*60,z+zOff,8],.85,[.21,.85,1.74]);
      }
      pipe([s*52,-80,5],[s*52,80,5],1.2,brass);
      for(const z of [-1,1]){
        pipe([s*51,z*62,5],[s*35,z*81,5],3.7,steel);
        pipe([s*50,z*61,8],[s*34,z*80,8],.85,[.19,.67,1.71]);
      }
    }
    const crown=wall(3348,[1312,576,-96],[0,1,0]);
    crown.plate(0,0,64,16,2,black);
    for(const x of [-27,-20,20,27])crown.bolt(x,0,2.1,1.5);
    crown.crest();
  }
  function bridge(){
    // Work lights sit on the four original parapet posts.
    for(const [id,x,y] of [[3906,56,1064],[3896,200,1064],[3907,56,1352],[3897,200,1352]]){
      const {pipe}=wall(id,[x,y,-168],[0,-1,0]);
      const lamp=[1.6,.89,.41];
      pipe([0,-2,0],[0,2,0],7,iron);
      pipe([0,2,0],[0,13,0],4.6,lamp);
      pipe([0,13,0],[0,16,0],6.2,black);
      for(let j=0;j<6;j++){
        const a=j*Math.PI/3,dx=5*Math.cos(a),dy=5*Math.sin(a);
        pipe([dx,1,dy],[dx,14,dy],.57,iron);
      }
      const pos=[x,y,-160];
      emitters.push({pos,rgb:[1.82,.97,.45],range:190,leaf:Mod.PointInLeaf(pos,model),work:true});
    }
    const {pipe,plate,bolt}=wall(3872,[128,1152,72],[0,-1,0]);
    for(const s of [-1,1]){
      plate(s*82,0,20,142,6,iron,1.8);
      for(let z=-60;z<=60;z+=20)bolt(s*82,z,6,2.1);
      pipe([s*80,-58,7],[s*31,-9,7],4.5,edge);
      pipe([s*80,-47,7],[s*32,1,7],2.2,iron);
      for(const x of [44,59]){
        pipe([s*x,12,4],[s*x,72,4],5.7,iron);
        for(const z of [16,49,68])pipe([s*x,z-2,4],[s*x,z+2,4],7,edge);
      }
    }
    wall(3872,[128,1152,100],[0,-1,0]).vent(60,47,false);
    for(const s of [-1,1]){
      const {pipe}=wall(s<0?3922:3900,[128+s*80,1208,-199],[s,0,0]);
      pipe([-152,0,2],[152,0,2],3.7,iron);
      for(let i=-144;i<=144;i+=48)pipe([i-2,0,2],[i+2,0,2],5.4,edge);
    }
  }
  return {intake,gate,bridge,wall};
}
