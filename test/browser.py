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
        selector=f'[data-act="{action}"]:visible'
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
        # Dismissal must leave no stale content; this is synchronous in the app.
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
    # Both palettes are the identical studio, not two dashboards.
    # The active data, selected receipt, layout geometry, DOM identity and input
    # filters must survive theme toggling in place.
    assert p.locator('#studio-summary .studio-kpi').count()==3
    assert p.locator('.studio-flow .studio-endpoint').count()==3
    assert p.locator('#reconciliation-ledger #receipt-preview').is_visible()
    before=p.evaluate('''()=>{
      const selectors=['#studio-summary','.studio-flow','#reconciliation-ledger','#receipt-preview','nav'];
      window.__studioNodes=selectors.map(s=>document.querySelector(s));
      return {html:document.querySelector('#app').innerHTML,bounds:window.__studioNodes.map(n=>[n.offsetWidth,n.offsetHeight,n.getBoundingClientRect().x,n.getBoundingClientRect().y])};
    }''')
    click('theme');assert p.locator('html').get_attribute('data-theme')=='dark'
    after=p.evaluate('''()=>{
      const selectors=['#studio-summary','.studio-flow','#reconciliation-ledger','#receipt-preview','nav'];
      return {html:document.querySelector('#app').innerHTML,bounds:selectors.map(s=>{const n=document.querySelector(s);return [n.offsetWidth,n.offsetHeight,n.getBoundingClientRect().x,n.getBoundingClientRect().y]})};
    }''')
    assert before==after,(before['bounds'],after['bounds'])
    assert p.evaluate("window.__studioNodes.every(n=>n.isConnected)")
    click('theme');assert p.locator('html').get_attribute('data-theme')=='light'
    # Reconciliation navigation anchors the same page and preserves workspace scope.
    click('transactions');assert p.locator('#studio-summary').is_visible() and p.locator('#receipt-preview').is_visible()
    click('orders');assert p.locator('#studio-summary').is_visible() and p.locator('#receipt-preview').is_visible()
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
    # Reproduce the close-event race in one event-loop task: close the
    # expected drawer, intentionally move focus to actual, then let the queued
    # native close event run. It must not refocus the previous opener.
    for width in widths:
        p.set_viewport_size({'width':width,'height':800})
        for stage in ('expected','actual'):
            click('flow:'+stage)
            other='actual' if stage=='expected' else 'expected'
            p.evaluate('''async other=>{
              const modal=document.querySelector('dialog');
              const target=document.querySelector('[data-act="flow:'+other+'"]');
              const event=new Promise(resolve=>modal.addEventListener('close',resolve,{once:true}));
              modal.querySelector('[data-act="close"]').click();
              if(modal.open||modal.childElementCount)throw Error('Dismissal not synchronous');
              target.focus();
              await event;
            }''',other)
            expect(p.locator(f'[data-act="flow:{other}"]')).to_be_focused()
            p.keyboard.press('Enter')
            expect(p.locator('dialog[open]')).to_contain_text(expected_stages[other])
            p.keyboard.press('Escape');closed()
            expect(p.locator(f'[data-act="flow:{other}"]')).to_be_focused()
        # Closing and reopening before the queued close event is delivered
        # cannot erase or redirect focus inside the replacement drawer.
        click('flow:expected')
        p.evaluate('''async ()=>{
          const modal=document.querySelector('dialog');
          const event=new Promise(resolve=>modal.addEventListener('close',resolve,{once:true}));
          modal.querySelector('[data-act="close"]').click();
          document.querySelector('[data-act="flow:actual"]').click();
          await event;
        }''')
        expect(p.locator('dialog[open]')).to_contain_text(expected_stages['actual'])
        expect(p.locator('dialog [data-act="close"]')).to_be_focused()
        p.keyboard.press('Escape');closed()
        expect(p.locator('[data-act="flow:actual"]')).to_be_focused()
    p.set_viewport_size({'width':1440,'height':1000})
    click('filter');click('settings');p.keyboard.press('Escape');closed()
    expect(p.locator('[data-act="filter"]')).to_be_focused()
    click('flow:residual');click('flowOrders:gap');closed()
    expect(p.locator('#app')).to_be_focused()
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
    # Both themes remain responsive and functional, without changing report data.
    click('theme')
    assert p.locator('html').get_attribute('data-theme')=='dark'
    for width in widths:
        for name in ('orders','transactions','refunds','audit'):
            click(name);no_overflow(width)
        click('orders');click('flow:expected');no_overflow(width);click('close');closed()
    click('theme');assert p.locator('html').get_attribute('data-theme')=='light'
    p.set_viewport_size({'width':390,'height':844})
    click('orders');click('tab:all')
    # Explicit cancel before clearing in-memory data.
    click('demo');contains('Clear data for this session?', 'dialog');click('close');closed();contains('1 orders')
    reset_to_demo();click('language');contains('12.450 pesanan');screenshot('PayoutTrace-Command-ID-mobile')
    click('filter');p.locator('#flag').select_option('gap');click('apply');closed();contains('1–10 dari 25');expect(p.locator('[data-act=filter]')).to_be_focused()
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
    # Same order ID in two stores is not combined or allowed to share a dispute.
    scoped_orders=[{'market':'Demo','shop':shop,'order_id':'A-1','date':'2026-12-29','gross':gross}
                   for shop,gross in [('One',1000),('Two',2000)]]
    scoped_events=[{**{k:r[k] for k in ('market','shop','order_id','date')},'event_id':'E-1','kind':'payout','amount':r['gross']-100} for r in scoped_orders]
    import_fixture({'name':'two-stores.json','mimeType':'application/json','buffer':json.dumps(scoped_orders).encode()},
                   {'name':'two-settlements.json','mimeType':'application/json','buffer':json.dumps(scoped_events).encode()})
    click('tab:all');contains('2 orders' if p.locator('html').get_attribute('lang')=='en' else '2 pesanan')
    select=p.locator('#store-scope')
    select.select_option(json.dumps(['Demo','One'],separators=(',',':')))
    click('export');one=json.loads(download('json'))
    assert one['summary']['gross']==1000 and len(one['rows'])==1 and one['rows'][0]['shop']=='One'
    click('transactions');click('tab:all')
    assert p.locator('#receipt-preview').is_visible()
    p.locator('tr[data-row] .order-link').first.click()
    p.locator('#dispute-status').select_option('submitted')
    p.locator('#dispute-note').fill('Reference <literal>')
    click('save-dispute');closed()
    assert p.locator('.dispute-tag').count()==1
    select=p.locator('#store-scope')
    select.select_option(json.dumps(['Demo','Two'],separators=(',',':')))
    click('export');two=json.loads(download('json'))
    assert two['summary']['gross']==2000 and len(two['rows'])==1 and two['rows'][0]['shop']=='Two'
    assert p.locator('.dispute-tag').count()==0
    click('history')
    with p.expect_download() as dl: click('snapshot-save')
    snapshot=dl.value.path().read_bytes()
    snap=json.loads(snapshot)
    assert snap['format']=='payouttrace-workspace' and snap['version']==1 and len(snap['data']['orders'])==2
    assert len(snap['disputes'])==1 and json.loads(snap['disputes'][0][0])[1]=='One'
    click('close');closed()
    reset_to_demo()
    click('history')
    assert p.locator('[data-act=snapshot-save]').count()==0
    p.locator('#snapshot-file').set_input_files({'name':'workspace.json','mimeType':'application/json','buffer':snapshot})
    click('snapshot-load');assert p.locator('#snapshot-error').inner_text()
    p.locator('#snapshot-confirm').check()
    click('snapshot-load');closed()
    click('export');restored=json.loads(download('json'))
    assert restored['summary']['gross']==3000 and len(restored['rows'])==2
    p.locator('#store-scope').select_option(json.dumps(['Demo','One'],separators=(',',':')))
    click('tab:all');p.locator('tr[data-row] .order-link').first.click()
    assert p.locator('#dispute-status').input_value()=='submitted'
    assert p.locator('#dispute-note').input_value()=='Reference <literal>'
    click('close');closed()
    # Invalid snapshots must not replace existing local data.
    click('history')
    invalid=snapshot.replace(b'"gross":1000',b'"gross":1000.00000000000000001')
    p.locator('#snapshot-file').set_input_files({'name':'invalid.json','mimeType':'application/json','buffer':invalid})
    p.locator('#snapshot-confirm').check();click('snapshot-load')
    expect(p.locator('#snapshot-error')).not_to_be_empty()
    click('close');closed();click('export');assert json.loads(download('json'))['summary']['gross']==1000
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


