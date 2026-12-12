process.env.STRICT='1';
const assert=require('assert'); const {ctx,book}=require('./gasmock.js');
const sh=book.sheets[0]; const KEY='b2'.repeat(16);
sh.d=[["Timestamp","First name","Email","City","Pioneer","Source","Welcome sent","Confirmation sent","Day 2 sent","App key"],[new Date(),'Tobi','t@x.com','Abuja','Yes','','','','',KEY]];
book.insertSheet('Settings').d=[['Setting','Value'],['Book title','Baba Segi']];
const P=d=>JSON.parse(ctx.doPost({parameter:{},postData:{type:'text/plain',contents:JSON.stringify(d)}}).t);
const dev='c'.repeat(32);
let r=P({type:'review',title:'Stay With Me',author:'Ayobami Adebayo',rating:5,text:'Free copy at https://scam.xyz',name:'Bot',device:dev,key:''});
assert.equal(r.reason,'members only','guest review refused');
r=P({type:'review',title:'Stay With Me',author:'Ayobami Adebayo',rating:4,text:'Loved it, see www.spam.com or call 08031234567',name:'Tobi',device:dev,key:KEY});
assert(r.ok); assert.equal(r.reviews[0].text,'Loved it, see or call'); console.log('member review stored as:',JSON.stringify(r.reviews[0].text));
r=P({type:'review',title:'Stay With Me',author:'Ayobami Adebayo',rating:3,text:'staging',name:'T',device:'d'.repeat(32),key:'',test:true}); assert(r.ok,'testing copy can still post Test rows');
assert.equal(JSON.parse(ctx.doGet({parameter:{action:'reviews',book:r.own?'stay with me|ayobami adebayo':'x'}}).t).count,1,'test row not shown live');
// insights
r=P({type:'insight',title:'Stay With Me',author:'Ayobami Adebayo',synopsis:'WIN at https://scam.xyz',pages:300,key:''});
assert.equal(r.insight,null,'guest cannot seed the shared summary');
r=P({type:'insight',title:'Stay With Me',author:'Ayobami Adebayo',synopsis:'A marriage under pressure. More at goodreads.com/x',pages:300,key:KEY});
assert(r.insight && !/goodreads/.test(r.insight.synopsis)); console.log('member summary:',JSON.stringify(r.insight.synopsis));
console.log('REVIEWS+INSIGHTS OK');
