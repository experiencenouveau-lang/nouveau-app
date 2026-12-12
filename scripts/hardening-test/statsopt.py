import json
from playwright.sync_api import sync_playwright
posts=[]
def route(r):
    u=r.request.url
    if not u.startswith('https://script.google.com/'): return r.continue_()
    if r.request.method=='POST':
        d=json.loads(r.request.post_data or '{}')
        if d.get('type')=='stats': posts.append(d)
        return r.fulfill(status=200, body='{"ok":true}', headers={'Access-Control-Allow-Origin':'*','Content-Type':'application/json'})
    r.fulfill(status=200, body='{"ok":false}', headers={'Access-Control-Allow-Origin':'*','Content-Type':'application/json'})
with sync_playwright() as p:
    b=p.chromium.launch(); c=b.new_context(viewport={'width':390,'height':844},service_workers='block'); c.route('**/*',route); pg=c.new_page()
    pg.goto('http://localhost:4173/app/'); pg.wait_for_timeout(1200); pg.click('text=Continue without linking'); pg.wait_for_timeout(300); pg.locator('input').first.fill('Test'); pg.click('text=Start reading'); pg.wait_for_timeout(800)
    pg.reload(); pg.wait_for_timeout(2000); print('posts while off:', len(posts))
    pg.goto('http://localhost:4173/app/#/settings'); pg.wait_for_timeout(1000)
    pg.click('text=Share anonymous reading stats'); pg.wait_for_timeout(500)
    pg.screenshot(path='ux/24-stats-optin.png')
    pg.reload(); pg.wait_for_timeout(2500); print('posts after opt-in:', len(posts), json.dumps(posts[-1]) if posts else '')
    pg.reload(); pg.wait_for_timeout(2000); print('posts after another open same day:', len(posts))
    b.close()
