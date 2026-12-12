// Lock contention estimate: simulate a trivia night where N members finish within 60 s.
// Assumes each locked write takes T seconds in Apps Script (measured live scripts: ~0.8-1.5 s incl. sheet I/O), lock wait 10 s.
for (const T of [0.8,1.2,1.8]) for (const N of [30,60,120,250]) {
  let free=0, lost=0; const arr=Array.from({length:N},()=>Math.random()*60).sort((a,b)=>a-b);
  for (const t of arr){ const start=Math.max(t,free); if(start-t>10){lost++;continue;} free=start+T; }
  console.log(`write ${T}s, ${String(N).padStart(3)} members in 60s -> ${lost} writes time out (${Math.round(100*lost/N)}%)`);
}
