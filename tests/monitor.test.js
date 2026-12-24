import test from 'node:test';
import assert from 'node:assert/strict';
import {clearTip,changes,monitor} from '../src/monitor.js';
import {suggestTips} from '../src/vision.js';
const points=[[170,0],[339,170],[170,339],[0,170]];
const blank=()=>({width:340,height:340,size:340,data:new Uint8ClampedArray(340*340*4)});
function dart(image){
  for(let y=42;y<82;y++){
    const width=y<72?1:6;
    for(let x=170-width;x<=170+width;x++){
      const i=4*(y*340+x);
      image.data.fill(255,i,i+3);
    }
  }
}
test('isolated tapered change can score, angled and ambiguous views need review',()=>{
  const a=blank(),b=blank();dart(b);
  const tips=suggestTips(a,b),count=changes(a,b);
  assert.equal(tips[0].hit.label,'S20');
  assert.equal(clearTip(tips,points,count),true);
  assert.equal(clearTip(tips,[[170,0],[270,170],[170,339],[70,170]],count),false);
  assert.equal(clearTip([...tips,...tips],points,count),false);
  assert.equal(clearTip([{...tips[0],y:-.58}],points,count),false);
});
test('settled throws score once, unclear changes freeze until corrected, camera stops',async t=>{
  let tick,stopped=false,image=blank();
  const track={stop(){stopped=true;}};
  const v={play:async()=>{},videoWidth:340,videoHeight:340,readyState:4};
  const ctx={drawImage(){},getImageData:()=>image,beginPath(){},arc(){},stroke(){}};
  const canvas={style:{},getContext:()=>ctx,getBoundingClientRect:()=>({left:0,top:0,width:340,height:340})};
  t.mock.method(globalThis,'setInterval',fn=>{tick=fn;});
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:name=>name==='video'?v:canvas}});
  Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:async()=>({getTracks:()=>[track],getVideoTracks:()=>[track]})}});
  t.after(()=>{delete globalThis.document;delete navigator.mediaDevices;});
  const scores=[],live=monitor(()=>{},d=>scores.push(d.label),()=>scores.length,assert.fail);
  await live.action('start');
  const tap=(clientX,clientY)=>canvas.onclick({clientX,clientY});
  points.forEach(p=>tap(...p));
  live.action('arm');
  const run=n=>{while(n--)tick();};
  run(5);dart(image);run(1);assert.deepEqual(scores,[]);
  run(6);assert.deepEqual(scores,['S20']);
  for(let y=165;y<175;y++)image.data.fill(255,4*(340*y+165),4*(340*y+175));
  run(5);assert.ok(live.pending());tap(170,170);run(4);
  assert.deepEqual(scores,['S20','BULL']);
  live.next();image=blank();run(4);assert.match(live.controls(),/Board ready/);
  live.stop();assert.ok(stopped);
});
