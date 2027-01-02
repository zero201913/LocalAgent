"""在隔离的临时浏览器上下文中验收本地模拟页面，绝不访问店铺。"""
import argparse
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

URL = (Path(__file__).resolve().parent / 'index.html').as_uri()
EXPECTED = ['urge', 'track', 'damage', 'exchange', 'refund', 'manual', 'manual', 'manual']
NAMES = dict(urge='催促发货', track='发起查件', damage='登记破损',
             exchange='登记换货', refund='建退款审核单', manual='转人工')

def check(page):
    page.goto(URL)
    expect(page.locator('#pending')).to_have_text('8')
    page.get_by_role('button', name='执行当前单').click()
    expect(page.locator('#receipt')).to_have_attribute('data-action','urge')
    expect(page.locator('#step')).to_be_disabled()
    expect(page.locator('#status')).to_have_text('当前单已处理')
    page.locator('#run').click()
    expect(page.locator('#status')).to_have_text('队列已处理完', timeout=45000)
    expect(page.locator('#sent')).to_have_text('5')
    expect(page.locator('#review')).to_have_text('3')
    page.reload()
    expect(page.locator('#run')).to_be_disabled()
    for i, action in enumerate(EXPECTED, 2001):
        page.locator(f'[data-id="P{i}"]').click()
        expect(page.locator('#receipt')).to_have_attribute('data-action',action)
        expect(page.locator('#receipt')).to_contain_text(f'P{i} · Agent')
    print('PASS: 8 receipts, 5 registrations, 3 manual reviews, reload verified')

def external(page):
    """外部执行器只读可见的建议，再通过 Playwright 点击业务按钮。"""
    page.goto(URL)
    for i, expected in enumerate(EXPECTED, 2001):
        page.locator(f'[data-id="P{i}"]').click()
        order = page.locator('#order')
        expect(order).to_have_text(f'P{i}')
        state = page.locator('#shipping').inner_text()
        suggestion = page.locator('#suggest').inner_text()
        if page.url != URL or suggestion != NAMES[expected]:
            raise RuntimeError('Unexpected page or action')
        button = page.get_by_role('button', name=suggestion, exact=True)
        expect(button).to_be_enabled()
        expect(order).to_have_text(f'P{i}')
        expect(page.locator('#shipping')).to_have_text(state)
        button.click()
        expect(page.locator('#receipt')).to_have_attribute('data-action',expected)
        print(i, state, suggestion)
    expect(page.locator('#pending')).to_have_text('0')
    print('PASS: Playwright selected and clicked 8 business buttons')

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--channel', default='msedge', choices=['msedge','chrome','chromium'])
    parser.add_argument('--external', action='store_true')
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel=args.channel, headless=False, slow_mo=220)
        try:
            page = browser.new_page()
            page.route('**/*', lambda route: route.continue_() if route.request.url.startswith('file:') else route.abort())
            (external if args.external else check)(page)
        finally:
            browser.close()
