"""Weekly Progress Report: cryovials must equal the Home dashboard and SOP Execution figures."""
import asyncio, re
from playwright.async_api import async_playwright
SETUP = re.search(r'SETUP = r"""(.*?)"""', open('t_sopdash.py').read(), re.S).group(1)
MORE = """(() => {
  const ra = recruitmentSheetForDisease('Rheumatoid Arthritis', true), cel = recruitmentSheetForDisease('Celiac Disease', true);
  const C = (code, dis, rs) => ({ patientCode: code, disease: dis, bsStatus: 'Accepted', axiomStatus: 'Accepted', recordStatus: rs, processingDone: true });
  appState.recruitment.sheets[ra].cases.push(C('SH-1','Rheumatoid Arthritis','Pending Shipment'), C('SH-4','Rheumatoid Arthritis','Completed'), C('SH-6','Rheumatoid Arthritis','Pending Sample Collection'));
  appState.recruitment.sheets[cel].cases.push(C('SH-3','Celiac Disease','Pending Shipment'));
  sopRecordsList = [
    { id: 'v1', patientCode: 'SH-1', disease: 'Rheumatoid Arthritis', status: 'Released', cryovialCount: 120 },
    { id: 'v4', patientCode: 'SH-3', disease: 'Celiac Disease', status: 'Released', cryovialCount: 111 },
    { id: 'v5', patientCode: 'SH-4', disease: 'Rheumatoid Arthritis', status: 'Released', cryovialCount: 3 },   // case Completed
    { id: 'v6', patientCode: 'SH-6', disease: 'Rheumatoid Arthritis', status: 'Released', cryovialCount: 2 }];  // case in another status
})()"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width': 1400, 'height': 1000})
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:150]))
        async def route(r):
            u = r.request.url
            if 'gstatic.com/firebasejs' in u: return await r.fulfill(body='', content_type='application/javascript')
            return await (r.continue_() if u.startswith('http://localhost') else r.abort())
        await pg.route('**/*', route)
        await pg.add_init_script("window.__sopdb={}; window.Chart=function(){return {destroy(){},update(){},data:{datasets:[]},options:{}}};")
        await pg.add_init_script(path='fbcompat_mock.js')
        await pg.goto('http://localhost:8124/index.html'); await pg.wait_for_timeout(1500)
        ev = pg.evaluate
        await ev(SETUP); await ev(MORE); await pg.wait_for_timeout(300)
        await ev("goHome()"); await pg.wait_for_timeout(600)
        dash = await ev("[...document.querySelectorAll('#bsd-dash .bsd-kpi')].map(k=>k.innerText.replace(/\\s+/g,' ')).find(t=>/CRYOVIALS/i.test(t))")
        await ev("openModule('sop')"); await pg.wait_for_timeout(400); await ev("updateKPICards(sopRecordsList)")
        sop = await ev("document.getElementById('kpi-total-vials').innerText")
        await ev("openModule('reports'); setReportMode('weekly')"); await pg.wait_for_timeout(1500)
        tile = await ev("[...document.querySelectorAll('#weekly-view .k')].map(k=>k.innerText.replace(/\\s+/g,' ')).find(t=>/Cryovials pending shipment/.test(t))")
        att = await ev("[...document.querySelectorAll('#weekly-view .box.a li')].map(li=>li.innerText).filter(t=>/cryovial/.test(t))")
        print('Home dashboard:', dash)
        print('SOP Execution:', sop)
        print('Weekly report tile:', tile)
        print('Weekly report Needs attention:', att)
        print('snapshot ship_vials:', await ev("computeReportTotals().ship_vials"))
        n = lambda t: int(re.search(r'(\d+)', t.split('CRYOVIALS')[-1] if 'CRYOVIALS' in t else t.replace('Cryovials pending shipment', '')).group(1))
        print('ALL IDENTICAL:', len({n(dash), int(sop), n(tile), n(att[0])}) == 1)
        print('errors:', errs)
        await b.close()
asyncio.run(main())
