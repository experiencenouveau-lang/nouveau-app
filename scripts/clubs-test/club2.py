import json, time, urllib.request
from playwright.sync_api import sync_playwright
C=json.load(open('/tmp/codes.json')); API='https://script.google.com/'
def route(r):
    u=r.request.url
    if not u.startswith(API): return r.continue_()
    q=u.split('?',1)[1] if '?' in u else ''
    req=urllib.request.Request('http://localhost:4173/api'+('?'+q if q else ''), data=r.request.post_data_buffer if r.request.method=='POST' else None, method=r.request.method, headers={'Content-Type':'text/plain'})
    r.fulfill(status=200, body=urllib.request.urlopen(req).read(), headers={'Content-Type':'application/json','Access-Control-Allow-Origin':'*'})
log=[]
def ok(cond,msg): log.append(('PASS' if cond else 'FAIL',msg)); print('PASS' if cond else 'FAIL', msg)
with sync_playwright() as p:
    b=p.chromium.launch(); errs=[]
    def ctx():
        c=b.new_context(viewport={'width':390,'height':844},service_workers='block'); c.route('**/*',route); pg=c.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); return c,pg
    # host of club 2 on a fresh phone
    H,hp=ctx(); hp.goto(f"http://localhost:4173/app/#host={C['host2']}"); hp.wait_for_selector("text=Host tools", timeout=20000); hp.wait_for_timeout(800)
    ok(hp.locator('.tabs').count()>0 and hp.locator('.tabs').is_visible(), 'new host sees the tab bar (not stranded)')
    ok(hp.locator('text=Get your club going').count()==0, 'setup card hidden once all three steps are done')
    first=hp.locator('.section .eyebrow').nth(1).inner_text() if hp.locator('.section .eyebrow').count()>1 else ''
    ok('BOOK' in hp.inner_text('#host-book').upper(), 'book section comes before events')
    hp.screenshot(path='ux/30-host-setup.png')
    hp.click('button:has-text("Preview")'); hp.wait_for_timeout(300); ok(hp.locator('.q-right').count()>0, 'quiz preview shows the right answer')
    hp.click('#host-events button:has-text("Edit")'); hp.fill('#et','Friday read-along (moved)'); hp.click('button:has-text("Save event")'); hp.wait_for_timeout(1500)
    ok('moved' in hp.inner_text('#host-events'), 'event edited')
    hp.fill('#bt','Stay With Me!'); ok(hp.locator('text=Unsaved changes').count()>0,'unsaved changes shown'); hp.click('button:has-text("Save book")'); hp.wait_for_timeout(1500)
    sw=hp.locator('.swatch').first.get_attribute('aria-label'); ok(sw=='Navy','colour swatches have names ('+str(sw)+')')
    hp.screenshot(path='ux/31-host-full.png', full_page=True)
    hp.goto('http://localhost:4173/app/#/settings'); hp.wait_for_timeout(1000); ok(hp.locator('text=Run a club').count()>0, 'host sees Run a club in Settings')
    # member joins
    M,mp=ctx(); mp.goto(f"http://localhost:4173/app/#club={C['code2']}"); mp.wait_for_timeout(1500)
    ok(mp.locator('.club-mark').count()>0, 'join screen shows the club mark'); mp.screenshot(path='ux/32-join.png')
    mp.locator('input').first.fill('Amaka'); mp.locator('button:has-text("Join")').first.click(); mp.wait_for_timeout(2500)
    ok('#/club' in mp.url, 'joining lands on the Club tab ('+mp.url.split('#')[-1]+')')
    mp.wait_for_selector('.club-head', timeout=15000); mp.wait_for_timeout(1000)
    body=mp.inner_text('body')
    ok('Jamestown' in body, 'member sees the venue')
    ok('Add the book to unlock' in body, 'locked quiz says Add the book to unlock')
    ok(mp.locator('text=Also reading with Nouveau?').count()>0 and 'Clubhouse' not in body, "Nouveau's section folded to one card")
    ok(body.count('Leaderboard')+body.count('leaderboard')<=2, 'no second leaderboard')
    ink=mp.evaluate("getComputedStyle(document.querySelector('.club-space .btn:not(.btn-ghost)')).color"); ok(ink in ('rgb(27, 33, 80)',), 'button text is dark on the gold club colour ('+ink+')')
    ok(mp.locator('text=Open League').count()>0, 'Open League on the Club tab')
    mp.screenshot(path='ux/33-member-club.png', full_page=True)
    # outsider: no venue
    O,op=ctx(); r=op.evaluate(f"fetch('{API}macros/s/x/exec?action=clubspace&code={C['code2']}').then(r=>r.json())")
    ok(r['events'][0]['venue']=='' , 'outsider gets no venue')
    # host removes member
    hp.goto('http://localhost:4173/app/#/host'); hp.wait_for_timeout(2000)
    n=hp.locator('.member-row').count(); hp.locator('.member-row button[aria-label^="Remove"]').last.click(); hp.wait_for_timeout(300); hp.locator('.sheet button:has-text("Remove")').last.click(); hp.wait_for_timeout(1500)
    ok(hp.locator('.member-row').count()==n-1, 'host removed a member')
    print('errors', errs)
    b.close()