def test_touch(browser):
    # Browser-emulated touch, not a claim of physical iOS/Android testing.
    for width in (320,390):
        page=browser.new_page(viewport={'width':width,'height':844},has_touch=True,reduced_motion='reduce')
        requests=[];errors=[]
        page.on('request',lambda r:requests.append(r.url) if r.url.startswith(('http:','https:')) else None)
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.context.set_offline(True)
        page.goto((root / 'dist/PayoutTrace.html').as_uri())
        first=page.locator('[data-act="flow:expected"]')
        second=page.locator('[data-act="flow:actual"]')
        first.tap()
        expect(page.locator('dialog[open]')).to_contain_text('Rp3.256.735.750')
        page.locator('dialog [data-act="close"]').tap()
        expect(first).to_be_focused()
        second.tap()
        expect(page.locator('dialog[open]')).to_contain_text('Rp3.224.890.750')
        page.locator('dialog [data-act="close"]').tap()
        expect(second).to_be_focused()
        expect(page.locator('dialog')).to_be_empty()
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert not requests and not errors,(requests,errors)
        page.context.close()
    print('Emulated touch dismissal passed at 320 and 390 px; no HTTP(S) requests or JS errors',flush=True)


if __name__ == '__main__':
    with sync_playwright() as pw:
        engine=os.getenv('BROWSER','chromium')
        browser_type=getattr(pw,engine)
        options={}
        if engine=='chromium':
            options['args']=['--disable-gpu']
            if os.getenv('CHROMIUM_PATH'): options['executable_path']=os.getenv('CHROMIUM_PATH')
        browser=browser_type.launch(**options)
        try:
            test_browser(browser)
            test_touch(browser)
        finally: browser.close()
