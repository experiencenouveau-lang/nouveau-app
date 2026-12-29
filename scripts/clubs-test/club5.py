# Clubs release additions in the app (owner, 29 Dec): optional member email (join + Settings), host email export, co-hosts, recent changes.
import json, urllib.request
from playwright.sync_api import sync_playwright
C=json.load(open('/tmp/codes.json')); API='https://script.google.com/'
def route(r):
    u=r.request.url
    if not u.startswith(API): return r.continue_()
    q=u.split('?',1)[1] if '?' in u else ''
    req=urllib.request.Request('http://localhost:4173/api'+('?'+q if q else ''), data=r.request.post_data_buffer if r.request.method=='POST' else None, method=r.request.method, headers={'Content-Type':'text/plain'})
    r.fulfill(status=200, body=urllib.request.urlopen(req).read(), headers={'Content-Type':'application/json','Access-Control-Allow-Origin':'*'})
res=[]
def ok(c,m): res.append(c); print('PASS' if c else 'FAIL', m, flush=True)
A='http://localhost:4173/app/'
with sync_playwright() as p:
    b=p.chromium.launch(); errs=[]
    def ctx(w=390):
        c=b.new_context(viewport={'width':w,'height':844},service_workers='block',accept_downloads=True); c.route('**/*',route); c.grant_permissions(['clipboard-read','clipboard-write']); pg=c.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); return pg
    T=lambda pg: pg.inner_text('body').lower()
    # member joins with a bad email, then a good one
    m=ctx(); m.goto(A+'#club='+C['code']); m.wait_for_selector('#club-name', timeout=20000)
    ok(m.locator('label[for=club-email]').inner_text().startswith('Email (optional)'), 'join: optional email field')
    h1=m.locator('h1').first; ok(h1.evaluate("e=>[...e.querySelectorAll('span')].some(s=>getComputedStyle(s).whiteSpace==='nowrap' && s.textContent.trim().endsWith('.') && s.textContent.trim().length>1)"), 'join: full stop stays with the last word of the club name')
    m.fill('#club-name','Zainab'); m.fill('#club-email','zainab@bad'); m.click('button[type=submit]'); m.wait_for_timeout(800)
    ok('check the email' in T(m), 'join: bad email refused with a message')
    m.fill('#club-email','Zainab@Example.org'); m.click('button[type=submit]'); m.wait_for_url('**/#/club', timeout=10000)
    cached=m.evaluate("""new Promise(res=>{const q=indexedDB.open('nouveau-clubs');q.onsuccess=()=>{const tx=q.result.transaction('kv');const g=tx.objectStore('kv').get('space:%s');g.onsuccess=()=>res(!!(g.result&&g.result.ok))};q.onerror=()=>res(false)})""" % C['code'])
    ok(cached, 'join: the club page is cached before the Club tab opens (no stale look)')
    # Settings: email shown, remove it
    m.goto(A+'#/settings'); m.wait_for_selector('#my-club-email', timeout=10000)
    ok(m.input_value('#my-club-email')=='zainab@example.org', 'settings: the email is shown')
    # host: emails, co-hosts, recent changes
    h=ctx(); h.goto(A+'#host='+C['host']); h.wait_for_selector('text=Member emails', timeout=20000); h.wait_for_timeout(800)
    ok('1 member added an email' in T(h), 'host: email count')
    h.click('button:has-text("Copy emails")'); h.wait_for_timeout(1200)
    ok(h.evaluate('navigator.clipboard.readText()')=='zainab@example.org', 'host: Copy emails')
    with h.expect_download() as d: h.click('button:has-text("Download list (CSV)")')
    csv=open(d.value.path(),encoding='utf-8-sig').read()
    ok(csv.startswith('Name,Email,Joined') and 'zainab@example.org' in csv, 'host: CSV download with name, email, joined')
    h.fill('#cohost-name','Biebs'); h.click('button:has-text("Add co-host")'); h.wait_for_timeout(1500)
    code=h.locator('.host-code-show').inner_text().strip()
    ok(len(code)==12 and 'biebs' in T(h), 'host: co-host added, code shown once')
    ok('recent changes' in T(h) and 'added co-host biebs' in T(h), 'host: Recent changes lists it')
    co=ctx(); co.goto(A+'#host='+code); co.wait_for_selector('text=Member emails', timeout=20000); co.wait_for_timeout(800)
    ok('signed in as co-host: biebs' in T(co) and co.locator('#cohost-name').count()==0 and 'recent changes' not in T(co), 'co-host: full tools without co-host management or log')
    # member removes the email
    m.goto(A+'#/settings'); m.wait_for_selector('#my-club-email'); m.click('button:has-text("Remove email")'); m.wait_for_timeout(1500)
    h.reload(); h.wait_for_selector('text=Member emails', timeout=20000); h.wait_for_timeout(800)
    ok('no member has added an email yet' in T(h), 'member removed the email; export is empty')
    # main host removes the co-host
    h.click('button[aria-label="Remove co-host Biebs"]'); h.wait_for_timeout(300); h.locator('.sheet button:has-text("Remove")').last.click(); h.wait_for_timeout(1500)
    co.reload(); co.wait_for_timeout(2500); ok('host tools are for league club hosts' in T(co), "removed co-host's code stops working")
    # Your club tag in the Open League / League table
    m.goto(A+'#/library/league'); m.wait_for_timeout(2500)
    ok(m.locator('.lg-mine').count()<=1 and ('your club' in T(m)), 'League: Your club tag on the member\'s club')
    ok('can appear here' in T(m) or m.locator('text=Open League').count()==0, 'Open League wording: clubs can appear')
    m.screenshot(path='ux/60-league.png', full_page=True); h.screenshot(path='ux/61-host-cohosts.png', full_page=True)
    print('errors', errs); b.close()
print(f'{sum(res)}/{len(res)} passed')
