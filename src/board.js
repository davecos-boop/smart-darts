export const NUMBERS = [20,1,18,4,13,6,10,15,2,17,3,19,7,16,8,11,14,9,12,5];
export const RINGS = {innerBull:6.35/170,outerBull:15.9/170,tripleInner:99/170,tripleOuter:107/170,doubleInner:162/170,doubleOuter:1};
export const hit = (n,m=1) => {
  if(n===0)return {n:0,m:0,value:0,label:'MISS'};
  if(n===25){if(![1,2].includes(m))throw Error('Bull must be single or double');return {n,m,value:n*m,label:m===2?'BULL':'25'};}
  if(!Number.isInteger(n)||n<1||n>20||![1,2,3].includes(m))throw Error('Invalid dart');
  return {n,m,value:n*m,label:(m===2?'D':m===3?'T':'S')+n};
};
export function scorePoint(x,y){
  const r=Math.hypot(x,y);
  if(r>1)return hit(0);
  if(r<=RINGS.innerBull)return hit(25,2);
  if(r<=RINGS.outerBull)return hit(25,1);
  const a=(Math.atan2(x,-y)*180/Math.PI+360+9)%360;
  return hit(NUMBERS[Math.floor(a/18)],r>=RINGS.doubleInner?2:r>=RINGS.tripleInner&&r<=RINGS.tripleOuter?3:1);
}
// Solve a projective transform (8 unknown coefficients) using four correspondences.
export function homography(from,to){
  if(from.length!==4||to.length!==4)throw Error('Four calibration points required');
  const A=[];
  for(let i=0;i<4;i++){const [x,y]=from[i],[u,v]=to[i];A.push([x,y,1,0,0,0,-u*x,-u*y,u]);A.push([0,0,0,x,y,1,-v*x,-v*y,v]);}
  for(let c=0;c<8;c++){let p=c;for(let i=c+1;i<8;i++)if(Math.abs(A[i][c])>Math.abs(A[p][c]))p=i;
    [A[c],A[p]]=[A[p],A[c]];const q=A[c][c];if(Math.abs(q)<1e-10)throw Error('Calibration points are too close or not distinct');
    for(let j=c;j<=8;j++)A[c][j]/=q;
    for(let i=0;i<8;i++)if(i!==c){const f=A[i][c];for(let j=c;j<=8;j++)A[i][j]-=f*A[c][j];}
  }
  return A.map(row=>row[8]);
}
export function project(h,x,y){const z=h[6]*x+h[7]*y+1;return [(h[0]*x+h[1]*y+h[2])/z,(h[3]*x+h[4]*y+h[5])/z];}
export const CARDINALS=[[0,-1],[1,0],[0,1],[-1,0]];
export function validCalibration(p){
  if(p.length!==4)return false;
  const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]);
  const v=p.map((_,i)=>cross(p[i],p[(i+1)%4],p[(i+2)%4]));
  return v.every(x=>x>100)||v.every(x=>x < -100);
}
export function drawBoard(canvas,points=[]){
  const ctx=canvas.getContext('2d'), w=canvas.width,h=canvas.height, cx=w/2,cy=h/2,R=Math.min(w,h)*.40;
  ctx.clearRect(0,0,w,h);ctx.save();ctx.translate(cx,cy);
  const sector=(r0,r1,start,end,color)=>{ctx.beginPath();ctx.arc(0,0,r1,start,end);ctx.arc(0,0,r0,end,start,true);ctx.closePath();ctx.fillStyle=color;ctx.fill();ctx.strokeStyle='#909187';ctx.lineWidth=.85;ctx.stroke();};
  function ring(r,color){ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();ctx.strokeStyle='#a7a69c';ctx.stroke();}
  ring(R*1.14,'#171c1b');
  NUMBERS.forEach((n,i)=>{
    const start=(-99+i*18)*Math.PI/180,end=start+Math.PI/10;
    const base=i%2?'#e4d7b5':'#252a27', accent=i%2?'#326e50':'#a33d3a';
    sector(R*RINGS.outerBull,R*RINGS.tripleInner,start,end,base);
    sector(R*RINGS.tripleInner,R*RINGS.tripleOuter,start,end,accent);
    sector(R*RINGS.tripleOuter,R*RINGS.doubleInner,start,end,base);
    sector(R*RINGS.doubleInner,R,start,end,accent);
    const a=i*Math.PI/10;ctx.font='600 '+Math.round(R*.101)+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#f9f0df';ctx.fillText(n,Math.sin(a)*R*1.07,-Math.cos(a)*R*1.07);
  });
  ring(R*RINGS.outerBull,'#387659');ring(R*RINGS.innerBull,'#b84d49');
  points.forEach((p,i)=>{const x=p[0]*R,y=p[1]*R;ctx.beginPath();ctx.arc(x,y,Math.max(8,R*.058),0,Math.PI*2);ctx.fillStyle='#e7a84e';ctx.fill();ctx.strokeStyle='#111';ctx.lineWidth=2;ctx.stroke();ctx.fillStyle='#111';ctx.font='bold '+Math.round(R*.07)+'px system-ui';ctx.fillText(i+1,x,y);});
  ctx.restore();
}
export function boardPoint(canvas,x,y){const r=Math.min(canvas.width,canvas.height)*.40;return [(x-canvas.width/2)/r,(y-canvas.height/2)/r];}
