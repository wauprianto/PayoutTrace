"""Exercise the self-contained HTML via Playwright. No customer data or remote website.

Build first: node scripts/build.js
Install a Playwright browser or set CHROMIUM_PATH to a compatible local browser.
Optional BROWSER=firefox|webkit and SCREENSHOT_DIR=/path/to/review.
"""
import json
import os
import csv
import io
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

root = Path(__file__).resolve().parents[1]
fixture = root / 'examples'
widths = [320, 375, 390, 768, 1024, 1440]


def test_browser(browser):
    p = browser.new_page(viewport={'width': 1440, 'height': 1000}, accept_downloads=True, reduced_motion='reduce')
    p.set_default_timeout(12000)
    failures, requests = [], []
    p.on('pageerror', lambda error: failures.append(str(error)))
    p.on('request', lambda r: requests.append(r.url) if r.url.startswith(('http:', 'https:')) else None)
    p.context.set_offline(True)
    p.goto((root / 'dist/PayoutTrace.html').as_uri())

    def click(action):
        selector=f'[data-act="{action}"]'
        dialog=p.locator('dialog[open]')
        button=dialog.locator(selector) if dialog.count() and dialog.locator(selector).count() else p.locator(selector)
        button.first.click()

    def download(action):
        with p.expect_download() as dl:
            click(action)
        contents=dl.value.path().read_text(encoding='utf-8-sig')
        if action in {'csv','orphans','json','summary','channels'}: closed()
        return contents

    def contains(text, parent='body'):
        expect(p.locator(parent)).to_contain_text(text, use_inner_text=True)

    def screenshot(name):
        directory=os.getenv('SCREENSHOT_DIR')
        if directory:
            path=Path(directory); path.mkdir(parents=True,exist_ok=True)
            p.screenshot(path=path/(name+'.png'),full_page=True,animations='disabled')

    def closed():
        modal=p.locator('dialog')
        modal.wait_for(state='hidden')
        # Native <dialog> becomes hidden before its asynchronous close event.
        # The app clears its contents and restores the opener in that event.
        # Wait for cleanup before focusing/activating the next control.
        expect(modal).to_be_empty()

    def import_fixture(files_orders=None, files_events=None, overrides=None, profile=None, plugin=None, append=False):
        click('import')
        if append: p.locator('#append').check()
        if profile: p.locator('#profile').select_option(profile)
        if files_orders is not None: p.locator('#orders').set_input_files(files_orders)
        if files_events is not None: p.locator('#events').set_input_files(files_events)
        for field, value in (overrides or {}).items(): p.locator('#'+field).select_option(value)
        if plugin: p.locator('#plugin').set_input_files(plugin)
        click('run');closed()

    def reset_to_demo():
        click('demo');click('confirm-demo');closed()

    def no_overflow(width, height=800):
        p.set_viewport_size({'width':width,'height':height})
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'), (width,p.evaluate('document.documentElement.scrollWidth'))

    contains('Rp3.750.000')
    contains('12.450 pesanan')
    contains('Residual absolut per kanal')
    contains('Prioritas investigasi')
    assert p.locator('.channel-summary').count()==3
    screenshot('PayoutTrace-Command-ID-desktop')
    # Four financial stages use the exact report summary, not static preview numbers.
    assert p.locator('.flow-step').count()==4
    expected_stages={'gross':'Rp3.456.985.000','expected':'Rp3.256.735.750','actual':'Rp3.224.890.750','residual':'Rp3.750.000'}
    for stage,value in expected_stages.items():
        control=p.locator(f'[data-act="flow:{stage}"]')
        assert value in control.inner_text(), (stage,value)
        control.focus();expect(control).to_be_focused()
        control.press('Enter')
        expect(p.locator('dialog[open]')).to_contain_text(value, use_inner_text=True)
        if stage=='residual':
            contains('bukan selisih neto langsung','dialog')
            screenshot('PayoutTrace-Command-residual-evidence')
        p.keyboard.press('Escape');closed()
        expect(control).to_be_focused()
    click('flow:residual');click('flowOrders:gap');closed()
    contains('1–10 dari 25');assert p.locator('nav [data-act="transactions"]').get_attribute('aria-current')=='page'
    click('orders')
    # Marketplace export must reconcile with the headline, excluding outstanding.
    click('export')
    channels=list(csv.DictReader(io.StringIO(download('channels'))))
    assert sum(int(r['orders']) for r in channels)==12450
    assert sum(int(r['unexplained_absolute_idr']) for r in channels)==3750000
    click('card:double_payout')
    contains('1–10 dari 12')
    assert p.locator('[data-act="card:double_payout"]').get_attribute('aria-pressed')=='true'
    click('next')
    assert p.locator('tr[data-row]').count() == 2
    first=p.locator('tr[data-row] .order-link').first
    first.focus();expect(first).to_be_focused();first.press('Enter')
    contains('Jejak transaksi', 'dialog')
    contains('Pencairan masuk','dialog')
    screenshot('PayoutTrace-Command-transaction-detail')
    assert 'double_payout' in json.loads(download('single'))['flags']
    p.keyboard.press('Escape');closed()
    expect(first).to_be_focused()
    click('refunds')
    click('card:cross')
    contains('1–10 dari 64')
    p.locator('tr[data-row]').first.click()
    assert p.locator('dialog .event').count() == 3
    click('close');closed()
    import_fixture(fixture/'orders.csv',fixture/'november.csv')
    contains('6 pesanan')
    click('export');first_report=json.loads(download('json'))
    for stage,key in [('gross','gross'),('expected','expected'),('actual','actual'),('residual','unexplained')]:
        exact='Rp'+f"{first_report['summary'][key]:,}".replace(',','.')
        assert exact in p.locator(f'[data-act="flow:{stage}"]').inner_text(), (stage,exact)
    import_fixture(files_events=fixture/'december.csv',append=True)
    contains('Rp210.000')
    click('tab:all')
    p.locator('#search').fill('N-001')
    assert p.locator('tr[data-row]').count() == 1
    click('export')
    assert len(download('csv').splitlines()) == 2
    click('export')
    report=json.loads(download('json'))
    assert report['summary']['matched'] == 2 and report['summary']['orphanEvents'] == 1
    click('audit')
    contains('N-999')
    contains('december.csv#9')
    contains('Mutasi tanpa pesanan · di luar total')
    screenshot('PayoutTrace-Command-audit-desktop')
    click('settings')
    p.locator('#cut').fill('2026-11-30')
    click('change');closed()
    click('orders')
    contains('1 pesanan')
    # Failed imports must preserve the prior successful report.
    click('import')
    p.locator('#orders').set_input_files({'name':'bad.csv','mimeType':'text/csv','buffer':b'bad\n1'})
    click('run')
    p.locator('#error').wait_for()
    contains('Missing column', '#error')
    click('close');closed();contains('1 pesanan')
    # Different default and per-file formats, plus multi-period deduplication.
    import_fixture([fixture/'orders.csv',fixture/'pesanan.csv'],[fixture/'november.csv',fixture/'mutasi.csv'],overrides={'orders-profile-1':'indonesia','events-profile-1':'indonesia'})
    click('export');mixed=json.loads(download('json'))
    assert mixed['summary']['orders']==6 and mixed['summary']['replayedRows']==2
    assert mixed['summary']['crossPeriod']==1
    import_fixture(fixture/'odoo.csv',fixture/'mutasi.csv',profile='custom',plugin=fixture/'profile.json')
    click('refunds');contains('Rp20.000')
    click('language');contains('Refund tracking')
    assert p.locator('html').get_attribute('lang')=='en'
    # All core views at common desktop/mobile dimensions, including the import and detail dialogs.
    for width in widths:
        for view in ('orders','transactions','refunds','audit'):
            click(view);no_overflow(width)
        click('orders');click('flow:expected');no_overflow(width);click('close');closed()
        click('import');no_overflow(width)
        if width<=760:
            assert p.locator('#mobile-sort').is_visible()
            assert p.locator('.list thead button').first.get_attribute('tabindex')=='-1'
        click('close');closed()
        click('tab:all');p.locator('tr[data-row] .order-link').first.click();no_overflow(width)
        click('close');closed()
    p.set_viewport_size({'width':390,'height':844});click('orders');click('tab:all')
    p.locator('#mobile-sort').select_option('order_id:asc')
    click('import');screenshot('PayoutTrace-Command-EN-mobile-import');click('close');closed()
    # Explicit cancel before clearing in-memory data.
    click('demo');contains('Clear data for this session?', 'dialog');click('close');closed();contains('1 orders')
    reset_to_demo();click('language');contains('12.450 pesanan');screenshot('PayoutTrace-Command-ID-mobile')
    click('filter');p.locator('#flag').select_option('gap');click('apply');closed();contains('1–10 dari 25')
    # Untrusted characters in IDs/filenames are displayed as literal text, not HTML.
    attack='<img src=x onerror="globalThis.__payoutTraceXSS=1">'
    order={'market':'Demo <b>Not markup','shop':'Local','order_id':attack,'date':'2026-12-31','gross':1234}
    event={**{k:order[k] for k in ('market','shop','order_id','date')},'event_id':'E-001','kind':'payout','amount':1234}
    import_fixture({'name':'source <test>.json','mimeType':'application/json','buffer':json.dumps([order]).encode()},
                   {'name':'settlement.json','mimeType':'application/json','buffer':json.dumps([event]).encode()})
    click('tab:all');contains(attack,'.list');assert p.locator('img').count()==0
    p.locator('tr[data-row] .order-link').first.click();contains('source <test>.json#1','dialog');assert p.locator('dialog img').count()==0
    assert p.evaluate('globalThis.__payoutTraceXSS === undefined')
    assert json.loads(download('single'))['order_id']==attack
    click('close');closed()
    # Inputs and reports deliberately disappear on reload. No persistent browser database.
    assert p.evaluate('''async ()=>{
      let stored=false;try{stored=localStorage.length>0||sessionStorage.length>0}catch{}
      if(indexedDB.databases){try{stored=stored||(await indexedDB.databases()).length>0}catch{}}
      return !stored;
    }''')
    p.reload();contains('12.450 pesanan');assert attack not in p.locator('body').inner_text()
    assert not failures, failures
    assert not requests, requests
    print('Offline browser checks passed:', browser.version, '| viewports:', ', '.join(map(str,widths)), '| network HTTP(S) requests: 0 | JS errors: 0',flush=True)
    p.context.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        engine=os.getenv('BROWSER','chromium')
        browser_type=getattr(pw,engine)
        options={}
        if engine=='chromium':
            options['args']=['--disable-gpu']
            if os.getenv('CHROMIUM_PATH'): options['executable_path']=os.getenv('CHROMIUM_PATH')
        browser=browser_type.launch(**options)
        try: test_browser(browser)
        finally: browser.close()
