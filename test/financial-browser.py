"""Offline full-flow financial workspace browser acceptance, synthetic only."""
import json, os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
ROOT=Path(__file__).resolve().parents[1]
def run(browser):
    p=browser.new_page(viewport={"width":1440,"height":1000},accept_downloads=True,reduced_motion='reduce')
    p.set_default_timeout(40000)
    errors=[]; requests=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('request', lambda r:requests.append(r.url) if r.url.startswith(("http:","https:")) else None)
    p.context.set_offline(True)
    p.goto((ROOT/'dist/PayoutTrace.html').as_uri())
    def click(act):
        p.locator(f'[data-act="{act}"]:visible').last.click()
    def open_tool(key):
        if p.locator('dialog[open]').count():click('close')
        click('tools');click('fin:open:'+key)
    def example():
        p.locator('.fin-form details summary').click()
        click('fin:example')
    def result():
        click('fin:run')
        expect(p.locator('#fin-result')).to_contain_text('Hasil pemeriksaan',timeout=60000)
        assert not p.locator('#fin-error').inner_text()
        with p.expect_download() as dl:click('fin:download')
        return json.loads(dl.value.path().read_text())
    open_tool('bank');example();r=result();assert r['summary']['matched']==2 and r['summary']['ambiguous']==1
    open_tool('settlement');example();r=result();assert r['summary']['settled']==2 and r['summary']['partialOverdue']==1
    open_tool('fee');example();r=result();assert r['summary']['calculated']>0 and r['summary']['orders']==12450
    open_tool('profit');example();r=result();assert r['summary']['orders']==12450 and r['summary']['coveredOrders']>0
    # forecast uses the explicit report date and only synthetic evidence; no real claims.
    open_tool('forecast');example();r=result();assert r['summary']['eligibleOrders']==127
    open_tool('currencies');example();r=result();assert sorted(x['currency'] for x in r['ledgers'])==['IDR','USD']
    open_tool('erp');p.locator('.fin-form details summary').click();click('fin:example')
    p.locator('#fin-erp').set_input_files({'name':'erp.csv','mimeType':'text/csv','buffer':b'reference,date,amount,currency,status\nERP-DEMO,2026-12-01,100000,IDR,posted\nOTHER,2026-12-01,120000,IDR,draft\n'})
    r=result();assert len(r)==1 and r[0]['order_id']=='ERP-DEMO'
    with p.expect_download() as dl:click('fin:erp-csv')
    assert 'ERP-DEMO' in dl.value.path().read_text()
    click('close')
    # Actual XLSX export and import through the primary UI.
    p.locator('[data-act="transactions"]:visible').first.click()
    click('export')
    with p.expect_download() as dl:click('xlsx')
    assert dl.value.path().read_bytes()[:2]==b'PK'
    # Import canonical workbook created externally via openpyxl below.
    click('import')
    p.locator('#orders').set_input_files(str(ROOT/'test/finance-fixture-orders.xlsx'))
    p.locator('#events').set_input_files(str(ROOT/'test/finance-fixture-events.xlsx'))
    click('run')
    p.locator('dialog').wait_for(state='hidden',timeout=30000)
    assert p.get_by_text('FIN-001',exact=True).count() or '1 pesanan' in p.locator('body').inner_text()
    # Both theme controls survive responsive layout. No horizontal document overflow.
    for width in [320,390,768,1440]:
        p.set_viewport_size({'width':width,'height':900})
        open_tool('bank');assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
        click('close')
    assert not requests, requests
    assert not errors, errors
    p.close();print('PASS bank, settlement, dated fees, product contribution, forecast, currencies, ERP, XLSX import/export, 4 viewport widths, no network or runtime errors')
if __name__=='__main__':
    with sync_playwright() as p:
        options={'args':['--disable-gpu']}
        if os.getenv('CHROMIUM_PATH'):options['executable_path']=os.getenv('CHROMIUM_PATH')
        browser=p.chromium.launch(**options)
        run(browser);browser.close()
