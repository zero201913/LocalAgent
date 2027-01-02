"""End-to-end check using Edge and disposable lab data."""
from tempfile import TemporaryDirectory
from threading import Thread
from playwright.sync_api import sync_playwright, expect
from lab import serve


def check(page, url):
    page.on('dialog', lambda d: d.accept())
    page.goto(url)
    page.locator('#add').click()
    page.locator('#input').fill('我这件外套的袖子短了一截，能给换个加长版吗')
    page.locator('#form .primary').click()
    page.locator('#truth').select_option(label='换货申请')
    page.locator('#saveLabel').click()
    expect(page.locator('#hint')).to_contain_text('已保存')
    page.reload()
    expect(page.locator('#hint')).to_contain_text('已标注为换货申请')
    page.locator('#openLab').click()
    expect(page.locator('#total')).to_have_text('1')
    page.locator('#train').click()
    expect(page.locator('#notice')).to_contain_text('训练完成', timeout=60000)
    expect(page.locator('#metrics')).to_contain_text('2401')
    expect(page.locator('#current')).to_have_text('基础模型')
    for name in ('模型 01', '基础模型'):
        with page.expect_navigation():
            page.locator('#activate').click()
        page.locator('#openLab').click()
        expect(page.locator('#current')).to_have_text(name)
    page.locator('#records button').click()
    expect(page.locator('#train')).to_be_disabled()
    expect(page.locator('#total')).to_have_text('0')
    print('PASS: annotation, reload, training, comparison, activation, rollback, removal')


if __name__ == '__main__':
    with TemporaryDirectory() as folder, serve(0, folder) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            browser = pw.chromium.launch(channel='msedge', headless=True)
            check(browser.new_page(), 'http://' + server.host)
            browser.close()
        finally:
            server.shutdown()
