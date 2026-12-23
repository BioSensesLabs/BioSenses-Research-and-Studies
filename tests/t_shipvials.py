"""Weekly Progress Report: cryovials pending shipment in Needs attention."""
import asyncio, re
from playwright.async_api import async_playwright
SETUP = re.search(r'SETUP = r"""(.*?)"""', open('t_sopdash.py').read(), re.S).group(1)
MORE = """(() => {
  const ra = recruitmentSheetForDisease('Rheumatoid Arthritis', true), cel = recruitmentSheetForDisease('Celiac Disease', true);
  const C = (code, dis, rs) => ({ patientCode: code, disease: dis, bsStatus: 'Accepted', axiomStatus: 'Accepted', recordStatus: rs, processingDone: true });
  appState.recruitment.sheets[ra].cases.push(C('SH-1','Rheumatoid Arthritis','Pending Shipment'), C('SH-2','Rheumatoid Arthritis','Pending Shipment'), C('SH-4','Rheumatoid Arthritis','Completed'));
  appState.recruitment.sheets[cel].cases.push(C('SH-3','Celiac Disease','Pending Shipment'), C('SH-5','Celiac Disease','Pending Shipment'));
  sopRecordsList.push(
    { id: 'v1', patientCode: 'SH-1', status: 'Released', cryovialCount: 8 },           // by patient code
    { id: 'v2', sampleID: 'JO-RA-SH-2-PBMC', status: 'Released', cryovialCount: 6 },   // by sample ID only
    { id: 'v3', patientCode: 'SH-2', status: 'Hold', cryovialCount: 9 },               // not released: not counted
    { id: 'v4', patientCode: 'SH-3', status: 'Released', cryovialCount: 4 },
    { id: 'v5', patientCode: 'SH-4', status: 'Released', cryovialCount: 7 });           // case Completed: not pending shipment
  // SH-5 has no SOP record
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
        m = await ev("(()=>{ const m = buildWeeklyModel({}, []); return { sh: m.shipment, att: m.attention } })()")
        print('cases pending shipment (status):', await ev("rpCases().filter(({c})=>normalizeRecordStatus(c.recordStatus)==='Pending Shipment').map(({c})=>c.patientCode)"))
        print('shipment figures:', m['sh'])
        print('Needs attention line:', [t for t in m['att'] if 'shipment' in t])
        await ev("openModule('reports'); setReportMode('weekly')"); await pg.wait_for_timeout(1500)
        box = await ev("[...document.querySelectorAll('#weekly-view .box.a li')].map(li=>li.innerText)")
        print('shown on screen:', [t for t in box if 'shipment' in t])
        print('in PDF copy:', 'cryovials pending shipment' in await ev("weeklyPrintHtml(reportState.weeklyModel)"))
        tile = await ev("[...document.querySelectorAll('#weekly-view .k')].map(k=>k.innerText.replace(/\\s+/g,' ')).find(t=>/Cryovials pending shipment/.test(t))")
        print('Week at a glance tile:', tile, '| no 7-day cryovial tile left:', not await ev("/Cryovials produced/.test(document.getElementById('weekly-view').innerText)"))
        print('snapshot total ship_vials:', await ev("computeReportTotals().ship_vials"))
        # every sample pending shipment -> identical to the Home dashboard Cryovials figure
        await ev("""(()=>{ rpCases().forEach(({c})=>{ if (sopRecordsList.some(r=>r.status==='Released' && (r.patientCode===c.patientCode || String(r.sampleID||'').includes(c.patientCode)))) c.recordStatus='Pending Shipment'; }); })()""")
        await ev("goHome()"); await pg.wait_for_timeout(500)
        dash = await ev("[...document.querySelectorAll('#bsd-dash .bsd-kpi')].map(k=>k.innerText.replace(/\\s+/g,' ')).find(t=>/CRYOVIALS/i.test(t))")
        rep = await ev("buildWeeklyModel({}, []).glance.shipVials.v")
        print('all samples pending shipment -> dashboard:', dash, '| report tile:', rep)
        print('errors:', errs)
        await b.close()
asyncio.run(main())
