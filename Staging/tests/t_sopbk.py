import asyncio, json, sys
from playwright.async_api import async_playwright
SEED={'axiomHub':{'auditLog':[{'id':'a1','action':'x'}],'sourcing':{'s1':{'name':'Dr A'}},'lookups':{'d':['RA','MN']}},'records':{'r1':{'patient':'P1','samples':3},'r2':{'patient':'P2','samples':1}},
      'axiomDocs':{'f1':{'dataUrl':'data:x','mime':'pdf'}},'roles':{'Viewer':{'perms':{}}},'users':{'admin':{'username':'Admin','role':'Super Admin'},'rami':{'username':'Rami','role':'Viewer'}},'authIndex':{'uidA':'admin','uidR':'rami'}}
async def run(p, deny_root):
    b=await p.chromium.launch(); pg=await b.new_page(viewport={'width':1440,'height':900})
    errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    async def route(r):
        u=r.request.url
        if 'gstatic.com/firebasejs' in u: return await r.fulfill(body='', content_type='application/javascript')
        if u.startswith('http://localhost'): return await r.continue_()
        return await r.abort()
    await pg.route('**/*', route)
    await pg.add_init_script("window.__sopdb="+json.dumps(SEED)+"; window.__denyRootRead="+('true' if deny_root else 'false')+"; window.Chart=function(){return {destroy(){},update(){},data:{datasets:[]},options:{}}};")
    await pg.add_init_script(path='fbcompat_mock.js')
    await pg.goto('http://localhost:8124/index.html'); await pg.wait_for_timeout(1000)
    print('section exists, hidden before sign-in:', await pg.evaluate("(()=>{const s=document.getElementById('admin-sec-backup'); return !!s && s.classList.contains('perm-hidden');})()"))
    # sign in as a Viewer: must stay hidden
    await pg.evaluate("""()=>{ appState.currentUser={username:'Rami',role:'Viewer',key:'rami'}; document.getElementById('login-overlay').classList.add('hidden'); try{applyRolePermissions();}catch(e){} }""")
    await pg.wait_for_timeout(300)
    print('viewer sees backup:', await pg.evaluate("!document.getElementById('admin-sec-backup').classList.contains('perm-hidden')"))
    await pg.evaluate("""()=>{ appState.currentUser={username:'Admin',role:'Super Admin',key:'admin'}; try{applyRolePermissions();}catch(e){} openModule('admin'); }""")
    await pg.wait_for_timeout(700)
    print('super admin sees backup:', await pg.evaluate("!document.getElementById('admin-sec-backup').classList.contains('perm-hidden')"))
    await pg.click('#bsa-bar [data-bsa=backup]'); await pg.wait_for_timeout(300)
    async with pg.expect_download() as d:
        await pg.click('#bsb-go')
    dl=await d.value; path=await dl.path(); bk=json.load(open(path))
    await pg.wait_for_timeout(500)
    print('file:', dl.suggested_filename, '| parts:', sorted(bk['data'].keys()), '| counts:', bk['counts'], '| notRead:', bk['notRead'])
    print('status:', await pg.inner_text('#bsb-status'))
    if not deny_root:
        await pg.screenshot(path='sopbk_section.png')
        # change data then restore
        await pg.evaluate("window.__sopdb.records={'r9':{'patient':'NEW'}}; window.__sopdb.users.admin.role='Super Admin'; delete window.__sopdb.users.rami; window.__sopdb.roles={};")
        await pg.set_input_files('#bsb-file', path); await pg.wait_for_timeout(400)
        await pg.screenshot(path='sopbk_restore.png')
        await pg.click('.bsb-modal [data-x=go]'); await pg.wait_for_timeout(200); print('no confirm:', await pg.inner_text('#bsb-rs'))
        await pg.check('.bsb-modal [data-part=users]'); await pg.check('.bsb-modal [data-part=roles]')
        await pg.fill('#bsb-confirm','RESTORE')
        async with pg.expect_download() as d2:
            await pg.click('.bsb-modal [data-x=go]')
        print('safety:', (await d2.value).suggested_filename)
        await pg.wait_for_timeout(2300)
        print('status before reload:', await pg.inner_text('#bsb-rs'))
        db=await pg.evaluate("window.__sopdb")
        print('records restored:', db['records']==SEED['records'], '| rami back:', 'rami' in db['users'], '| roles back:', db['roles']==SEED['roles'], '| backups node not inside restored data:', 'backups' not in bk['data'])
        print('writes:', await pg.evaluate("window.__writes"))
        await pg.wait_for_timeout(3500)
        print('page reloaded (sign-in shown again):', await pg.evaluate("!document.getElementById('login-overlay').classList.contains('hidden') && !window.__writes"))
        print('last audit:', await pg.evaluate("appState.auditLog.slice(-2).map(a=>a.action+': '+a.detail)"))
    print('errors:', errs)
    await b.close()
async def main():
  async with async_playwright() as p:
    print('=== root read allowed'); await run(p, False)
    print('=== root read denied'); await run(p, True)
asyncio.run(main())
