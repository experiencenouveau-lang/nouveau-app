const assert=require('assert'); const {ctx,book,mails}=require('./gasmock.js');
const run=(s)=>require('vm').runInContext(s,ctx);
const post=d=>JSON.parse(ctx.doPost({parameter:{},postData:{type:'text/plain',contents:JSON.stringify(d)}}).t);
const get=p=>JSON.parse(ctx.doGet({parameter:p}).t);
// Settings with App link
const st=book.insertSheet('Settings'); st.d=[['Setting','Value'],['App link','https://experiencenouveau.com/app/'],['Book title','Baba Segi'],['Auto-approve clubs after','2'],['Clubs live','Yes']];
// League sign-up -> pending
ctx.doPost({parameter:{action:'league',club:'Lit Circle',country:'Nigeria',city:'Lagos',contact_email:'a@b.com',contact_name:'Ada'}});
let lt=book.getSheetByName('League clubs'); assert.equal(lt.d[1][11],'Pending');
const token=lt.d[1][13];
let r=post({type:'decide',t:token,d:'approve'}); assert.equal(r.status,'Approved');
const code=lt.d[1][12], host=lt.d[1][16]; assert.match(host,/^[A-HJ-NP-Z2-9]{12}$/); console.log('code',code,'host',host);
const inv=mails.find(m=>m[0].subject&&m[0].subject.includes('is in the Nouveau League')); assert(inv[0].body.includes('#host='+host)); assert(inv[0].htmlBody.includes('Open your host tools'));
// host saves
r=post({type:'clubsave',host,fields:{tagline:'Lagos reads loud',accent:'#1F8A70',bookTitle:'Stay With Me',bookAuthor:'Ayobami Adebayo',bookStarts:'2026-12-01',bookEnds:'2026-12-31'}});
assert(r.ok); assert.equal(r.book.title,'Stay With Me'); assert.equal(r.book.starts,'2026-12-01'); assert.equal(r.club.accent,'#1F8A70');
const BID=r.book.id; assert.equal(post({type:'clubsave',host,fields:{bookCover:'javascript:x'}}).ok,false); // unsafe cover links are refused
assert.equal(post({type:'clubsave',host:'AAAAAAAAAAAA',fields:{}}).ok,false);
assert.equal(post({type:'clubsave',host,fields:{logo:'data:text/html;base64,AAA'}}).ok,false);
const today=new Date().toISOString().slice(0,10);
r=post({type:'clubevent',host,event:{date:today,title:'Meet at Rovingheights',time:'4 PM',venue:'VI',link:'https://x.com'}}); assert.equal(r.events.length,1);
assert.equal(post({type:'clubevent',host,event:{date:'bad',title:'x'}}).ok,false);
r=post({type:'clubquiz',host,set:'Part 1',unlock:30,questions:[{q:'Who is Yejide?',a:'Wife',b:'Sister',answer:'a',explanation:'She is'},{q:'City?',a:'Ilesa',b:'Lagos',c:'Ibadan',answer:'A'}]});
assert(r.ok, JSON.stringify(r)); assert.equal(r.quizSets[0].questions,2);
assert.equal(post({type:'clubquiz',host,set:'Part 1',questions:[{q:'x',a:'a',b:'b',answer:'A'}]}).ok,false);
// member joins & posts
const dev='a'.repeat(32), dev2='b'.repeat(32);
assert(post({type:'clubjoin',code,device:dev,name:'Tobi'}).ok);
assert.equal(post({type:'clubprogress',code,device:dev2,book:'Stay With Me',bookId:BID,progress:.5}).ok,false);
assert(post({type:'clubprogress',code,device:dev,name:'Tobi',book:'Stay With Me',bookId:BID,progress:.42}).ok);
assert(post({type:'clubprogress',code,device:dev,name:'Tobi',book:'Stay With Me',bookId:BID,progress:.55}).ok);
assert.equal(book.getSheetByName('Club progress').d.length,2);
assert(post({type:'clubscore',code,device:dev,name:'Tobi',book:'Stay With Me',bookId:BID,set:'Part 1',score:2,total:2}).ok);
assert(post({type:'clubscore',code,device:dev,name:'Tobi',book:'Stay With Me',bookId:BID,set:'Part 1',score:0,total:2}).ok); // repeat attempts are stored; only the first counts when read
assert.equal(post({type:'clubscore',code,device:dev2,book:'Stay With Me',bookId:BID,set:'P',score:5,total:2}).ok,false); // non-members can't post scores
let sp=get({action:'clubspace',code}); assert(sp.ok); assert.equal(sp.quizzes.length,2); assert.equal(sp.leaderboard[0].score,2); assert.equal(sp.club.joined,1); assert(!JSON.stringify(sp).includes('a@b.com')); assert(!JSON.stringify(sp).includes(host));
let hv=post({type:'hostget',host}); assert.equal(hv.members[0].progress,.55); assert(hv.memberLink.includes('#club='+code));
// bank: second club approved -> auto approve threshold 2 means third auto
ctx.doPost({parameter:{action:'league',club:'Book Bae',country:'Ghana',contact_email:'c@d.com'}});
post({type:'decide',t:lt.d[2][13],d:'approve'}); const host2=lt.d[2][16];
post({type:'clubsave',host:host2,fields:{bookTitle:'stay with me'}});
let bank=get({action:'quizbank',book:'Stay With Me'}); assert.equal(bank.sets.length,1); assert.equal(bank.sets[0].by,'Lit Circle'); assert(!JSON.stringify(bank).includes('Wife'));
r=post({type:'clubquiz',host:host2,op:'use',id:bank.sets[0].id}); assert(r.ok, JSON.stringify(r)); assert.equal(r.quizSets[0].from,code);
assert.equal(get({action:'quizbank',book:'Stay With Me'}).sets.length,1); // copy not listed again
ctx.doPost({parameter:{action:'league',club:'Third',country:'Kenya',contact_email:'e@f.com'}});
assert.equal(lt.d[3][11],'Approved'); assert(lt.d[3][16]); console.log('auto-approved third club');
// open table
let ot=get({action:'opentable'}); console.log(JSON.stringify(ot.table)); assert.equal(ot.table[0].name,'Lit Circle'); assert.equal(ot.table[0].points,2); // 2 quiz sets; readers count after 24 hours in the club (council fix 7), events once they have happened
post({type:'clubsave',host,fields:{visible:false}}); assert.equal(get({action:'opentable'}).table.length,0);
// delete
r=post({type:'clubevent',host,op:'delete',id:hv.events[0].id}); assert.equal(r.events.length,0);
r=post({type:'clubquiz',host,op:'delete',set:'Part 1'}); assert.equal(r.quizSets.length,0);
console.log('ALL OK');
