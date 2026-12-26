const assert=require('assert'); const m=require('./gasmock.cjs'); const {ctx,book,mails,PROPS}=m;
ctx.PropertiesService.getScriptProperties=()=>({getProperty:k=>PROPS[k]||null,setProperty:(k,v)=>{PROPS[k]=v;},deleteProperty:k=>{delete PROPS[k];}});
ctx.ScriptApp={getService:()=>({getUrl:()=>'https://script.example/exec'})};
ctx.Session={getEffectiveUser:()=>({getEmail:()=>'owner@x.com'})};
const FILES={}; let fid=0;
ctx.Utilities.base64Decode=s=>[...Buffer.from(s,'base64')]; ctx.Utilities.base64Encode=b=>Buffer.from(b).toString('base64');
ctx.Utilities.newBlob=(bytes,type,name)=>({bytes,type,name,getBytes:()=>bytes,getContentType:()=>type});
const folder={createFile:b=>{const id='F'+(++fid);FILES[id]={blob:b};return {getId:()=>id};}};
ctx.DriveApp={getFoldersByName:()=>({hasNext:()=>false}),createFolder:()=>folder,getFileById:id=>({getBlob:()=>FILES[id].blob,setTrashed:()=>{}})};
const run=s=>require('vm').runInContext(s,ctx);
const post=d=>JSON.parse(ctx.doPost({parameter:{},postData:{type:'text/plain',contents:JSON.stringify(d)}}).t);
const get=p=>JSON.parse(ctx.doGet({parameter:p}).t);
const st=book.insertSheet('Settings'); st.d=[['Setting','Value']];
run('sheet_()');
const H=run('STORE_HEAD'); const row=o=>H.map(h=>o[h]??'');
const t=run('tab_("Bookstores", STORE_HEAD)');
t.d.push(row({id:'S1',source:'nouveau',name:'Wuse Reading Room',area:'Wuse 2',city:'Abuja',country:'Nigeria',lat:9.0765,lng:7.4793,status:'verified',address:'1 Test St',phone_public:'+234 800 000 0001',hours:'Mon to Sat, 9 AM to 7 PM',sells:'New, African fiction',bookswap_point:'Y',member_offer:'10% off any book',monthly_pick_in_stock:'Y, 2026-12-24',photo_file_id:'',owner_name:'SECRETOWNER',owner_email:'secret@owner.com',verified_by:'SECRETVERIFIER',verified_at:'2026-12-24',notes:'SECRETNOTE'}));
t.d.push(row({id:'S2',source:'osm',osm_id:'n123',name:'Garki Book Corner',area:'Garki',city:'Abuja',country:'Nigeria',lat:9.03,lng:7.49,status:'unverified',phone_public:'+234 HIDDEN',member_offer:'HIDDENOFFER',notes:'SECRETNOTE2'}));
t.d.push(row({id:'S3',source:'osm',name:'Gone Books',city:'Abuja',lat:9,lng:7,status:'removed'}));
t.d.push(row({id:'S4',source:'nouveau',name:'Ikeja Books',city:'Lagos',lat:6.6,lng:3.35,status:'unverified'}));
// cities
let c=get({action:'cities'}); assert(c.ok); assert.deepEqual(c.cities.map(x=>x.city),['Abuja','Lagos']); assert.equal(c.cities[0].stores,2);
// test 4 and 8: public feed has no private fields, removed hidden
let s=get({action:'stores',city:'abuja'}); assert(s.ok); assert.equal(s.stores.length,2);
const raw=JSON.stringify(s); ['SECRETOWNER','secret@owner.com','SECRETVERIFIER','SECRETNOTE','n123','Gone Books','HIDDEN','HIDDENOFFER','owner_','notes'].forEach(x=>assert(!raw.includes(x),'leak '+x));
assert.equal(s.credit,'Map data © OpenStreetMap contributors');
const v=s.stores.find(x=>x.id==='S1'); assert(v.verified&&v.bookswap); assert.equal(v.pick,'In stock, store confirmed 2026-12-24'); assert.equal(v.phone,'+234 800 000 0001');
assert.equal(get({action:'store',id:'S3'}).ok,false);
assert.equal(get({action:'store',id:'../x'}).ok,false);
const one=get({action:'store',id:'S2'}); assert(one.ok && one.credit && !JSON.stringify(one).includes('SECRET'));
// test 5: honeypot and rate limit
const dev='a'.repeat(32), PHOTO='data:image/jpeg;base64,'+Buffer.from('fakejpeg').toString('base64');
const base={type:'storeClaim',device:dev,name:'New Shelf',city:'Abuja',area:'Utako',address:'2 Test Rd',phone:'+234 801 000 0000',ownerName:'Ola',ownerEmail:'ola@x.com',photo:PHOTO};
const before=t.d.length; assert(post({...base,website:'http://spam'}).ok); assert.equal(t.d.length,before); assert(!book.getSheetByName('Store claims'));
// validation
assert.match(post({...base,phone:'abc'}).reason,/phone/); assert.match(post({...base,ownerEmail:'x'}).reason,/email/); assert.match(post({...base,photo:''}).reason,/photo/);
assert.match(post({...base,device:'bad'}).reason,/update/);
assert.match(post({...base,photo:'data:image/gif;base64,AAAA'}).reason,/photo/);
// test 7: new store is pending, hidden from the public list
mails.length=0;
let r=post(base); assert(r.ok&&r.kind==='new'); const nrow=t.d.find(x=>x[0]===r.id); assert.equal(nrow[run('ST.status')],'pending'); assert.equal(nrow[run('ST.source')],'owner');
assert(!get({action:'stores',city:'Abuja'}).stores.some(x=>x.id===r.id));
assert.equal(mails.length,1);
// claim of S2 sets pending, public fields unchanged, still listed, never verified
r=post({...base,id:'S2',name:'Garki Book Corner Ltd',device:'b'.repeat(32)}); assert(r.ok&&r.kind==='claim');
const s2=t.d.find(x=>x[0]==='S2'); assert.equal(s2[run('ST.status')],'pending'); assert.equal(s2[run('ST.name')],'Garki Book Corner');
assert(get({action:'stores',city:'Abuja'}).stores.some(x=>x.id==='S2'&&!x.verified));
// claim of a verified store keeps it verified
post({...base,id:'S1',device:'c'.repeat(32)}); assert.equal(t.d.find(x=>x[0]==='S1')[run('ST.status')],'verified');
// claim cannot set verified via any field
r=post({...base,device:'d'.repeat(32),status:'verified',verified:true}); assert.equal(t.d.find(x=>x[0]===r.id)[run('ST.status')],'pending');
// formula injection
r=post({...base,device:'e'.repeat(32),name:'=HYPERLINK("x")'}); assert(t.d.find(x=>x[0]===r.id)[run('ST.name')].startsWith("'"));
// rate limit: 3 per device per hour
const d2='f'.repeat(32); for(let i=0;i<3;i++) assert(post({...base,device:d2}).ok,'try '+i); assert.match(post({...base,device:d2}).reason,/few requests/);
// claims tab has private details; public feed still clean
assert(book.getSheetByName('Store claims').d.length>=5);
assert(!JSON.stringify(get({action:'stores',city:'Abuja'})).includes('ola@x.com'));
// verified only via sheet: Nouveau edits the row
const nr=t.d.find(x=>x[run('ST.source')]==='owner'); nr[run('ST.status')]='verified'; run('CacheService.getScriptCache().remove("stores-abuja")');
assert(get({action:'stores',city:'Abuja'}).stores.some(x=>x.id===nr[0]&&x.verified));
// report
assert(post({type:'storeReport',device:dev,id:'S2',text:'Closed down'}).ok); assert.equal(book.getSheetByName('Store reports').d[1][2],'Garki Book Corner');
assert.equal(post({type:'storeReport',device:dev,id:'S2',text:''}).ok,false);
// ---------- online bookstores (owner, 26 Dec 08:31) ----------
t.d.push(row({id:'W1',source:'nouveau',name:'Book Cornerr',status:'unverified',type:'online',delivers_to:'Nationwide',order_link:'@bookcornerr'}));
t.d.push(row({id:'W2',source:'nouveau',name:'Lagos Reads Online',status:'verified',type:'online',delivers_to:'Lagos, Ibadan',order_link:'08031234567',owner_email:'priv@x.com'}));
t.d.push(row({id:'W3',source:'nouveau',name:'Abuja Shop Delivers',city:'Abuja',lat:9.07,lng:7.48,status:'verified',type:'both',delivers_to:'Nationwide',order_link:'https://shop.example/books'}));
t.d.push(row({id:'W4',source:'nouveau',name:'Evil Link',status:'verified',type:'online',delivers_to:'Nationwide',order_link:'javascript:alert(1)'}));
['abuja','lagos','london','none'].forEach(k=>run(`CacheService.getScriptCache().remove("stores-${k}")`));
const ab=get({action:'stores',city:'Abuja'});
assert(ab.stores.some(x=>x.id==='W3'&&x.type==='both'),'both in shop list'); assert(!ab.online.some(x=>x.id==='W3'),'both not repeated');
assert.deepEqual(ab.online.map(x=>x.id),['W4','W1']);
assert.equal(ab.online.find(x=>x.id==='W1').order,''); assert.equal(ab.online.find(x=>x.id==='W4').order,'');
assert.equal(ab.stores.find(x=>x.id==='W3').order,'https://shop.example/books');
const lg=get({action:'stores',city:'Lagos'});
assert.equal(lg.online.find(x=>x.id==='W2').order,'https://wa.me/2348031234567'); assert(lg.online.some(x=>x.id==='W3'));
const ld=get({action:'stores',city:'London'}); assert.equal(ld.stores.length,0); assert(ld.online.some(x=>x.id==='W1')); assert(!ld.online.some(x=>x.id==='W2'));
const none=get({action:'stores',city:''}); assert(none.ok && none.stores.length===0 && none.online.some(x=>x.id==='W1'));
assert(!JSON.stringify([ab,lg,ld]).includes('priv@x.com'));
assert(!get({action:'cities'}).cities.some(x=>!x.city));
assert.equal(run('storeLink_("https://www.instagram.com/bookcornerr/")'),'https://www.instagram.com/bookcornerr/');
assert.equal(run('storeLink_("@book.cornerr")'),'https://instagram.com/book.cornerr');
assert.equal(run('storeLink_("instagram.com/bookcornerr")'),'https://instagram.com/bookcornerr');
assert.equal(run('storeLink_("+234 803 123 4567")'),'https://wa.me/2348031234567');
assert.equal(run('storeLink_("http://insecure.example")'),'');
assert.equal(run('storeLink_("data:text/html,x")'),'');
const ob={type:'storeClaim',name:'New Online',ownerName:'Ola',ownerEmail:'ola@x.com',phone:'+234 801 000 0000',photo:PHOTO};
assert.match(post({...ob,device:'1'.repeat(32)}).reason,/address/);
assert.match(post({...ob,device:'1'.repeat(32),storeType:'online'}).reason,/deliver/);
assert.match(post({...ob,device:'1'.repeat(32),storeType:'online',delivers:'Nationwide'}).reason,/Instagram/);
assert.match(post({...ob,device:'1'.repeat(32),storeType:'online',delivers:'Nationwide',order:'ftp://x'}).reason,/Instagram|link/);
const okr=post({...ob,device:'1'.repeat(32),storeType:'online',delivers:'Nationwide',order:'@newonline'}); assert(okr.ok, JSON.stringify(okr));
const nr2=t.d.find(x=>x[0]===okr.id); assert.equal(nr2[run('ST.type')],'online'); assert.equal(nr2[run('ST.order_link')],'https://instagram.com/newonline'); assert.equal(nr2[run('ST.status')],'pending');
run('CacheService.getScriptCache().remove("stores-abuja")'); assert(!get({action:'stores',city:'Abuja'}).online.some(x=>x.id===okr.id));
console.log('stores: all passed');
