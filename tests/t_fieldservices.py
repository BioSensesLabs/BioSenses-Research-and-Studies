"""Field Services module: providers, surveys, transactions, permissions and isolation from the rest of the app."""
import asyncio, re, json
from playwright.async_api import async_playwright
SETUP = re.search(r'SETUP = r"""(.*?)"""', open('t_sopdash.py').read(), re.S).group(1)
SCHED = """(() => {
 const H=["Batch ID","Patient Name","Patient Code","Patient Mobile Number","Disease","Appointment Status","Visit Model","Visit Date","Visit Time","Visit Location (incase of home)","Comments"];
 const R=(c,n,s,m,dt,t)=>({"Batch ID":"B3","Patient Name":n,"Patient Code":c,"Patient Mobile Number":"","Disease":"Rheumatoid Arthritis","Appointment Status":s,"Visit Model":m,"Visit Date":dt,"Visit Time":t,"Visit Location (incase of home)":"","Comments":""});
 appState.scheduling={"Dec 2026":{headers:H,rows:[
  R("RA-001","Patient A","Completed","Home Visit","2026-12-21","09:00"),
  R("RA-002","Patient B","Completed","Hospital Visit","2026-12-22","10:30"),
  R("RA-003","Patient C","Completed","Clinic Visit","2026-12-22","11:00"),
  R("RA-004","Patient D","Scheduled","Home Visit","2026-12-28","10:00"),
  R("RA-006","Patient F","Confirmed","Hospital Visit","2026-12-29","10:00"),
  R("RA-005","Patient E","Cancelled","Home Visit","2026-12-03","10:00")]}};
 appState.schedulingMonth="Dec 2026";
})()"""
OPTS = "id => [...document.getElementById(id).options].map(o => o.textContent.trim())"
ROWS = "id => [...document.querySelectorAll('#' + id + ' tr')].map(tr => [...tr.cells].map(c => c.innerText.replace(/\\s+/g,' ').trim()).filter(Boolean).join(' | '))"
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
        await pg.evaluate(SETUP); await pg.evaluate(SCHED); await pg.wait_for_timeout(400)
        ev = pg.evaluate
        print('home card visible:', await ev("!document.getElementById('home-card-field-services').classList.contains('hidden')"),
              '| side menu:', await ev("[...document.querySelectorAll('#bs-sidebar .bs-item')].map(a=>a.innerText.trim()).filter(t=>/Financial|Field|Contracting/.test(t))"),
              '| group:', await ev("(document.querySelector('#bs-sidebar [data-bs-key=fieldServices]')||{}).dataset?.bsIn"))
        await ev("openModule('fieldServices')"); await pg.wait_for_timeout(400)
        print('title:', await pg.inner_text('#module-title'), '| tabs:', await ev("[...document.querySelectorAll('#fs-tabs button')].map(b=>b.innerText)"))

        # ---- providers through the form
        async def add_provider(name, status, rating, staff, comments=''):
            await pg.click('#fs-panel-providers button:has-text("Add Provider")')
            await pg.fill('#fs-p-name', name); await pg.select_option('#fs-p-status', status)
            await pg.fill('#fs-p-poc', 'POC ' + name); await pg.fill('#fs-p-mobile', '0790000000')
            if rating: await pg.click(f'#fs-p-rating-picker [data-fs-rate="{rating}"]')
            rows = await pg.query_selector_all('#fs-p-staff .fs-staff-row')
            for i, (n, m) in enumerate(staff):
                if i >= len(rows): await pg.click('#fs-p-add-staff'); rows = await pg.query_selector_all('#fs-p-staff .fs-staff-row')
                await (await rows[i].query_selector('.fs-staff-name')).fill(n); await (await rows[i].query_selector('.fs-staff-mobile')).fill(m)
            await pg.fill('#fs-p-comments', comments)
            await pg.click('#fs-p-save'); await pg.wait_for_timeout(250)
        await add_provider('Al-Shifa Home Care', 'Active', 5, [('Rana S.', '0791'), ('Omar H.', '0792')], 'Covers Amman')
        await add_provider('QuickLab Collectors', 'Blocked', 2, [('Ali Z.', '0793')])
        await add_provider('MedLink', 'Active', 4, [('Dana F.', '0794')])
        await pg.click('#fs-panel-providers button:has-text("Add Provider")'); await pg.fill('#fs-p-name', 'medlink'); await pg.click('#fs-p-save'); await pg.wait_for_timeout(200)
        print('duplicate name blocked:', await ev("!document.getElementById('fs-provider-modal').classList.contains('hidden')")); await ev("closeFsModal('fs-provider-modal')")
        print('providers table:'); [print('   ', r) for r in await ev(f"({ROWS})('fs-prov-tbody')")]
        print('provider cards:', await ev("document.getElementById('fs-prov-cards').innerText.replace(/\\s+/g,' ')"))
        await pg.select_option('#fs-prov-status', 'Blocked'); print('status filter Blocked:', len(await ev(f"({ROWS})('fs-prov-tbody')"))); await pg.select_option('#fs-prov-status', '')
        await pg.fill('#fs-prov-search', 'omar'); print('search staff "omar":', [r.split(' | ')[0] for r in await ev(f"({ROWS})('fs-prov-tbody')")]); await pg.fill('#fs-prov-search', '')

        # ---- surveys
        await ev("switchFsTab('surveys')")
        await pg.click('#fs-panel-surveys button:has-text("Add Survey")'); await pg.wait_for_timeout(200)
        print('survey patient options:', await ev(f"({OPTS})('fs-s-visit')"))
        print('survey provider options (Active only):', await ev(f"({OPTS})('fs-s-provider')"))
        await pg.select_option('#fs-s-visit', index=1)
        print('auto name/date:', await pg.input_value('#fs-s-name'), '|', await pg.input_value('#fs-s-visitdt'))
        pid = await ev("fsData().providers.find(p=>p.name==='Al-Shifa Home Care').id")
        await pg.select_option('#fs-s-provider', pid)
        print('staff options:', await ev(f"({OPTS})('fs-s-staff')"))
        await pg.select_option('#fs-s-staff', label='Omar H.')
        for i, n in enumerate([4, 5, 4, 4, 4, 5, 3]):
            await pg.click(f'#fs-s-ratings .fs-q-btn[data-q="{["professionalism","punctuality","cleanliness","samplingSkill","overall","comfort","sampleQuality"][i]}"][data-n="{n}"]')
        print('live average:', await pg.inner_text('#fs-s-average'))
        await pg.fill('#fs-s-received', '2026-12-21T10:15'); await pg.fill('#fs-s-followup', 'Call next week'); await pg.fill('#fs-s-qnotes', 'Good volume')
        await pg.click('#fs-s-save'); await pg.wait_for_timeout(250)
        await pg.click('#fs-panel-surveys button:has-text("Add Survey")'); await pg.wait_for_timeout(200)
        print('second survey: options now:', await ev(f"({OPTS})('fs-s-visit')"))
        await pg.select_option('#fs-s-visit', index=1)
        await pg.select_option('#fs-s-provider', await ev("fsData().providers.find(p=>p.name==='MedLink').id"))
        await pg.click('#fs-s-ratings .fs-q-btn[data-q="overall"][data-n="2"]')
        await pg.click('#fs-s-save'); await pg.wait_for_timeout(250)
        print('surveys table:'); [print('   ', r) for r in await ev(f"({ROWS})('fs-sur-tbody')")]
        print('survey cards:', await ev("document.getElementById('fs-sur-cards').innerText.replace(/\\s+/g,' ')"))
        print('survey with no free visit -> options:', await ev(f"(()=>{{openFsSurveyModal(); const o=({OPTS})('fs-s-visit'); closeFsModal('fs-survey-modal'); return o}})()"))

        # ---- transactions
        await ev("switchFsTab('transactions')")
        await pg.click('#fs-panel-transactions button:has-text("Add Transaction")'); await pg.wait_for_timeout(200)
        print('transaction patient options:', await ev(f"({OPTS})('fs-t-survey')"))
        await pg.select_option('#fs-t-survey', index=1)
        print('auto provider/visit:', await pg.input_value('#fs-t-provider'), '|', await pg.input_value('#fs-t-visitdt'))
        await pg.fill('#fs-t-amount', '35')
        await pg.click('#fs-t-add-pay'); await pg.fill('#fs-t-payments tr:nth-child(1) .fs-pay-amount', '15'); await pg.select_option('#fs-t-payments tr:nth-child(1) .fs-pay-method', 'CliQ')
        await pg.click('#fs-t-add-pay'); await pg.fill('#fs-t-payments tr:nth-child(2) .fs-pay-amount', '25')
        print('live totals (overpaid):', await pg.inner_text('#fs-t-totals'))
        await pg.click('#fs-t-save'); await pg.wait_for_timeout(200)
        print('overpayment blocked:', await ev("!document.getElementById('fs-tx-modal').classList.contains('hidden')"))
        await pg.fill('#fs-t-payments tr:nth-child(2) .fs-pay-amount', '5')
        await pg.click('#fs-t-save'); await pg.wait_for_timeout(250)
        await pg.click('#fs-panel-transactions button:has-text("Add Transaction")'); await pg.wait_for_timeout(200)
        await pg.select_option('#fs-t-survey', index=1); await pg.fill('#fs-t-amount', '30'); await pg.click('#fs-t-save'); await pg.wait_for_timeout(250)
        print('transactions table:'); [print('   ', r) for r in await ev(f"({ROWS})('fs-tx-tbody')")]
        print('per provider:'); [print('   ', r) for r in await ev(f"({ROWS})('fs-tx-provider-tbody')")]
        print('tx cards:', await ev("document.getElementById('fs-tx-cards').innerText.replace(/\\s+/g,' ')"))
        # edit: delete one payment
        tid = await ev("fsData().transactions.find(t=>t.amount===35).id")
        await ev(f"openFsTxModal('{tid}')"); await pg.click('#fs-t-payments tr:nth-child(2) button'); await pg.click('#fs-t-save'); await pg.wait_for_timeout(250)
        print('after deleting a payment:', await ev(f"(()=>{{const t=fsData().transactions.find(t=>t.id==='{tid}'); return [fsPaid(t), fsStatusOf(t), t.payments.length]}})()"))
        await pg.select_option('#fs-tx-status', 'Unpaid'); print('filter Unpaid:', [r.split(' | ')[0] for r in await ev(f"({ROWS})('fs-tx-tbody')")]); await pg.select_option('#fs-tx-status', '')
        # view mode
        await ev(f"fsOpen('tx','{tid}',true)")
        print('view mode: inputs disabled', await ev("[...document.querySelectorAll('#fs-tx-form input:not([type=hidden]), #fs-tx-form select')].every(e=>e.disabled||e.readOnly)"),
              '| save hidden', await ev("document.getElementById('fs-t-save').classList.contains('hidden')"))
        await ev("closeFsModal('fs-tx-modal')")
        # protected deletes
        sid = await ev("fsData().surveys[0].id")
        await ev(f"fsDelete('survey','{sid}')"); print('delete survey with transaction -> confirm shown:', await ev("!document.getElementById('confirm-modal').classList.contains('hidden')"))
        await ev(f"fsDelete('provider','{pid}')"); print('delete used provider -> confirm shown:', await ev("!document.getElementById('confirm-modal').classList.contains('hidden')"))
        qid = await ev("fsData().providers.find(p=>p.name==='QuickLab Collectors').id")
        await ev(f"fsDelete('provider','{qid}')"); await pg.click('#confirm-ok'); await pg.wait_for_timeout(200)
        print('unused provider deleted:', await ev("!fsData().providers.some(p=>p.name==='QuickLab Collectors')"))
        # editing a provider renames it on surveys/transactions
        await ev(f"openFsProviderModal('{pid}')"); await pg.fill('#fs-p-name', 'Al-Shifa Care'); await pg.click('#fs-p-save'); await pg.wait_for_timeout(200)
        print('rename follows:', await ev("[fsData().surveys.map(s=>s.providerName), fsData().transactions.map(t=>t.providerName)]"))
        # exports
        for k in ['providers', 'surveys', 'transactions']:
            async with pg.expect_download() as d:
                await ev(f"exportFsExcel('{k}')")
            print('export', k, '->', (await d.value).suggested_filename)
        await ev("switchFsTab('transactions')")
        await pg.locator('#mod-field-services').screenshot(path='fs_tx.png')
        await ev("switchFsTab('surveys')"); await pg.locator('#mod-field-services').screenshot(path='fs_sur.png')
        await ev("switchFsTab('providers')"); await pg.locator('#mod-field-services').screenshot(path='fs_prov.png')
        await ev(f"fsOpen('survey','{sid}',false)"); await pg.wait_for_timeout(200); await pg.screenshot(path='fs_sur_form.png'); await ev("closeFsModal('fs-survey-modal')")

        # ---- saved, synced and backed up with the rest of the data
        print('in sync snapshot:', await ev("(()=>{const s=hubSnapshot().fieldServices; return [s.providers.length, s.surveys.length, s.transactions.length]})()"))
        print('in browser save:', await ev("(()=>{const s=JSON.parse(localStorage.getItem('biosenses_axiom_hub_v1')).fieldServices; return [s.providers.length, s.surveys.length, s.transactions.length]})()"))
        snap = await ev("JSON.stringify(sanitizeForFirebase(hubSnapshot()))")
        await ev("appState.fieldServices={providers:[],surveys:[],transactions:[]}")
        await ev(f"applyRemoteHub({snap})")
        print('restored from cloud copy:', await ev("(()=>{const d=fsData(); return [d.providers.length, d.surveys.length, d.transactions.length, d.providers[0].staff.length, d.transactions.find(t=>t.amount===35).payments.length]})()"))
        print('audit entries:', await ev("appState.auditLog.filter(x=>x.module==='Field Services').map(x=>x.action).join(',')"))

        # ---- kept to its own module
        await ev("goHome()"); await pg.wait_for_timeout(500)
        home = await ev("document.getElementById('home-view').innerText")
        print('home dashboard mentions providers/transactions:', any(w in home for w in ['Al-Shifa', 'MedLink', 'Field Services Survey']), '| home card present:', 'Field Services' in home)
        print('patient dashboard activity for RA-001 includes Field Services:', await ev("dashActivity('RA-001').some(e=>e.module==='Field Services')"), '(other entries:', await ev("dashActivity('RA-001').length"), ')')
        m = await ev("(()=>{const m={}; const a=Date.now()-864e5, b=Date.now()+6e4; try { const r = reportMetrics(a,b,[]); return JSON.stringify(r && (r.auditByModule||r)) } catch(e) { return 'err '+e.message } })()")
        print('executive report audit by module:', m[:300])

        # ---- permissions
        print('default roles:', await ev("defaultRoleDefs().map(r=>r.name+':'+JSON.stringify(r.perms.fieldServices))"))
        # roles saved before this module existed get their usual access
        await ev("""(()=>{ const strip = r => { const c = JSON.parse(JSON.stringify(r)); delete c.perms.fieldServices; return c; };
             window.__sopdb.roles = {}; defaultRoleDefs().forEach(r => window.__sopdb.roles[r.id] = strip(r));
             window.__rolesListenerAttached = false; attachRolesListener(); })()""")
        await pg.wait_for_timeout(300)
        print('stored roles after load:', await ev("getRoleDefs().map(r=>r.name+':'+roleCan(r.name,'fieldServices','view')+'/'+roleCan(r.name,'fieldServices','delete'))"))
        for role in ['Editor', 'Viewer']:
            await ev(f"appState.currentUser={{username:'u',role:'{role}',key:'u'}}; applyRolePermissions(); goHome()"); await pg.wait_for_timeout(200)
            await ev("openModule('fieldServices')"); await pg.wait_for_timeout(200)
            print(role, '| home card visible:', await ev("!document.getElementById('home-card-field-services').classList.contains('hidden')"),
                  '| module open:', await ev("!document.getElementById('mod-field-services').classList.contains('hidden') && !document.getElementById('module-view').classList.contains('hidden')"))
        print('errors:', errs)
        await b.close()
asyncio.run(main())
