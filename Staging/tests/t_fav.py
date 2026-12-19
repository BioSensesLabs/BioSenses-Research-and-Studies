import asyncio
from playwright.async_api import async_playwright
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); pg=await b.new_page()
    errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)[:150]))
    async def route(r):
        u=r.request.url
        if 'gstatic.com/firebasejs' in u: return await r.fulfill(body='', content_type='application/javascript')
        if u.startswith('http://localhost'): return await r.continue_()
        return await r.abort()
    await pg.route('**/*', route)
    await pg.goto('http://localhost:8124/index.html'); await pg.wait_for_timeout(800)
    ok=await pg.evaluate("""()=>new Promise(res=>{const l=document.querySelector('link[rel=icon]'); const i=new Image(); i.onload=()=>res([i.naturalWidth,i.naturalHeight]); i.onerror=()=>res('broken'); i.src=l.href;})""")
    print('tab icon loads:', ok, '| errors:', errs)
    await b.close()
asyncio.run(main())
