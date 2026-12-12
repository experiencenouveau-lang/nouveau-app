process.env.STRICT='1';
const assert=require('assert'); const {ctx,book,mails,PROPS,FETCHES}=require('./gasmock.js');
book.insertSheet('Settings').d=[['Setting','Value'],['App link','https://x/app/']];
const signup=(email,extra)=>ctx.doPost({parameter:Object.assign({name:'A',email,city:'Abuja',pioneer:'No'},extra||{})});
signup('one@x.com'); assert.equal(book.sheets[0].d.length,2,'no secret: works as today');
PROPS.TURNSTILE_SECRET='s3cret';
signup('bot@x.com'); assert.equal(book.sheets[0].d.length,2,'secret set, no token: dropped');
signup('bot2@x.com',{'cf-turnstile-response':'bad'}); assert.equal(book.sheets[0].d.length,2,'bad token: dropped');
signup('human@x.com',{'cf-turnstile-response':'good-token'}); assert.equal(book.sheets[0].d.length,3,'good token: saved');
// app posts (text/plain) are not affected
const r=JSON.parse(ctx.doPost({parameter:{},postData:{type:'text/plain',contents:JSON.stringify({type:'reviews'})}}).t); assert(r);
assert.equal(FETCHES.length,2); console.log('TURNSTILE OK');
