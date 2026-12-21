"""Patients Benefits module: categories, assignments, sorting, filters, permissions and isolation."""
import asyncio, re
from playwright.async_api import async_playwright
SETUP = re.search(r'SETUP = r"""(.*?)"""', open('t_sopdash.py').read(), re.S).group(1)
OPTS = "id => [...document.getElementById(id).options].map(o => o.textContent.trim())"
ROWS = "id => [...document.querySelectorAll('#' + id + ' tr')].map(tr => [...tr.cells].map(c => c.innerText.replace(/\\s+/g,' ').trim()).filter(Boolean).join(' | '))"
COL = "(id, i) => [...document.querySelectorAll('#' + id + ' tr')].map(tr => tr.cells[i] ? tr.cells[i].innerText.trim() : '')"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width': 1440, 'height': 1000}, accept_downloads=True)
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
        async def route(r):
            u = r.request.url
            if 'gstatic.com/firebasejs' in u: return await r.fulfill(body='', content_type='application/javascript')
            if 'xlsx' in u: return await r.fulfill(body=open('xlsx.full.min.js').read(), content_type='application/javascript')
            return await (r.continue_() if u.startswith('http://localhost') else r.abort())
        await pg.route('**/*', route)
        await pg.add_init_script("window.__sopdb={}; window.Chart=function(){return {destroy(){},update(){},data:{datasets:[]},options:{}}};")
        await pg.add_init_script(path='fbcompat_mock.js')
        await pg.goto('http://localhost:8124/index.html'); await pg.wait_for_timeout(1500)
        await pg.evaluate(SETUP); await pg.wait_for_timeout(400)
        await pg.evaluate("""(() => {
          const H=["Batch ID","Patient Name","Patient Code","Patient Mobile Number","Disease","Appointment Status","Visit Model","Visit Date","Visit Time","Visit Location (incase of home)","Comments"];
          const R=(c,n,d,s)=>({"Batch ID":"B3","Patient Name":n,"Patient Code":c,"Patient Mobile Number":"","Disease":d,"Appointment Status":s,"Visit Model":"Home Visit","Visit Date":"2026-12-02","Visit Time":"10:00","Visit Location (incase of home)":"","Comments":""});
          appState.scheduling = {
            "Nov 2026": { headers: H, rows: [R("RA-003","Patient RA-003","Rheumatoid Arthritis","Completed"), R("XX-900","Patient XX-900","Lupus","Cancelled")] },
            "Dec 2026": { headers: H, rows: [R("RA-003","Patient RA-003","Rheumatoid Arthritis","Completed"), R("CEL-002","","","Completed"), R("RA-004","Patient RA-004","Rheumatoid Arthritis","Completed"), R("NEW-01","Patient NEW-01","Lupus","Scheduled")] } };
        })()""")
        ev = pg.evaluate
        print('SOP patient codes:', await ev("sopRecordsList.map(r=>r.patientCode)"))
        print('side menu Patients group:', await ev("[...document.querySelectorAll('#bs-sidebar [data-bs-in=Patients]')].map(a=>a.innerText.trim())"))
        await ev("openModule('patientBenefits')"); await pg.wait_for_timeout(300)
        print('title:', await pg.inner_text('#module-title'), '| tabs:', await ev("[...document.querySelectorAll('#pb-tabs button')].map(b=>b.innerText)"))
        print('assign before any type ->', await ev("(()=>{openPbAssignModal(); return [document.getElementById('pb-assign-modal').classList.contains('hidden'), pbTab]})()"))
        async def add_cat(name, amount, desc):
            await pg.click('#pb-panel-categories button:has-text("Add Benefit Type")')
            await pg.fill('#pb-c-name', name); await pg.fill('#pb-c-amount', amount); await pg.fill('#pb-c-desc', desc)
            await pg.click('#pb-category-form button[type=submit]'); await pg.wait_for_timeout(200)
        await add_cat('Transportation Allowance', '15', 'Taxi fare')
        await add_cat('Participation Voucher', '20', 'Thank-you voucher')
        await add_cat('Meal Voucher', '5', 'Meal during long visits')
        await add_cat('Old Gift', '3', 'Not used')
        await pg.click('#pb-panel-categories button:has-text("Add Benefit Type")'); await pg.fill('#pb-c-name', 'meal voucher'); await pg.fill('#pb-c-amount', '1')
        await pg.click('#pb-category-form button[type=submit]'); await pg.wait_for_timeout(150)
        print('duplicate type blocked:', await ev("!document.getElementById('pb-category-modal').classList.contains('hidden')")); await ev("closePbModal('pb-category-modal')")
        print('categories (sorted by type):', await ev(f"({COL})('pb-cat-tbody', 0)"))
        await pg.click('#pb-cat-thead th:has-text("Amount")'); print('sort by amount (high first):', await ev(f"({COL})('pb-cat-tbody', 1)"))
        await pg.click('#pb-cat-thead th:has-text("Amount")'); print('click again (low first):', await ev(f"({COL})('pb-cat-tbody', 1)"), '| arrow:', await ev("document.querySelector('#pb-cat-thead th:nth-child(2)').innerText"))
        await pg.fill('#pb-cat-search', 'voucher'); print('search "voucher":', await ev(f"({COL})('pb-cat-tbody', 0)")); await pg.fill('#pb-cat-search', '')

        await ev("switchPbTab('assignments')")
        await pg.click('#pb-panel-assignments button:has-text("Assign Benefit")'); await pg.wait_for_timeout(200)
        print('patient options (Completed appointments only):', await ev(f"({OPTS})('pb-a-patient')"))
        print('MSL Tests Status in form:', await ev("document.querySelector('#pb-assign-form').innerText.includes('MSL Tests Status')"), '| type:', await ev("document.getElementById('pb-a-msl').type"), '| default checked:', await ev("document.getElementById('pb-a-msl').checked"))
        async def assign(code, cat, status, date, amount=None, notes='', msl=False):
            await pg.click('#pb-panel-assignments button:has-text("Assign Benefit")'); await pg.wait_for_timeout(150)
            await pg.select_option('#pb-a-patient', code)
            await pg.select_option('#pb-a-category', await ev(f"pbData().categories.find(c=>c.name==='{cat}').id"))
            if amount is not None: await pg.fill('#pb-a-amount', amount)
            if status == 'Completed': await pg.click('#pb-a-status-picker button:has-text("Completed")')
            await pg.fill('#pb-a-date', date); await pg.fill('#pb-a-notes', notes)
            if msl: await pg.check('#pb-a-msl')
            await pg.click('#pb-assign-form button[type=submit]'); await pg.wait_for_timeout(200)
        await pg.select_option('#pb-a-patient', 'RA-003')
        print('auto name:', await pg.input_value('#pb-a-name'))
        await pg.select_option('#pb-a-category', await ev("pbData().categories.find(c=>c.name==='Participation Voucher').id"))
        print('auto amount:', await pg.input_value('#pb-a-amount'), '| default status:', await pg.input_value('#pb-a-status'))
        await ev("closePbModal('pb-assign-modal')")
        await assign('RA-003', 'Transportation Allowance', 'Completed', '2026-12-02', notes='Cash at clinic', msl=True)
        await pg.click('#pb-panel-assignments button:has-text("Assign Benefit")'); await pg.wait_for_timeout(150)
        print('after RA-003 has an entry, options:', await ev(f"({OPTS})('pb-a-patient')"))
        # force a second RA-003 entry (as if the list were stale): must be refused
        await ev("(()=>{ const s=document.getElementById('pb-a-patient'); const o=document.createElement('option'); o.value='RA-003'; o.textContent='RA-003'; s.appendChild(o); s.value='RA-003'; })()")
        await pg.select_option('#pb-a-category', await ev("pbData().categories.find(c=>c.name==='Meal Voucher').id"))
        await pg.click('#pb-assign-form button[type=submit]'); await pg.wait_for_timeout(200)
        print('second entry for RA-003 refused:', await ev("!document.getElementById('pb-assign-modal').classList.contains('hidden')"), '| RA-003 entries:', await ev("pbData().assignments.filter(a=>a.patientCode==='RA-003').length"))
        await ev("closePbModal('pb-assign-modal')")
        rid = await ev("pbData().assignments.find(a=>a.patientCode==='RA-003').id")
        await ev(f"openPbAssignModal('{rid}')"); print('editing RA-003 keeps its patient:', await pg.input_value('#pb-a-patient'))
        await pg.click('#pb-assign-form button[type=submit]'); await pg.wait_for_timeout(200)
        print('edit saved without duplicate error:', await ev("document.getElementById('pb-assign-modal').classList.contains('hidden')"))
        await assign('CEL-002', 'Participation Voucher', 'Pending', '2026-12-10', amount='25')
        await assign('RA-004', 'Meal Voucher', 'Completed', '2026-12-20')
        print('assignments (newest first):'); [print('   ', r) for r in await ev(f"({ROWS})('pb-as-tbody')")]
        await pg.select_option('#pb-as-msl', 'done'); print('filter MSL done:', await ev(f"({ROWS})('pb-as-tbody')")); await pg.select_option('#pb-as-msl', '')
        await pg.click('#pb-as-thead th:has-text("MSL Tests")'); print('sort by MSL (done first):', await ev(f"({COL})('pb-as-tbody', 6)"))
        await pg.click('#pb-as-thead th:has-text("Date")')
        mid = await ev("pbData().assignments.find(a=>a.mslTests).id")
        await ev(f"openPbAssignModal('{mid}', true)"); await pg.wait_for_timeout(150)
        print('View: title', await pg.inner_text('#pb-assign-modal-title'), '| MSL checked', await ev("document.getElementById('pb-a-msl').checked"),
              '| all disabled', await ev("[...document.querySelectorAll('#pb-assign-form input:not([type=hidden]), #pb-assign-form select, #pb-assign-form textarea')].every(e=>e.disabled||e.readOnly)"),
              '| Save hidden', await ev("document.getElementById('pb-a-save').classList.contains('hidden')"))
        await pg.click('#pb-a-status-picker button:has-text("Pending")', force=True); await pg.click('#pb-a-msl', force=True)
        print('View cannot change anything:', await ev("[document.getElementById('pb-a-status').value, document.getElementById('pb-a-msl').checked]"))
        await pg.screenshot(path='pb_view.png'); await ev("closePbModal('pb-assign-modal')")
        await ev(f"openPbAssignModal('{mid}')"); print('Edit after View is editable:', await ev("!document.getElementById('pb-a-msl').disabled && !document.getElementById('pb-a-save').classList.contains('hidden')"))
        await pg.uncheck('#pb-a-msl'); await pg.click('#pb-assign-form button[type=submit]'); await pg.wait_for_timeout(200)
        print('MSL unticked and saved:', await ev(f"pbData().assignments.find(a=>a.id==='{mid}').mslTests"), '| audit:', await ev("appState.auditLog.filter(x=>x.module==='Patients Benefits').slice(-1)[0].detail"))
        await ev(f"openPbAssignModal('{mid}')"); await pg.check('#pb-a-msl'); await pg.click('#pb-assign-form button[type=submit]'); await pg.wait_for_timeout(200)
        print('cards:', await ev("document.getElementById('pb-as-cards').innerText.replace(/\\s+/g,' ')"))
        await pg.click('#pb-as-thead th:has-text("Amount")'); print('sort amount:', await ev(f"({COL})('pb-as-tbody', 4)"))
        await pg.click('#pb-as-thead th:has-text("Patient Code")'); print('sort patient:', await ev(f"({COL})('pb-as-tbody', 0)"))
        await pg.select_option('#pb-as-status', 'Pending'); print('filter Pending:', await ev(f"({COL})('pb-as-tbody', 0)")); await pg.select_option('#pb-as-status', '')
        print('disease filter options:', await ev(f"({OPTS})('pb-as-disease')"))
        await pg.select_option('#pb-as-disease', 'Celiac Disease'); print('filter Celiac:', await ev(f"({COL})('pb-as-tbody', 0)")); await pg.select_option('#pb-as-disease', '')
        await pg.fill('#pb-as-from', '2026-12-10'); print('from 10 Dec:', await ev(f"({COL})('pb-as-tbody', 7)")); await pg.fill('#pb-as-from', '')
        await pg.fill('#pb-as-search', 'clinic'); print('search notes "clinic":', await ev(f"({COL})('pb-as-tbody', 0)")); await pg.fill('#pb-as-search', '')
        # change a type: amounts already given stay, name follows
        cid = await ev("pbData().categories.find(c=>c.name==='Transportation Allowance').id")
        await ev(f"openPbCategoryModal('{cid}')")
        print('note about amounts shown:', await ev("!document.getElementById('pb-c-note').classList.contains('hidden')"))
        await pg.fill('#pb-c-name', 'Transport Allowance'); await pg.fill('#pb-c-amount', '18'); await pg.click('#pb-category-form button[type=submit]'); await pg.wait_for_timeout(200)
        print('after type change:', await ev(f"pbData().assignments.filter(a=>a.categoryId==='{cid}').map(a=>a.categoryName+' '+a.amount)"))
        # edit an assignment: status change
        aid = await ev("pbData().assignments.find(a=>a.patientCode==='CEL-002').id")
        await ev(f"openPbAssignModal('{aid}')"); print('edit keeps values:', await pg.input_value('#pb-a-patient'), await pg.input_value('#pb-a-amount'), await pg.input_value('#pb-a-status'))
        await pg.click('#pb-a-status-picker button:has-text("Completed")'); await pg.click('#pb-assign-form button[type=submit]'); await pg.wait_for_timeout(200)
        print('status now:', await ev(f"pbData().assignments.find(a=>a.id==='{aid}').status"))
        # deletes
        await ev("switchPbTab('categories')")
        await ev(f"pbDelete('cat','{cid}')"); print('delete used type -> confirm shown:', await ev("!document.getElementById('confirm-modal').classList.contains('hidden')"))
        oid = await ev("pbData().categories.find(c=>c.name==='Old Gift').id")
        await ev(f"pbDelete('cat','{oid}')"); await pg.click('#confirm-ok'); await pg.wait_for_timeout(150)
        print('unused type deleted:', await ev("!pbData().categories.some(c=>c.name==='Old Gift')"))
        await pg.select_option('#pb-cat-usage', 'used'); print('usage filter "assigned":', await ev(f"({COL})('pb-cat-tbody', 0)")); await pg.select_option('#pb-cat-usage', '')
        await ev("switchPbTab('assignments')")
        await ev(f"pbDelete('as','{aid}')"); await pg.click('#confirm-ok'); await pg.wait_for_timeout(150)
        print('assignment deleted:', await ev(f"!pbData().assignments.some(a=>a.id==='{aid}')"))
        for k in ['categories', 'assignments']:
            async with pg.expect_download() as d:
                await ev(f"exportPbExcel('{k}')")
            dl = await d.value; path = '/tmp/' + dl.suggested_filename; await dl.save_as(path)
            import openpyxl; ws = openpyxl.load_workbook(path).active
            print('export', k, '->', dl.suggested_filename, '| columns:', [c.value for c in ws[1]])
        await pg.locator('#mod-patient-benefits').screenshot(path='pb_as.png')
        await ev("switchPbTab('categories')"); await pg.locator('#mod-patient-benefits').screenshot(path='pb_cat.png')
        await ev("switchPbTab('assignments'); openPbAssignModal()"); await pg.wait_for_timeout(150); await pg.screenshot(path='pb_form.png'); await ev("closePbModal('pb-assign-modal')")

        # saved, synced, restored
        print('in sync snapshot:', await ev("(()=>{const s=hubSnapshot().patientBenefits; return [s.categories.length, s.assignments.length]})()"))
        snap = await ev("JSON.stringify(sanitizeForFirebase(hubSnapshot()))")
        await ev("appState.patientBenefits={categories:[],assignments:[]}"); await ev(f"applyRemoteHub({snap})")
        print('restored:', await ev("(()=>{const d=pbData(); return [d.categories.length, d.assignments.length]})()"))
        print('audit:', await ev("appState.auditLog.filter(x=>x.module==='Patients Benefits').map(x=>x.action).join(',')"))
        # kept to its own module
        await ev("goHome()"); await pg.wait_for_timeout(400)
        home = await ev("document.getElementById('home-view').innerText")
        print('home dashboard mentions benefits data:', any(w in home for w in ['Transport Allowance', 'Participation Voucher']), '| card present:', 'Patients Benefits' in home)
        print('patient dashboard activity for RA-003 includes benefits:', await ev("dashActivity('RA-003').some(e=>e.module==='Patients Benefits')"))
        print('report audit:', await ev("(()=>{ try { return JSON.stringify(reportMetrics(Date.now()-864e5, Date.now()+6e4, []).auditByModule) } catch(e) { return 'err '+e.message } })()"))
        # permissions
        print('defaults:', await ev("defaultRoleDefs().map(r=>r.name+':'+['view','add','edit','delete'].filter(a=>r.perms.patientBenefits[a]).join('/'))"))
        await ev("""(()=>{ const strip = r => { const c = JSON.parse(JSON.stringify(r)); delete c.perms.patientBenefits; return c; };
             window.__sopdb.roles = {}; defaultRoleDefs().forEach(r => window.__sopdb.roles[r.id] = strip(r));
             window.__sopdb.roles.labtech = { id: 'labtech', name: 'Lab Tech', perms: { sop: { view: true, add: true, edit: true, delete: false } } };
             window.__rolesListenerAttached = false; attachRolesListener(); })()""")
        await pg.wait_for_timeout(300)
        print('stored roles after load:', await ev("getRoleDefs().map(r=>r.name+':'+roleCan(r.name,'patientBenefits','add'))"))
        await ev("appState.currentUser={username:'v',role:'Viewer',key:'v'}; applyRolePermissions(); goHome()"); await pg.wait_for_timeout(200)
        print('Viewer: card visible', await ev("!document.getElementById('home-card-patient-benefits').classList.contains('hidden')"),
              '| can add here', await ev("canDo('patientBenefits','add')"), '| canWrite (rest of app)', await ev("canWrite()"),
              '| read-only tag still shown', await ev("!document.getElementById('viewer-read-only-tag').classList.contains('hidden')"),
              '| can edit scheduling', await ev("canDo('scheduling','edit')"))
        await ev("openModule('patientBenefits'); switchPbTab('assignments')"); await pg.wait_for_timeout(200)
        print('Viewer sees Assign button:', await ev("!document.querySelector('#pb-panel-assignments [data-perm=\"patientBenefits:add\"]').classList.contains('perm-hidden')"))
        await assign('CEL-002', 'Participation Voucher', 'Pending', '2026-12-21')
        print('Viewer assigned a benefit:', await ev("pbData().assignments.some(a=>a.patientCode==='CEL-002')"))
        await pg.click('#pb-panel-assignments button:has-text("Assign Benefit")'); await pg.wait_for_timeout(150)
        print('all patients now have an entry -> list:', await ev(f"({OPTS})('pb-a-patient')")); await ev("closePbModal('pb-assign-modal')")
        print('errors:', errs)
        await b.close()
asyncio.run(main())
