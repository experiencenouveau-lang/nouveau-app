const assert=require('assert'); const m=require('./gasmock.js'); const {ctx,book,mails,PROPS}=m;
// setProperty support + ScriptApp url
ctx.PropertiesService.getScriptProperties=()=>({getProperty:k=>PROPS[k]||null,setProperty:(k,v)=>{PROPS[k]=v;}});
ctx.ScriptApp={getService:()=>({getUrl:()=>'https://script.example/exec'})};
ctx.Session={getEffectiveUser:()=>({getEmail:()=>'owner@x.com'})};
const run=s=>require('vm').runInContext(s,ctx);
const st=book.insertSheet('Settings');
st.d=[['Setting','Value'],['Book title','Baba Segi'],['Book author','Lola Shoneyin'],['Newsletter issue','No. 1 · January 2027'],['Newsletter send','Off'],
 ['Newsletter Ilorin','Vote for the next Ilorin meetup.'],['Newsletter Ilorin photo','https://experiencenouveau.com/photos/claypot-ilorin.webp'],['Newsletter nudge','Ten pages before your phone.'],
 ['Event name','Nouveau: The Return'],['Event date','30 Jan 2027'],['Event time','4:00 PM WAT'],['Session date','Session','Time'],['Sun 10 Jan','Silent reading','8:45 PM WAT']];
const sh=run('sheet_()');
const now=new Date();
sh.d.push([now,'Amina','amina@x.com','Ilorin, Kwara','No','','','','','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'],[now,'Bola','bola@x.com','Lagos','Yes','','','','','bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'],[now,'Chi','chi@x.com','Toronto','No','','','','','cccccccccccccccccccccccccccccccc'],[now,'Owner','owner@x.com','Abuja','Yes','','','','','dddddddddddddddddddddddddddddddd'],[now,'Amina dup','AMINA@x.com','Ilorin','No','','','','','eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee']);
// sync docs
const sync=book.insertSheet('Sync'); sync.d=[['Key','Updated','Rev','Size','Data 1']];
const doc=(books,quiz,set)=>JSON.stringify({v:1,books,tomb:{},settings:{data:set||{},u:1},log:{},quiz:quiz||{},photo:{data:'',u:0}});
const t=Date.now();
sync.d.push(['aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',now,1,0,doc({b1:{title:'Baba Segi',finishedAt:t-86400000}},{q1:{score:2,total:2,at:t,first:{score:2,total:2,at:t}}})]);
sync.d.push(['bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',now,1,0,doc({b1:{title:'Old book',finishedAt:t-200*86400000}})]);   // nothing recent: no note
sync.d.push(['cccccccccccccccccccccccccccccccc',now,1,0,doc({b1:{title:'Stay With Me',finishedAt:t}},{}, {newsletterReading:false})]);   // switched off
// Off: nothing
assert.equal(run('newsletterDaily_()'),0);
// Test: owner only, once
st.d[4][1]='Test'; assert.equal(run('newsletterDaily_()'),1); assert.equal(mails.length,1); assert.equal(mails[0][0].to,'owner@x.com'); assert(mails[0][0].subject.startsWith('[TEST]'));
assert.equal(run('newsletterDaily_()'),0);
// Members
st.d[4][1]='Members'; mails.length=0;
assert.equal(run('newsletterDaily_()'),4);   // duplicate email skipped
const by=e=>mails.find(x=>x[0].to===e)[0];
const a=by('amina@x.com'); assert(a.htmlBody.includes('Hi Amina')); assert(a.htmlBody.includes('Near you · Ilorin')); assert(a.htmlBody.includes('You finished <i>Baba Segi</i>')); assert(a.htmlBody.includes('1 quiz'));
assert(a.htmlBody.includes('action=nlstop')); assert(!a.htmlBody.includes('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa')); assert(!a.body.includes('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'));
const b=by('bola@x.com'); assert(!b.htmlBody.includes('Your reading')); assert(b.htmlBody.includes('Near you'));
const c=by('chi@x.com'); assert(!c.htmlBody.includes('Your reading')); assert(!c.htmlBody.includes('Stay With Me'));
assert(!a.htmlBody.includes('<script'));
// already sent: nothing again
mails.length=0; assert.equal(run('newsletterDaily_()'),0);
// unsubscribe flow
const url=a.htmlBody.match(/action=nlstop&amp;i=([\w-]+)&amp;t=([\w-]+)|action=nlstop&i=([\w-]+)&t=([\w-]+)/); const i=url[1]||url[3], tk=url[2]||url[4];
assert.equal(run(`nlStop_("${i}","${tk}x")`),false); assert.equal(run(`nlStop_("${i}","${tk.slice(0,-1)}A")`)===true && tk.slice(-1)!=='A',false);
assert.equal(run(`nlStop_("${i}","${tk}")`),true);
// new issue: Amina skipped
st.d[3][1]='No. 2 · February 2027'; mails.length=0; run('newsletterDaily_()');
assert(!mails.some(x=>x[0].to==='amina@x.com')); assert(mails.some(x=>x[0].to==='bola@x.com'));
// quota respected
st.d[3][1]='No. 3'; mails.length=0; ctx.MailApp.getRemainingDailyQuota=()=>22; assert.equal(run('newsletterDaily_()'),2);
assert.equal(run('newsletterDaily_()'),1); // next day continues (mock quota still 22)
// doGet route
const out=ctx.doGet({parameter:{action:'nlstop',i:'bad',t:'bad'}}); assert(out);
console.log('NEWSLETTER OK');
