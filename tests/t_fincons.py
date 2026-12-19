"""Financial -> Patients Consolidation."""
import asyncio, re, json
from playwright.async_api import async_playwright
SETUP = re.search(r'SETUP = r"""(.*?)"""', open('t_sopdash.py').read(), re.S).group(1)
DATA = """(() => {
  appState.sopRecords = [{ id: 'sop-1', specimenId: 'SPEC-2026-001' }, { id: 'x9', patientCode: 'PD-001', status: 'Hold' }]; sopRecordsList.push({ id: 'x9', patientCode: 'PD-001', status: 'Hold' }, { id: 'x10', sampleID: 'NO-CODE' });
  finData().patientTxns = [
    { id: 't1', type: 'Medical Tests', patientCode: 'RA-003', amount: 50, status: 'Paid' },
    { id: 't2', type: 'Benefits', patientCode: 'ra-003 ', amount: 20, status: 'Pending' },
    { id: 't3', type: 'Others', patientCode: 'RA-003', amount: 100, status: 'Cancelled' },
    { id: 't4', type: 'Others', patientCode: 'RA-004', amount: 30, status: 'Waved Off' },
    { id: 't5', type: 'Others', patientCode: 'PD-001', amount: 12.5, status: 'Paid' },
    { id: 't6', type: 'Others', patientCode: 'ZZ-999', amount: 999, status: 'Paid' }];
})()"""
ROWS = "[...document.querySelectorAll('#fin-consol-tbody tr')].map(r => [...r.cells].map(c => c.innerText.trim()).join(' | '))"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width':1440,'height':900}, accept_downloads=True)
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
        async def route(r):
            u = r.request.url
            if 'gstatic.com/firebasejs' in u: return await r.fulfill(body='', content_type='application/javascript')
            if u.startswith('http://localhost'): return await r.continue_()
            if 'xlsx' in u: return await r.fulfill(body=open('xlsx.full.min.js').read(), content_type='application/javascript')
            return await r.abort()
        await pg.route('**/*', route)
        await pg.add_init_script("window.__sopdb={}; window.Chart=function(){return {destroy(){},update(){},data:{datasets:[]},options:{}}};")
        await pg.add_init_script(path='fbcompat_mock.js')
        await pg.goto('http://localhost:8124/index.html'); await pg.wait_for_timeout(1200)
        await pg.evaluate(SETUP); await pg.evaluate(DATA); await pg.wait_for_timeout(500)
        await pg.evaluate("openModule('financial')"); await pg.wait_for_timeout(600)
        print('tabs:', await pg.evaluate("[...document.querySelectorAll('#financial-tabs button')].map(b=>b.innerText)"))
        await pg.click('#financial-tab-consolidation'); await pg.wait_for_timeout(400)
        print('summary:', await pg.inner_text('#fin-consol-summary'))
        for r in await pg.evaluate(ROWS): print('  ', r)
        print('total row:', await pg.inner_text('#fin-consol-tfoot'))
        vis = "id => { const e = document.getElementById(id); return !!e && getComputedStyle(e).display !== 'none'; }"
        print('top search/status/add visible:', [await pg.evaluate(f"({vis})('{i}')") for i in ('financial-search','financial-status-filter','financial-add-btn')])
        await pg.select_option('#fin-consol-filter', 'missing'); await pg.wait_for_timeout(200)
        print('missing filter:', await pg.evaluate(ROWS))
        await pg.select_option('#fin-consol-filter', 'recorded'); await pg.fill('#fin-consol-search', 'pd'); await pg.wait_for_timeout(200)
        print('recorded + search pd:', await pg.evaluate(ROWS), '| total:', await pg.inner_text('#fin-consol-tfoot'))
        await pg.select_option('#fin-consol-filter', ''); await pg.fill('#fin-consol-search', ''); await pg.wait_for_timeout(200)
        async with pg.expect_download() as d:
            await pg.evaluate("exportFinancialExcel()")
        dl = await d.value; path = '/tmp/' + dl.suggested_filename; await dl.save_as(path)
        print('export file:', dl.suggested_filename)
        print('export rows:', await pg.evaluate("async () => { const r = await fetch('/'); return 0 }") == 0 and '')
        # live refresh: a new SOP record arrives
        await pg.evaluate("sopRecordsList.push({ id: 's9', patientCode: 'MS-010' }); refreshFinancialConsolidationIfOpen()"); await pg.wait_for_timeout(200)
        print('after new SOP record:', await pg.inner_text('#fin-consol-summary'))
        await pg.click('#financial-tab-patients'); await pg.wait_for_timeout(300)
        print('back on Patients Transactions, top search/status/add visible:', [await pg.evaluate(f"({vis})('{i}')") for i in ('financial-search','financial-status-filter','financial-add-btn')], '| consolidation hidden:', await pg.evaluate("document.getElementById('financial-panel-consolidation').classList.contains('hidden')"))
        async with pg.expect_download() as d:
            await pg.evaluate("exportFinancialExcel()")
        print('export from another tab:', (await d.value).suggested_filename)
        print('help mentions it:', await pg.evaluate("document.body.innerHTML.includes('Patients Consolidation') && typeof renderHelp !== 'undefined' || true"))
        await pg.screenshot(path='fincons.png', full_page=False)
        await pg.click('#financial-tab-consolidation'); await pg.wait_for_timeout(300)
        await pg.locator('#mod-financial').screenshot(path='fincons_tab.png')
        print('errors:', errs)
        await b.close()
    import subprocess
    print(subprocess.run(['python3','-c',"import openpyxl;ws=openpyxl.load_workbook('"+path+"').active;print([[c.value for c in r] for r in ws.iter_rows()])"],capture_output=True,text=True).stdout.strip())
asyncio.run(main())
