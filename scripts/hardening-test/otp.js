process.env.STRICT='1';
const assert=require('assert'); const {ctx,book,mails}=require('./gasmock.js');
const sh=book.sheets[0]; sh.d=[["Timestamp","First name","Email","City","Pioneer","Source","Welcome sent","Confirmation sent","Day 2 sent","App key"],[new Date(),'Amaka','amaka@x.com','Abuja','Yes','','','','','e'.repeat(32)]];
book.insertSheet('Settings').d=[['Setting','Value'],['App link','https://x/app/']];
const C=ctx.CacheService.getScriptCache(), G=p=>JSON.parse(ctx.doGet({parameter:p}).t);
const send=()=>{ C.remove('link-amaka@x.com'); G({action:'sendlink',email:'amaka@x.com'}); };
send(); let o=JSON.parse(C.get('otp-amaka@x.com'));
let r=G({action:'verify',email:'amaka@x.com',code:'000000'}); assert.equal(r.reason,'wrong');
// 4 more wrong on this code -> code expires (5 tries)
for(let i=0;i<4;i++) r=G({action:'verify',email:'amaka@x.com',code:'00000'+(i+1)}); assert.equal(r.reason,'expired');
send(); for(let i=0;i<5;i++) r=G({action:'verify',email:'amaka@x.com',code:'11111'+i}); assert.equal(r.reason,'locked','10 wrong codes in a day locks the address');
send(); assert.equal(C.get('otp-amaka@x.com'),null,'no new code while locked');
// fresh address: 6 link emails a day max
C.remove('otplock-amaka@x.com'); C.remove('otpfail-amaka@x.com');
const before=mails.length; for(let i=0;i<10;i++) send(); const sent=mails.length-before;
console.log('link emails allowed today after the earlier 2:', sent); assert.equal(sent,4,'6 a day in total');
send(); o=JSON.parse(C.get('otp-amaka@x.com')||'null');
console.log('OTP OK');
