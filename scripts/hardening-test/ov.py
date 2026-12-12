import time
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch()
    for w in (390,360,320):
        c=b.new_context(viewport={'width':w,'height':800},service_workers='block'); c.route('https://script.google.com/**', lambda r: r.fulfill(status=200, body='{"ok":false}', headers={'Access-Control-Allow-Origin':'*','Content-Type':'application/json'}))
        pg=c.new_page(); pg.goto('http://localhost:4173/app/'); time.sleep(1)
        if pg.locator('text=Continue without linking').count():
            pg.click('text=Continue without linking'); time.sleep(.5); pg.locator('input').first.fill('Test'); pg.click('text=Start reading'); time.sleep(1)
        pg.goto('http://localhost:4173/app/#/library/mine'); time.sleep(1); pg.get_by_role('button', name=__import__('re').compile('add', __import__('re').I)).first.click(); time.sleep(.4); pg.click("text=I'm reading it elsewhere"); time.sleep(.4)
        r=pg.evaluate("()=>{const a=document.querySelector('#c').getBoundingClientRect(),b=document.querySelector('#p').getBoundingClientRect(),s=document.querySelector('.sheet').getBoundingClientRect();return [Math.round(a.left),Math.round(a.right),Math.round(b.left),Math.round(b.right),Math.round(s.right)]}")
        print(w, 'current', r[0],'-',r[1],' total', r[2],'-',r[3],' sheet right', r[4], 'OK' if r[3]<=r[4] else 'OVERFLOW')
        if w==360: pg.screenshot(path='/home/claude/test/ux/17-track-fixed.png')
        c.close()
