const KEY='smart-darts:v1';
export const normalizeName=name=>name.normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase('en');
export function emptyData(){return {version:1,players:[],matches:[],active:null,undo:null};}
export function load(){
  try{const raw=localStorage.getItem(KEY);if(raw){const d=JSON.parse(raw);if(d.version===1&&Array.isArray(d.players)&&Array.isArray(d.matches))return d;}}catch{}
  return emptyData();
}
export function save(db){try{localStorage.setItem(KEY,JSON.stringify(db));return true;}catch{return false;}}
export function createPlayer(db,name){
  name=name.normalize('NFKC').trim().replace(/\s+/g,' ');
  if(!name||name.length>40)throw Error('Use a name between 1 and 40 characters.');
  if(db.players.some(p=>normalizeName(p.name)===normalizeName(name)))throw Error('That name is already registered. Select the existing player.');
  const p={id:globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2),name,created:new Date().toISOString()};
  db.players.push(p);return p;
}
export function playerStats(db,id,game='all'){
  const matches=db.matches.filter(m=>m.players.some(p=>p.id===id)&&(game==='all'||m.settings.game===game));
  const result={matches:matches.length,wins:0,draws:0,legs:0,turns:0,darts:0,scored:0,threeDartAverage:0,bestTurn:0,bestCheckout:0,centuries:0,max180:0,busts:0,x01Darts:0,x01Points:0,byGame:{},hits:{}};
  for(const m of matches){
    const g=m.settings.game,o=result.byGame[g]||={played:0,wins:0};o.played++;
    if(m.winner===id){result.wins++;o.wins++;}
    if(m.status==='tie'&&m.tieLeaders.includes(id))result.draws++;
    result.legs+=m.players.find(p=>p.id===id).legs;
    for(const t of m.log.filter(t=>t.playerId===id)){
      result.turns++;result.darts+=t.darts.length;result.scored+=t.points;
      if(['301','501','701'].includes(g)){result.x01Darts+=t.darts.length;result.x01Points+=t.points;result.bestTurn=Math.max(result.bestTurn,t.points);if(t.points>=100)result.centuries++;if(t.points===180)result.max180++;if(t.checkout)result.bestCheckout=Math.max(result.bestCheckout,t.points);if(t.bust)result.busts++;}
      for(const d of t.darts)result.hits[d.label]=(result.hits[d.label]||0)+1;
    }
  }
  result.threeDartAverage=result.x01Darts?3*result.x01Points/result.x01Darts:0;
  return result;
}
export function archive(db){
  if(!db.active||!['complete','tie'].includes(db.active.status))return;
  if(!db.matches.some(m=>m.id===db.active.id))db.matches.push(structuredClone(db.active));
}
export function validateBackup(d){
  if(d?.version!==1||!Array.isArray(d.players)||!Array.isArray(d.matches))throw Error('This is not a Smart Darts backup.');
  const ids=new Set(),names=new Set();
  for(const p of d.players){if(typeof p.id!=='string'||typeof p.name!=='string'||!normalizeName(p.name)||ids.has(p.id)||names.has(normalizeName(p.name)))throw Error('Backup has invalid or duplicate players.');ids.add(p.id);names.add(normalizeName(p.name));}
  for(const m of d.matches){if(!m.id||!Array.isArray(m.players)||!m.players.every(p=>ids.has(p.id))||!Array.isArray(m.log)||!['complete','tie'].includes(m.status))throw Error('Backup has invalid match records.');}
  return {...emptyData(),players:d.players,matches:d.matches};
}
