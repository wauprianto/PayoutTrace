"""Optional smoke test. Build first, then run with Python and Playwright Chromium."""
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
fixture = root / 'examples'


def test_browser(browser):
    p = browser.new_page(viewport={'width': 1440, 'height': 960}, accept_downloads=True)
    p.set_default_timeout(7000)
    failures = []
    p.on('pageerror', lambda error: failures.append(str(error)))
    p.on('request', lambda r: failures.append(r.url) if r.url.startswith(('http:', 'https:')) else None)
    p.context.set_offline(True)
    p.goto((root / 'dist/PayoutTrace.html').as_uri())

    def click(action):
        p.locator(f'[data-act="{action}"]').first.click()

    def download(action):
        with p.expect_download() as dl:
            click(action)
        return dl.value.path().read_text(encoding='utf-8-sig')

    def contains(text, parent='body'):
        assert text in p.locator(parent).inner_text(), text

    contains('Rp3.750.000')
    click('card:double_payout')
    contains('1–10 dari 12')
    click('next')
    assert p.locator('tr[data-row]').count() == 2
    p.locator('tr[data-row]').first.click()
    contains('Jejak transaksi', 'dialog')
    assert 'double_payout' in json.loads(download('single'))['flags']
    p.keyboard.press('Escape')
    click('refunds')
    click('card:cross')
    contains('1–10 dari 64')
    p.locator('tr[data-row]').first.click()
    assert p.locator('dialog .event').count() == 3
    click('close')
    click('import')
    p.locator('#orders').set_input_files(fixture / 'orders.csv')
    p.locator('#events').set_input_files(fixture / 'november.csv')
    click('run')
    p.locator('dialog').wait_for(state='hidden')
    contains('6 pesanan')
    click('import')
    p.locator('#append').check()
    p.locator('#events').set_input_files(fixture / 'december.csv')
    click('run')
    p.locator('dialog').wait_for(state='hidden')
    contains('Rp210.000')
    click('tab:all')
    p.locator('#search').fill('N-001')
    assert p.locator('tr[data-row]').count() == 1
    click('export')
    assert len(download('csv').splitlines()) == 2
    click('export')
    report = json.loads(download('json'))
    assert report['summary']['matched'] == 2 and report['summary']['orphanEvents'] == 1
    click('audit')
    contains('N-999')
    contains('december.csv#9')
    click('settings')
    p.locator('#cut').fill('2026-11-30')
    click('change')
    click('orders')
    contains('1 pesanan')
    click('import')
    p.locator('#orders').set_input_files({'name': 'bad.csv', 'mimeType': 'text/csv', 'buffer': b'bad\n1'})
    click('run')
    p.locator('#error').wait_for()
    contains('Missing column', '#error')
    click('close')
    contains('1 pesanan')
    click('import')
    p.locator('#profile').select_option('custom')
    p.locator('#plugin').set_input_files(fixture / 'profile.json')
    p.locator('#orders').set_input_files(fixture / 'odoo.csv')
    p.locator('#events').set_input_files(fixture / 'mutasi.csv')
    click('run')
    p.locator('dialog').wait_for(state='hidden')
    click('refunds')
    contains('Rp20.000')
    click('language')
    contains('Refund tracking')
    for width in [320, 390, 768, 1024, 1440]:
        p.set_viewport_size({'width': width, 'height': 800})
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'), width
    click('import')
    click('demo')
    click('language')
    contains('12.450 pesanan')
    click('filter')
    p.locator('#flag').select_option('gap')
    click('apply')
    contains('1–10 dari 25')
    assert not failures, failures
    print('Offline browser checks passed')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--disable-gpu'])
        try:
            test_browser(browser)
        finally:
            browser.close()
