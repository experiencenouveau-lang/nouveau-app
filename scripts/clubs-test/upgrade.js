// Simulate: live sheet created by the CURRENT live script, then the new script deployed on top.
process.env.STRICT='1';
const vm=require('vm'),fs=require('fs');
const live=require('./gasmock.js');       // loads argv[2] = live script
const {ctx,book}=live;
const st=book.insertSheet('Settings'); st.d=[['Setting','Value'],['App link','https://x/app/'],['Book title','Baba Segi']];
ctx.doPost({parameter:{action:'league',club:'MMB',country:'Nigeria',city:'Abuja',contact_email:'a@b.com'}});
const lt=book.getSheetByName('League clubs'); console.log('live tab cols used', lt.d[0].length, 'max', lt.maxC);
const P=d=>JSON.parse(ctx.doPost({parameter:{},postData:{type:'text/plain',contents:JSON.stringify(d)}}).t);
P({type:'decide',t:lt.d[1][13],d:'approve'});
// deploy new script into the same context
const base=Object.fromEntries(['console','Date','JSON','Math','Object','Array','String','Number','RegExp','isNaN','parseInt','SpreadsheetApp','Utilities','LockService','CacheService','MailApp','Session','ContentService','PropertiesService','UrlFetchApp','ScriptApp','DriveApp'].map(k=>[k,ctx[k]])); const ctx2=vm.createContext(base); vm.runInContext(fs.readFileSync(process.argv[3],'utf8'),ctx2); Object.assign(ctx,{doGet:ctx2.doGet,doPost:ctx2.doPost,setupClubSpaces:ctx2.setupClubSpaces});
const G=p=>JSON.parse(ctx.doGet({parameter:p}).t);
const c=G({action:'content'}); console.log('content ok:', c.ok, '| league clubs:', c.league && c.league.length);
console.log('club card ok:', G({action:'club',code:lt.d[1][12]}).ok);
console.log('clubspace ok:', G({action:'clubspace',code:lt.d[1][12]}).ok);
try { ctx.setupClubSpaces(); console.log('setupClubSpaces ok, host code:', lt.d[1][16]); } catch(e){ console.log('setupClubSpaces FAILED:', e.message); }
