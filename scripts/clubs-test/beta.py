import json, time, urllib.request
from playwright.sync_api import sync_playwright
C=json.load(open('/tmp/codes.json'))
API='https://script.google.com/'
LOG=[]
def log(kind,msg): LOG.append((kind,msg)); print(kind,msg)
def api(params=None, body=None):
    q='?'+urllib.parse.urlencode(params) if params else ''

    r=urllib.request.Request('http://localhost:4173/api'+q, data=json.dumps(body).encode() if body else None, method='POST' if body else 'GET', headers={'Content-Type':'text/plain'})
    return json.loads(urllib.request.urlopen(r).read())
import urllib.parse
def route(r):
    u=r.request.url
    if not u.startswith(API): return r.continue_()
    q=u.split('?',1)[1] if '?' in u else ''
    req=urllib.request.Request('http://localhost:4173/api'+('?'+q if q else ''), data=r.request.post_data_buffer if r.request.method=='POST' else None, method=r.request.method, headers={'Content-Type':'text/plain'})
    r.fulfill(status=200, body=urllib.request.urlopen(req).read(), headers={'Content-Type':'application/json','Access-Control-Allow-Origin':'*'})
def clear(pg):
    end=time.time()+8
    while time.time()<end and pg.locator('.toast').count(): time.sleep(.2)
