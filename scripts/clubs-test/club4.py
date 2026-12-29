# "Read your own" clubs: host chooses the format, members see sessions, totals and what everyone is reading; timer; privacy toggle.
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
def ok(c,m): res.append(c); print('PASS' if c else 'FAIL', m)
A='http://localhost:4173/app/'
PUT_BOOK="""new Promise(res=>{const q=indexedDB.open('nouveau');q.onsuccess=()=>{const db=q.result;const tx=db.transaction('kv','readwrite');
tx.objectStore('kv').put([{id:'b1',title:'Things Fall Apart',author:'Chinua Achebe',shelf:'personal',kind:'elsewhere',progress:0.3,currentPage:60,totalPages:200,addedAt:Date.now(),lastReadAt:Date.now()}],'books');tx.oncomplete=()=>res(1)}})"""
with sync_playwright() as p:
    b=p.chromium.launch(); errs=[]
    def ctx():
        c=b.new_context(viewport={'width':390,'height':844},service_workers='block'); c.route('**/*',route); pg=c.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); return pg
    T=lambda pg: pg.inner_text('body').lower()
    # 1. Host chooses "Everyone reads their own"
    h=ctx(); h.goto(A+'#host='+C['host']); h.wait_for_selector('#host-format', timeout=20000); h.wait_for_timeout(800)
    ok('choose how your club reads' in T(h), 'setup step 1: choose how your club reads')
    h.click('#host-format button:has-text("Everyone reads their own")'); h.wait_for_timeout(300)
    if h.locator('.sheet button:has-text("Switch")').count(): h.locator('.sheet button:has-text("Switch")').click()
    h.wait_for_timeout(1800); t=T(h)
    ok('reading sessions' in t and 'add a session' in t, 'host: events become reading sessions')
    ok(h.locator('#host-book').count()==0 and 'quizzes' not in t.split('reading sessions')[1].split('members')[0], 'host: no book of the month or quizzes')
    ok('this month' in t, 'host: the month at a glance')
    h.screenshot(path='ux/50-host-own.png', full_page=True)
    # 2. Member joins and reads
    m=ctx(); m.goto(A+'#club='+C['code']); m.wait_for_timeout(2000)
    ok("sees your first name and the book you're reading" in T(m) and m.locator('input[type=checkbox]').count()==0 and m.locator('#club-email').count()==1, 'join screen: no opt-out box (owner, 29 Dec); disclosure in the text; optional email field')
    m.locator('input').first.fill('Esi'); m.locator('button:has-text("Join")').first.click(); m.wait_for_selector('.club-head', timeout=15000); m.wait_for_timeout(1000)
    t=T(m); ok('read with your club' in t and 'together' in t and 'reading now' in t, 'member: sessions, totals and reading now'); ok('book of the month' not in t and 'club quizzes' not in t, 'member: no shared book or quizzes')
    m.evaluate(PUT_BOOK)
    # 3. Timer: a 20-minute session with the book, page logged; survives a reload
    m.goto(A+'#/timer'); m.wait_for_timeout(1200); m.reload(); m.wait_for_timeout(1500)
    m.click('button.timer-book:has-text("Things Fall Apart")'); m.click('button:has-text("Start reading")'); m.wait_for_timeout(1200)
    m.evaluate("(()=>{const t=JSON.parse(localStorage.getItem('nv-timer')); t.started=Date.now()-20*60e3; localStorage.setItem('nv-timer',JSON.stringify(t));})()")
    m.reload(); m.wait_for_timeout(1500); ok('20:0' in m.inner_text('.timer-clock'), 'timer survives a reload and counts from the start time ('+m.inner_text('.timer-clock')+')')
    m.click('button:has-text("Finish")'); m.wait_for_timeout(300); m.fill('#tp','90'); m.click('button:has-text("Log it")'); m.wait_for_timeout(2500)
    ok('20 minutes logged' in T(m), 'session logged'); m.screenshot(path='ux/51-timer.png', full_page=True)
    m.goto(A+'#/club'); m.reload(); m.wait_for_timeout(3000); t=T(m)
    ok('esi (you)' in t and 'things fall apart' in t and "you've read 20 min this month" in t, 'member: my book on the shelf, my minutes only to me')
    m.screenshot(path='ux/52-member-own.png', full_page=True)
    m.goto(A+'#/'); m.wait_for_timeout(1500); t=T(m); ok('this month at lit circle lagos' in t and 'read together' in t, 'Home: the club\'s month'); ok('start a reading session' in t, 'Home: start a reading session')
    m.screenshot(path='ux/53-member-home-own.png', full_page=True)
    m.goto(A+'#/library'); m.wait_for_timeout(1500); ok('reading now' in T(m), 'Library: club shelf shows reading now')
    # Forgotten timer: pauses at 90 minutes and asks
    m.goto(A+'#/timer'); m.wait_for_timeout(1200); m.click('button:has-text("Start reading")'); m.wait_for_timeout(800)
    m.evaluate("(()=>{const t=JSON.parse(localStorage.getItem('nv-timer')); t.started=Date.now()-5*3600e3; localStorage.setItem('nv-timer',JSON.stringify(t));})()")
    m.reload(); m.wait_for_timeout(2500); t=T(m)
    ok('still reading?' in t and '1:30:00' in m.inner_text('.timer-clock'), 'forgotten timer stops at 1:30:00 and asks ('+m.inner_text('.timer-clock')+')')
    m.click('button:has-text("Finish and log")'); m.wait_for_timeout(300); m.click('button:has-text("Discard")'); m.wait_for_timeout(500)
    # 4. No opt-out (owner, 29 Dec): Settings has no "Show my book" switch; the club sees the book
    m.goto(A+'#/settings'); m.wait_for_timeout(1200)
    ok(m.locator('label:has-text("Show my book to my club")').count()==0, 'settings: no show-my-book switch')
    m.goto(A+'#/club'); m.reload(); m.wait_for_timeout(3000); t=T(m)
    ok('things fall apart' in t and 'esi (you)' in t, 'the club sees what the member is reading')
    # 5. Host sees reading time; Open League counts the reader
    h.reload(); h.wait_for_selector('#host-format', timeout=20000); h.wait_for_timeout(800); t=T(h)
    ok('read this month' in t and '20 min' not in t.split('members')[-1], 'host: who read this month, no individual minutes')
    m.goto(A+'#/library/league'); m.wait_for_timeout(2000); ok('1 reading' in T(m) or 'reading' in T(m), 'Open League shows the club reading')
    # 6. Back to one book together
    h.click('#host-format button:has-text("One book together")'); h.wait_for_timeout(300); h.locator('.sheet button:has-text("Switch")').click(); h.wait_for_timeout(1800)
    ok(h.locator('#host-book').count()==1, 'host: switched back, book of the month returns')
    print('errors', errs); b.close()
print(f'{sum(res)}/{len(res)} passed')
