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
    await pg.goto('http://localhost:8124/index.html'); await pg.wait_for_timeout(1200)
    await pg.screenshot(path='sop2_login.png')
    await pg.evaluate("""()=>{ try{ appState.currentUser={username:'Admin',role:'Super Admin',key:'admin'}; }catch(e){} document.getElementById('login-overlay').classList.add('hidden'); try{ applyRolePermissions(); }catch(e){}
        document.getElementById('current-user-label').textContent='Admin'; document.getElementById('current-role-pill').textContent='Super Admin';
        try{ goHome(); }catch(e){} }""")
    await pg.wait_for_timeout(600)
    print('menu items:', await pg.eval_on_selector_all('#bs-sidebar a.bs-item:not(.bs-off) .bs-txt','els=>els.map(e=>e.textContent)'))
    await pg.screenshot(path='sop2_home.png')
    await pg.click('#bs-sidebar [data-bs-key="financial"]'); await pg.wait_for_timeout(700)
    print('after Financial:', await pg.text_content('#module-title'), '| active:', await pg.text_content('#bs-sidebar .bs-active .bs-txt'))
    await pg.screenshot(path='sop2_financial.png')
    await pg.click('#bs-sidebar [data-bs-key="inventory"]'); await pg.wait_for_timeout(700)
    print('module to module:', await pg.text_content('#module-title'), '| active:', await pg.text_content('#bs-sidebar .bs-active .bs-txt'))
    await pg.screenshot(path='sop2_inventory.png')
    await pg.evaluate("document.getElementById('home-card-financial').classList.add('hidden')"); await pg.wait_for_timeout(200)
    print('financial menu hidden with its card:', await pg.eval_on_selector('#bs-sidebar [data-bs-key="financial"]','e=>getComputedStyle(e).display'))
    await pg.click('#bs-sidebar [data-bs-home]'); await pg.wait_for_timeout(500)
    print('home visible:', await pg.is_visible('#home-view'), '| active:', await pg.text_content('#bs-sidebar .bs-active .bs-txt'))
    await pg.set_viewport_size({'width':400,'height':820}); await pg.wait_for_timeout(400)
    await pg.screenshot(path='sop2_phone.png')
    await pg.click('#bs-menu-btn'); await pg.wait_for_timeout(450)
    await pg.screenshot(path='sop2_phone_menu.png')
    print('errors:', errs)
    await b.close()
asyncio.run(main())
