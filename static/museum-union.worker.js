// Build a shared boundary off the UI thread. Internal voxel faces are omitted.
onmessage=({data:{rooms,links,version}})=>{
 const step=.45,margin=2,min=[0,1,2].map(k=>Math.floor((Math.min(...rooms.map(r=>r.p[k]-Math.hypot(...r.size.map((v,i)=>v*r.s[i]))/2-Math.abs(r.warp||0)))-margin)/step)*step),max=[0,1,2].map(k=>Math.max(...rooms.map(r=>r.p[k]+Math.hypot(...r.size.map((v,i)=>v*r.s[i]))/2+Math.abs(r.warp||0)))+margin),dims=max.map((v,k)=>Math.ceil((v-min[k])/step)),occupied=new Int16Array(dims[0]*dims[1]*dims[2]);occupied.fill(-1);
 const index=(x,y,z)=>(z*dims[1]+y)*dims[0]+x;
 const segment=(p,a,b)=>{const d=b.map((v,i)=>v-a[i]),t=Math.max(0,Math.min(1,p.reduce((s,v,i)=>s+(v-a[i])*d[i],0)/d.reduce((s,v)=>s+v*v,0)));return Math.hypot(...p.map((v,i)=>v-a[i]-t*d[i]));};
 for(let z=0;z<dims[2];z++)for(let y=0;y<dims[1];y++)for(let x=0;x<dims[0];x++){
  const p=[x,y,z].map((v,i)=>min[i]+(v+.5)*step);let best=Infinity,owner=-1;
  rooms.forEach((r,i)=>{const local=p.map((v,k)=>v-r.p[k]),[qx,qy,qz,qw]=r.rotation||[0,0,0,1],tx=2*(-qy*local[2]+qz*local[1]),ty=2*(-qz*local[0]+qx*local[2]),tz=2*(-qx*local[1]+qy*local[0]);const q=[local[0]+qw*tx-qy*tz+qz*ty,local[1]+qw*ty-qz*tx+qx*tz,local[2]+qw*tz-qx*ty+qy*tx].map((v,k)=>v/r.s[k]),h=r.size.map(v=>v/2);q[0]-=r.warp*Math.sin(q[1]*.45+q[2]*.45);let d;
   if(r.shape===1)d=Math.max(Math.hypot(q[0]/h[0],q[2]/h[2])-1,Math.abs(q[1])/h[1]-1);
   else if(r.shape===3)d=Math.max(Math.hypot(q[0]/h[0],q[2]/h[2])-(1-q[1]/h[1])/2,Math.abs(q[1])/h[1]-1);
   else if(r.shape===2)d=Math.hypot(...q.map((v,k)=>v/h[k]))-1;
   else d=Math.max(...q.map((v,k)=>Math.abs(v)/h[k]-1));
   if(d<best){best=d;owner=i;}
  });
  if(best<0)occupied[index(x,y,z)]=owner;
  else for(const l of links)if(segment(p,rooms[l.a].p,rooms[l.b].p)<l.radius){occupied[index(x,y,z)]=l.a;break;}
 }
 // Fill sealed numerical air pockets so the envelope has no isolated internal shells.
 const exterior=new Uint8Array(occupied.length),queue=new Int32Array(occupied.length);let head=0,tail=0;
 for(let z=0;z<dims[2];z++)for(let y=0;y<dims[1];y++)for(let x=0;x<dims[0];x++)if(x===0||y===0||z===0||x===dims[0]-1||y===dims[1]-1||z===dims[2]-1){const i=index(x,y,z);if(occupied[i]<0&&!exterior[i]){exterior[i]=1;queue[tail++]=i;}}
 const neighbors=i=>{const x=i%dims[0],y=Math.floor(i/dims[0])%dims[1],z=Math.floor(i/(dims[0]*dims[1])),out=[];if(x)out.push(i-1);if(x+1<dims[0])out.push(i+1);if(y)out.push(i-dims[0]);if(y+1<dims[1])out.push(i+dims[0]);if(z)out.push(i-dims[0]*dims[1]);if(z+1<dims[2])out.push(i+dims[0]*dims[1]);return out;};
 while(head<tail){const i=queue[head++];for(const n of neighbors(i))if(occupied[n]<0&&!exterior[n]){exterior[n]=1;queue[tail++]=n;}}
 let filled=0;for(let i=0;i<occupied.length;i++)if(occupied[i]<0&&!exterior[i]){occupied[i]=0;filled++;}
 const seenCells=new Uint8Array(occupied.length);let connectedComponents=0;
 for(let i=0;i<occupied.length;i++)if(occupied[i]>=0&&!seenCells[i]){connectedComponents++;head=0;tail=1;queue[0]=i;seenCells[i]=1;while(head<tail){const n=queue[head++];for(const k of neighbors(n))if(occupied[k]>=0&&!seenCells[k]){seenCells[k]=1;queue[tail++]=k;}}}
 const buckets=rooms.map(()=>[]),dirs=[[1,0,0],[ -1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
 for(let z=0;z<dims[2];z++)for(let y=0;y<dims[1];y++)for(let x=0;x<dims[0];x++){
  const owner=occupied[index(x,y,z)];if(owner<0)continue;
  dirs.forEach(d=>{const n=[x+d[0],y+d[1],z+d[2]];if(n.every((v,i)=>v>=0&&v<dims[i])&&occupied[index(...n)]>=0)return;
   const axis=d.findIndex(v=>v),u=(axis+1)%3,v=(axis+2)%3,c=[x,y,z].map((q,i)=>min[i]+(q+.5+d[i]*.5)*step),corners=[];
   for(const [a,b]of [[-1,-1],[1,-1],[1,1],[-1,1]]){const p=c.slice();p[u]+=a*step/2;p[v]+=b*step/2;corners.push(p);}
   for(const k of d[axis]>0?[0,1,2,0,2,3]:[0,2,1,0,3,2])buckets[owner].push(...corners[k]);
  });
 }
 const raw=buckets.flat(),vertices=[],indices=[],lookup=new Map(),adjacency=[];
 for(let i=0;i<raw.length;i+=3){const key=raw.slice(i,i+3).map(v=>Math.round(v*10000)).join(',');let n=lookup.get(key);if(n===undefined){n=vertices.length/3;lookup.set(key,n);vertices.push(...raw.slice(i,i+3));adjacency.push(new Set());}indices.push(n);}
 for(let i=0;i<indices.length;i+=3)for(let k=0;k<3;k++){const a=indices[i+k],b=indices[i+(k+1)%3];adjacency[a].add(b);adjacency[b].add(a);}
 // Gentle Laplacian smoothing rounds voxel steps without closing metre-wide corridors.
 for(let pass=0;pass<3;pass++){const next=vertices.slice();adjacency.forEach((neighbors,i)=>{for(let k=0;k<3;k++){let sum=0;for(const j of neighbors)sum+=vertices[j*3+k];next[i*3+k]=vertices[i*3+k]*.65+sum/neighbors.size*.35;}});for(let i=0;i<next.length;i++)vertices[i]=next[i];}
 const array=new Float32Array(vertices),ix=new Uint32Array(indices),groups=[];let start=0;buckets.forEach((b,i)=>{groups.push({start,count:b.length/3,materialIndex:i});start+=b.length/3;});
 postMessage({version,array,indices:ix,groups,topology:{connectedComponents,enclosedAirCellsFilled:filled}},[array.buffer,ix.buffer]);
};

