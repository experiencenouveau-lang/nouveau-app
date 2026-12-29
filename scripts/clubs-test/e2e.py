import json, re, time
from playwright.sync_api import sync_playwright
C=json.load(open('/tmp/codes.json'))
API='https://script.google.com/'
def route(r):
    u=r.request.url
    if not u.startswith(API): return r.continue_()
    q=u.split('?',1)[1] if '?' in u else ''
    import urllib.request
    req=urllib.request.Request('http://localhost:4173/api'+('?'+q if q else ''), data=r.request.post_data_buffer if r.request.method=='POST' else None, method=r.request.method, headers={'Content-Type':'text/plain'})
    body=urllib.request.urlopen(req).read()
    r.fulfill(status=200, body=body, headers={'Content-Type':'application/json','Access-Control-Allow-Origin':'*'})
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch()
    def ctx():
        c=b.new_context(viewport={'width':390,'height':844}, device_scale_factor=2, service_workers='block')
        c.route('**/*', route); return c
    # ---- host ----
    c=ctx(); pg=c.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: m.type=='error' and errs.append(m.text))
    pg.goto(f"http://localhost:4173/app/#host={C['host']}"); pg.wait_for_selector('text=Host tools'); time.sleep(.5)
    pg.screenshot(path='shots/h1-host-top.png')
    pg.fill('#tg','Lagos reads loud'); pg.click('.swatch[aria-label="#1F8A70"]'); pg.click('text=Save look'); pg.wait_for_selector('text=Club look saved')
    pg.fill('#bt','Stay With Me'); pg.fill('#ba','Ayobami Adebayo'); pg.fill('#bs','2026-12-01'); pg.fill('#be','2026-12-31'); pg.click('text=Save book'); pg.wait_for_selector('text=Book of the month saved')
    pg.wait_for_selector('text=Ready-made sets'); pg.screenshot(path='shots/h2-bank.png', full_page=False)
    pg.click('.quiz-card:has-text("Opening chapters") >> text=Use'); pg.wait_for_selector('text=Opening chapters added')
    pg.click('text=Add an event'); pg.fill('#et','December meet'); pg.fill('#ed','2026-12-27'); pg.fill('#eh','4 PM WAT'); pg.fill('#ev','Rovingheights, VI'); pg.click('button:has-text("Add event")'); pg.wait_for_selector('text=Event added')
    pg.click('text=Write a set'); pg.fill('#qn','Midpoint'); pg.fill('#qu','50')
    ins=pg.locator('.q-edit input.input'); ins.nth(0).fill('Who narrates first?'); ins.nth(1).fill('Yejide'); ins.nth(2).fill('Akin')
    pg.click('text=Save set'); pg.wait_for_selector('text=Quiz set added'); time.sleep(.3)
    pg.screenshot(path='shots/h3-host-full.png', full_page=True)
    c.close()
    # ---- member ----
    c=ctx(); pg=c.new_page(); pg.on('pageerror', lambda e: print('PAGEERR',e)); pg.on('console', lambda m: m.type=='error' and print('CONS',m.text[:300]))
    pg.goto(f"http://localhost:4173/app/#club={C['code']}"); time.sleep(1.2)
    pg.screenshot(path='shots/m0-join.png')
    nm=pg.locator('input').first
    if nm.count(): nm.fill('Tobi')
    pg.locator('button:has-text("Join")').first.click(); pg.wait_for_selector('text=Good', timeout=20000); time.sleep(.5)
    if pg.locator('text=Continue without linking').count(): pg.click('text=Continue without linking'); time.sleep(.5)
    pg.goto('http://localhost:4173/app/#/club'); time.sleep(1)
    if pg.locator('text=Continue without linking').count(): pg.click('text=Continue without linking'); time.sleep(.5); pg.goto('http://localhost:4173/app/#/club')
    time.sleep(2); print('URL',pg.url); print(pg.inner_text('body')[:500]); pg.screenshot(path='shots/mdbg.png'); pg.wait_for_selector('.club-head'); time.sleep(1)
    pg.screenshot(path='shots/m1-club.png', full_page=True)
    # start the book (elsewhere mode) and log progress
    pg.click('text=Start the book'); time.sleep(.6); pg.screenshot(path='shots/m2-add.png')
    open('/tmp/add.txt','w').write(pg.inner_text('body'))
    pg.goto('http://localhost:4173/app/#/library/league'); time.sleep(1.2); pg.screenshot(path='shots/m3-open-league.png', full_page=True)
    c.close()
    b.close()
print('errors:', errs[:10])
