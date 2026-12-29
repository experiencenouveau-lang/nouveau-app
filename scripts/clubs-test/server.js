// Serves the built app and answers the script URL with the real Apps Script code running in the mock.
const http=require('http'), fs=require('fs'), path=require('path');
const {ctx,book}=require('./gasmock.js');
const st=book.insertSheet('Settings'); st.d=[['Setting','Value'],['App link','http://localhost:4173/app/'],['Book title',"The Secret Lives of Baba Segi's Wives"],['Book author','Lola Shoneyin'],['Event name','Nouveau: The Return'],['Event date','Sat 30 Jan'],['Event time','2 to 6 PM WAT'],['Event rooms','Abuja, Lagos'],['Event venues','Abuja: Venue TBA | Lagos: Venue TBA'],['RSVP open','Yes'],['Check-in code','DOOR-2027X'],['Stats code','STATS-2027X'],['Clubs live','Yes']];
// seed: one approved club with members, plus a second club for the Open League and the quiz bank
ctx.doPost({parameter:{action:'league',club:'Lit Circle Lagos',country:'Nigeria',city:'Lagos',contact_email:'a@b.com',contact_name:'Ada'}});
ctx.doPost({parameter:{action:'league',club:'Book Bae Accra',country:'Ghana',city:'Accra',contact_email:'c@d.com',contact_name:'Efua'}});
const lt=book.getSheetByName('League clubs');
const P=d=>JSON.parse(ctx.doPost({parameter:{},postData:{type:'text/plain',contents:JSON.stringify(d)}}).t);
P({type:'decide',t:lt.d[1][13],d:'approve'}); P({type:'decide',t:lt.d[2][13],d:'approve'});
const host2=lt.d[2][16], code2=lt.d[2][12];
const bk2=P({type:'clubsave',host:host2,fields:{bookTitle:'Stay With Me',bookAuthor:'Ayobami Adebayo',accent:'#C9962B',tagline:'Accra after dark'}}).book.id;
P({type:'clubquiz',host:host2,set:'Opening chapters',unlock:10,questions:[{q:'Where does the story open?',a:'Ilesa',b:'Lagos',c:'Ibadan',answer:'A'},{q:"Yejide's husband?",a:'Akin',b:'Dotun',answer:'A'}]});
P({type:'clubjoin',code:code2,device:'c'.repeat(32),name:'Kofi'});
P({type:'clubprogress',code:code2,device:'c'.repeat(32),name:'Kofi',bookId:bk2,progress:.3});
const today=new Date().toISOString().slice(0,10);
P({type:'clubevent',host:host2,event:{date:new Date(Date.now()+3*864e5).toISOString().slice(0,10),title:'Friday read-along',time:'7 PM',venue:'Jamestown Café, Accra'}});
// a Nouveau member (website sign-up) for the follow-Nouveau switch
book.sheets[0].d=[["Timestamp","First name","Email","City","Pioneer","Source","Welcome sent","Confirmation sent","Day 2 sent","App key"],[new Date(),'Tobi','tobi@x.com','Abuja','No','','x','x','x','ab'.repeat(16)]];
fs.writeFileSync('/tmp/codes.json',JSON.stringify({code:lt.d[1][12],host:lt.d[1][16],code2,host2,memberKey:'ab'.repeat(16)}));
const DIST='/home/claude/nouveau-app/dist';
http.createServer((req,res)=>{
  const u=new URL(req.url,'http://x');
  if(u.pathname==='/api'){
    const done=o=>{res.writeHead(200,{'Content-Type':'application/json','Access-Control-Allow-Origin':'*'});res.end(o.t);};
    if(req.method==='POST'){let b='';req.on('data',c=>b+=c);req.on('end',()=>{ const ct=req.headers['content-type']||'';
      if(/x-www-form-urlencoded/.test(ct)) done(ctx.doPost({parameter:Object.fromEntries(new URLSearchParams(b)),postData:{type:ct,contents:b}}));
      else done(ctx.doPost({parameter:{},postData:{type:'text/plain',contents:b}})); });}
    else done(ctx.doGet({parameter:Object.fromEntries(u.searchParams)}));
    return;
  }
  let base=DIST, p=u.pathname;
  if(p.startsWith('/app')){ p=p.replace(/^\/app/,''); if(p==='/'||p==='') p='/index.html'; }
  else { base='/home/claude/nouveau-site'; if(p==='/') p='/index.html'; else if(!/\.[a-z0-9]+$/.test(p)) p+='.html'; }
  const f=path.join(base,p);
  if(!fs.existsSync(f)){res.writeHead(404);return res.end();}
  const ext=path.extname(f); res.writeHead(200,{'Content-Type':{'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.json':'application/json','.webmanifest':'application/manifest+json'}[ext]||'application/octet-stream'});
  fs.createReadStream(f).pipe(res);
}).listen(4173,()=>console.log('up'));
