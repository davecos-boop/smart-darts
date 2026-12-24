import {CARDINALS,homography,project,scorePoint} from './board.js';
// Perspective-normalize an already calibrated image into a 340px square.
// This runs entirely on device. No uploads or external computer-vision service.
export function rectify(canvas,calibration,size=340){
  const inv=homography(CARDINALS,calibration);
  const src=canvas.getContext('2d',{willReadFrequently:true}).getImageData(0,0,canvas.width,canvas.height);
  const out=new Uint8ClampedArray(size*size*4),w=src.width,h=src.height;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const [u,v]=project(inv,2*x/(size-1)-1,2*y/(size-1)-1);
    const ix=Math.round(u),iy=Math.round(v);if(ix<0||ix>=w||iy<0||iy>=h)continue;
    const a=4*(iy*w+ix),b=4*(y*size+x);
    out[b]=src.data[a];out[b+1]=src.data[a+1];out[b+2]=src.data[a+2];out[b+3]=255;
  }
  return {size,data:out};
}
// Experimental: compare a calibrated empty-board reference with current photo.
// Find changed clusters and estimate far ends of long objects. These are only
// review candidates, never confirmed dart tips. Shadows and perspective errors
// can cause false positives. A later model can replace this function.
export function suggestTips(reference,current){
  if(!reference||reference.size!==current.size)return [];
  const n=current.size,a=reference.data,b=current.data,N=n*n;
  const delta=new Float32Array(N), values=[];
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=y*n+x,p=4*i;
    if(Math.hypot(2*x/(n-1)-1,2*y/(n-1)-1)>.985)continue;
    delta[i]=(Math.abs(a[p]-b[p])+Math.abs(a[p+1]-b[p+1])+Math.abs(a[p+2]-b[p+2]))/3;values.push(delta[i]);
  }
  values.sort((a,b)=>a-b);const median=values[Math.floor(values.length*.5)]||0;
  const threshold=Math.max(35,median*2.7+12),mask=new Uint8Array(N);
  for(let y=2;y<n-2;y++)for(let x=2;x<n-2;x++){const i=y*n+x;if(delta[i]<threshold)continue;let neighbors=0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if(delta[i+dy*n+dx]>=threshold)neighbors++;if(neighbors>=5)mask[i]=1;}
  const components=[];
  for(let i=0;i<N;i++){if(!mask[i])continue;mask[i]=0;const queue=[i];for(let q=0;q<queue.length;q++){const p=queue[q],x=p%n,y=Math.floor(p/n);for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){if(x+dx<0||x+dx>=n||y+dy<0||y+dy>=n)continue;const j=p+dy*n+dx;if(mask[j]){mask[j]=0;queue.push(j);}}}
    if(queue.length<18||queue.length>n*n*.035)continue;
    const xs=queue.map(q=>q%n),ys=queue.map(q=>Math.floor(q/n));
    const mx=xs.reduce((s,x)=>s+x,0)/xs.length,my=ys.reduce((s,y)=>s+y,0)/ys.length;
    let xx=0,yy=0,xy=0;for(let j=0;j<xs.length;j++){const dx=xs[j]-mx,dy=ys[j]-my;xx+=dx*dx;yy+=dy*dy;xy+=dx*dy;}
    const angle=.5*Math.atan2(2*xy,xx-yy),ux=Math.cos(angle),uy=Math.sin(angle);
    const trace=xx+yy, disc=Math.sqrt((xx-yy)**2+4*xy*xy),ratio=(trace+disc)/Math.max(1,trace-disc);
    if(ratio<2)continue;
    // Pick the narrower end as a possible tip.
    const ps=xs.map((x,j)=>(x-mx)*ux+(ys[j]-my)*uy),lo=Math.min(...ps),hi=Math.max(...ps);
    if(hi-lo<7)continue;
    let bins=[0,0];for(const d of ps){if(d<lo+(hi-lo)*.25)bins[0]++;if(d>hi-(hi-lo)*.25)bins[1]++;}
    const at=bins[0]<=bins[1]?lo:hi;
    const x=2*(mx+at*ux)/(n-1)-1,y=2*(my+at*uy)/(n-1)-1;
    components.push({x,y,hit:scorePoint(x,y),size:queue.length,confidence:'unverified',ratio,taper:Math.min(...bins)/Math.max(...bins),length:hi-lo});
  }
  return components.sort((a,b)=>b.size-a.size).slice(0,3);
}
