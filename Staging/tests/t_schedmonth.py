import asyncio
from playwright.async_api import async_playwright
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); pg=await b.new_page(viewport={'width':1440,'height':900})
    errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    async def route(r):
        u=r.request.url
        if 'gstatic.com/firebasejs' in u: return await r.fulfill(body='', content_type='application/javascript')
        if u.startswith('http://localhost'): return await r.continue_()
        return await r.abort()
    await pg.route('**/*', route)
    await pg.add_init_script("window.__sopdb={}; window.Chart=function(){return {destroy(){},update(){},data:{datasets:[]},options:{}}};")
    await pg.add_init_script(path='fbcompat_mock.js')
    await pg.goto('http://localhost:8124/index.html'); await pg.wait_for_timeout(1000)
    await pg.evaluate("appState.currentUser={username:'Admin',role:'Super Admin',key:'admin'}; document.getElementById('login-overlay').classList.add('hidden'); try{applyRolePermissions();}catch(e){}")
    active = lambda: pg.eval_on_selector('#scheduling-month-tabs','e=>{const b=[...e.querySelectorAll("button")].find(x=>x.className.includes("bg-violet-600")); return b?b.innerText.trim():null}')
    print('tabs:', await pg.eval_on_selector_all('#scheduling-month-tabs button','e=>e.map(x=>x.innerText.trim())') if False else '')
    print('today:', await pg.evaluate("new Date().toDateString()"), '| stored month before:', await pg.evaluate("appState.schedulingMonth"))
    await pg.evaluate("openModule('scheduling')"); await pg.wait_for_timeout(500)
    print('opens on:', await active())
    await pg.evaluate("selectSchedulingMonth('Oct 2026')"); await pg.wait_for_timeout(200); print('user picks:', await active())
    await pg.evaluate("goHome()"); await pg.wait_for_timeout(200); await pg.evaluate("openModule('scheduling')"); await pg.wait_for_timeout(400)
    print('reopened on:', await active())
    # no tab for this month: remove Dec 2026 -> most recent past month
    await pg.evaluate("delete appState.scheduling['Dec 2026']; goHome(); openModule('scheduling')"); await pg.wait_for_timeout(400)
    print('without a December tab opens on:', await active())
    print('errors:', errs)
    await b.close()
asyncio.run(main())
