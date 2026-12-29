import json, csv, io
from playwright.sync_api import sync_playwright
res=[]
def ok(c,m,x=''): res.append(c); print('PASS' if c else 'FAIL', m, str(x)[:160], flush=True)
OL={"docs":[{"title":"The Lion Women of Tehran","author_name":["Marjan Kamali"],"cover_i":14567890,"number_of_pages_median":336,"first_publish_year":2024},
            {"title":"The Lion Women of Tehran","author_name":["Marjan Kamali"],"cover_i":1,"number_of_pages_median":300},
            {"title":"The Stationery Shop","author_name":["Marjan Kamali"],"number_of_pages_median":320}]}
seen=[]
def ol(r):
    seen.append(r.request.url)
    if 'search.json' in r.request.url: r.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin':'*'}, body=json.dumps(OL))
    else: r.fulfill(status=200, content_type='image/jpeg', body=b'')
def gas(r):
    u=r.request.url
    body={"ok":True,"book":{"title":"Baba Segi","author":"Lola Shoneyin"},"sessions":[],"league":[],"quizzes":[]}
    if 'action=reviews' in u: body={"ok":True,"reviews":[],"avg":0,"count":0}
    if 'action=insight' in u or 'action=summary' in u: body={"ok":False}
    r.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin':'*'}, body=json.dumps(body))
with sync_playwright() as p:
    b=p.chromium.launch()
    for w in (390, 820, 1280):
        C=b.new_context(viewport={'width':w,'height':900}, service_workers='block', accept_downloads=True)
        C.route('https://openlibrary.org/**', ol); C.route('https://covers.openlibrary.org/**', ol); C.route('https://script.google.com/**', gas)
        a=C.new_page(); errs=[]; a.on('pageerror', lambda e: (errs.append(str(e)), print('STACK', a.url, (e.stack or '')[:500])))
        a.goto('http://localhost:8844/app/'); a.wait_for_timeout(1500)
        for lab in ['Continue without linking','Start reading']:
            l=a.get_by_role('button', name=lab)
            if l.count(): l.first.click(); a.wait_for_timeout(700)
        a.goto('http://localhost:8844/app/#/library/mine'); a.wait_for_timeout(1000)
        add=a.get_by_role('button', name='Add a book')
        if not add.count(): add=a.locator('button:has-text("Add")')
        add.first.click(); a.wait_for_timeout(500)
        a.locator("button:has-text(\"I'm reading it elsewhere\")").click(); a.wait_for_timeout(400)
        if w==390:
            ok(a.locator('#findbook').count()==1, 'Track a book: Find the book field')
        a.fill('#findbook','lion women'); a.wait_for_timeout(1200)
        items=a.locator('.found')
        if w==390:
            ok(items.count()==2, 'results de-duplicated (same title and author once)', items.count())
            ok(a.locator('.found').first.bounding_box()['height']>=44, 'result rows at least 44px tall')
        items.first.click(); a.wait_for_timeout(300)
        if w==390:
            ok(a.input_value('#t')=='The Lion Women of Tehran' and a.input_value('#a')=='Marjan Kamali' and a.input_value('#p')=='336', 'picking fills title, author and pages (editable)')
        a.fill('#p','352'); a.fill('#c','88'); a.click('button:has-text("Add book")'); a.wait_for_timeout(1000)
        bk=a.evaluate("""new Promise(r=>{const q=indexedDB.open('nouveau');q.onsuccess=()=>{const g=q.result.transaction('kv').objectStore('kv').get('books');g.onsuccess=()=>r(g.result)}})""")
        mine=[x for x in (bk or []) if x.get('title')=='The Lion Women of Tehran']
        if w==390:
            ok(mine and mine[0]['totalPages']==352 and 'covers.openlibrary.org/b/id/14567890-M.jpg' in (mine[0].get('coverUrl') or ''), 'saved with edited pages and the Open Library cover', mine[0] if mine else bk)
            ok(all('openlibrary.org/search.json' in u or 'covers.' in u for u in seen) and not any('member' in u or 'key=' in u for u in seen), 'only the typed words go to Open Library')
        a.goto('http://localhost:8844/app/#/'); a.wait_for_timeout(1200)
        ring=a.locator('.ring[role=progressbar]')
        ok(ring.count()==1 and ring.get_attribute('aria-valuenow')=='25' and '25%' in ring.inner_text(), f'{w}px: Home current book shows a progress ring (25%) with the progressbar role')
        if w==390:
            ok(a.locator('.ring circle').nth(1).get_attribute('stroke')=='var(--sky)', 'ring is sky blue while reading')
            sx=a.evaluate('document.documentElement.scrollWidth>innerWidth'); ok(not sx, 'no sideways scroll at 390')
            a.goto('http://localhost:8844/app/#/settings'); a.wait_for_timeout(1000)
            with a.expect_download() as d: a.click('button:has-text("Download my reading record")')
            txt=open(d.value.path(),encoding='utf-8-sig').read()
            rows=list(csv.reader(io.StringIO(txt)))
            ok(rows[0]==['Title','Author','Pages','Progress','How','Added','Finished','Earlier finishes'] and any(r[:4]==['The Lion Women of Tehran','Marjan Kamali','352','25%'] for r in rows), 'CSV: books with pages and progress', rows[:3])
            ok(['Month','Minutes read'] in rows, 'CSV: minutes read each month')
            # finished book turns the ring orange
            a.evaluate("""new Promise(r=>{const q=indexedDB.open('nouveau');q.onsuccess=()=>{const tx=q.result.transaction('kv','readwrite');const s=tx.objectStore('kv');const g=s.get('books');g.onsuccess=()=>{const bs=g.result;bs.forEach(b=>{b.progress=1;b.currentPage=b.totalPages});s.put(bs,'books');tx.oncomplete=r}}})""")
            a.goto('http://localhost:8844/app/#/'); a.reload(); a.wait_for_timeout(1500)
            rr=a.locator('.ring circle')
            ok(rr.count()==0 or rr.nth(1).get_attribute('stroke')=='var(--orange)', 'ring orange when finished (or the card moves on to the next book)')
        # offline search
        if w==1280:
            C.unroute('https://openlibrary.org/**'); C.route('https://openlibrary.org/**', lambda r: r.abort())
            a.goto('http://localhost:8844/app/#/library/mine'); a.wait_for_timeout(800)
            add=a.get_by_role('button', name='Add a book')
            if not add.count(): add=a.locator('button:has-text("Add")')
            add.first.click(); a.wait_for_timeout(400); a.locator("button:has-text(\"I'm reading it elsewhere\")").click(); a.fill('#findbook','anything'); a.wait_for_timeout(1200)
            ok("couldn't search right now" in a.inner_text('body').lower() and a.locator('#t').is_editable(), 'offline: says so, typing by hand still works')
        ok(not errs, f'{w}px: no script errors', errs)
        C.close()
    b.close()
print(f'{sum(res)}/{len(res)} passed')
