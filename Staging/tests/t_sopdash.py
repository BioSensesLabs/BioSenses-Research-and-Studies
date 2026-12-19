import asyncio, json
from playwright.async_api import async_playwright
SETUP = r"""
(() => {
  appState.currentUser = { username: 'Admin', role: 'Super Admin', key: 'admin' };
  document.getElementById('login-overlay').classList.add('hidden');
  try { applyRolePermissions(); } catch (e) {}
  hubReady = true;
  const P = (code, disease, date) => ({ patientCode: code, patientName: 'Patient ' + code, disease, recordDate: date || '2026-10-02', gender: 'Female', age: 40 });
  appState.patients = [P('RA-001','Rheumatoid Arthritis'),P('RA-002','Rheumatoid Arthritis'),P('RA-003','Rheumatoid Arthritis'),P('RA-004','Rheumatoid Arthritis'),P('RA-005','Rheumatoid Arthritis'),P('CEL-001','Celiac Disease'),P('CEL-002','Celiac Disease')];
  const ra = recruitmentSheetForDisease('Rheumatoid Arthritis', true), cel = recruitmentSheetForDisease('Celiac Disease', true);
  const C = (code, disease, o) => Object.assign({ patientCode: code, disease, gender: 'Female', age: 40, sampleType: 'Blood', bsStatus: 'Pending', axiomStatus: 'Pending', recordStatus: 'In-Progress',
      surveyDone: false, icfDone: false, sampleCollected: false, processingDone: false, shipmentDone: false, appointment: '' }, o || {});
  appState.recruitment.sheets[ra].cases = [
    C('RA-001','Rheumatoid Arthritis',{ recordStatus: 'Pending Scheduling', bsStatus: 'Accepted', axiomStatus: 'Accepted', surveyDone: true }),
    C('RA-002','Rheumatoid Arthritis',{ recordStatus: 'Scheduled', appointment: '2026-12-10 09:00 · Clinic Visit (Scheduled)', apptAuto: '2026-12-10 09:00 · Clinic Visit (Scheduled)', bsStatus: 'Accepted', axiomStatus: 'Accepted' }),
    C('RA-003','Rheumatoid Arthritis',{ recordStatus: 'Pending Sample Collection', bsStatus: 'Accepted', axiomStatus: 'Accepted', icfDone: true, surveyDone: true, sampleCollected: true }),
    C('RA-004','Rheumatoid Arthritis',{ recordStatus: 'Completed', bsStatus: 'Accepted', axiomStatus: 'Accepted', processingDone: true, shipmentDone: true }),
    C('RA-005','Rheumatoid Arthritis',{ recordStatus: 'Cancelled', bsStatus: 'Rejected', axiomStatus: 'Pending' })
  ];
  appState.recruitment.sheets[cel].cases = [
    C('CEL-001','Celiac Disease',{ recordStatus: 'Pending Review', bsStatus: 'In-Progress' }),
    C('CEL-002','Celiac Disease',{ recordStatus: 'In-Progress' })
  ];
  const S = (code, disease, status, date, time, model) => ({ 'Patient Code': code, 'Disease': disease, 'Appointment Status': status, 'Visit Date': date, 'Visit Time': time, 'Visit Model': model, 'Patient Name': 'x' });
  appState.scheduling['Dec 2026'].rows = [
    S('RA-001','Rheumatoid Arthritis','Confirmed','2026-12-20','10:30','Home Visit'),
    S('RA-002','Rheumatoid Arthritis','Cancelled','2026-12-10','09:00','Clinic Visit'),
    S('RA-003','Rheumatoid Arthritis','Completed','2026-12-05','11:00','Clinic Visit'),
    S('RA-004','Rheumatoid Arthritis','Confirmed','2026-12-22','12:00','Clinic Visit'),
    S('CEL-001','Celiac Disease','Scheduled','2026-12-28','08:30','Home Visit')
  ];
  sopRecordsList = [
    { id: 's1', patientCode: 'RA-003', disease: 'Rheumatoid Arthritis', status: 'Released', cryovialCount: 4, sampleID: 'JO-RA-RA-003-WB' },
    { id: 's2', patientCode: 'CEL-002', disease: 'Celiac Disease', status: 'Hold', cryovialCount: 3 },
    { id: 's3', patientCode: 'RA-004', disease: 'Rheumatoid Arthritis', status: 'Released', cryovialCount: 5 }
  ];
  window.__audits = [];
  const la = logAudit; window.logAudit = function (m, a, d, o) { window.__audits.push(m + ' | ' + a + ' | ' + d); return la.apply(this, arguments); };
  updateHomeSummaryCounts();
})()
"""
CASES = "(() => { const o = {}; Object.values(appState.recruitment.sheets).forEach(s => (s.cases||[]).forEach(c => { o[c.patientCode] = [c.recordStatus, c.appointment || '', !!c.processingDone]; })); return o; })()"
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); pg=await b.new_page(viewport={'width':1440,'height':950})
    errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    async def route(r):
        u=r.request.url
        if 'gstatic.com/firebasejs' in u: return await r.fulfill(body='', content_type='application/javascript')
        if u.startswith('http://localhost'): return await r.continue_()
        if 'xlsx' in u: return await r.fulfill(body=open('xlsx.full.min.js').read(), content_type='application/javascript')
        return await r.abort()
    await pg.route('**/*', route)
    await pg.add_init_script("window.__sopdb={}; window.__denyRootRead=true; window.Chart=function(){return {destroy(){},update(){},data:{datasets:[]},options:{}}};")
    await pg.add_init_script(path='fbcompat_mock.js')
    await pg.goto('http://localhost:8124/index.html'); await pg.wait_for_timeout(1200)
    await pg.evaluate(SETUP); await pg.wait_for_timeout(900)
    for k,v in (await pg.evaluate(CASES)).items(): print(f'  {k:8} {v}')
    print('audit:', await pg.evaluate("window.__audits"))
    await pg.evaluate("goHome()"); await pg.wait_for_timeout(500)
    print('KPIs:', (await pg.inner_text('#bsd-dash .bsd-kpis')).replace('\n',' | '))
    print('RA card:', (await pg.inner_text('#bsd-dash .bsd-dis:has-text("Rheumatoid")')).replace('\n',' | '))
    await pg.screenshot(path='sopdash_home.png', full_page=True)
    await pg.select_option('#bsd-dash [data-bsd=sort]','recruited'); await pg.wait_for_timeout(300)
    await (await pg.query_selector('#bsd-dash .bsd-grid')).screenshot(path='sopdash_cards.png')
    print('overflowing tiles:', await pg.evaluate("Array.from(document.querySelectorAll('.bsd-tile')).filter(t=>t.scrollWidth>t.clientWidth+1).length"))
    await pg.select_option('#bsd-dash [data-bsd=sort]','behind'); await pg.wait_for_timeout(200)
    print('header pills visible:', await pg.evaluate("['home-stat-pipeline','home-stat-recruitment','home-stat-scheduling','home-stat-sop'].map(id=>getComputedStyle(document.getElementById(id)).display)"))
    # filters + export
    await pg.select_option('#bsd-dash [data-bsd=disease]', 'Celiac Disease'); await pg.wait_for_timeout(200)
    print('filtered cards:', await pg.eval_on_selector_all('#bsd-dash .bsd-dis .nm','e=>e.map(x=>x.innerText)'))
    async with pg.expect_download() as d: await pg.click('#bsd-dash [data-bsd-export]')
    print('export:', (await d.value).suggested_filename)
    await pg.select_option('#bsd-dash [data-bsd=disease]', ''); await pg.wait_for_timeout(200)
    # second pass is stable (no repeated changes)
    n=len(await pg.evaluate("window.__audits")); await pg.evaluate("updateHomeSummaryCounts()"); await pg.wait_for_timeout(700)
    print('no repeat changes:', len(await pg.evaluate("window.__audits"))==n)
    # cancel RA-001's appointment -> back to Pending Scheduling
    await pg.evaluate("appState.scheduling['Dec 2026'].rows[0]['Appointment Status']='Cancelled'; saveToLocalStorage();"); await pg.wait_for_timeout(800)
    print('RA-001 after cancel:', (await pg.evaluate(CASES))['RA-001'])
    await pg.evaluate("appState.scheduling['Dec 2026'].rows[0]['Appointment Status']='Confirmed'; saveToLocalStorage();"); await pg.wait_for_timeout(800)
    print('RA-001 after re-confirm:', (await pg.evaluate(CASES))['RA-001'])
    # recruitment form
    await pg.evaluate("openModule('recruitment')"); await pg.wait_for_timeout(700)
    await pg.evaluate("appState.recruitmentSheet = recruitmentSheetForDisease('Rheumatoid Arthritis'); openRecruitmentModal(0)"); await pg.wait_for_timeout(600)
    print('tabs:', await pg.eval_on_selector_all('.rsx-tab','e=>e.map(x=>x.innerText+(x.classList.contains("on")?"*":""))'))
    print('progress:', await pg.inner_text('#rsx-count'))
    print('stages:', await pg.eval_on_selector_all('.rsx-st','e=>e.map(x=>x.className.split(" ")[1].slice(4)+":"+x.innerText.replace(/\\s+/g," "))'))
    vis=lambda: pg.evaluate("Array.from(document.querySelectorAll('#record-modal-fields > [data-rsx-tab]')).filter(e=>getComputedStyle(e).display!=='none').map(e=>{const n=e.querySelector('[name]'); return n? n.getAttribute('name') : (e.querySelector('[id]')||{}).id;})")
    print('details tab shows:', await vis())
    await pg.screenshot(path='sopdash_record.png')
    await pg.click('.rsx-tab[data-rsx=requirements]'); await pg.wait_for_timeout(150); print('requirements tab shows:', await vis()); await pg.screenshot(path='sopdash_record_req.png')
    print('sample req checklist:', await pg.eval_on_selector_all('#rsx-req li','e=>e.map(x=>x.innerText)'), '| textbox hidden:', await pg.eval_on_selector('[name=sampleReq]','e=>getComputedStyle(e).display'))
    await pg.click('.rsx-tab[data-rsx=details]'); await pg.select_option('#record-modal-fields [name=disease]','Celiac Disease'); await pg.wait_for_timeout(500)
    print('after disease change:', await pg.eval_on_selector_all('#rsx-req li','e=>e.map(x=>x.innerText)'))
    await pg.select_option('#record-modal-fields [name=disease]','Rheumatoid Arthritis'); await pg.wait_for_timeout(500)
    try: await pg.select_option('#record-modal-fields [name=patientCode]','RA-001')
    except Exception as e: pass
    await pg.wait_for_timeout(300)
    await pg.click('.rsx-tab[data-rsx=review]'); await pg.wait_for_timeout(150); print('review tab shows:', await vis())
    # overflow check: no stage text wider than its card
    print('text overflow in stage cards:', await pg.evaluate("Array.from(document.querySelectorAll('.rsx-st')).some(c=>c.scrollWidth>c.clientWidth+1 || Array.from(c.querySelectorAll('.t,.d')).some(t=>t.scrollWidth>t.clientWidth+1))"))
    # live update: tick ICF on details tab -> stage turns green
    await pg.click('.rsx-tab[data-rsx=details]'); await pg.check('#record-modal-fields [name=icfDone]'); await pg.wait_for_timeout(300)
    print('ICF stage after tick:', await pg.eval_on_selector('.rsx-st:nth-child(6)','e=>e.className+" "+e.innerText.replace(/\\s+/g," ")'))
    # save from review tab with Scheduled + empty appointment -> jumps to Patient Details
    await pg.fill('#record-modal-fields [name=appointment]',''); await pg.select_option('#record-modal-fields [name=recordStatus]','Scheduled')
    await pg.click('.rsx-tab[data-rsx=review]'); await pg.click('#record-modal-form button[type=submit]'); await pg.wait_for_timeout(300)
    print('after blocked save, tab:', await pg.eval_on_selector('.rsx-tab.on','e=>e.innerText'), '| modal open:', await pg.is_visible('#record-modal'))
    # real save keeps working
    await pg.fill('#record-modal-fields [name=appointment]','manual'); await pg.click('#record-modal-form button[type=submit]'); await pg.wait_for_timeout(900)
    print('saved & closed:', not await pg.is_visible('#record-modal'), '| RA-001 now:', (await pg.evaluate(CASES))['RA-001'])
    print('sampleReq saved:', await pg.evaluate("(()=>{let v;Object.values(appState.recruitment.sheets).forEach(s=>(s.cases||[]).forEach(c=>{if(c.patientCode==='RA-001')v=c.sampleReq;}));return v;})()"))
    # narrow window: stage cards wrap without overflow
    await pg.set_viewport_size({'width':760,'height':900}); await pg.evaluate("openRecruitmentModal(1)"); await pg.wait_for_timeout(500)
    print('narrow overflow:', await pg.evaluate("Array.from(document.querySelectorAll('.rsx-st')).some(c=>c.scrollWidth>c.clientWidth+1)"))
    await pg.screenshot(path='sopdash_record_narrow.png')
    # other modal types are untouched (scheduling modal)
    await pg.evaluate("closeRecordModal(); openModule('scheduling')"); await pg.wait_for_timeout(500)
    await pg.evaluate("appState.schedulingMonth='Dec 2026'; try{openSchedulingModal()}catch(e){}"); await pg.wait_for_timeout(400)
    print('scheduling modal has no recruitment tabs:', await pg.evaluate("!document.querySelector('#record-modal-fields .rsx-tab')"))
    print('errors:', errs)
    await b.close()
asyncio.run(main())
