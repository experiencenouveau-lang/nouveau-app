// "Read your own" clubs: format, members' shelf, totals, privacy, Open League. Run: STRICT=1 node t4.js <script.gs>
process.env.STRICT='1';
const assert=require('assert'); const {ctx,book}=require('./gasmock.js');
book.insertSheet('Settings').d=[['Setting','Value'],['App link','https://x/app/'],['Clubs live','Yes']];
const P=d=>JSON.parse(ctx.doPost({parameter:{},postData:{type:'text/plain',contents:JSON.stringify(d)}}).t);
const G=p=>JSON.parse(ctx.doGet({parameter:p}).t);
const C=()=>ctx.CacheService.getScriptCache();
ctx.doPost({parameter:{action:'league',club:'Reading Room',country:'Nigeria',city:'Lagos',contact_email:'a@b.com',contact_name:'Ada'}});
const lt=()=>book.getSheetByName('League clubs'); P({type:'decide',t:lt().d[1][13],d:'approve'});
const host=lt().d[1][16], code=lt().d[1][12];
const space=(device)=>{ C().removeAll(['cs-'+code+'-0','cs-'+code+'-1','opentable']); return G({action:'clubspace',code,device}); };

let r=P({type:'hostget',host}); assert.equal(r.club.format,'shared','default: one book'); assert.equal(r.club.formatSet,false);
assert(/choose/.test(P({type:'clubsave',host,fields:{clubFormat:'chaos'}}).reason));
r=P({type:'clubsave',host,fields:{clubFormat:'own'}}); assert.equal(r.club.format,'own'); assert.equal(r.club.formatSet,true);
assert.equal(lt().d[1][28],'Own books','stored in the sheet in words');

const d1='a'.repeat(32), d2='b'.repeat(32), out='c'.repeat(32);
P({type:'clubjoin',code,device:d1,name:'Kemi'}); P({type:'clubjoin',code,device:d2,name:'Tunde'});
assert.equal(P({type:'clubshelf',code,device:out,name:'X',title:'Spam'}).reason,'not a member','outsiders cannot post');
assert(P({type:'clubshelf',code,device:d1,name:'Kemi',title:'Things Fall Apart',author:'Chinua Achebe',progress:.4,minutes:95,finished:1}).ok);
assert(P({type:'clubshelf',code,device:d2,name:'Tunde',title:'',author:'',progress:.2,minutes:30.4,finished:0}).ok, 'a member can hide the title');
assert(P({type:'clubshelf',code,device:d1,name:'Kemi',title:'Things Fall Apart',author:'Chinua Achebe',progress:.5,minutes:120,finished:1}).ok, 'updates in place');
assert.equal(book.getSheetByName('Club shelf').d.length,3,'one row per member device');
assert(P({type:'clubshelf',code,device:d2,name:'=HYPERLINK("x")',title:'@x',minutes:999999,progress:9}).ok);
const row=book.getSheetByName('Club shelf').d[2]; assert(String(row[2]).startsWith("'")&&String(row[3]).startsWith("'"),'formula injection guarded'); assert.equal(row[6],20000); assert.equal(row[5],1);
P({type:'clubshelf',code,device:d2,name:'Tunde',title:'',progress:.2,minutes:30,finished:0});

let sp=space(d1); assert.equal(sp.club.format,'own'); assert.equal(sp.shelf.length,2);
assert.equal(sp.totals.minutes,150); assert.equal(sp.totals.finished,1); assert.equal(sp.totals.reading,2);
assert.equal(sp.shelf.find(x=>x.name==='Kemi').title,'Things Fall Apart'); assert.equal(sp.shelf.find(x=>x.name==='Tunde').title,'');
assert(!('minutes' in sp.shelf[0]) && !JSON.stringify(sp.shelf).includes('120'), 'no per-member minutes leave the server'); assert.equal(sp.shelf.find(x=>x.name==='Kemi').active,true);
assert(!JSON.stringify(sp).includes('a'.repeat(32)),'no device ids leak'); assert(sp.shelf[0].id && sp.shelf[0].id.length===12);
let outsider=space(out); assert.deepEqual(outsider.shelf,[],'outsiders see no names or titles'); assert.equal(outsider.totals.minutes,150,'but see totals');
// Open League counts own-books readers, but only members who joined over 24 hours ago
C().removeAll(['opentable']); let ot=G({action:'opentable'}); assert(!ot.table.find(x=>x.name==='Reading Room'),'new members do not count yet');
book.getSheetByName('Club members').d.forEach((r,i)=>{ if(i) r[0]=new Date(Date.now()-2*864e5); });
C().removeAll(['opentable']); ot=G({action:'opentable'}); const me=ot.table.find(x=>x.name==='Reading Room'); assert(me && me.readers===2,'Open League counts both settled readers');
// Joins are capped at 20 a day per club; a member renaming keeps their place
for(let k=0;k<20;k++) P({type:'clubjoin',code,device:(k.toString(16).padStart(2,'0')).repeat(16),name:'M'+k});
assert.equal(P({type:'clubjoin',code,device:'e'.repeat(32),name:'Late'}).reason,'busy','21st new device today is refused');
assert(P({type:'clubjoin',code,device:d1,name:'Kemi A'}).ok,'an existing member can rename');
// Host sees the shelf; old months drop out of totals
r=P({type:'hostget',host}); assert.equal(r.shelf.length,2); assert.equal(r.totals.minutes,150);
book.getSheetByName('Club shelf').d[1][8]='2020-01'; sp=space(d1); assert.equal(sp.totals.minutes,30,'last month\'s minutes are not this month\'s');
// Switching back to one book works and hides the shelf
r=P({type:'clubsave',host,fields:{clubFormat:'shared'}}); assert.equal(r.club.format,'shared'); sp=space(d1); assert.equal(sp.shelf,undefined);
console.log('READ YOUR OWN OK');
// A club that signs up as "own books" starts in that format
ctx.doPost({parameter:{action:'league',club:'Silent Hour',country:'Nigeria',format:'Online',reads:'own',league:'later',contact_email:'s@h.com',contact_name:'Sade'}});
const si=lt().d.findIndex(x=>x[1]==='Silent Hour'); P({type:'decide',t:lt().d[si][13],d:'approve'});
assert.equal(lt().d[si][28],'Own books','own-books sign-up starts as an own-books club'); console.log('SIGN-UP FORMAT OK');
