"""Checks js/boot/loader.js against the browser's own behaviour (tests/loader-check)."""
import asyncio, re
from playwright.async_api import async_playwright
BASE = 'http://localhost:8124/tests/loader-check/'
async def run(p, page, delays=None, block=None):
    b = await p.chromium.launch(); pg = await b.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:80]))
    async def route(r):
        u = r.request.url
        if block and block in u: return await r.abort()
        for k, ms in (delays or {}).items():
            if k in u: await asyncio.sleep(ms / 1000)
        if u.endswith('slow.png'): await asyncio.sleep(2.5); return await r.fulfill(status=404, body='')
        return await r.continue_()
    await pg.route('**/*', route)
    await pg.goto(BASE + page, wait_until='commit'); await pg.wait_for_timeout(4500)
    try:
        await pg.click('#a', timeout=1000)
    except Exception: pass
    log = await pg.evaluate("window.LOG || []")
    body = await pg.evaluate("document.body.innerHTML.replace(/\\?v=t1/g,'')")
    body = re.sub(r'>\s+<', '><', re.sub(r'<(script|link)[^>]*>(</script>)?', '', body)).strip()
    state = await pg.evaluate("[document.readyState, Object.prototype.hasOwnProperty.call(document,'readyState')]")
    text = await pg.evaluate("document.body.innerText")
    await b.close()
    return log, body, state, errs, text
async def main():
    async with async_playwright() as p:
        for slow in ('', '-slow'):
            ref = await run(p, f'reference{slow}.html')
            for delays in (None, {'p2.html': 900, 's1.js': 700}, {'s3.js': 1200, 'late.css': 800, 'p1.html': 300}):
                new = await run(p, f'loader{slow}.html', delays)
                print(f'{"images still loading" if slow else "normal"} | delays {delays}: log same={ref[0]==new[0]} page same={ref[1]==new[1]} state={new[2]} errors={new[3]}')
                if ref[0] != new[0]:
                    print('  ref:', ref[0]); print('  new:', new[0])
        print('reference log:'); [print('   ', l) for l in ref[0]]
        fail = await run(p, 'loader.html', block='p2.html')
        print('download failure shows:', fail[4].replace('\n', ' | ')[:120], '| app code ran:', bool(fail[0]))
asyncio.run(main())
