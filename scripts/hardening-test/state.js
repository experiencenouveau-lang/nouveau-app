process.env.STRICT='1';
const assert=require('assert'); const {ctx,book,mails}=require('./gasmock.js');
const PROPS={}; ctx.PropertiesService.getScriptProperties=()=>({getProperty:k=>PROPS[k]||null,setProperty:(k,v)=>{PROPS[k]=v;}});
const sh=book.sheets[0]; sh.d=[["Timestamp","First name","Email","City","Pioneer","Source","Welcome sent","Confirmation sent","Day 2 sent","App key"],[new Date(),'Amaka','amaka@x.com','Abuja','Yes','','','','','e'.repeat(32)]];
const st=book.insertSheet('Settings'); st.d=[['Setting','Value'],['Book title','Baba Segi'],['Event name','Nouveau: The Return'],['Event date','Sat 30 Jan'],['Event time','4:00 PM WAT'],['Event rooms','Abuja, Lagos'],['Event venues','Abuja: Venue TBA | Lagos: Venue TBA'],['RSVP open','Yes'],['State room at','3']];
const F=p=>ctx.doPost({parameter:Object.assign({action:'rsvp'},p)});
const G=p=>JSON.parse(ctx.doGet({parameter:p}).t);
F({name:'Ada',email:'ada@k.com',room:'Other',state:'Kano'});
F({name:'Bo',email:'bo@k.com',room:'Other',state:'Kano'});
F({name:'Fake',email:'f@k.com',room:'Other',state:'Atlantis'});          // not a state: falls back to the first room
F({name:'Lg',email:'lg@k.com',room:'Other',state:'Lagos'});              // Lagos has a room: not a state RSVP
const rs=()=>book.getSheetByName('RSVPs').d;
assert.equal(rs()[1][4],'Other: Kano'); assert.equal(rs()[3][4],'Abuja'); assert.equal(rs()[4][4],'Abuja');
const own=()=>mails.filter(x=>x[0].subject&&/reached \d+ RSVPs/.test(x[0].subject));
assert.equal(own().length,0,'no alert below the count');
const sm=mails.filter(x=>x[0].subject&&/You're counted/.test(x[0].subject)); assert.equal(sm.length,2); assert(/Kano/.test(sm[0][0].body)&&/3 readers/.test(sm[0][0].body));
F({name:'Cy',email:'cy@k.com',room:'Other',state:'Kano'});
assert.equal(own().length,1,'alert at 3'); assert(/Kano reached 3/.test(own()[0][0].subject));
F({name:'Di',email:'di@k.com',room:'Other',state:'Kano'});
assert.equal(own().length,1,'alert only once');
const pub=G({action:'event'}); assert.equal(pub.event.going.Other,4); assert.equal(pub.event.stateAt,3); assert(!JSON.stringify(pub).includes('Kano'),'states not public');
st.d.push(['State room at','Off']); st.d=st.d.filter(r=>r[0]!=='State room at'||r[1]==='Off');
F({name:'Ek',email:'ek@k.com',room:'Other',state:'Enugu'}); assert.equal(rs()[rs().length-1][4],'Abuja','Off: states refused');
assert.equal(G({action:'event'}).event.stateAt,0);
console.log('STATE OK');
