import json, time, urllib.request, urllib.parse
from playwright.sync_api import sync_playwright
C=json.load(open('/tmp/codes.json')); API='https://script.google.com/'
def route(r):
    u=r.request.url
    if not u.startswith(API): return r.continue_()
    q=u.split('?',1)[1] if '?' in u else ''
    req=urllib.request.Request('http://localhost:4173/api'+('?'+q if q else ''), data=r.request.post_data_buffer if r.request.method=='POST' else None, method=r.request.method, headers={'Content-Type':'text/plain'})
    r.fulfill(status=200, body=urllib.request.urlopen(req).read(), headers={'Content-Type':'application/json','Access-Control-Allow-Origin':'*'})
AUDIT="""() => {
 const out={small:[],tiny:[],h:document.documentElement.scrollHeight};
 for (const el of document.querySelectorAll('button,a,input,select,label.btn,[role=button]')) {
   const r=el.getBoundingClientRect(); if(!r.width||!r.height) continue;
   const st=getComputedStyle(el); if(st.visibility==='hidden') continue;
   if(r.height<44 || r.width<44) out.small.push((el.innerText||el.getAttribute('aria-label')||el.type||el.tagName).trim().slice(0,30)+` ${Math.round(r.width)}x${Math.round(r.height)}`);
 }
 for (const el of document.querySelectorAll('p,span,label,li')) { const fs=parseFloat(getComputedStyle(el).fontSize); if(fs<13 && el.innerText.trim()) out.tiny.push(el.innerText.trim().slice(0,30)+' '+fs+'px'); }
 out.small=[...new Set(out.small)].slice(0,40); out.tiny=[...new Set(out.tiny)].slice(0,15); return out; }"""
res={}
def shot(pg,name,full=True):
    time.sleep(.6); pg.screenshot(path=f'ux/{name}.png', full_page=full); res[name]=pg.evaluate(AUDIT)
with sync_playwright() as p:
    b=p.chromium.launch()
    def ctx():
        c=b.new_context(viewport={'width':390,'height':844}, device_scale_factor=1, service_workers='block'); c.route('**/*', route); return c, c.new_page()
    # Host journey from email, new device
    H,hp=ctx()
    print('step host'); hp.goto('http://localhost:4173/app/#/host'); time.sleep(1.5); shot(hp,'01-host-signin',False)
    hp.fill('#hc',C['host']); hp.click('text=Open host tools'); hp.wait_for_selector("text=Your club's look"); shot(hp,'02-host-empty')
    hp.fill('#bt','The Famished Road'); hp.fill('#ba','Ben Okri'); hp.click('text=Save book'); time.sleep(2.5)
    print('step write'); hp.click('text=Write a set'); shot(hp,'03-host-writeset')
    hp.goto('http://localhost:4173/app/#/settings'); time.sleep(1.2); shot(hp,'04-settings-as-new-host')
    # Member
    print('step member'); M,mp=ctx()
    mp.goto(f"http://localhost:4173/app/#club={C['code2']}"); time.sleep(1.5); shot(mp,'05-join',False)
    mp.locator('input').first.fill('Amaka'); mp.locator('button:has-text("Join")').first.click(); mp.wait_for_selector('text=Good', timeout=20000); shot(mp,'06-home-after-join')
    mp.goto('http://localhost:4173/app/#/club'); mp.wait_for_selector('.club-head'); time.sleep(1); shot(mp,'07-club-tab')
    mp.click('text=Start the book'); time.sleep(.6); shot(mp,'08-add-sheet',False)
    mp.click("text=I'm reading it elsewhere"); time.sleep(.4); shot(mp,'09-elsewhere',False)
    mp.fill('#c','50'); mp.fill('#p','300'); mp.click('button:has-text("Add book")'); time.sleep(1.5)
    mp.goto('http://localhost:4173/app/#/club'); time.sleep(1.5); shot(mp,'10-club-with-book')
    mp.goto('http://localhost:4173/app/#/library/league'); time.sleep(1.5); shot(mp,'11-league')
    mp.goto('http://localhost:4173/app/#/library/mine'); time.sleep(1); shot(mp,'12-mybooks')
    mp.goto('http://localhost:4173/app/#/settings'); time.sleep(1); shot(mp,'13-settings-member')
    # Outsider sees league tab with no club
    O,op=ctx(); op.goto('http://localhost:4173/app/'); time.sleep(1)
    if op.locator('text=Continue without linking').count(): op.click('text=Continue without linking')
    op.goto('http://localhost:4173/app/#/library/league'); time.sleep(1.5); shot(op,'14-league-outsider')
    op.goto('http://localhost:4173/app/#/club'); time.sleep(1); shot(op,'15-club-outsider')
    b.close()
json.dump(res,open('ux/audit.json','w'),indent=1)
for k,v in res.items(): print(k,'height',v['h'],'| small targets:',len(v['small']),v['small'][:8],'| tiny:',v['tiny'][:4])
