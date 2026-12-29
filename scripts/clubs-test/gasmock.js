const STRICT=process.env.STRICT==='1';
const crypto = require('crypto'), fs = require('fs'), vm = require('vm');
function disp(v){ if (v instanceof Date) return v.toISOString().slice(0,10); if (typeof v==='string' && v[0]==="'") return v.slice(1); return v==null?'':String(v); }
let READS=0, CELLS=0;
class Range{ constructor(sh,r,c,nr,nc){Object.assign(this,{sh,r,c,nr:nr||1,nc:nc||1}); if(STRICT && (this.c+this.nc-1>sh.maxC)) throw new Error(`Range outside sheet ${sh.name}: col ${this.c+this.nc-1} > ${sh.maxC}`); if(STRICT && this.nr<1) throw new Error('The number of rows in the range must be at least 1');}
  grid(f){ const o=[]; for(let i=0;i<this.nr;i++){const row=[];for(let j=0;j<this.nc;j++){const v=(this.sh.d[this.r-1+i]||[])[this.c-1+j];row.push(f(v));}o.push(row);} return o; }
  getValues(){READS++;CELLS+=this.nr*this.nc;return this.grid(v=>v==null?'':(typeof v==='string'&&v[0]==="'"?v.slice(1):v));}
  getDisplayValues(){READS++;CELLS+=this.nr*this.nc;return this.grid(disp);} getValue(){return this.getValues()[0][0];}
  setValues(vs){vs.forEach((row,i)=>row.forEach((v,j)=>{const R=this.r-1+i;this.sh.d[R]=this.sh.d[R]||[];this.sh.d[R][this.c-1+j]=v;}));return this;}
  setValue(v){return this.setValues([[v]]);} setFontWeight(){return this;} setDataValidation(){return this;} setNumberFormat(){return this;} }
class Sheet{ constructor(n){this.name=n;this.d=[];this.maxC=26;this.maxR=1000;} getMaxColumns(){return this.maxC;} getMaxRows(){return this.maxR;} insertColumnsAfter(a,n){this.maxC+=n;} insertRowsAfter(a,n){this.maxR+=n;} getName(){return this.name;}
  getLastRow(){return this.d.length;} getRange(r,c,nr,nc){return new Range(this,r,c,nr,nc);}
  appendRow(a){ if(STRICT&&a.length>this.maxC) throw new Error(`appendRow beyond columns on ${this.name}`); this.d.push(a.slice()); if(this.d.length>this.maxR) this.maxR=this.d.length;} deleteRow(r){this.d.splice(r-1,1);} setFrozenRows(){} setColumnWidth(){} }
const book={sheets:[new Sheet('Signups')], getSpreadsheetTimeZone(){return 'Africa/Lagos'}, getSheetByName(n){return this.sheets.find(s=>s.name===n)||null;}, insertSheet(n){const s=new Sheet(n);this.sheets.push(s);return s;}, getSheets(){return this.sheets;}};
const mails=[]; const PROPS={}; const FETCHES=[]; const _c=new Map(); const CACHE={get:k=>_c.has(k)?_c.get(k):null,put:(k,v)=>{_c.set(k,String(v))},remove:k=>{_c.delete(k)},removeAll:ks=>ks.forEach(k=>_c.delete(k))};
const ctx={console, Date, JSON, Math, Object, Array, String, Number, RegExp, isNaN, parseInt,
  SpreadsheetApp:{openById:()=>book},
  Utilities:{getUuid:()=>crypto.randomUUID(), DigestAlgorithm:{SHA_256:1}, computeDigest:(a,s)=>[...crypto.createHash('sha256').update(String(s)).digest()].map(b=>b>127?b-256:b),
    base64EncodeWebSafe:b=>Buffer.from(b.map(x=>(x+256)%256)).toString('base64url'), formatDate:(d,tz,f)=>f==='yyyy-MM'?d.toISOString().slice(0,7):d.toISOString().slice(0,10)},
  LockService:{getScriptLock:()=>({waitLock(){},tryLock(){return true},releaseLock(){}})}, CacheService:{getScriptCache:()=>CACHE},
  PropertiesService:{getScriptProperties:()=>({getProperty:k=>PROPS[k]||null,setProperty:(k,v)=>{PROPS[k]=v}})}, ScriptApp:{getService:()=>({getUrl:()=>'https://script.google.com/x/exec'})}, DriveApp:{getFoldersByName:()=>({hasNext:()=>false}),createFolder:()=>({createFile:()=>({getId:()=>'f1'})}),getFileById:()=>({setTrashed(){},getBlob:()=>({getContentType:()=>'image/jpeg',getBytes:()=>[]})})}, UrlFetchApp:{fetch:(u,o)=>{FETCHES.push([u,o]); return {getContentText:()=>JSON.stringify({success:o.payload.response==='good-token'})};}}, MailApp:{sendEmail:(...a)=>mails.push(a), getRemainingDailyQuota:()=>100}, Session:{getEffectiveUser:()=>({getEmail:()=>'owner@x.com'})},
  ContentService:{MimeType:{JSON:1},createTextOutput:t=>({t,setMimeType(){return this;}})}};
vm.createContext(ctx); vm.runInContext(fs.readFileSync(process.argv[2],'utf8'),ctx);
module.exports={ctx,book,mails,PROPS,FETCHES,stats:()=>({READS,CELLS}),reset:()=>{READS=0;CELLS=0;}};
