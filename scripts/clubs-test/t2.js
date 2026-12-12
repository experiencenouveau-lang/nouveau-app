process.env.STRICT='1';
const assert=require('assert'); const {ctx,book,mails}=require('./gasmock.js');
const st=book.insertSheet('Settings'); st.d=[['Setting','Value'],['App link','https://x/app/'],['Book title','Baba Segi'],['Auto-approve clubs after','2']];
const P=d=>JSON.parse(ctx.doPost({parameter:{},postData:{type:'text/plain',contents:JSON.stringify(d)}}).t);
const G=p=>JSON.parse(ctx.doGet({parameter:p}).t);
const day=n=>new Date(Date.now()+n*864e5).toISOString().slice(0,10);
// --- switch off: approval works, no host code, no host email, endpoints off, content says off
ctx.doPost({parameter:{action:'league',club:'Lit Circle',country:'Nigeria',city:'Lagos',contact_email:'a@b.com',contact_name:'Ada'}});
const lt=()=>book.getSheetByName('League clubs');
assert.equal(lt().maxC>=28,true,'League clubs widened to 28 columns');
P({type:'decide',t:lt().d[1][13],d:'approve'});
assert.equal(lt().d[1][16]||'', '', 'no host code while clubs are off');
const inv=mails.find(m=>m[0].subject&&/is in the Nouveau League/.test(m[0].subject)); assert(inv && !/host/i.test(inv[0].body.replace(/Home Screen/g,'')),'invite has no host section while off');
assert.equal(G({action:'opentable'}).reason,'clubs off'); assert.equal(G({action:'content'}).clubsLive,false);
// --- switch on
st.d.push(['Clubs live','Yes']);
ctx.sendHostLinks(); const host=lt().d[1][16], code=lt().d[1][12]; assert.match(host,/^[A-HJ-NP-Z2-9]{12}$/);
assert(mails.some(m=>m[0].subject==='Run Lit Circle in the Nouveau app'),'host link email sent at launch');
assert.equal(G({action:'content'}).clubsLive,true);
// book id + typo fix
let r=P({type:'clubsave',host,fields:{bookTitle:'Stay With Mee',bookAuthor:'Ayobami Adebayo',bookStarts:day(0),bookEnds:day(20)}}); assert(r.ok); const id1=r.book.id; assert(id1);
r=P({type:'clubsave',host,fields:{bookTitle:'Stay With Me'}}); assert.equal(r.book.id,id1,'typo fix keeps the book id');
assert.equal(P({type:'clubsave',host,fields:{bookStarts:day(5),bookEnds:day(1)}}).reason,'the end date is before the start date');
assert(/https/.test(P({type:'clubsave',host,fields:{bookCover:'http://x/c.jpg'}}).reason));
assert(/upload/.test(P({type:'clubsave',host,fields:{logo:'https://tracker.example/pixel.png'}}).reason),'image links refused as logos');
// events: no backdating
assert(/past dates/.test(P({type:'clubevent',host,event:{date:day(-3),title:'Backdated'}}).reason));
r=P({type:'clubevent',host,event:{date:day(2),title:'Meet',venue:'Rovingheights, VI',details:'Bring a book',link:'https://maps.example'}}); assert.equal(r.events.length,1);
const evId=r.events[0].id;
r=P({type:'clubevent',host,op:'update',id:evId,event:{date:day(3),title:'Meet (moved)',venue:'Rovingheights, VI'}}); assert.equal(r.events[0].title,'Meet (moved)');
// quizzes: blank answer refused; update replaces
assert(/blank/.test(P({type:'clubquiz',host,set:'S1',unlock:0,questions:[{q:'Q?',a:'x',b:'y',answer:'C'}]}).reason));
r=P({type:'clubquiz',host,set:'S1',unlock:0,questions:[{q:'Who?',a:'Yejide',b:'Akin',answer:'A'}]}); assert.equal(r.quizSets[0].items[0].q,'Who?','host can preview questions');
r=P({type:'clubquiz',host,op:'update',set:'S1',unlock:10,questions:[{q:'Who narrates?',a:'Yejide',b:'Akin',answer:'A'},{q:'Where?',a:'Ilesa',b:'Lagos',answer:'A'}]}); assert.equal(r.quizSets[0].questions,2);
// members: venue only for members
const dev='a'.repeat(32), dev2='b'.repeat(32);
let sp=G({action:'clubspace',code}); assert.equal(sp.events[0].venue,'','outsiders see no venue'); assert(sp.events[0].membersOnly);
assert(P({type:'clubjoin',code,device:dev,name:'Tobi'}).ok); P({type:'clubjoin',code,device:dev2,name:'Spammer'});
sp=G({action:'clubspace',code,device:dev}); assert.equal(sp.events[0].venue,'Rovingheights, VI','members see the venue');
// progress/scores keyed by book id
assert.equal(P({type:'clubprogress',code,device:dev,name:'Tobi',bookId:'old',progress:.5}).reason,'book changed');
assert(P({type:'clubprogress',code,device:dev,name:'Tobi',bookId:id1,progress:.4}).ok);
assert(P({type:'clubscore',code,device:dev,name:'Tobi',bookId:id1,set:'S1',score:2,total:2}).ok);
P({type:'clubscore',code,device:dev,name:'Tobi',bookId:id1,set:'S1',score:0,total:2});
sp=G({action:'clubspace',code,device:dev}); assert.equal(sp.leaderboard[0].score,2,'first attempt counts');
// typo fix doesn't lose progress
P({type:'clubsave',host,fields:{bookTitle:'Stay with Me'}}); let hv=P({type:'hostget',host}); assert.equal(hv.members.find(m=>m.name==='Tobi').progress,.4);
// remove a member
hv=P({type:'clubmember',host,op:'remove',id:hv.members.find(m=>m.name==='Spammer').id}); assert.equal(hv.members.length,1);
// new book starts fresh
r=P({type:'clubsave',host,fields:{bookTitle:'Americanah',newBook:true}}); assert.notEqual(r.book.id,id1); assert.equal(r.quizSets.length,0); assert.equal(r.members[0].progress,null);
// open league: no logos, no points for past events added late (none possible now), cached
const ot=G({action:'opentable'}); assert(ot.ok); assert(ot.table.every(x=>!x.logo));
// reset host code
ctx.resetHostCode('Lit Circle'); assert.notEqual(lt().d[1][16],host); assert.equal(P({type:'hostget',host}).reason,'unknown host code');
console.log('CLUBS v2 OK');
