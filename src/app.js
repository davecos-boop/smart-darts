import {monitor} from './monitor.js';
import {GAMES,defaults,isX01,createMatch,submitTurn,nextLeg,checkoutSuggestions,targets} from './rules.js';
import {hit,drawBoard,boardPoint,scorePoint,homography,project,CARDINALS,validCalibration} from './board.js';
import {load,save,createPlayer,playerStats,archive,validateBackup} from './storage.js';
import {rectify,suggestTips} from './vision.js';

const app=document.querySelector('#app'), db=load();
let settings={...defaults}, selected=[], draft=[], boardMarks=[], mode='board', multiplier=1, profile=null, filter='all';
let photo=null, calibration=[], mapping=null, photoMarks=[], reference=null, referenceMode=false, visionNote='', photoZoom=1, toastTimer;
const live=monitor(render,addDart,()=>draft.length,notify);
function suspendCamera(){live.stop();if(mode==='live')render();}
window.addEventListener('pagehide',suspendCamera);
document.addEventListener('visibilitychange',()=>{if(document.hidden)suspendCamera();});
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const name=id=>db.players.find(p=>p.id===id)?.name||'Player';
const gameName=id=>GAMES.find(g=>g.id===id)?.name||id;
const initials=n=>n.trim().slice(0,2).toUpperCase();
function notify(message){const t=document.querySelector('#toast');t.textContent=message;t.classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('visible'),3600);}
function persist(){const ok=save(db);const el=document.querySelector('#save-status');el.innerHTML=ok?'<i></i> Saved on device':'Storage unavailable';if(!ok)notify('Could not save. Export a backup before closing.');}
function navigate(page){if(location.hash==='#'+page)render();else location.hash=page;}
function resetInput(){live.next();draft=[];boardMarks=[];photoMarks=[];photo=null;calibration=[];mapping=null;referenceMode=false;visionNote='';photoZoom=1;multiplier=1;}
function route(){return ['setup','play','players','history'].includes(location.hash.slice(1))?location.hash.slice(1):'setup';}
function render(){
  const page=route();if(page!=='play'||mode!=='live'||db.active?.status!=='playing')live.stop();document.querySelectorAll('[data-nav]').forEach(a=>a.classList.toggle('active',a.dataset.nav===page));
  if(page==='setup')renderSetup();else if(page==='play')renderPlay();else if(page==='players')renderPlayers();else renderHistory();
}
function renderSetup(){
  app.innerHTML=`<section class="hero"><div><div class="eyebrow">Game setup</div><h1>Ready to throw?</h1><p>Choose your game and who's playing.</p></div><div class="big-icon" aria-hidden="true">◎</div></section>
  ${db.active?.status==='playing'||db.active?.status==='leg-complete'?'<button class="wide accent" data-go="play">Resume current match →</button>':''}
  <section class="panel"><div class="section-title"><h2>Game type</h2></div><div class="games">${GAMES.map(g=>`<button class="game ${settings.game===g.id?'selected':''}" data-game="${g.id}"><b>${g.name}</b><small>${g.description}</small></button>`).join('')}</div></section>
  <section class="panel"><div class="section-title"><h2>Players</h2><small>${selected.length} selected</small></div>
  <div class="players-list">${selected.map((id,i)=>`<div class="player-row"><span class="avatar">${esc(initials(name(id)))}</span><div class="name"><b>${esc(name(id))}</b><br><small>Throw order ${i+1}</small></div><button data-unselect="${esc(id)}" aria-label="Remove player">×</button></div>`).join('')||'<p class="small">Add a player or choose someone who has played before.</p>'}</div>
  <select id="return-player" aria-label="Select returning player"><option value="">Select returning player…</option>${db.players.filter(p=>!selected.includes(p.id)).map(p=>`<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select>
  <form id="new-player" class="row"><input name="name" maxlength="40" placeholder="New unique player name" required autocomplete="off"><button type="submit">Add</button></form></section>
  <section class="panel"><h2>Rules</h2><div class="settings">
  ${isX01(settings.game)?`<label>Start<select data-setting="start"><option value="single" ${settings.start==='single'?'selected':''}>Single in</option><option value="double" ${settings.start==='double'?'selected':''}>Double in</option></select></label><label>Finish<select data-setting="finish"><option value="double" ${settings.finish==='double'?'selected':''}>Double out</option><option value="single" ${settings.finish==='single'?'selected':''}>Single out</option><option value="master" ${settings.finish==='master'?'selected':''}>Master out</option></select></label>`:''}
  <label>Best of legs<select data-setting="legs">${[1,3,5,7].map(n=>`<option value="${n}" ${settings.legs===n?'selected':''}>${n} leg${n>1?'s':''}</option>`).join('')}</select></label>
  ${settings.game==='countup'?`<label>Rounds<select data-setting="rounds">${[5,8,10,20].map(n=>`<option value="${n}" ${settings.rounds===n?'selected':''}>${n}</option>`).join('')}</select></label>`:''}
  </div><p class="small">${settings.game==='killer'?'Each player receives a unique number (1–20), starts with 3 lives, and must hit their own double before attacking rivals’ doubles.':settings.game==='shanghai'?'Seven rounds. Score only the current round’s number; a single, double and triple in one turn wins instantly.':settings.game==='around'?'Hit 1 through 20 in order. Any double or triple counts as one target.':settings.game==='cricket'?'Close each of 15–20 and bull with three marks, and equal or exceed all opponents’ scores.':settings.game==='countup'?'Highest total after the chosen number of rounds wins. Tied leaders record a draw.':'A bust restores the score at the start of the turn. Confirm darts in throwing order.'}</p></section>
  <button class="primary wide" data-action="start" ${!selected.length||(settings.game==='killer'&&selected.length<2)?'disabled':''}>Start ${gameName(settings.game)} →</button>`;
}
function scoreDisplay(m,i){const s=m.state[i],g=m.settings.game;if(isX01(g))return s.remaining;if(g==='around')return s.target===21?'DONE':s.target;if(g==='killer')return s.alive?s.lives+' ♥':'OUT';return s.points;}
function scoreSub(m,i){const s=m.state[i],g=m.settings.game;if(isX01(g))return s.opened?'remaining':'not opened';if(g==='around')return 'next target';if(g==='killer')return 'No. '+s.number+(s.killer?' · Killer':'');return 'points';}
function renderPlay(){
  const m=db.active;if(!m){app.innerHTML='<section class="panel empty"><h1>No match yet</h1><p>Choose a game and players to get started.</p><button class="primary" data-go="setup">Start new game</button></section>';return;}
  const p=m.players[m.active], g=m.settings.game;
  const winner=m.status==='complete'?name(m.winner):m.status==='leg-complete'?name(m.legWinner):null;
  const log=m.log.at(-1), finished=m.status!=='playing';
  let check=isX01(g)&&m.state[m.active].opened?checkoutSuggestions(m.state[m.active].remaining,m.settings.finish)[0]:'';
  app.innerHTML=`<section class="hero"><div><div class="eyebrow">${gameName(g)} · Leg ${m.leg} / ${m.settings.legs}</div><h1>${finished?(m.status==='tie'?'Draw':esc(winner)+' wins!'):esc(p.name)+"’s turn"}</h1><p>${finished?'':g==='shanghai'?'Round '+m.round+' · Aim for '+m.round:'Round '+m.round+(isX01(g)?' · '+m.settings.finish+' out':'')}</p></div></section>
  <div class="scoreboard">${m.players.map((p,i)=>`<div class="scorecard ${!finished&&i===m.active?'active':''}"><div class="name">${esc(p.name)}</div><div class="score">${scoreDisplay(m,i)}</div><small>${scoreSub(m,i)} · ${p.legs} leg${p.legs===1?'':'s'}</small>${g==='cricket'?'<div class="cricket-grid">'+targets.map(n=>`<div>${n===25?'B':n}<br><b>${m.state[i].marks[n]===3?'✓':m.state[i].marks[n]}</b></div>`).join('')+'</div>':''}</div>`).join('')}</div>
  ${finished?`<section class="panel"><h2>${m.status==='tie'?'Tied leaders: '+m.tieLeaders.map(id=>esc(name(id))).join(', '):m.status==='complete'?'Match complete':'Leg complete'}</h2><p>${m.status==='leg-complete'?'Continue to the next leg.':'Results are saved in player history.'}</p><button class="primary" data-action="${m.status==='leg-complete'?'next-leg':'finish'}">${m.status==='leg-complete'?'Next leg →':'New game →'}</button><button data-action="undo" ${db.undo?'':'disabled'}>Undo last turn</button></section>`:`
  ${check?`<div class="panel"><div class="spread"><small>Suggested checkout</small><b class="hint">${esc(check)}</b></div></div>`:''}
  <section class="panel"><div class="spread"><h2>Enter darts</h2><div class="turn-total">${draft.reduce((a,d)=>a+d.value,0)}</div></div>
  <div class="dart-slots">${[0,1,2].map(i=>`<button class="dart-slot ${draft[i]?'filled':''}" ${draft[i]?'data-remove-dart="'+i+'"':'disabled'} aria-label="${draft[i]?'Remove dart '+(i+1):'Dart '+(i+1)}"><small>DART ${i+1}</small><b>${draft[i]?draft[i].label:'—'}</b></button>`).join('')}</div>
  ${draft.length>1?`<div class="small-row">${draft.slice(1).map((_,i)=>`<button data-swap="${i+1}">⇄ ${i+1} & ${i+2}</button>`).join('')}<small>Confirm throwing order.</small></div>`:''}
  <div class="segmented">${[['photo','Photo'],['live','Live'],['board','Dartboard'],['keypad','Keypad']].map(([id,label])=>`<button data-mode="${id}" class="${mode===id?'selected':''}">${label}</button>`).join('')}</div>
  ${mode==='live'?live.controls():mode==='photo'?photoControls():mode==='board'?'<p class="small">Tap the dart entry point. Tap a dart above to remove it.</p><div class="board-wrap"><canvas id="board" width="640" height="640" aria-label="Interactive dartboard"></canvas></div>':keypad()}
  <button class="primary wide" data-action="submit" ${draft.length&&!live.pending()?'':'disabled'}>Confirm turn · ${draft.reduce((a,d)=>a+d.value,0)} points →</button>
  <div class="row"><button class="ghost wide" data-action="clear" ${draft.length?'':'disabled'}>Clear darts</button><button class="ghost wide" data-action="undo" ${db.undo?'':'disabled'}>Undo last turn</button></div></section>`}
  ${log?`<section class="panel"><div class="spread"><h2>Last turn</h2><small>${esc(log.playerName)}</small></div><div class="spread"><span>${log.darts.map(d=>d.label).join(' · ')}</span><b>${log.bust?'BUST':log.points+' pts'}</b></div>${log.note?`<div class="hint">${esc(log.note)}</div>`:''}</section>`:''}`;
  if(!finished&&mode==='board'){const c=document.querySelector('#board');drawBoard(c,boardMarks.filter(Boolean));c.onclick=e=>{const [x,y]=canvasCoordinates(c,e);const pt=boardPoint(c,x,y);addDart(scorePoint(...pt),pt,null);};}
  if(!finished&&mode==='live')live.mount();
  if(!finished&&mode==='photo'&&photo)renderPhotoCanvas();
}
function keypad(){return `<div class="segmented">${[[1,'Single'],[2,'Double'],[3,'Triple']].map(([n,label])=>`<button data-mult="${n}" class="${multiplier===n?'selected':''}">${label}</button>`).join('')}</div><div class="numbers">${Array.from({length:20},(_,i)=>`<button data-num="${i+1}">${i+1}</button>`).join('')}</div><div class="segmented"><button data-hit="25">25</button><button data-hit="50">Bull</button><button data-hit="0">Miss</button></div>`;}
function photoControls(){
  return `<div class="photo-actions"><button class="accent" data-action="capture">${photo?'Retake photo':'Take photo'}</button><button data-action="pick-photo">Upload photo</button></div>
  <input id="camera-input" class="hidden" type="file" accept="image/*" capture="environment"><input id="gallery-input" class="hidden" type="file" accept="image/*">
  ${!photo?`<p class="small">Photograph the entire board from as straight on as possible after the turn. Then mark the four calibration points and tap each dart tip.</p><button class="ghost" data-action="reference">${reference?'Replace empty-board reference':'Capture empty-board reference (optional)'}</button>${reference?'<p class="hint">Empty-board reference ready · experimental suggestions available after calibration.</p>':''}`:''}
  ${photo?`<div class="feedback" id="photo-guide">${calibration.length<4?'Tap outer edge of the double ring at '+['12 o’clock (20)','3 o’clock (6)','6 o’clock (3)','9 o’clock (11)'][calibration.length]+'.':referenceMode?'Empty board calibrated. Save it as a reference.':'Calibrated. Tap the point where each dart enters the board, in throwing order.'}</div><div class="board-wrap photo-wrap"><canvas id="photo-canvas" aria-label="Dartboard photograph"></canvas></div><div class="small-row"><button data-action="recalibrate">Recalibrate</button><button data-action="zoom">Zoom ${photoZoom}×</button>${calibration.length===4?(referenceMode?'<button class="primary" data-action="save-reference">Save empty-board reference</button>':reference?'<button data-action="suggest">Experimental tip suggestions</button>':''):''}<button data-hit="0">Miss</button></div>${visionNote?`<div class="feedback">${esc(visionNote)}</div>`:''}`:''}`;
}
function canvasCoordinates(c,e){const r=c.getBoundingClientRect();return [(e.clientX-r.left)*c.width/r.width,(e.clientY-r.top)*c.height/r.height];}
function renderPhotoCanvas(){
  const c=document.querySelector('#photo-canvas');if(!c||!photo)return;c.width=photo.width;c.height=photo.height;c.style.width=photoZoom*100+"%";c.style.maxWidth="none";
  const ctx=c.getContext('2d');ctx.drawImage(photo,0,0);
  const mark=(x,y,n,color)=>{ctx.beginPath();ctx.arc(x,y,Math.max(7,c.width*.012),0,Math.PI*2);ctx.strokeStyle=color;ctx.lineWidth=Math.max(2,c.width*.003);ctx.stroke();ctx.fillStyle=color;ctx.font='bold '+Math.round(c.width*.023)+'px sans-serif';ctx.fillText(n,x+12,y-8);};
  calibration.forEach((v,i)=>mark(...v,i+1,'#a6e2ae'));photoMarks.forEach((v,i)=>{if(v)mark(...v,i+1,'#eab35d');});
  c.onclick=e=>{const pt=canvasCoordinates(c,e);if(calibration.length<4){calibration.push(pt);
    if(calibration.length===4){try{if(!validCalibration(calibration))throw Error('Use four points around the double ring, in the indicated order.');mapping=homography(calibration,CARDINALS);}catch(err){calibration=[];mapping=null;notify(err.message);}}
    render();return;}
    if(referenceMode)return;const normalized=project(mapping,...pt);addDart(scorePoint(...normalized),null,pt);
  };
}
async function loadPhoto(file){
  if(!file)return;
  const url=URL.createObjectURL(file);
  try{
    const img=new Image();img.src=url;await img.decode();
    const scale=Math.min(1,1400/Math.max(img.naturalWidth,img.naturalHeight));
    const canvas=document.createElement('canvas');canvas.width=Math.round(img.naturalWidth*scale);canvas.height=Math.round(img.naturalHeight*scale);canvas.getContext('2d',{willReadFrequently:true}).drawImage(img,0,0,canvas.width,canvas.height);
    photo=canvas;calibration=[];mapping=null;photoMarks=draft.map(()=>null);visionNote='';photoZoom=1;render();
  }catch{notify('Could not open that picture. Take another photo or use the keypad.');}finally{URL.revokeObjectURL(url);}
}
function addDart(d,b=null,p=null){if(draft.length>=3){notify('Three darts entered. Remove a dart to change it.');return;}draft.push(d);boardMarks.push(b);photoMarks.push(p);render();}
function renderPlayers(){
  const p=db.players.find(p=>p.id===profile);
  app.innerHTML=`<section class="hero"><div><div class="eyebrow">Player database</div><h1>${p?esc(p.name):'Players'}</h1><p>${p?'Career statistics and personal records.':'Unique names. Lifetime statistics.'}</p></div></section>
  ${p?profileView(p):`<section class="panel"><h2>Register a player</h2><form id="new-player" class="row"><input name="name" maxlength="40" required placeholder="Unique player name"><button type="submit">Add</button></form></section><section class="panel"><h2>Registered players</h2>${db.players.map(p=>{const s=playerStats(db,p.id);return `<button class="player-row" data-profile="${esc(p.id)}"><span class="avatar">${esc(initials(p.name))}</span><div class="name"><b>${esc(p.name)}</b><br><small>${s.matches} match${s.matches===1?'':'es'} · ${s.wins} wins</small></div>›</button>`;}).join('')||'<p>No players registered yet.</p>'}</section>`}
  <section class="panel"><h2>Data & backup</h2><p class="small">Profiles and matches are saved on this browser. Export them to back up your scores or transfer to another device. Import replaces saved data.</p><div class="row"><button class="wide" data-action="export">Export JSON</button><button class="wide" data-action="import">Import JSON</button></div><input id="import-file" class="hidden" type="file" accept=".json,application/json"></section>`;
}
function profileView(p){
  const s=playerStats(db,p.id,filter), entries=[['Matches',s.matches],['Wins',s.wins],['Win rate',s.matches?Math.round(s.wins/s.matches*100)+'%':'—'],['Legs won',s.legs],['3-dart avg',s.x01Darts?s.threeDartAverage.toFixed(1):'—'],['Best turn',s.bestTurn||'—'],['Best checkout',s.bestCheckout||'—'],['180s',s.max180],['Darts thrown',s.darts],['Busts',s.busts],['100+ turns',s.centuries],['Draws',s.draws]];
  const games=Object.entries(s.byGame);
  const opponents=db.players.filter(q=>q.id!==p.id).map(q=>{const records=db.matches.filter(m=>m.players.some(x=>x.id===p.id)&&m.players.some(x=>x.id===q.id)&&(filter==='all'||m.settings.game===filter));return [q.name,records.length,records.filter(m=>m.winner===p.id).length,records.filter(m=>m.winner===q.id).length];}).filter(x=>x[1]).sort((a,b)=>b[1]-a[1]);
  return `<button data-action="close-profile">← All players</button><section class="panel"><div class="spread"><h2>Overview</h2><select id="stats-filter" aria-label="Filter stats by game" style="width:auto"><option value="all">All games</option>${GAMES.map(g=>`<option value="${g.id}" ${filter===g.id?'selected':''}>${g.name}</option>`).join('')}</select></div><div class="stats-grid">${entries.map(([label,value])=>`<div class="stat"><small>${label}</small><b>${value}</b></div>`).join('')}</div><small>3-dart average, best turn and checkout are X01-only. Completed matches only.</small></section>
  <section class="panel"><h2>Games played</h2>${games.map(([g,v])=>`<div class="spread"><span>${gameName(g)}</span><b>${v.wins} / ${v.played} wins</b></div>`).join('')||'<p>No completed matches.</p>'}</section>
  <section class="panel"><h2>Head-to-head</h2>${opponents.map(([n,played,w,l])=>`<div class="match-line"><b>${esc(n)}</b><small>${played} shared matches · ${w} wins · ${l} opponent wins</small></div>`).join('')||'<p>No shared matches yet.</p>'}</section>
  <section class="panel"><h2>Most-hit segments</h2>${Object.entries(s.hits).sort((a,b)=>b[1]-a[1]).slice(0,8).map(([k,v])=>`<div class="spread"><span>${esc(k)}</span><b>${v}</b></div>`).join('')||'<p>No darts recorded.</p>'}</section>`;
}
function renderHistory(){
  const list=[...db.matches].reverse();
  app.innerHTML=`<section class="hero"><div><div class="eyebrow">Match records</div><h1>History</h1><p>${list.length} completed match${list.length===1?'':'es'}.</p></div></section><section class="panel"><h2>Results</h2>${list.map(m=>`<details class="match-line"><summary><b>${gameName(m.settings.game)} · ${m.winner?esc(name(m.winner))+' won':'Draw'}</b> <small>${new Date(m.created).toLocaleDateString()}</small></summary><p class="small">${m.players.map(p=>esc(p.name)+' ('+p.legs+' legs)').join(' · ')}</p>${m.log.map(t=>`<div class="spread"><small>${esc(t.playerName)} · ${t.darts.map(d=>d.label).join(' ')}</small><b>${t.bust?'Bust':t.points}</b></div>`).join('')}</details>`).join('')||'<p>No completed matches yet.</p>'}</section>`;
}
app.addEventListener('submit',e=>{if(e.target.id!=='new-player')return;e.preventDefault();try{const p=createPlayer(db,new FormData(e.target).get('name'));if(route()==='setup')selected.push(p.id);persist();render();notify(p.name+' added.');}catch(err){notify(err.message);}});
app.addEventListener('change',async e=>{const t=e.target;if(t.id==='return-player'&&t.value){selected.push(t.value);render();}else if(t.dataset.setting){const k=t.dataset.setting;settings[k]=['legs','rounds'].includes(k)?Number(t.value):t.value;}else if(t.id==='camera-input'||t.id==='gallery-input'){await loadPhoto(t.files[0]);}else if(t.id==='stats-filter'){filter=t.value;render();}else if(t.id==='import-file'&&t.files[0]){try{const incoming=validateBackup(JSON.parse(await t.files[0].text()));if(confirm('Replace all saved players and matches with this backup?')){Object.assign(db,incoming);selected=[];profile=null;persist();render();notify('Backup imported.');}}catch(err){notify(err.message);}}});
app.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b||b.disabled)return;
  if(b.dataset.go){navigate(b.dataset.go);return;}
  if(b.dataset.game){settings.game=b.dataset.game;render();return;}
  if(b.dataset.unselect){selected=selected.filter(id=>id!==b.dataset.unselect);render();return;}
  if(b.dataset.live){live.action(b.dataset.live);return;}
  if(b.dataset.mode){mode=b.dataset.mode;if(mode!=='photo')referenceMode=false;render();return;}
  if(b.dataset.profile){profile=b.dataset.profile;filter='all';render();return;}
  if(b.dataset.mult){multiplier=Number(b.dataset.mult);render();return;}
  if(b.dataset.num){addDart(hit(Number(b.dataset.num),multiplier));return;}
  if(b.dataset.hit){const v=Number(b.dataset.hit);addDart(v===50?hit(25,2):v===25?hit(25):hit(0));return;}
  if(b.dataset.removeDart!==undefined){const i=Number(b.dataset.removeDart);draft.splice(i,1);boardMarks.splice(i,1);photoMarks.splice(i,1);render();return;}
  if(b.dataset.swap){const i=Number(b.dataset.swap);for(const arr of [draft,boardMarks,photoMarks])[arr[i-1],arr[i]]=[arr[i],arr[i-1]];render();return;}
  const action=b.dataset.action;if(!action)return;
  try{
    if(action==='start'){
      if(db.active&&['playing','leg-complete'].includes(db.active.status)&&!confirm('End the unfinished match and start a new one?'))return;
      db.active=createMatch(selected.map(id=>db.players.find(p=>p.id===id)),settings);db.undo=null;reference=null;resetInput();mode='photo';persist();navigate('play');
    }else if(action==='submit'){
      if(referenceMode){notify('Save or retake the empty-board reference before scoring.');return;}
      if(visionNote.startsWith('Experimental')&&!confirm('Have you verified each suggested dart tip and the throwing order?'))return;
      const next=submitTurn(db.active,draft);db.undo=structuredClone(db.active);db.active=next;archive(db);persist();resetInput();render();
    }else if(action==='next-leg'){db.active=nextLeg(db.active);db.undo=null;resetInput();persist();render();}
    else if(action==='finish'){archive(db);db.active=null;db.undo=null;resetInput();persist();navigate('setup');}
    else if(action==='undo'){if(!db.undo)return;db.matches=db.matches.filter(m=>m.id!==db.active.id);db.active=db.undo;db.undo=null;resetInput();persist();render();notify('Last turn undone.');}
    else if(action==='clear'){live.next();draft=[];boardMarks=[];photoMarks=[];visionNote='';render();}
    else if(action==='capture'||action==='pick-photo'){referenceMode=false;document.querySelector(action==='capture'?'#camera-input':'#gallery-input').click();}
    else if(action==='reference'){referenceMode=true;document.querySelector('#camera-input').click();}
    else if(action==='zoom'){photoZoom=photoZoom===3?1:photoZoom+1;render();}
    else if(action==='recalibrate'){calibration=[];mapping=null;photoMarks=draft.map(()=>null);visionNote='';photoZoom=1;render();}
    else if(action==='save-reference'){reference=rectify(photo,calibration);referenceMode=false;photo=null;calibration=[];mapping=null;render();notify('Empty-board reference saved for this match.');}
    else if(action==='suggest'){
      if(draft.length&&!confirm('Replace entered darts with experimental suggestions?'))return;
      const suggestions=suggestTips(reference,rectify(photo,calibration));draft=suggestions.map(s=>s.hit);boardMarks=suggestions.map(s=>[s.x,s.y]);const inv=homography(CARDINALS,calibration);photoMarks=suggestions.map(s=>project(inv,s.x,s.y));visionNote=suggestions.length?'Experimental suggestions: these may be incorrect. Remove or reorder them and tap the actual dart tips before confirming.':'No reliable changed regions found. Tap the actual dart tips manually.';render();
    }else if(action==='close-profile'){profile=null;render();}
    else if(action==='export'){const blob=new Blob([JSON.stringify({version:1,players:db.players,matches:db.matches},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='smart-darts-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}
    else if(action==='import'){document.querySelector('#import-file').click();}
  }catch(err){notify(err.message);}
});
window.addEventListener('hashchange',render);
if(!location.hash&&db.active)location.hash='#play';render();
if('serviceWorker'in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('./sw.js').catch(()=>{});
