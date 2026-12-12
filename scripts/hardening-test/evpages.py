import time, json, urllib.request
from playwright.sync_api import sync_playwright
def route(r):
    u=r.request.url
    if not u.startswith('https://script.google.com/'): return r.continue_()
    q=u.split('?',1)[1] if '?' in u else ''
    req=urllib.request.Request('http://localhost:4173/api'+('?'+q if q else ''), data=r.request.post_data_buffer if r.request.method=='POST' else None, method=r.request.method, headers={'Content-Type': r.request.headers.get('content-type','text/plain')})
    r.fulfill(status=200, body=urllib.request.urlopen(req).read(), headers={'Content-Type':'text/html' if r.request.method=='POST' and 'form' in r.request.headers.get('content-type','') else 'application/json','Access-Control-Allow-Origin':'*'})
with sync_playwright() as p:
    b=p.chromium.launch(); c=b.new_context(viewport={'width':390,'height':844}); c.route('**/*',route); pg=c.new_page()
    errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:4173/event'); pg.wait_for_timeout(1500)
    print('when:', pg.inner_text('#ev-when'))
    pg.screenshot(path='ux/20-event-top.png')
    for i,(n,e,room) in enumerate([('Amaka','amaka@x.com','Abuja'),('Kola','kola@y.com','Lagos')]):
        pg.fill('#r-name',n); pg.fill('#r-email',e); pg.check(f'input[name=room][value={room}]'); pg.click('#rsvp-form button'); pg.wait_for_timeout(1500)
        print('status:', pg.inner_text('#r-status'))
    pg.screenshot(path='ux/21-event-rsvp.png', full_page=True)
    # door
    pg.goto('http://localhost:4173/checkin'); pg.wait_for_timeout(800)
    pg.fill('#code','wrong'); pg.click('#login button'); pg.wait_for_timeout(1200); print('wrong code toast:', pg.inner_text('#toast'))
    pg.fill('#code','DOOR-2027X'); pg.click('#login button'); pg.wait_for_timeout(1500)
    print('counts:', pg.inner_text('#counts').replace('\n',' '))
    pg.locator('button[data-op=in]').first.click(); pg.wait_for_timeout(1500)
    pg.fill('#wname','Zainab'); pg.select_option('#wroom','Lagos'); pg.click('#walk button'); pg.wait_for_timeout(1500)
    print('counts after:', pg.inner_text('#counts').replace('\n',' '))
    pg.fill('#q','zai'); pg.wait_for_timeout(300); print('search rows:', pg.locator('#list button').count())
    pg.fill('#q',''); pg.screenshot(path='ux/22-checkin.png', full_page=True)
    # stats
    pg.goto('http://localhost:4173/stats'); pg.wait_for_timeout(600); pg.fill('#code','STATS-2027X'); pg.click('#login button'); pg.wait_for_timeout(1500)
    print('stats:', pg.inner_text('#out')[:300].replace('\n',' | '))
    pg.screenshot(path='ux/23-stats.png', full_page=True)
    print('errors:', errs)
    b.close()
