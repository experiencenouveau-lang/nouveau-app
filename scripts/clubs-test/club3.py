# Nouveau as the default club, the follow-Nouveau switch, and monthly reads (up next, start now, past reads).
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
with sync_playwright() as p:
    b=p.chromium.launch(); errs=[]
    def ctx():
        c=b.new_context(viewport={'width':390,'height':844},service_workers='block'); c.route('**/*',route); pg=c.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); return pg
    def text(pg): return pg.inner_text('body').lower()
    # 1. No club: Nouveau is the default club
    n=ctx(); n.goto(A); n.wait_for_timeout(1500); n.get_by_text('Continue without linking').click(); n.locator('input').first.fill('Ngozi'); n.get_by_text('Start reading').click(); n.wait_for_timeout(1500)
    ok('this month at nouveau' in text(n), 'no club: Home shows Nouveau\'s book of the month')
    n.goto(A+'#/library'); n.wait_for_timeout(800); ok(n.locator('[role=tab][aria-selected=true]').inner_text()=='Nouveau', 'no club: Library opens on Nouveau')
    n.goto(A+'#/settings'); n.wait_for_timeout(800); ok('also follow nouveau' not in text(n), 'no club: no follow switch')
    # 2. Host lines up the next book and starts it
    h=ctx(); h.goto(A+'#host='+C['host2']); h.wait_for_selector('#host-next', timeout=20000)
    h.click('#host-next button:has-text("Add the next book")'); h.fill('#nt','Americanah'); h.fill('#na','Chimamanda Ngozi Adichie'); h.click('#host-next button:has-text("Line it up")'); h.wait_for_timeout(1500)
    ok('Americanah' in h.inner_text('#host-next') and 'starts by itself' in h.inner_text('#host-next').lower(), 'host lined up the next book')
    h.screenshot(path='ux/40-host-upnext.png', full_page=True)
    # 3. Club member (not a Nouveau member): only the club
    m=ctx(); m.goto(A+'#club='+C['code2']); m.wait_for_timeout(1500); m.locator('input').first.fill('Esi'); m.locator('button:has-text("Join")').first.click(); m.wait_for_selector('.club-head', timeout=15000); m.wait_for_timeout(1200)
    t=text(m); ok('baba segi' not in t and 'clubhouse' not in t, 'club member: no Nouveau book or sessions on the Club tab')
    ok('up next' in t and 'americanah' in t, 'club member sees up next'); ok('powered by nouveau' in t, 'quiet Powered by Nouveau signature')
    m.screenshot(path='ux/41-member-club.png', full_page=True)
    m.goto(A+'#/'); m.wait_for_timeout(1200); t=text(m)
    ok('this month at nouveau' not in t and 'this month at book bae accra' in t, 'club member: Home shows the club\'s book, not Nouveau\'s')
    ok('next club event' in t, 'club member: Home shows the next club event'); m.screenshot(path='ux/42-member-home.png', full_page=True)
    m.goto(A+'#/library'); m.wait_for_timeout(1000); tabs=m.locator('[role=tab]').all_inner_texts()
    ok(tabs[0] in ('Our club','Book Bae Accra') and 'Nouveau' not in tabs, 'club member: Library opens on the club shelf, no Nouveau tab ('+', '.join(tabs)+')')
    ok('League' in tabs, 'the League stays')
    m.goto(A+'#/settings'); m.wait_for_timeout(800); ok('also follow nouveau' not in text(m), 'not a Nouveau member: no follow switch')
    ok(text(m).index('league club') < text(m).index('nouveau membership'), 'club first in Settings')
    # 4. Host starts the next book now: the old one goes to past reads
    h.click('#host-next button:has-text("Start it now")'); h.wait_for_timeout(300); h.locator('.sheet button:has-text("Start now")').click(); h.wait_for_timeout(1800)
    ok('Americanah' in h.inner_text('#host-book') if h.locator('#host-book input#bt').count()==0 else h.input_value('#bt')=='Americanah', 'host: Americanah is now the book of the month')
    ok('past reads' in text(h) and 'stay with me' in text(h), 'host: the finished book is in past reads')
    m.evaluate("indexedDB.open('nouveau-clubs')"); m.goto(A+'#/library/club'); m.reload(); m.wait_for_timeout(2500); t=text(m)
    ok('americanah' in t and 'past reads' in t and 'stay with me' in t, 'member: club shelf shows the new book and past reads')
    m.screenshot(path='ux/43-member-shelf.png', full_page=True)
    # 5. A Nouveau member in a club gets the switch
    f=ctx(); f.goto(A+'#member='+C['memberKey']); f.wait_for_timeout(2500); f.goto(A+'#club='+C['code2']); f.wait_for_timeout(1500)
    if f.locator('button:has-text("Join")').count(): f.locator('button:has-text("Join")').first.click(); f.wait_for_timeout(2000)
    f.goto(A+'#/'); f.wait_for_timeout(1500); ok('this month at nouveau' not in text(f), 'Nouveau member in a club: Nouveau hidden by default')
    f.goto(A+'#/settings'); f.wait_for_timeout(1000); ok(f.locator('text=Also follow Nouveau').count()==1, 'Nouveau member in a club: switch offered')
    f.locator('label:has-text("Also follow Nouveau") input').check(); f.wait_for_timeout(800)
    f.goto(A+'#/club'); f.wait_for_timeout(1500); t=text(f)
    ok('also following nouveau' in t and t.index('book bae accra') < t.index('also following nouveau'), 'switch on: Nouveau appears below the club')
    f.goto(A+'#/library'); f.wait_for_timeout(800); tabs=f.locator('[role=tab]').all_inner_texts(); ok(tabs[1:2]==['Nouveau'] and tabs[0]=='Book Bae Accra', 'switch on: both shelves ('+', '.join(tabs)+')')
    f.goto(A+'#/'); f.wait_for_timeout(1000); ok('this month at nouveau' in text(f) and 'this month at book bae accra' in text(f), 'switch on: Home shows both')
    f.screenshot(path='ux/44-follower-home.png', full_page=True)
    print('errors', errs); b.close()
print(f'{sum(res)}/{len(res)} passed')
