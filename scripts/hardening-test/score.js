process.env.STRICT='1';
const assert=require('assert'); const {ctx,book}=require('./gasmock.js');
const sh=book.sheets[0]; sh.d=[["Timestamp","First name","Email","City","Pioneer","Source","Welcome sent","Confirmation sent","Day 2 sent","App key"]];
const keys=[]; for(let i=0;i<120;i++){ const k=require('crypto').randomBytes(16).toString('hex'); keys.push(k); sh.d.push([new Date(),'M'+i,`m${i}@x.com`,i%2?'Abuja':'Lagos','No','','','','',k]); }
const st=book.insertSheet('Settings'); st.d=[['Setting','Value'],['Book title','Baba Segi']];
const P=d=>JSON.parse(ctx.doPost({parameter:{},postData:{type:'text/plain',contents:JSON.stringify(d)}}).t);
// lock that would time out: prove scores no longer need it
ctx.LockService.getScriptLock=()=>({waitLock(){throw new Error('lock timeout')},releaseLock(){}});
let ok=0; keys.forEach((k,i)=>{ const r=P({type:'score',key:k,book:'Baba Segi',set:'Trivia night',score:i%11,total:10}); ok+=r.ok; });
assert.equal(ok,120,'all 120 scores saved even with the lock unavailable');
// retries and second attempts (cache mock does not dedupe, so rows duplicate)
P({type:'score',key:keys[0],book:'Baba Segi',set:'Trivia night',score:10,total:10}); // later better attempt must not count
P({type:'score',key:keys[1],book:'Baba Segi',set:'Trivia night',score:1,total:10});
assert.equal(P({type:'score',key:keys[2],book:'Baba Segi',set:'Trivia night',score:99,total:10}).ok,true);
const rows=book.getSheetByName('Scores').d.slice(1); assert.equal(rows.find(r=>r[1]===keys[2]&&r[6]>10),undefined,'score capped at total');
assert.equal(P({type:'score',key:'f'.repeat(32),book:'Baba Segi',set:'x',score:1,total:1}).ok,false,'unknown member rejected');
const lb=JSON.parse(ctx.doGet({parameter:{action:'leaderboard',book:'Baba Segi'}}).t);
console.log(lb.top.map(x=>`${x.name} ${x.score}/${x.total} sets ${x.sets}`));
assert(!lb.top.some(x=>x.name==='M0' && x.score===10),'second attempt by M0 ignored');
assert(lb.top.every(x=>x.sets===1),'each member counted once per set');
console.log('SCORES OK');
