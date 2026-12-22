import {hit} from './board.js';
export const GAMES=[
  {id:'501',name:'501',description:'Countdown · tournament classic'},
  {id:'301',name:'301',description:'Short countdown'},
  {id:'701',name:'701',description:'Extended countdown'},
  {id:'cricket',name:'Cricket',description:'Close 15–20 and bull'},
  {id:'around',name:'Around the Clock',description:'Hit 1–20 in order'},
  {id:'shanghai',name:'Shanghai',description:'7 rounds · S/D/T'},
  {id:'killer',name:'Killer',description:'3 lives · eliminate rivals'},
  {id:'countup',name:'Count-Up',description:'8 rounds · highest score'}
];
export const targets=[20,19,18,17,16,15,25];
export const isX01=g=>['301','501','701'].includes(g);
export const defaults={game:'501',start:'single',finish:'double',legs:1,rounds:8};
const clone=x=>JSON.parse(JSON.stringify(x));
export function createMatch(players,options={}){
  const settings={...defaults,...options};
  if(!GAMES.some(g=>g.id===settings.game))throw Error('Unknown game');
  if(!players.length||new Set(players.map(p=>p.id)).size!==players.length)throw Error('Select unique players');
  if(settings.game==='killer'&&(players.length<2||players.length>20))throw Error('Killer requires 2–20 players');
  return {version:1,id:globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2),settings,players:players.map(p=>({id:p.id,name:p.name,legs:0})),leg:1,active:0,round:1,status:'playing',winner:null,log:[],created:new Date().toISOString(),state:initialState(players,settings)};
}
function initialState(players,s){return players.map((_,i)=>({remaining:isX01(s.game)?Number(s.game):0,opened:s.start!=='double',points:0,marks:Object.fromEntries(targets.map(n=>[n,0])),target:1,alive:true,lives:3,number:i+1,killer:false}));}
export function assignKiller(match,index,n){
  if(match.settings.game!=='killer'||match.log.length||!Number.isInteger(n)||n<1||n>20||!match.state[index])throw Error('Invalid Killer assignment');
  if(match.state.some((s,i)=>i!==index&&s.number===n))throw Error('Each player needs a different number');
  match.state[index].number=n;
}
const canFinish=(dart,rule)=>rule==='single'||(rule==='double'&&dart.m===2)||(rule==='master'&&(dart.m===2||dart.m===3));
function legWin(m,i){m.players[i].legs++;const need=Math.floor(m.settings.legs/2)+1;
  if(m.players[i].legs>=need){m.status='complete';m.winner=m.players[i].id;}else{m.status='leg-complete';m.legWinner=m.players[i].id;}
}
function advance(m){
  const prev=m.active;
  let next=prev;
  do{next=(next+1)%m.players.length;if(next===0)m.round++;}while(m.settings.game==='killer'&&!m.state[next].alive&&next!==prev);
  m.active=next;
}
export function submitTurn(input,darts){
  if(input.status!=='playing')throw Error('Game is not in progress');
  if(!Array.isArray(darts)||darts.length<1||darts.length>3)throw Error('Enter one to three darts');
  darts=darts.map(d=>hit(d.n,d.m));
  const m=clone(input), i=m.active, p=m.state[i], g=m.settings.game, start=clone(p), round=m.round;
  let used=[],points=0,bust=false,won=false,note='';
  if(isX01(g)){
    for(const d of darts){
      used.push(d);
      if(!p.opened){if(d.m!==2)continue;p.opened=true;}
      const remain=p.remaining-d.value;
      if(remain<0||(remain===1&&m.settings.finish!=='single')||(remain===0&&!canFinish(d,m.settings.finish))){bust=true;m.state[i]=start;points=0;note='Bust — score restored';break;}
      p.remaining=remain;points+=d.value;
      if(remain===0){won=true;note='Checkout';break;}
    }
  }else if(g==='cricket'){
    for(const d of darts){
      used.push(d);if(!targets.includes(d.n))continue;
      const before=p.marks[d.n];p.marks[d.n]=Math.min(3,before+d.m);
      const extra=Math.max(0,before+d.m-3);
      if(m.state.some((o,j)=>j!==i&&o.marks[d.n]<3)){p.points+=extra*d.n;points+=extra*d.n;}
      if(targets.every(n=>p.marks[n]===3)&&m.state.every(o=>p.points>=o.points)){won=true;note='All targets closed';break;}
    }
  }else if(g==='around'){
    for(const d of darts){used.push(d);if(d.n===p.target){p.target++;points++;if(p.target===21){won=true;note='All 20 numbers hit';break;}}}
  }else if(g==='shanghai'){
    const mult=new Set();
    for(const d of darts){used.push(d);if(d.n===round){p.points+=d.value;points+=d.value;mult.add(d.m);}if(mult.size===3){won=true;note='Shanghai!';break;}}
  }else if(g==='killer'){
    for(const d of darts){used.push(d);if(d.m!==2||!d.n||d.n===25)continue;
      if(d.n===p.number){p.killer=true;continue;}
      if(!p.killer)continue;
      const j=m.state.findIndex(s=>s.number===d.n&&s.alive);
      if(j>=0){m.state[j].lives--;points++;if(m.state[j].lives<=0)m.state[j].alive=false;}
      if(m.state.filter(s=>s.alive).length===1){won=true;note='Last player standing';break;}
    }
  }else if(g==='countup'){
    for(const d of darts){used.push(d);points+=d.value;p.points+=d.value;}
  }
  m.log.push({playerId:m.players[i].id,playerName:m.players[i].name,leg:m.leg,round,darts:used,points,bust,note,checkout:won&&isX01(g),before:start.remaining,after:m.state[i].remaining});
  if(won){legWin(m,i);return m;}
  advance(m);
  const limit=g==='shanghai'?7:g==='countup'?m.settings.rounds:Infinity;
  if(m.round>limit){
    const high=Math.max(...m.state.map(s=>s.points)), leaders=m.state.map((s,j)=>s.points===high?j:-1).filter(j=>j>=0);
    if(leaders.length===1){legWin(m,leaders[0]);}else{m.status='tie';m.tieLeaders=leaders.map(j=>m.players[j].id);}
  }
  return m;
}
export function nextLeg(input){
  if(input.status!=='leg-complete')throw Error('Leg has not ended');
  const m=clone(input);m.leg++;m.round=1;m.active=0;
  const previous=m.state;m.state=initialState(m.players,m.settings);if(m.settings.game==='killer')m.state.forEach((s,i)=>s.number=previous[i].number);
  m.status='playing';m.legWinner=null;return m;
}
export function checkoutSuggestions(remaining,rule='double'){
  if(remaining<1||remaining>180)return [];
  const all=[hit(25,2),...Array.from({length:20},(_,i)=>hit(20-i,3)),...Array.from({length:20},(_,i)=>hit(20-i,2)),hit(25),...Array.from({length:20},(_,i)=>hit(20-i))];
  const finish=all.filter(d=>canFinish(d,rule));
  const result=[];
  for(let k=1;k<=3;k++){
    const walk=(left,path)=>{
      if(result.length>=3)return;
      if(path.length===k-1){const last=finish.find(d=>d.value===left);if(last)result.push([...path,last].map(d=>d.label).join(' · '));return;}
      for(const d of all)if(d.value<left){walk(left-d.value,[...path,d]);if(result.length>=3)break;}
    };
    walk(remaining,[]);if(result.length)break;
  }
  return result;
}
