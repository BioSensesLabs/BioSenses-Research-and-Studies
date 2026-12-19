import asyncio, json
from playwright.async_api import async_playwright
SEL='div.rounded-xl:is(.p-4, .p-5):has(> .font-extrabold:is(.text-2xl, .text-3xl))'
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
    await pg.add_init_script("window.Chart=function(){return {destroy(){},update(){},data:{datasets:[]},options:{}}};window.Chart.register=function(){};")
    await pg.goto('http://localhost:8124/index.html'); await pg.wait_for_timeout(1000)
    await pg.evaluate("""()=>{ try{ appState.currentUser={username:'Admin',role:'Super Admin',key:'admin'}; }catch(e){} document.getElementById('login-overlay').classList.add('hidden'); try{ applyRolePermissions(); goHome(); }catch(e){} }""")
    found={}; risky=[]
    for m in ['recruitment','scheduling','sourcing','pipeline','repository','recruitment','surveys','icf','scheduling','sop','inventory','financial','contracting','admin','risks','reports','patientDashboard']:
        try: await pg.evaluate(f"openModule('{m}')")
        except Exception as e: print('open',m,str(e)[:80]); continue
        await pg.wait_for_timeout(300)
        r=await pg.evaluate("""(sel)=>{ const out=[]; document.querySelectorAll(sel).forEach(el=>{ out.push({txt:el.innerText.replace(/\\s+/g,' ').slice(0,40), bad: el.querySelectorAll('button,select,input,a,textarea,[class*=absolute],[class*=fixed],canvas').length}); }); return out; }""", SEL)
        found[m]=len(r); risky+= [ (m,x) for x in r if x['bad'] ]
        if m in ('inventory','financial','sop'): await pg.screenshot(path=f'cards_{m}.png')
    await pg.evaluate("goHome()"); await pg.wait_for_timeout(300); await pg.hover('#home-card-sourcing'); await pg.wait_for_timeout(400); await pg.screenshot(path='cards_home.png')
    print('number cards per module:', found); print('cards containing controls:', risky); print('errors:', errs)
    await b.close()
asyncio.run(main())
