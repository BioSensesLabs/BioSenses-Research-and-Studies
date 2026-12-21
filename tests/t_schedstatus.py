"""Patient Scheduling: colour-coded statuses and "Pending update" (clock fixed at 21 Dec 2026 11:43, Amman)."""
import asyncio, re, datetime
from playwright.async_api import async_playwright
SETUP = re.search(r'SETUP = r"""(.*?)"""', open('t_sopdash.py').read(), re.S).group(1)
DATA = """(() => {
 const H=["Batch ID","Patient Name","Patient Code","Patient Mobile Number","Disease","Appointment Status","Visit Model","Visit Date","Visit Time","Visit Location (incase of home)","Comments"];
 const R=(c,d,s,dt,t)=>({"Batch ID":"Batch 3","Patient Name":"P "+c,"Patient Code":c,"Patient Mobile Number":"","Disease":d,"Appointment Status":s,"Visit Model":"Home Visit","Visit Date":dt,"Visit Time":t,"Visit Location (incase of home)":"","Comments":""});
 appState.scheduling={"Dec 2026":{headers:H,rows:[
  R("RA-001","Rheumatoid Arthritis","Completed","2026-12-02","10:00"),
  R("RA-002","Rheumatoid Arthritis","Cancelled","2026-12-04","12:00"),
  R("CD-004","Crohn's Disease","Scheduled","2026-12-15","09:30"),
  R("PD-011","Rheumatoid Arthritis","Confirmed","2026-12-18","13:00"),
  R("MS-003","Rheumatoid Arthritis","Scheduled","2026-12-21","09:00"),
  R("UC-007","Rheumatoid Arthritis","Confirmed","2026-12-21","15:00"),
  R("NT-001","Rheumatoid Arthritis","Scheduled","2026-12-21",""),
  R("NT-002","Rheumatoid Arthritis","Scheduled","20/12/2026",""),
  R("PM-001","Rheumatoid Arthritis","Scheduled","2026-12-21","11:30 AM"),
  R("RA-009","Rheumatoid Arthritis","Scheduled","2026-12-23","11:00")]}};
 appState.schedulingMonth="Dec 2026";
})()"""
ROWS = """[...document.querySelectorAll('#scheduling-tbody tr')].map(tr => { const c = [...tr.cells]; return c[2].innerText.trim() + ': ' + c[5].innerText.replace(/\\s+/g,' ').trim() + (tr.style.background ? ' [amber row]' : ''); })"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 1500, 'height': 1000}, timezone_id='Asia/Amman')
        pg = await ctx.new_page()
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
        async def route(r):
            u = r.request.url
            if 'gstatic.com/firebasejs' in u: return await r.fulfill(body='', content_type='application/javascript')
            return await (r.continue_() if u.startswith('http://localhost') else r.abort())
        await pg.route('**/*', route)
        await pg.clock.install(time=datetime.datetime(2026, 12, 21, 8, 43, tzinfo=datetime.timezone.utc))  # 11:43 Amman
        await pg.add_init_script("window.__sopdb={}; window.Chart=function(){return {destroy(){},update(){},data:{datasets:[]},options:{}}};")
        await pg.add_init_script(path='fbcompat_mock.js')
        await pg.goto('http://localhost:8124/index.html')
        for _ in range(60):
            if await pg.evaluate("typeof appState !== 'undefined' && typeof goHome === 'function' && document.readyState === 'complete'"): break
            await asyncio.sleep(0.25); await pg.clock.run_for(250)
        await pg.clock.run_for(1500)
        await pg.evaluate(SETUP); await pg.evaluate(DATA); await pg.clock.run_for(500)
        print('browser clock:', await pg.evaluate("new Date().toString().slice(0,24)"))
        saved_before = await pg.evaluate("JSON.stringify(appState.scheduling)")
        await pg.evaluate("openModule('scheduling')"); await pg.clock.run_for(500)
        for r in await pg.evaluate(ROWS): print('  ', r)
        print('Pending Update card:', await pg.inner_text('#scheduling-pending-count'))
        await pg.select_option('#scheduling-status-filter', 'Pending update'); await pg.clock.run_for(200)
        print('filter Pending update:', [x.split(':')[0] for x in await pg.evaluate(ROWS)])
        await pg.select_option('#scheduling-status-filter', 'Scheduled'); await pg.clock.run_for(200)
        print('filter Scheduled:', [x.split(':')[0] for x in await pg.evaluate(ROWS)])
        await pg.select_option('#scheduling-status-filter', ''); await pg.clock.run_for(200)
        await pg.locator('#mod-scheduling').screenshot(path='schedstatus.png')
        # time passes: 15:01 -> UC-007 (Confirmed 15:00) becomes Pending update by itself
        await pg.clock.run_for(3 * 3600 * 1000 + 18 * 60 * 1000 + 60000)
        print('at', await pg.evaluate("new Date().toTimeString().slice(0,5)"), '->', [x for x in await pg.evaluate(ROWS) if x.startswith('UC-007')], '| card:', await pg.inner_text('#scheduling-pending-count'))
        print('saved statuses unchanged:', saved_before == await pg.evaluate("JSON.stringify(appState.scheduling)"))
        # editing a pending visit to Completed clears it
        await pg.evaluate("""(() => { const rows = appState.scheduling['Dec 2026'].rows; rows.find(r => r['Patient Code']==='CD-004')['Appointment Status'] = 'Completed'; renderSchedulingTable(); })()""")
        print('after CD-004 set to Completed:', [x for x in await pg.evaluate(ROWS) if x.startswith('CD-004')])
        await pg.evaluate("goHome()"); await pg.clock.run_for(800)
        tiles = await pg.evaluate("[...document.querySelectorAll('#bsd-dash .bsd-tile')].map(t => t.innerText.replace(/\\s+/g,' ').trim()).filter(t => /Visits|Pending update/.test(t))")
        print('home tiles:', tiles)
        print('home KPIs:', await pg.evaluate("[...document.querySelectorAll('#bsd-dash .bsd-kpi')].map(k=>k.innerText.replace(/\\s+/g,' '))"), await pg.evaluate("document.querySelectorAll('.bsd-kpi').length"))
        await pg.locator('#bsd-dash').screenshot(path='schedstatus_home.png')
        print('errors:', errs)
        await b.close()
asyncio.run(main())
