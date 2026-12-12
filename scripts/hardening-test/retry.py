import json, time, re
from playwright.sync_api import sync_playwright
KEY='a1'*16; state={'fail':True,'posts':[]}
def route(r):
    u=r.request.url
    if not u.startswith('https://script.google.com/'): return r.continue_()
    hdr={'Access-Control-Allow-Origin':'*','Content-Type':'application/json'}
    if r.request.method=='POST':
        d=json.loads(r.request.post_data or '{}')
        if d.get('type')=='score':
            state['posts'].append((d['set'], d['score'], 'fail' if state['fail'] else 'ok'))
            if state['fail']: return r.fulfill(status=500, body='busy', headers=hdr)
            return r.fulfill(status=200, body='{"ok":true,"counted":true}', headers=hdr)
        return r.fulfill(status=200, body='{"ok":false}', headers=hdr)
    if 'action=profile' in u: return r.fulfill(status=200, body=json.dumps({'ok':True,'firstName':'Tobi','city':'Abuja','pioneer':True,'status':'member','since':'2026-12-01'}), headers=hdr)
    if 'action=leaderboard' in u: return r.fulfill(status=200, body='{"ok":true,"book":"x","final":false,"closes":"","top":[],"crown":null}', headers=hdr)
    return r.fulfill(status=200, body='{"ok":false}', headers=hdr)
with sync_playwright() as p:
    b=p.chromium.launch(); c=b.new_context(viewport={'width':390,'height':844},service_workers='block'); c.route('**/*',route); pg=c.new_page(); pg.on('console', lambda m: print('CONS', m.type, m.text[:200])); pg.on('pageerror', lambda e: print('PERR', e)); pg.on('requestfailed', lambda r: 'script.google' in r.url and print('RFAIL', r.method, r.failure))
    pg.goto(f'http://localhost:4173/app/#member={KEY}'); pg.wait_for_timeout(int(2*1000))
    pg.goto('http://localhost:4173/app/#/club'); pg.wait_for_timeout(int(1.5*1000))
    pg.locator('text=Start the book').first.click(); pg.wait_for_timeout(int(.5*1000)); pg.click("text=I'm reading it elsewhere"); pg.fill('#c','300'); pg.fill('#p','300'); pg.click('button:has-text("Add book")'); pg.wait_for_timeout(int(1.5*1000))
    pg.goto('http://localhost:4173/app/#/club'); pg.wait_for_timeout(int(1.5*1000))
    pg.locator('.quiz-card').first.click(); pg.wait_for_timeout(int(1*1000)); pg.click('text=Start quiz')
    for i in range(12):
        opts=pg.locator('.quiz-opt, button.opt, .options button')
        btns=[x for x in pg.locator('button').all() if x.is_visible()]
        # click the first answer-looking button (not Next/See)
        clicked=False
        for x in btns:
            t=x.inner_text().strip()
            if t and not re.search(r'Next|See my score|Club|Start', t) and len(t)<120: x.click(); clicked=True; break
        pg.wait_for_timeout(int(.3*1000))
        if pg.locator('button:has-text("See my score")').count(): pg.click('button:has-text("See my score")'); break
        if pg.locator('button:has-text("Next")').count(): pg.locator('button:has-text("Next")').first.click()
        pg.wait_for_timeout(int(.2*1000))
    pg.wait_for_timeout(int(10*1000)); print('BODY', pg.inner_text('body')[:400].replace('\n',' | '))
    note=' '.join(l for l in pg.inner_text('body').split('\n') if 'leaderboard' in l.lower())
    print('after failures:', state['posts'], '| note:', note)
    state['fail']=False
    pg.reload(); pg.wait_for_timeout(int(4*1000))
    print('after reconnect:', state['posts'])
    sent=pg.evaluate("""async()=>{const db=await new Promise(r=>{const q=indexedDB.open('nouveau-quiz');q.onsuccess=()=>r(q.result)});return await new Promise(r=>{const t=db.transaction('kv').objectStore('kv').get('results');t.onsuccess=()=>r(JSON.stringify(Object.values(t.result||{}).map(x=>x.first)))})}""")
    print('stored first attempt:', sent)
    b.close()
