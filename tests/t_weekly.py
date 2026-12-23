"""Weekly Progress Report (version 2): last 7 days incl. today vs previous 7 days, week number, disease progress.
Clock fixed at Wed 23 Dec 2026 14:40 Amman: period 17-23 Dec (week 52), previous 10-16 Dec (week 51)."""
import asyncio, re, datetime, json
from playwright.async_api import async_playwright
SETUP = re.search(r'SETUP = r"""(.*?)"""', open('t_sopdash.py').read(), re.S).group(1)
DB = {
  "axiomSnapshots": {
    "2026-12-15": {"date": "2026-12-15", "totals": {"rec_rs_in_progress": 9}},
    "2026-12-16": {"date": "2026-12-16", "totals": {"rec_rs_in_progress": 3, "rec_bs_pending": 4, "rec_bs_in_progress": 1, "rec_ax_pending": 5, "rec_rs_pending_scheduling": 2,
                    "rec_rs_scheduled": 0, "rec_rs_pending_shipment": 1, "rec_rs_completed": 0, "rec_rs_cancelled": 1, "rec_rs_failed": 0},
                   "diseases": {"rheumatoid_arthritis": {"name": "Rheumatoid Arthritis", "done": 0, "target": 10}, "celiac_disease": {"name": "Celiac Disease", "done": 0, "target": 4}}},
    "2026-12-20": {"date": "2026-12-20", "totals": {"rec_rs_in_progress": 77}}
  },
  "axiomHistory": {
    "2026-12-21": {"h1": {"id": "h1", "ts": "2026-12-21T07:00:00.000Z", "m": "Recruitment", "k": "changed", "field": "record", "to": "Completed"},
                   "h2": {"id": "h2", "ts": "2026-12-21T08:00:00.000Z", "m": "Recruitment", "k": "created"}},
    "2026-12-12": {"h3": {"id": "h3", "ts": "2026-12-12T08:00:00.000Z", "m": "Recruitment", "k": "created"},
                   "h4": {"id": "h4", "ts": "2026-12-12T09:00:00.000Z", "m": "Recruitment", "k": "changed", "field": "record", "to": "Pending Shipment"}},
    "2026-12-05": {"h5": {"id": "h5", "ts": "2026-12-05T09:00:00.000Z", "m": "Recruitment", "k": "created"}}
  },
  "axiomReports": {
    "wkold": {"id": "wkold", "kind": "weekly", "title": "Weekly Summary · Week 50, 2026", "savedAt": "2026-12-10T10:00:00Z", "savedBy": "Admin",
              "model": {"kind": "weekly", "label": "Week 50, 2026", "week": 50, "year": 2026, "from": 1765144800000, "to": 1765749599999, "reportDate": "2026-12-10",
                        "generatedAt": "2026-12-10T10:00:00Z", "generatedBy": "Admin", "prevKey": "",
                        "flow": {"patients": {"v": 5, "d": None}, "recruitment": {"v": 4, "d": None}, "sop": {"v": 2, "d": None}, "cryovials": {"v": 8, "d": None}},
                        "breakdown": {"entries": 1, "scheduling": 1, "scheduled": 1, "bs": 1, "axiom": 1, "shipment": 0},
                        "inventory": {"low": 0, "healthy": 0, "lowNames": []}, "fin": None, "activity": {"newPatients": 1, "samples": 1, "visitsNext7": 2},
                        "risksVisible": True, "risks": [], "callouts": []}}
  }
}
DATA = """(() => {
  const L = appState.lookups.diseases || (appState.lookups.diseases = []);
  const set = (n, t, b, a) => { let d = L.find(x => x.name === n); if (!d) { d = { name: n }; L.push(d); } d.targetCases = t; d.batchId = b; d.acronym = a; };
  set('Rheumatoid Arthritis', 10, 'Batch 3', 'RA'); set('Celiac Disease', 4, 'Batch 2', 'CEL');
  const P = (code, disease, date) => ({ patientCode: code, patientName: 'Patient ' + code, disease, recordDate: date });
  appState.patients.push(P('NP-1','Celiac Disease','2026-12-18'), P('NP-2','Celiac Disease','2026-12-20'), P('NP-3','Celiac Disease','2026-12-23'), P('NP-4','Celiac Disease','2026-12-12'), P('NP-5','Celiac Disease','2026-12-01'));
  const S = (code, disease, status, date, time, model) => ({ 'Patient Code': code, 'Disease': disease, 'Appointment Status': status, 'Visit Date': date, 'Visit Time': time, 'Visit Model': model, 'Patient Name': 'x' });
  appState.scheduling['Dec 2026'].rows = [
    S('RA-001','Rheumatoid Arthritis','Confirmed','2026-12-20','10:30','Home Visit'),
    S('RA-002','Rheumatoid Arthritis','Cancelled','2026-12-21','09:00','Clinic Visit'),
    S('RA-003','Rheumatoid Arthritis','Completed','2026-12-19','11:00','Clinic Visit'),
    S('RA-009','Rheumatoid Arthritis','Completed','2026-12-12','11:00','Home Visit'),
    S('RA-010','Rheumatoid Arthritis','Completed','2026-12-16','23:00','Home Visit'),
    S('RA-004','Rheumatoid Arthritis','Confirmed','2026-12-22','12:00','Clinic Visit'),
    S('CEL-001','Celiac Disease','Scheduled','2026-12-28','08:30','Home Visit'),
    S('CEL-002','Celiac Disease','Scheduled','2026-12-23','16:00','Hospital Visit'),
    S('CEL-009','Celiac Disease','Scheduled','2027-01-15','08:30','Home Visit')];
  sopRecordsList = [
    { id: 's1', patientCode: 'RA-003', disease: 'Rheumatoid Arthritis', status: 'Released', cryovialCount: 4, processingDate: '2026-12-20' },
    { id: 's3', patientCode: 'RA-004', status: 'Released', cryovialCount: 5, processingDate: '23/12/2026' },
    { id: 's2', patientCode: 'CEL-002', disease: 'Celiac Disease', status: 'Hold', cryovialCount: 3, processingDate: '2026-12-11' },
    { id: 's4', patientCode: 'RA-001', disease: 'Rheumatoid Arthritis', status: 'Released', cryovialCount: 2, processingDate: '2026-12-01' }];
})()"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 1400, 'height': 1000}, timezone_id='Asia/Amman')
        pg = await ctx.new_page()
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
        async def route(r):
            u = r.request.url
            if 'gstatic.com/firebasejs' in u: return await r.fulfill(body='', content_type='application/javascript')
            return await (r.continue_() if u.startswith('http://localhost') else r.abort())
        await pg.route('**/*', route)
        await pg.clock.install(time=datetime.datetime(2026, 12, 23, 11, 40, tzinfo=datetime.timezone.utc))
        await pg.add_init_script("window.__sopdb=" + json.dumps(DB) + "; window.Chart=function(){return {destroy(){},update(){},data:{datasets:[]},options:{}}};")
        await pg.add_init_script(path='fbcompat_mock.js')
        await pg.goto('http://localhost:8124/index.html')
        for _ in range(60):
            if await pg.evaluate("typeof appState !== 'undefined' && typeof goHome === 'function' && document.readyState === 'complete'"): break
            await asyncio.sleep(0.25); await pg.clock.run_for(250)
        await pg.clock.run_for(1500)
        ev = pg.evaluate
        await ev(SETUP); await ev(DATA); await pg.clock.run_for(500)
        await ev("openModule('reports'); setReportMode('weekly')")
        for _ in range(30):
            await asyncio.sleep(0.15); await pg.clock.run_for(200)
            if await ev("!!(reportState.weeklyModel && reportState.weeklyModel.version === 2)"): break
        m = await ev("reportState.weeklyModel")
        print('mode label:', await ev("document.getElementById('report-mode-switch').innerText.replace(/\\s+/g,' ')"))
        print('week:', m['week'], m['year'], '| prev week:', m['prevWeek'], '| period:', await ev("wkFmtDay(reportState.weeklyModel.from)+' – '+wkFmtDay(reportState.weeklyModel.to)"),
              '| previous:', await ev("wkFmtDay(reportState.weeklyModel.prevFrom)+' – '+wkFmtDay(reportState.weeklyModel.prevTo)"), '| snapshot used:', m['prevKey'])
        print('glance (this week, previous):', {k: (v['v'], v['p']) for k, v in m['glance'].items()})
        print('diseases:', [(d['name'], d['target'], d['done'], d['pct'], d['pctPrev'], d['samplesWeek'], d['behind'], d['behindWhy']) for d in m['diseases']])
        print('overall:', {k: m['overall'][k] for k in ['target', 'done', 'pct', 'pctPrev', 'samplesWeek']})
        dash = await ev("window.bsdComputeStats().filter(d=>d.target).map(d=>[d.name, (d.rs['Completed']||0)+(d.rs['Pending Shipment']||0), d.target])")
        print('dashboard figures (same source):', dash)
        print('pipeline:', [(x['label'], x['now'], x['prev']) for x in m['pipeline']])
        v = m['visits']
        print('visits:', v['done'], v['cancelled'], '| pending update:', v['pendingUpdate'], [x['code'] + ' ' + x['date'] for x in v['pendingList']], '| next 7:', v['next7'], v['next7ByModel'])
        print('highlights:', m['highlights'])
        print('attention:', m['attention'])
        print('summary:', m['summary'])
        txt = await ev("document.getElementById('weekly-view').innerText")
        print('screen shows week badge & sections:', all(s in txt for s in ['WEEK', '52', 'Executive summary', 'Week at a glance', 'Study progress by disease', 'Recruitment pipeline', 'Visits', 'Risks', 'All studies']))
        print('Field Services / Patients Benefits mentioned:', any(s in txt for s in ['Field Services', 'Patients Benefits', 'Benefit']))
        await pg.locator('#weekly-view').screenshot(path='weekly_screen.png')
        ph = await ev("weeklyPrintHtml(reportState.weeklyModel)")
        print('PDF copy: title', re.search(r'<title>(.*?)</title>', ph).group(1), '| A4', '@page { size: A4' in ph, '| logo url', 'assets/logo-full.png' in ph)
        open('/tmp/weekly_print.html', 'w').write(ph)
        # snapshot now stores per-disease progress
        await ev("snapshotLastSig=''; writeSnapshot()"); await pg.clock.run_for(300)
        snap = await ev("window.__sopdb.axiomSnapshots['2026-12-23']")
        print('today snapshot has diseases:', snap and snap.get('diseases'))
        # save and reopen
        await ev("saveWeeklyReport()"); await pg.clock.run_for(300)
        saved = await ev("Object.values(window.__sopdb.axiomReports).filter(r=>r.model && r.model.version===2).map(r=>r.title)")
        print('saved title:', saved)
        # an old (version 1) saved report still opens in its old layout
        await ev("openSavedReport('wkold')"); await pg.clock.run_for(300)
        old = await ev("document.getElementById('weekly-view').innerText")
        print('old saved report opens in old layout:', 'Weekly Summary Report' in old and 'Week: 50' in old.replace('\n', ' ') or 'Week:' in old, '| old PDF builds:', 'Weekly Summary Report' in await ev("weeklyPrintHtml(reportState.weeklySaved)"))
        await ev("closeSavedReport()"); await pg.clock.run_for(300)
        # role without financials or risks
        await ev("""(()=>{ const r = getRoleDefs().find(x=>x.name==='Viewer'); appState.currentUser={username:'v',role:'Viewer',key:'v'}; })()""")
        mv = await ev("(()=>{ const m = buildWeeklyModel({}, []); return [m.fin, m.risksVisible, m.prevKey, m.hasDiseaseHistory, m.diseases.map(d=>d.pctPrev)] })()")
        print('Viewer model: fin', mv[0], '| risks visible', mv[1], '| no snapshots -> prevKey', repr(mv[2]), 'disease history', mv[3], 'pctPrev', mv[4])
        print('errors:', errs)
        await b.close()
asyncio.run(main())
