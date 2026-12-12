from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(); c=b.new_context(viewport={'width':390,'height':844},service_workers='block')
    c.route('https://script.google.com/**', lambda r: r.fulfill(status=200, body='{"ok":false}', headers={'Access-Control-Allow-Origin':'*','Content-Type':'application/json'}))
    pg=c.new_page(); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:4173/app/'); pg.wait_for_timeout(1200)
    pg.click('text=Continue without linking'); pg.wait_for_timeout(400); pg.locator('input').first.fill('Test'); pg.click('text=Start reading'); pg.wait_for_timeout(800)
    pg.goto('http://localhost:4173/app/#/library/mine'); pg.wait_for_timeout(1000)
    pg.get_by_role('button', name='Add a book').first.click() if pg.get_by_role('button', name='Add a book').count() else pg.locator('text=Add a book').first.click()
    pg.wait_for_timeout(500)
    with pg.expect_file_chooser() as fc: pg.locator('button.choice').filter(has_text='EPUB').first.click() if pg.locator('button.choice').filter(has_text='EPUB').count() else pg.locator('button.choice').nth(1).click()
    fc.value.set_files('/tmp/test.epub'); pg.wait_for_timeout(5000)
    frames=[f for f in pg.frames if f!=pg.main_frame]
    txt=' '.join(f.inner_text('body')[:80] for f in frames if f.url!='about:blank' or True)
    print('url:', pg.url, '| reader text:', txt[:120].replace('\n',' '), '| errors:', errs[:3])
    pg.screenshot(path='ux/18-epub.png')
