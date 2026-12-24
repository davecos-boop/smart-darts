import {scorePoint,project,homography,CARDINALS,validCalibration,hit} from './board.js';
import {rectify,suggestTips} from './vision.js';

export function changes(a,b){
  let count=0;
  for(let i=0;i<a.data.length;i+=4){
    let delta=0;
    for(let k=i;k<i+3;k++)delta+=Math.abs(a.data[k]-b.data[k]);
    if(delta>135)count++;
  }
  return count;
}

export function clearTip(tips,points,count){
  if(tips.length!==1)return false;
  const t=tips[0];
  if(t.ratio<4||t.taper>.58||t.length<16||t.size<count*.5||Math.hypot(t.x,t.y)>.96)return false;
  const distance=(i,j)=>Math.hypot(...points[i].map((v,k)=>v-points[j][k]));
  const w=distance(1,3),h=distance(0,2);
  if(Math.min(w,h)<250||Math.min(w,h)/Math.max(w,h)<.84)return false;
  const edges=points.map((_,i)=>distance(i,(i+1)%4));
  if(Math.min(...edges)<.8*Math.max(...edges))return false;
  // A small error around the estimated entry point must not change its score.
  for(let i=0;i<16;i++){
    const angle=i*Math.PI/8;
    if(scorePoint(t.x+.03*Math.cos(angle),t.y+.03*Math.sin(angle)).label!==t.hit.label)return false;
  }
  return true;
}

export function monitor(render,add,total,notify){
  let video,canvas,timer,points=[],phase='off',base,previous,steady=0,tip,frame;
  const button=(key,label)=>'<button data-live="'+key+'">'+label+'</button>';
  function stop(){
    clearInterval(timer);
    video?.srcObject?.getTracks().forEach(track=>track.stop());
    video=null;canvas=null;points=[];phase='off';base=previous=frame=tip=null;steady=0;
  }
  function fail(message){stop();render();notify(message);}
  async function start(){
    stop();
    const v=video=document.createElement('video');
    v.muted=true;v.playsInline=true;phase='starting';render();
    try{
      const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280}},audio:false});
      if(video!==v){stream.getTracks().forEach(t=>t.stop());return;}
      v.srcObject=stream;
      stream.getVideoTracks()[0].onended=()=>{if(video===v)fail('Camera disconnected. Start again.');};
      await v.play();
      if(video!==v)return;
      canvas=document.createElement('canvas');
      const scale=Math.min(1,1280/Math.max(v.videoWidth,v.videoHeight));
      canvas.width=Math.round(v.videoWidth*scale);canvas.height=Math.round(v.videoHeight*scale);
      canvas.style.width='100%';
      canvas.onclick=tap;
      phase='setup';render();tick();timer=setInterval(tick,220);
    }catch{if(video===v)fail('Camera unavailable. Use HTTPS, allow camera access or choose Photo.');}
  }
  function ready(){phase='ready';previous=base=tip=null;steady=0;}
  function watch(){base=previous=frame;steady=0;tip=null;phase='watch';}
  function record(d){watch();add(d);}
  function tap(e){
    const r=canvas.getBoundingClientRect();
    const p=[(e.clientX-r.left)*canvas.width/r.width,(e.clientY-r.top)*canvas.height/r.height];
    if(phase==='setup'){
      points.push(p);
      if(points.length===4){
        if(!validCalibration(points)){points=[];notify('Tap the four ring points in order.');}
        else ready();
      }
      render();
    }else if(phase==='review')record(scorePoint(...project(homography(points,CARDINALS),...p)));
  }
  function mark(ctx,x,y){
    ctx.beginPath();ctx.arc(x,y,canvas.width*.016,0,Math.PI*2);
    ctx.strokeStyle='#ffbd47';ctx.lineWidth=canvas.width*.005;ctx.stroke();
  }
  function tick(){
    if(!canvas||phase==='review'||video.readyState<2||total()>=3)return;
    if(Math.abs(video.videoWidth/video.videoHeight-canvas.width/canvas.height)>.02){
      fail('Camera orientation changed. Restart and calibrate again.');return;
    }
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(video,0,0,canvas.width,canvas.height);
    if(phase==='setup'){points.forEach(p=>mark(ctx,...p));return;}
    if(phase==='ready')return;
    frame=rectify(canvas,points);
    if(phase==='arming'){
      steady=previous&&changes(previous,frame)<45?steady+1:0;
      previous=frame;
      if(steady>=3){watch();render();}
      return;
    }
    const count=changes(base,frame);
    steady=count>=20&&changes(previous,frame)<Math.max(14,count*.08)?steady+1:0;
    previous=frame;
    if(steady<2)return;
    if(count>4000){points=[];phase='setup';notify('Board moved or obstructed. Recalibrate before throwing.');render();return;}
    const tips=suggestTips(base,frame);
    if(clearTip(tips,points,count)){record(tips[0].hit);return;}
    review(tips.length===1?tips[0]:null);
  }
  function review(candidate){
    phase='review';tip=candidate;
    if(tip)mark(canvas.getContext('2d'),...project(homography(CARDINALS,points),tip.x,tip.y));
    render();
  }
  function controls(){
    const full=total()>=3;
    const message=full?'Check all three scores and confirm your turn.':{
      off:'Mount the phone securely with the entire board in view. Use steady lighting and a straight view. Video stays on this device.',
      starting:'Waiting for camera access…',
      setup:'Tap the outer double ring at '+['12 o’clock (20)','3 o’clock (6)','6 o’clock (3)','9 o’clock (11)'][points.length]+'.',
      ready:'Remove any darts from the last turn. Keep the phone still and start before throwing.',
      arming:'Hold still. Waiting for the board to settle…',
      watch:'Watching for dart '+(total()+1)+' · Wait for the score before throwing again.',
      review:'Unclear throw · Check the angle. Tap the entry point on the frozen image or use Keypad. Ignore any change that wasn’t a throw.'
    }[phase];
    let actions='';
    if(!full){
      if(phase==='off')actions=button('start','Start camera');
      if(phase==='ready')actions=button('arm','Board ready');
      if(phase==='watch')actions=button('check','Throw missed by camera');
      if(phase==='review')actions=(tip?button('accept','Use '+tip.hit.label):'')+button('ignore','Ignore change');
      if(['watch','review'].includes(phase))actions+=button('miss','Miss');
      if(canvas)actions+=button('reset','Recalibrate');
    }
    if(video)actions+=button('stop','Stop camera');
    return '<div class="feedback" role="status">'+message+'</div><div id="monitor"></div><div class="small-row">'+actions+'</div><p class="small">Live scoring is experimental. Verify scores before confirming.</p>';
  }
  function action(key){
    if(key==='start')return start();
    if(key==='stop')stop();
    if(key==='reset'){points=[];phase='setup';}
    if(key==='arm'){phase='arming';previous=null;steady=0;}
    if(key==='check')return review(null);
    if(key==='accept')return record(tip.hit);
    if(key==='miss')return record(hit(0));
    if(key==='ignore')watch();
    render();
  }
  return {controls,action,stop,mount(){if(canvas)document.querySelector('#monitor').append(canvas);},
    pending:()=>phase==='review',next(){if(points.length===4)ready();}};
}