def toast(pg, timeout=8000, avoid=None):
    end=time.time()+timeout/1000
    while time.time()<end:
        el=pg.locator('.toast')
        if el.count():
            t=el.last.inner_text()
            if t!=avoid: return t
        time.sleep(.15)
    return None
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch()
    def ctx(dark=False):
        c=b.new_context(viewport={'width':390,'height':844}, device_scale_factor=2, service_workers='block', color_scheme='dark' if dark else 'light')
        c.route('**/*', route); pg=c.new_page()
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: m.type=='error' and 'Service Worker' not in m.text and errs.append(m.text[:200]))
        return c,pg
    H,hp=ctx()
    # H1 bad host link
    hp.goto('http://localhost:4173/app/#host=AAAAAAAAAAAA'); time.sleep(2.5)
    first=toast(hp, 10000); log('INFO','bad link toast: '+str(first)); time.sleep(4.5)
    t=hp.inner_text('body')+str(first); log('PASS' if "didn't work" in t or 'Enter the host code' in t else 'FAIL','bad host link shows sign-in + message')
    # H2 typed code, lowercase with spaces
    hp.fill('#hc', C['host'].lower()[:6]+' '+C['host'].lower()[6:]); 
    log('OBS','code field value after typing: '+hp.input_value('#hc'))
    btn=hp.locator('button:has-text("Open host tools")')
    log('INFO','button enabled with space: '+str(btn.is_enabled()))
    if btn.is_enabled(): btn.click()
    try: hp.wait_for_selector('text=Your club\'s look', timeout=8000); log('PASS','host code with lowercase/space accepted')
    except: log('FAIL','host code with lowercase/space rejected'); hp.fill('#hc',C['host']); btn.click(); hp.wait_for_selector("text=Your club's look")
    hp.screenshot(path='shots/b-h-top.png')
    # H3 Save look disabled when unchanged
    log('PASS' if not hp.locator('text=Save look').is_enabled() else 'FAIL','Save look disabled until a change')
    # H4 logo upload big image
    hp.set_input_files('input[type=file]','/tmp/biglogo.png'); time.sleep(1)
    src=hp.locator('.field img.club-mark').get_attribute('src') or ''
    log('PASS' if src.startswith('data:image/jpeg') and len(src)<40000 else 'FAIL',f'4000px logo resized to data URL of {len(src)} chars')
    hp.click('.swatch[aria-label="#C9962B"]'); hp.fill('#tg','x'*120); log('OBS','tagline maxlength -> '+str(len(hp.input_value('#tg'))))
    hp.fill('#tg','Lagos reads loud'); clear(hp); hp.click('text=Save look'); log('INFO','save look toast: '+str(toast(hp)))
    time.sleep(.5); hp.screenshot(path='shots/b-h-look.png')
    # H5 book: ends before starts, invalid cover
    hp.fill('#bt','Stay With Me'); hp.fill('#ba',''); hp.fill('#bs','2026-12-31'); hp.fill('#be','2026-12-01'); hp.fill('#bc','http://insecure.example/cover.jpg')
    clear(hp); hp.click('text=Save book'); tt=toast(hp); log('INFO','book save toast: '+str(tt))
    v=api(body={'type':'hostget','host':C['host']})
    log('FAIL' if v['book']['starts']>v['book']['ends'] else 'PASS', f"end date before start accepted: starts {v['book']['starts']} ends {v['book']['ends']}")
    log('FAIL' if v['book']['cover']=='' and tt and 'saved' in tt else 'PASS', f"http cover silently dropped (cover='{v['book']['cover']}') while toast said '{tt}'")
    hp.fill('#bs','2026-12-01'); hp.fill('#be','2026-12-31'); hp.fill('#bc',''); clear(hp); hp.click('text=Save book'); toast(hp)
    # H6 events: past event and limit
    for i,d in enumerate(['2026-11-20','2026-11-21','2026-11-22']):
        api(body={'type':'clubevent','host':C['host'],'event':{'date':d,'title':f'Backdated {i}'}})
    ot=api({'action':'opentable'}); lc=[x for x in ot['table'] if x['name']=='Lit Circle Lagos']
    log('FAIL' if lc and lc[0]['events']>=3 else 'PASS', f"backdated events count toward Open League (Lit Circle points: {lc[0]['points'] if lc else 0})")
    n=0
    for i in range(25):
        r=api(body={'type':'clubevent','host':C['host'],'event':{'date':'2026-10-0%d'%(i%9+1),'title':f'Spam {i}'}}); n+= r.get('ok',False)
    log('FAIL' if n==25 else 'PASS', f'event cap bypassed with past dates: {n}/25 accepted')
    hp.reload(); hp.wait_for_selector("text=Your club's look"); time.sleep(.5)
    log('OBS','host events list length after spam: %d'%hp.locator('.host .session').count())
    # H7 quiz: answer marks empty option C via API
    r=api(body={'type':'clubquiz','host':C['host'],'set':'Bad','unlock':0,'questions':[{'q':'Q?','a':'x','b':'y','answer':'C'}]})
    sp=api({'action':'clubspace','code':C['code']})
    log('FAIL' if r.get('ok') else 'PASS', 'server accepts a question whose answer is an empty option (app then drops it silently)')
    api(body={'type':'clubquiz','host':C['host'],'op':'delete','set':'Bad'})
    # H8 UI quiz write validation: answer on empty option C
    hp.click('text=Write a set'); hp.fill('#qn','Part one'); hp.fill('#qu','0')
    ins=hp.locator('.q-edit input.input'); ins.nth(0).fill('Who narrates?'); ins.nth(1).fill('Yejide'); ins.nth(2).fill('Akin')
    hp.locator('.q-opt input[type=radio]').nth(2).check()
    log('PASS' if not hp.locator('text=Save set').is_enabled() else 'FAIL','Save set blocked when the ticked answer is empty')
    hp.locator('.q-opt input[type=radio]').nth(0).check(); clear(hp); hp.click('text=Save set'); log('INFO','write set toast: '+str(toast(hp)))
    hp.screenshot(path='shots/b-h-quiz.png', full_page=True)
    # unlock 150
    r=api(body={'type':'clubquiz','host':C['host'],'set':'Over','unlock':150,'questions':[{'q':'Q?','a':'x','b':'y','answer':'A'}]})
    hv=api(body={'type':'hostget','host':C['host']}); log('OBS','unlock 150 stored as '+str([s['unlock'] for s in hv['quizSets'] if s['set']=='Over']))
    api(body={'type':'clubquiz','host':C['host'],'op':'delete','set':'Over'})
    # H9 hide/show
    clear(hp); hp.click('button:has-text("Hide")'); log('INFO','hide toast: '+str(toast(hp)))
    ot=api({'action':'opentable'}); log('PASS' if not any(x['name']=='Lit Circle Lagos' for x in ot['table']) else 'FAIL','hidden club leaves Open League')
    clear(hp); hp.click('button:has-text("Show")'); toast(hp)
    # host is a member of own club?
    hp.goto('http://localhost:4173/app/#/club'); time.sleep(1.5)
    log('OBS','host device Club tab shows own club: '+str(hp.locator('.club-head').count()>0))
    # ---------- MEMBER ----------
    M,mp=ctx()
    mp.goto(f"http://localhost:4173/app/#club={C['code']}"); time.sleep(1.2)
    mp.locator('input').first.fill('Amaka'); mp.locator('button:has-text("Join")').first.click(); mp.wait_for_selector('text=Good', timeout=20000); time.sleep(.5)
    mp.screenshot(path='shots/b-m-home.png')
    home=mp.inner_text('body'); log('OBS','Home after joining shows club book? '+str('Stay With Me' in home))
    mp.goto('http://localhost:4173/app/#/club'); mp.wait_for_selector('.club-head'); time.sleep(1)
    mp.screenshot(path='shots/b-m-club.png', full_page=True)
    ct=mp.inner_text('body'); log('PASS' if 'Stay With Me' in ct and 'Part one' in ct else 'FAIL','member sees club book and quiz')
    log('FAIL' if 'Backdated' in ct or 'Spam' in ct else 'PASS','past events hidden from members')
    # Start book elsewhere
    mp.click('text=Start the book'); mp.click("text=I'm reading it elsewhere")
    mp.fill('#c','40'); mp.fill('#p','320'); mp.click('button:has-text("Add book")'); time.sleep(2)
    mp.goto('http://localhost:4173/app/#/club'); time.sleep(2)
    mp.screenshot(path='shots/b-m-progress.png')
    hv=api(body={'type':'hostget','host':C['host']})
    am=[m for m in hv['members'] if m['name']=='Amaka']
    log('PASS' if am and am[0]['progress'] and abs(am[0]['progress']-0.125)<.01 else 'FAIL', f"host sees member progress: {am}")
    # quiz play
    q=mp.locator('.club-space .quiz-card:has-text("Part one")'); log('INFO','quiz card text: '+q.inner_text().replace('\n',' | '))
    q.click(); time.sleep(1); mp.click('text=Start quiz'); time.sleep(.5)
    mp.locator('.quiz-option, .option, button.choice').first.click() if mp.locator('.quiz-option, .option, button.choice').count() else None
    mp.screenshot(path='shots/b-m-quiz.png')
    body=mp.inner_text('body')
    # click the first answer by text
    try: mp.click('text=Yejide', timeout=3000)
    except: pass
    time.sleep(.5)
    for lab in ['See my score','See score','Finish','Next']:
        if mp.locator(f'button:has-text("{lab}")').count(): mp.locator(f'button:has-text("{lab}")').first.click(); break
    time.sleep(2); res=mp.inner_text('body'); mp.screenshot(path='shots/b-m-quizdone.png')
    log('INFO','quiz result note: '+' '.join([l for l in res.split('\n') if 'leaderboard' in l.lower()][:2]))
    sp=api({'action':'clubspace','code':C['code']}); log('OBS','club leaderboard names: '+str([(x['name'],x['score']) for x in sp['leaderboard']]))
    # retake = practice
    mp.goto('http://localhost:4173/app/#/club'); time.sleep(1.5)
    mp.screenshot(path='shots/b-m-club-after.png', full_page=True)
    log('OBS','club page after quiz: '+' | '.join([l for l in mp.inner_text('body').split('\n') if 'score' in l.lower() or 'Amaka' in l][:4]))
    # second member on another device, same name -> leaderboard shows both
    M2,m2=ctx(); m2.goto(f"http://localhost:4173/app/#club={C['code']}"); time.sleep(1.2)
    m2.locator('input').first.fill('Amaka'); m2.locator('button:has-text("Join")').first.click(); m2.wait_for_selector('text=Good', timeout=20000)
    hv=api(body={'type':'hostget','host':C['host']}); log('OBS','host members list: '+str([m['name'] for m in hv['members']]))
    m2.goto('http://localhost:4173/app/#/club'); time.sleep(1.5)
    q=m2.locator('.club-space .quiz-card:has-text("Part one")'); log('INFO','locked card for member without book: '+q.inner_text().replace('\n',' | '))
    q.click(); time.sleep(1); log('PASS' if 'still locked' in m2.inner_text('body') else 'FAIL','quiz locked for member without the book')
    M2.close()
    # outsider reads answers
    log('OBS','clubspace GET exposes answers to anyone with the club code: '+str('answer' in json.dumps(sp['quizzes'][:1])))
    sz=len(json.dumps(api({'action':'opentable'}))); log('OBS',f'opentable payload {sz} bytes with one logo')
    # Library: club book on which shelf
    mp.goto('http://localhost:4173/app/#/library/mine'); time.sleep(1); log('OBS','My books shows club book: '+str('Stay With Me' in mp.inner_text('body')))
    # dark mode screenshot
    mp.goto('http://localhost:4173/app/#/settings'); time.sleep(1)
    if mp.locator('text=Dark').count(): mp.click('text=Dark'); time.sleep(.5)
    mp.goto('http://localhost:4173/app/#/club'); time.sleep(1.2); mp.screenshot(path='shots/b-m-dark.png')
    # leave club -> club quizzes stale?
    mp.goto('http://localhost:4173/app/#/settings'); time.sleep(1)
    if mp.locator('text=Light').count(): mp.click('text=Light')
    mp.click('button:has-text("Leave club")'); time.sleep(.5)
    cb=mp.locator('.sheet button:has-text("Leave")')
    if cb.count(): cb.last.click()
    time.sleep(1.5)
    mp.goto('http://localhost:4173/app/#/club'); time.sleep(1)
    log('PASS' if mp.locator('.club-head').count()==0 else 'FAIL','club page gone after leaving')
    hv=api(body={'type':'hostget','host':C['host']}); log('OBS','members after leave: '+str([m['name'] for m in hv['members']]))
    # club book quiz still reachable after leaving?
    qid=None
    # switch club via code form
    mp.goto('http://localhost:4173/app/#/library/league'); time.sleep(1.2)
    mp.screenshot(path='shots/b-m-league.png', full_page=True)
    b.close()
print('ERRORS', errs[:8])
json.dump(LOG, open('/tmp/beta.json','w'))
