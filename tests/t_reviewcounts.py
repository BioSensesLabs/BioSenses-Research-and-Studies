"""Pending reviews: weekly report, Home dashboard and snapshot must match the Recruitment work-queue cards."""
import asyncio, re
from playwright.async_api import async_playwright
SETUP = re.search(r'SETUP = r"""(.*?)"""', open('t_sopdash.py').read(), re.S).group(1)
MORE = """(() => {
  const ra = recruitmentSheetForDisease('Rheumatoid Arthritis', true);
  const C = (code, o) => Object.assign({ patientCode: code, disease: 'Rheumatoid Arthritis', bsStatus: '', axiomStatus: '', recordStatus: 'In-Progress' }, o);
  appState.recruitment.sheets[ra].cases.push(
    C('Q-1', { recordStatus: 'Pending Review', bsStatus: 'Pending' }),                              // BioSenses queue
    C('Q-2', { recordStatus: 'Pending Review', bsStatus: 'In-Progress', axiomStatus: 'Pending' }),  // BioSenses queue only (not AXIOM yet)
    C('Q-3', { recordStatus: 'Pending Review', bsStatus: 'Accepted', axiomStatus: 'Pending' }),     // AXIOM queue
    C('Q-4', { recordStatus: 'Pending Review', bsStatus: 'Accepted', axiomStatus: 'In-Progress' }), // AXIOM queue
    C('Q-5', { recordStatus: 'Completed' }),                                                        // empty reviews, done: no queue
    C('Q-6', { recordStatus: 'Cancelled', bsStatus: 'Pending', axiomStatus: 'Pending' }),           // cancelled: no queue
    C('Q-7', { recordStatus: 'In-Progress', bsStatus: 'Pending' })                                  // still in entry: no queue
  );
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
        old = await ev("""(()=>{ let bs=0, ax=0; rpCases().forEach(({c})=>{ const b=normalizeReviewStatus(c.bsStatus,c.bsAccepted), a=normalizeReviewStatus(c.axiomStatus,c.axiomAccepted); if(b==='Pending'||b==='In-Progress') bs++; if(a==='Pending'||a==='In-Progress') ax++; }); return [bs, ax]; })()""")
        await ev("openModule('recruitment')"); await pg.wait_for_timeout(500)
        cards = await ev("""(()=>{ const out = {}; RECRUITMENT_QUICK_FILTERS.forEach(q => { out[q.key] = rpCases().filter(({c}) => recruitmentQuickMatch(c, q.key)).length; }); return out; })()""")
        card_text = await ev("document.getElementById('mod-recruitment').innerText")
        print('old loose count (BioSenses, AXIOM):', old)
        print('Recruitment work-queue cards:', cards['bs'], cards['axiom'], '| cards on screen show them:', ('Pending BioSenses Review' in card_text))
        m = await ev("(()=>{ const m = buildWeeklyModel({}, []); return { reviews: m.reviews, pipe: m.pipeline.filter(x=>/review/i.test(x.label)).map(x=>[x.label,x.now]), att: m.attention.filter(t=>/review/.test(t)) } })()")
        print('weekly report:', m['reviews'], m['pipe'], m['att'])
        await ev("goHome()"); await pg.wait_for_timeout(600)
        kpi = await ev("[...document.querySelectorAll('#bsd-dash .bsd-kpi')].map(k=>k.innerText.replace(/\\s+/g,' ')).find(t=>/PENDING REVIEWS/i.test(t))")
        tiles = await ev("(()=>{ const s = window.bsdComputeStats(); return [s.reduce((a,d)=>a+d.bsPend,0), s.reduce((a,d)=>a+d.axPend,0)] })()")
        print('Home dashboard KPI:', kpi, '| disease tiles total:', tiles)
        t = await ev("(()=>{ const t = computeReportTotals(); return [t.rec_q_entries, t.rec_q_scheduling, t.rec_q_bs, t.rec_q_axiom] })()")
        print('snapshot work-queue counts (entries, scheduling, bs, axiom):', t)
        ok = m['reviews'] == {'bs': cards['bs'], 'axiom': cards['axiom']} and tiles == [cards['bs'], cards['axiom']] and t[2:] == [cards['bs'], cards['axiom']]
        print('ALL MATCH the Recruitment cards:', ok)
        print('errors:', errs)
        await b.close()
asyncio.run(main())
