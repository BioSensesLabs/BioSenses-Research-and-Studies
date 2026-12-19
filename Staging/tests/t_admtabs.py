import asyncio, json
from playwright.async_api import async_playwright
SEED={'axiomHub':{},'records':{},'users':{'admin':{'username':'Admin','role':'Super Admin'}},'authIndex':{'u':'admin'}}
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
    await pg.add_init_script("window.__sopdb="+json.dumps(SEED)+"; window.__denyRootRead=true; window.Chart=function(){return {destroy(){},update(){},data:{datasets:[]},options:{}}};")
    await pg.add_init_script(path='fbcompat_mock.js')
    await pg.goto('http://localhost:8124/index.html'); await pg.wait_for_timeout(1000)
    vis=lambda: pg.evaluate("[...document.querySelectorAll('#bsa-bar .bsa-tab')].filter(b=>getComputedStyle(b).display!=='none').map(b=>b.innerText.trim())")
    shown=lambda: pg.evaluate("[...document.querySelectorAll('#mod-admin [id^=admin-sec-]')].filter(s=>getComputedStyle(s).display!=='none').map(s=>s.id)")
    await pg.evaluate("""()=>{ appState.currentUser={username:'Admin',role:'Super Admin',key:'admin'}; document.getElementById('login-overlay').classList.add('hidden'); try{applyRolePermissions();}catch(e){} openModule('admin'); }""")
    await pg.wait_for_timeout(800)
    print('Super Admin tabs:', await vis()); print('shown:', await shown())
    for t in ['roles','config','maint','lookups','audit','backup','users']:
        await pg.click(f'#bsa-bar [data-bsa={t}]'); await pg.wait_for_timeout(250)
        print(t, '->', await shown())
        if t in ('config','maint','backup'): await pg.screenshot(path=f'admtab_{t}.png')
    # buttons still wired: seed button onclick + reset button onclick inside maint
    print('maint buttons:', await pg.evaluate("[...document.querySelectorAll('#admin-sec-maint button')].map(b=>b.getAttribute('onclick'))"))
    print('config still has Save:', await pg.evaluate("!!document.querySelector('#admin-sec-config button[onclick=\"saveAdminConfig()\"]')"))
    # Simulate a role without Configuration: config section becomes perm-hidden
    await pg.click('#bsa-bar [data-bsa=config]'); await pg.wait_for_timeout(200)
    await pg.evaluate("document.getElementById('admin-sec-config').classList.add('perm-hidden'); document.getElementById('admin-sec-roles').classList.add('perm-hidden'); document.getElementById('admin-sec-backup').classList.add('perm-hidden')")
    await pg.wait_for_timeout(300)
    print('Role without config/roles/backup tabs:', await vis(), '| shown:', await shown())
    # remembered tab after reload
    await pg.evaluate("document.getElementById('admin-sec-config').classList.remove('perm-hidden')"); await pg.wait_for_timeout(200)
    await pg.click('#bsa-bar [data-bsa=audit]'); await pg.wait_for_timeout(200)
    await pg.reload(); await pg.wait_for_timeout(900)
    await pg.evaluate("""()=>{ appState.currentUser={username:'Admin',role:'Super Admin',key:'admin'}; document.getElementById('login-overlay').classList.add('hidden'); try{applyRolePermissions();}catch(e){} openModule('admin'); }"""); await pg.wait_for_timeout(600)
    print('after reload opens on:', await pg.evaluate("document.querySelector('#bsa-bar .bsa-active').innerText.trim()"))
    print('errors:', errs)
    await b.close()
asyncio.run(main())
