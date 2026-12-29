// Monthly reads: up next, automatic rollover, past reads. Run: STRICT=1 node t3.js <script.gs>
process.env.STRICT='1';
const assert=require('assert'); const {ctx,book,mails}=require('./gasmock.js');
const st=book.insertSheet('Settings'); st.d=[['Setting','Value'],['App link','https://x/app/'],['Book title','Baba Segi'],['Clubs live','Yes']];
const P=d=>JSON.parse(ctx.doPost({parameter:{},postData:{type:'text/plain',contents:JSON.stringify(d)}}).t);
const G=p=>JSON.parse(ctx.doGet({parameter:p}).t);
const iso=d=>new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Lagos'}).format(d);
const day=n=>iso(new Date(Date.now()+n*864e5));
const C=()=>ctx.CacheService.getScriptCache();
ctx.doPost({parameter:{action:'league',club:'Lit Circle',country:'Nigeria',city:'Lagos',contact_email:'a@b.com',contact_name:'Ada'}});
const lt=()=>book.getSheetByName('League clubs');
P({type:'decide',t:lt().d[1][13],d:'approve'});
const host=lt().d[1][16], code=lt().d[1][12]; assert(host && code);
const space=()=>{ C().removeAll(['cs-'+code+'-0','cs-'+code+'-1']); return G({action:'clubspace',code}); };

// A finished book with nothing queued stays up
let r=P({type:'clubsave',host,fields:{bookTitle:'Book A',bookAuthor:'Author A',bookStarts:day(-30),bookEnds:day(-1)}}); assert(r.ok); const idA=r.book.id;
assert.equal(r.next,null); assert.deepEqual(r.past,[]);
assert.equal(space().book.title,'Book A','nothing queued: the ended book stays');

// Queue checks
assert(/past/.test(P({type:'clubsave',host,fields:{next:{title:'Book B',starts:day(-2)}}}).reason),'next book cannot start in the past');
assert(/title/.test(P({type:'clubsave',host,fields:{next:{title:'  '}}}).reason));
assert(/https/.test(P({type:'clubsave',host,fields:{next:{title:'B',cover:'http://x'}}}).reason));
assert(/before/.test(P({type:'clubsave',host,fields:{next:{title:'B',starts:day(5),ends:day(3)}}}).reason));

// Up next with no start date rolls over once the current end date has passed (here: on the next read)
r=P({type:'clubsave',host,fields:{next:{title:'Book B',author:'Author B',ends:day(25)}}});
assert(r.ok); assert.equal(r.book.title,'Book B','host view rolled over: A had ended');
assert.equal(r.next,null); assert.equal(r.past[0].title,'Book A'); assert.equal(r.past[0].id,idA);
const idB=r.book.id; assert.notEqual(idB,idA,'new month, new book id'); assert.equal(r.book.starts,day(0),'starts today');
let sp=space(); assert.equal(sp.book.title,'Book B'); assert.equal(sp.past[0].title,'Book A','members see past reads');

// Up next with a future start date waits; members see it as up next; edits keep its id
r=P({type:'clubsave',host,fields:{next:{title:'Book Cc',author:'Author C',starts:day(3),ends:day(30)}}}); const idC=r.next.id;
r=P({type:'clubsave',host,fields:{next:{title:'Book C',author:'Author C',starts:day(3),ends:day(30)}}}); assert.equal(r.next.id,idC,'editing the up-next book keeps its id');
sp=space(); assert.equal(sp.book.title,'Book B','not due yet'); assert.equal(sp.next.title,'Book C','members see up next');
// Remove it
r=P({type:'clubsave',host,fields:{next:null}}); assert.equal(r.next,null);

// Start it now
P({type:'clubsave',host,fields:{next:{title:'Book D',starts:day(10)}}});
r=P({type:'clubsave',host,fields:{startNext:true}}); assert.equal(r.book.title,'Book D'); assert.equal(r.book.starts,day(0),'starting now starts today');
assert.deepEqual(r.past.map(b=>b.title).sort(),['Book A','Book B']);
assert(/no book/.test(P({type:'clubsave',host,fields:{startNext:true}}).reason));

// "Start a new book" also files the finished one
r=P({type:'clubsave',host,fields:{bookTitle:'Book E',newBook:true}}); assert.equal(r.book.title,'Book E'); assert(r.past.some(b=>b.title==='Book D'));
// A typo fix does not
const n=r.past.length; r=P({type:'clubsave',host,fields:{bookTitle:'Book E2'}}); assert.equal(r.past.length,n,'typo fix files nothing');

// Daily run promotes a book whose start date is today
P({type:'clubsave',host,fields:{next:{title:'Book F',starts:day(0)}}});
// (the host view above already rolled it; queue another for tomorrow and pretend tomorrow came)
r=P({type:'clubsave',host,fields:{next:{title:'Book G',starts:day(1)}}}); assert.equal(r.book.title,'Book F','start date today: promoted');
const cb=book.getSheetByName('Club books'); const gi=cb.d.findIndex(x=>x[2]==='Book G'); cb.d[gi][5]="'"+day(0);
ctx.rolloverClubs_(); assert.equal(lt().d[1][20],'Book G','daily run promoted the due book');
// Progress for the old book is refused, for the new one accepted
const dev='c'.repeat(32); P({type:'clubjoin',code,device:dev,name:'Kemi'});
sp=space(); assert.equal(P({type:'clubprogress',code,device:dev,name:'Kemi',bookId:idB,progress:.5}).reason,'book changed');
assert(P({type:'clubprogress',code,device:dev,name:'Kemi',bookId:sp.book.id,progress:.2}).ok);
// Clubs off: nothing served
st.d=st.d.filter(x=>x[0]!=='Clubs live'); assert.equal(G({action:'clubspace',code}).reason,'clubs off');
console.log('MONTHLY READS OK');
