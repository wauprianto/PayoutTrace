"""TraceFlow acceptance on the actual offline Studio, with synthetic data."""
import json, os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
ROOT=Path(__file__).resolve().parents[1]
def run(p):
    req=[];errors=[]
    p.on('request',lambda r:req.append(r.url) if r.url.startswith(('http:','https:')) else None)
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.context.set_offline(True)
    p.goto((ROOT/'dist/PayoutTrace.html').as_uri())
    def click(act, scope=''):
        scope=p.locator(scope) if scope else p
        scope.locator(f'[data-act="{act}"]:visible').first.click()
    def closed():p.locator('dialog').wait_for(state='hidden')
    def report():
        click('export')
        with p.expect_download() as dl:click('json','dialog')
        closed()
        return json.loads(dl.value.path().read_text())
    assert p.locator('.tf-step').count()==4
    assert p.locator('.tf-complete').count()==2
    expect(p.locator('[aria-current=step]')).to_contain_text('Rekonsiliasi')
    r=report();s=r['summary'];assert s['orders']==12450 and s['matched']==12255
    expect(p.locator('.tf-focus h2')).to_contain_text('195')
    assert s['unexplained']==3750000
    expect(p.locator('.tf-focus')).to_contain_text('Rp31.609.000')
    expect(p.locator('.receipt-head')).to_contain_text('SP-26010001')
    expect(p.locator('.receipt-difference')).to_contain_text('+Rp150.000')
    assert p.locator('#reconciliation-ledger').evaluate('(e)=>e.compareDocumentPosition(document.querySelector(".studio-flow")) & Node.DOCUMENT_POSITION_FOLLOWING')
    # Workflow buttons open working controls rather than decorative steps.
    click('import','.tf-workflow');assert p.locator('#orders').is_visible();click('close','dialog');closed()
    click('tf-mapping','.tf-workflow');expect(p.locator('#profile')).to_be_focused();click('close','dialog');closed()
    click('export','.tf-workflow');assert p.locator('dialog [data-act=json]').is_visible();click('close','dialog');closed()
    p.locator('#market').select_option('Shopee')
    click('tf-review','.tf-focus')
    expect(p.locator('#reconciliation-ledger')).to_be_focused()
    expect(p.locator('[data-act="tab:review"]')).to_have_attribute('aria-pressed','true')
    assert p.locator('#market').input_value()==''
    expect(p.locator('#result-status')).to_contain_text('195')
    # Row background click updates the evidence without opening a second dashboard.
    p.locator('[data-row]').nth(1).locator('td').nth(1).click()
    expect(p.locator('.receipt-head')).to_contain_text('SP-26010013')
    expect(p.locator('.receipt-difference')).to_contain_text('−Rp150.000')
    click('receipt-detail');expect(p.locator('dialog')).to_contain_text('SP-26010013')
    p.keyboard.press('Escape');closed();expect(p.locator('[data-act=receipt-detail]')).to_be_focused()
    click('orders')
    for w in (320,375,390,768,1024,1440):
        p.set_viewport_size({'width':w,'height':900});p.evaluate('scrollTo(0,0)')
        for theme in ('light','dark'):
            if p.locator('html').get_attribute('data-theme')!=theme:click('theme')
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),(w,theme)
            assert p.locator('.studio-branches').evaluate('(e)=>getComputedStyle(e).animationName')=='none'
            bounds=p.locator('nav').bounding_box()
            if w<=760:assert bounds['y']>800,(w,theme,bounds)
            else:assert bounds['y']<90,(w,theme,bounds)
        print(w,'both themes, navigation anchored, reduced motion',flush=True)
    click('theme')
    click('language');expect(p.locator('.tf-focus h2')).to_contain_text('195 orders need review')
    click('language')
    click('import','.tf-workflow')
    p.locator('#orders').set_input_files(str(ROOT/'examples/orders.csv'))
    p.locator('#events').set_input_files(str(ROOT/'examples/november.csv'))
    click('run','dialog');closed()
    r=report();s=r['summary'];assert s['orders']==6
    expected=s['orders']-s['matched']
    expect(p.locator('.tf-focus h2')).to_contain_text(str(expected))
    click('settings');p.locator('#cut').fill('1900-01-01');click('change','dialog');closed()
    expect(p.locator('.tf-focus h2')).to_contain_text('0 pesanan')
    assert p.locator('.tf-complete').count()==0
    click('tf-review','.tf-focus');expect(p.locator('#reconciliation-ledger .empty')).to_be_visible()
    assert not req,req;assert not errors,errors
    print('PASS actual demo/import counts, workflow actions, selected receipt, review reset, empty scope, bilingual, mobile/desktop, offline',flush=True)
with sync_playwright() as pw:
    options={'args':['--disable-gpu']}
    if os.getenv('CHROMIUM_PATH'):options['executable_path']=os.getenv('CHROMIUM_PATH')
    b=pw.chromium.launch(**options)
    p=b.new_page(viewport={'width':1440,'height':1000},accept_downloads=True,reduced_motion='reduce')
    p.set_default_timeout(12000);run(p);p.close()
    # Non-reduced motion enables actual CSS stream and perspective interaction.
    p=b.new_page(viewport={'width':1440,'height':1000},reduced_motion='no-preference')
    p.goto((ROOT/'dist/PayoutTrace.html').as_uri())
    p.locator('.studio-flow').scroll_into_view_if_needed()
    expect(p.locator('.studio-branches')).to_have_class('studio-branches tf-stream-visible')
    assert p.locator('.studio-branches').evaluate('(e)=>getComputedStyle(e).animationName')=='tf-stream-in'
    target=p.locator('.tf-step').first;target.scroll_into_view_if_needed();box=target.bounding_box();p.mouse.move(box['x']+box['width']*.8,box['y']+box['height']*.7)
    p.wait_for_timeout(300)
    assert target.evaluate('(e)=>getComputedStyle(e).transform')!='none'
    print('PASS stream animation and fine-pointer 3D transform',flush=True)
    b.close()
