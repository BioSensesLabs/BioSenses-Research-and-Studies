import asyncio, re
from playwright.async_api import async_playwright
from PIL import Image, ImageChops
SETUP = re.search(r'SETUP = r"""(.*?)"""', open('t_sopdash.py').read(), re.S).group(1)
async def shots(p, url, tag):
    b = await p.chromium.launch(); pg = await b.new_page(viewport={'width':1440,'height':900})
    async def route(r):
        u = r.request.url
        if 'gstatic.com/firebasejs' in u: return await r.fulfill(body='', content_type='application/javascript')
        if u.startswith('http://localhost'): return await r.continue_()
        return await r.abort()
    await pg.route('**/*', route)
    await pg.add_init_script("window.__sopdb={}; window.Chart=function(){return {destroy(){},update(){},data:{datasets:[]},options:{}}};")
    await pg.add_init_script(path='fbcompat_mock.js')
    await pg.goto(url); await pg.wait_for_timeout(1500)
    await pg.screenshot(path=f'px_{tag}_login.png')
    await pg.evaluate(SETUP); await pg.wait_for_timeout(800); await pg.evaluate("goHome()"); await pg.wait_for_timeout(800)
    await pg.screenshot(path=f'px_{tag}_home.png')
    await pg.evaluate("openModule('inventory')"); await pg.wait_for_timeout(800); await pg.screenshot(path=f'px_{tag}_inventory.png')
    await pg.evaluate("openModule('recruitment')"); await pg.wait_for_timeout(500)
    await pg.evaluate("appState.recruitmentSheet = recruitmentSheetForDisease('Rheumatoid Arthritis'); openRecruitmentModal(0)"); await pg.wait_for_timeout(900)
    await pg.screenshot(path=f'px_{tag}_record.png')
    await b.close()
async def main():
    async with async_playwright() as p:
        await shots(p, 'http://localhost:8124/legacy/index.html', 'old'); await shots(p, 'http://localhost:8124/index.html', 'new')
    for s in ['login', 'home', 'inventory', 'record']:
        a, b = Image.open(f'px_old_{s}.png').convert('RGB'), Image.open(f'px_new_{s}.png').convert('RGB')
        box = ImageChops.difference(a, b).getbbox()
        print(f'{s:10}', 'pixel-identical' if not box else f'differs in area {box}')
asyncio.run(main())
