import asyncio, re, difflib, json, sys
from playwright.async_api import async_playwright
SETUP = re.search(r'SETUP = r"""(.*?)"""', open('t_sopdash.py').read(), re.S).group(1)
import os
OLD = os.environ.get('OLD', 'http://localhost:8124/legacy/index.html')
NEW = os.environ.get('NEW', 'http://localhost:8124/index.html')
async def capture(p, url):
    b = await p.chromium.launch(); pg = await b.new_page(viewport={'width':1440,'height':900})
    errs, cons = [], []
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.on('console', lambda m: cons.append(m.text[:160]) if m.type == 'error' else None)
    failed = []
    pg.on('requestfailed', lambda r: failed.append(r.url) if r.url.startswith('http://localhost') else None)
    async def route(r):
        u = r.request.url
        if 'gstatic.com/firebasejs' in u: return await r.fulfill(body='', content_type='application/javascript')
        if u.startswith('http://localhost'): return await r.continue_()
        if 'xlsx' in u: return await r.fulfill(body=open('xlsx.full.min.js').read(), content_type='application/javascript')
        return await r.abort()
    await pg.route('**/*', route)
    await pg.add_init_script("window.__sopdb={}; window.Date.now=(()=>{const t=Date.UTC(2026,11,19,8,0,0);let n=0;return ()=>t+(n++);})(); window.Chart=function(){return {destroy(){},update(){},data:{datasets:[]},options:{}}};")
    await pg.add_init_script(path='fbcompat_mock.js')
    await pg.goto(url); await pg.wait_for_timeout(1200)
    out = {'login': await pg.inner_html('#login-overlay')}
    # whole page right after start-up (spaces between tags and file version numbers ignored)
    dom = await pg.evaluate("document.body.outerHTML")
    out['startup-page'] = re.sub(r'\?v=[0-9.\-]+', '', re.sub(r'>\s+<', '><', dom)) if 'legacy' not in url else ''
    out['startup-state'] = await pg.evaluate("JSON.stringify({ready: document.readyState, patched: Object.prototype.hasOwnProperty.call(document,'addEventListener')||Object.prototype.hasOwnProperty.call(window,'addEventListener')||Object.prototype.hasOwnProperty.call(document,'readyState')})")
    await pg.evaluate(SETUP); await pg.wait_for_timeout(900)
    await pg.evaluate("goHome()"); await pg.wait_for_timeout(500)
    out['home'] = await pg.inner_html('#home-view')
    out['sidebar'] = await pg.inner_html('#bs-sidebar')
    mods = await pg.evaluate("[...new Set([...document.querySelectorAll('[onclick^=\"openModule(\"]')].map(b=>b.getAttribute('onclick').match(/openModule\\('([^']+)'\\)/)).filter(Boolean).map(m=>m[1]))]")
    for m in mods:
        await pg.evaluate(f"openModule('{m}')"); await pg.wait_for_timeout(700)
        out['module:'+m] = await pg.inner_html('#module-view')
    await pg.evaluate("openModule('recruitment')"); await pg.wait_for_timeout(500)
    await pg.evaluate("appState.recruitmentSheet = recruitmentSheetForDisease('Rheumatoid Arthritis'); openRecruitmentModal(0)"); await pg.wait_for_timeout(600)
    out['recruitment-form'] = await pg.inner_html('#record-modal')
    out['state'] = json.dumps(await pg.evaluate("JSON.parse(JSON.stringify(appState))"), sort_keys=True)
    out['_errors'] = errs; out['_console'] = cons; out['_failed'] = failed; out['_mods'] = mods
    await b.close(); return out
async def main():
    async with async_playwright() as p:
        old = await capture(p, OLD); new = await capture(p, NEW)
    print('modules opened:', len(old['_mods']), old['_mods'])
    same = 0
    for k in old:
        if k.startswith('_'): continue
        T = lambda x: re.sub(r'\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2}(\.\d+)?Z?)?|\d{1,2}:\d{2}(:\d{2})? ?(AM|PM)|1\d{12}', 'TIME', x)
        if T(old[k]) == T(new[k]): same += 1; continue
        a, b = T(old[k]), T(new[k])
        d = [l for l in difflib.unified_diff(re.split(r'(?=<)', a), re.split(r'(?=<)', b), lineterm='', n=0) if l[:1] in '+-' and l[:3] not in ('+++','---')]
        print(f'DIFFERENT: {k} ({len(d)} changed pieces)')
        if k == 'state':
            import json as J
            A, B = J.loads(old[k]), J.loads(new[k])
            for kk in sorted(set(A) | set(B)):
                if A.get(kk) != B.get(kk):
                    sa, sb = J.dumps(A.get(kk), sort_keys=True), J.dumps(B.get(kk), sort_keys=True)
                    i = next((j for j in range(min(len(sa), len(sb))) if sa[j] != sb[j]), 0)
                    print('   key', kk, '| old:', sa[max(0,i-60):i+60]); print('   ' + ' '*(len(kk)+5), '| new:', sb[max(0,i-60):i+60])
        else: [print('   ', x[:220]) for x in d[:8]]
    print(f'identical: {same} of {len([k for k in old if not k.startswith("_")])} screens')
    print('old errors:', old['_errors'], old['_console'][:3]); print('new errors:', new['_errors'], new['_console'][:3]); print('new failed file loads:', new['_failed'])
asyncio.run(main())
