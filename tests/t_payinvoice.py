"""Financial: AXIOM payments that settle invoices, and the invoice payment status."""
import asyncio, re
from playwright.async_api import async_playwright
SETUP = re.search(r'SETUP = r"""(.*?)"""', open('t_sopdash.py').read(), re.S).group(1)
DATA = """(() => { const d = finData();
  const T = (id, inv, status, amount, extra) => Object.assign({ id, type: 'Others', description: id, amount, date: '2026-12-10', status }, inv ? { invoiceId: inv, invoiceNo: 'N' + inv } : {}, extra);
  d.patientTxns = [T('p1','A','Pending',100,{patientCode:'RA-001'}), T('p2','A','Cancelled',5,{patientCode:'RA-001'}), T('p3','A','Paid',7,{patientCode:'RA-002'}), T('p4',null,'Pending',50,{patientCode:'RA-002'}), T('p5','B','Pending',30,{patientCode:'RA-002'})];
  d.batchTxns = [T('b1','A','Pending',200), T('b2',null,'Pending',60), T('b3','B','Waved Off',9)];
  const I = (id, total, rate, st) => Object.assign({ id, invoiceNo: 'N' + id, date: '2026-12-15', attn: 'x', summary: 's', body: 'b', from: '2026-12-01', to: '2026-12-31', channels: ['patients','batch'], usdRate: rate, txRefs: [], lines: [], totalJOD: total, count: 1 }, st ? { payStatus: st } : {});
  d.invoices = [I('A', 307, 1.41, 'Submitted'), I('B', 39, null)];   // B has no payStatus, like invoices saved before this version
  d.axiomPayments = [{ id: 'old', paymentId: 'PAY-0001', description: 'old', date: '2026-12-01', amountUSD: 10, amountJOD: null, notes: null }];
})()"""
ST = "Object.fromEntries(finData().patientTxns.concat(finData().batchTxns).map(t => [t.id, t.status + (t.settledBy ? '*' : '')]))"
INV = "finData().invoices.map(i => i.id + ':' + invoicePayStatus(i)).join(' ')"
BAL = "finData().axiomPayments.reduce((a,x)=>a+(Number(x.amountJOD)||0),0) - finData().patientTxns.concat(finData().batchTxns).filter(t=>t.status==='Paid').reduce((a,t)=>a+t.amount,0)"
START = {'p1':'Pending','p2':'Cancelled','p3':'Paid','p4':'Pending','p5':'Pending','b1':'Pending','b2':'Pending','b3':'Waved Off'}
fails = []
def check(name, got, want):
    ok = got == want
    print(('ok   ' if ok else 'FAIL ') + name + ('' if ok else f': got {got!r}, want {want!r}'))
    if not ok: fails.append(name)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width': 1440, 'height': 950})
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
        async def route(r):
            u = r.request.url
            if 'gstatic.com/firebasejs' in u: return await r.fulfill(body='', content_type='application/javascript')
            if u.startswith('http://localhost'): return await r.continue_()
            if 'xlsx' in u: return await r.fulfill(body=open('xlsx.full.min.js').read(), content_type='application/javascript')
            return await r.abort()
        await pg.route('**/*', route)
        await pg.add_init_script("window.__sopdb={}; window.Chart=function(){return {destroy(){},update(){},data:{datasets:[]},options:{}}};")
        await pg.add_init_script(path='fbcompat_mock.js')
        await pg.goto('http://localhost:8124/index.html'); await pg.wait_for_timeout(1500)
        await pg.evaluate(SETUP); await pg.evaluate(DATA); await pg.wait_for_timeout(300)
        ev = pg.evaluate
        val = lambda n: pg.input_value(f'#record-modal-fields [name="{n}"]')
        tick = lambda i, on=True: pg.set_checked(f'#pay-invoices input[value="{i}"]', on)
        save = lambda: pg.click('#record-modal-form button[type=submit]')
        hidden = lambda i: ev(f"document.getElementById('{i}').classList.contains('hidden')")
        await ev("openModule('financial')"); await ev("switchFinancialTab('invoices')")
        check('old invoice defaults to Generated', await ev(INV), 'A:Submitted B:Generated')
        check('invoice table fits', await ev("(()=>{const t=document.querySelector('.inv-table');return t.scrollWidth<=t.parentElement.clientWidth})()"), True)
        await pg.select_option('#financial-invoices-tbody tr:has-text("NB") select', 'Submitted')
        check('status dropdown saves', await ev(INV), 'A:Submitted B:Submitted')
        check('status alone leaves transactions', await ev(ST), START)
        await ev("setInvoicePayStatus('B','Paid')"); check('Paid cannot be set by hand', await ev(INV), 'A:Submitted B:Submitted')
        # payment without an invoice
        await ev("switchFinancialTab('payments')"); await ev("openAxiomPaymentModal()")
        await pg.fill('[name=payDescription]', 'plain'); await pg.fill('[name=payUSD]', '5'); await save()
        check('plain USD-only payment still saves', await ev("[finData().axiomPayments.length, finData().axiomPayments[1].invoiceIds]"), [2, None])
        check('plain payment settles nothing', await ev(ST), START)
        # linked payment
        await ev("openAxiomPaymentModal()"); await pg.fill('[name=payDescription]', 'settle'); await tick('A')
        check('amounts filled from invoice', [await val('payJOD'), await val('payUSD')], ['307.00', '432.87'])
        await tick('B'); check('two invoices; no USD rate on B', [await val('payJOD'), await val('payUSD')], ['346.00', ''])
        await tick('B', False); await pg.fill('[name=payJOD]', '300'); await tick('B')
        check('typed amount kept', await val('payJOD'), '300'); await tick('B', False)
        note = await pg.inner_text('#pay-invoice-note'); print('     note:', note)
        check('note shows difference', 'JOD 7.00 less' in note and '2 pending transactions' in note and '1 Cancelled' in note, True)
        await pg.screenshot(path='/tmp/pay_modal.png')
        await pg.fill('[name=payJOD]', ''); await pg.fill('[name=payUSD]', '400'); await save()
        check('JOD amount needed', [await hidden('record-modal'), await ev(ST)], [False, START])
        await pg.fill('[name=payJOD]', '300'); await save()
        paid = dict(START, p1='Paid*', b1='Paid*')
        check('only invoice A pending transactions settled', await ev(ST), paid)
        check('invoice A Paid', await ev(INV), 'A:Paid B:Submitted')
        check('balance', await ev(BAL), 300 - 307)
        await pg.screenshot(path='/tmp/pay_table.png')
        await ev("switchFinancialTab('invoices')"); await pg.wait_for_timeout(4000); await pg.screenshot(path='/tmp/pay_invoices.png')
        await ev("openInvoiceModal('A')"); check('Paid invoice: edit blocked', await hidden('invoice-modal'), True)
        await ev("deleteInvoice('A')"); check('Paid invoice: delete blocked', await hidden('confirm-modal'), True)
        # a paid invoice is not offered to another payment
        await ev("openAxiomPaymentModal()"); check('only open invoices offered', await ev("[...document.querySelectorAll('#pay-invoices input')].map(x=>x.value)"), ['B'])
        # settled by someone else while the window is open
        await pg.fill('[name=payDescription]', 'late'); await tick('B'); await ev("finData().axiomPayments[0].invoiceIds=['B']"); n = await ev("finData().axiomPayments.length"); await save()
        check('stale window does not double-settle', [await ev("finData().axiomPayments.length"), (await ev(ST))['p5']], [n, 'Pending'])
        await ev("finData().axiomPayments[0].invoiceIds=null; closeRecordModal()")
        # re-saving keeps later manual changes
        pid = await ev("finData().axiomPayments[2].id")
        await ev("finData().batchTxns[0].status='Cancelled'"); await ev(f"openAxiomPaymentModal('{pid}')"); await save()
        check('re-save does not touch transactions', (await ev(ST))['b1'], 'Cancelled*'); await ev("finData().batchTxns[0].status='Paid'")
        # untick: cancel, then confirm
        await ev(f"openAxiomPaymentModal('{pid}')"); await tick('A', False); await save()
        print('     confirm:', await pg.inner_text('#confirm-message'))
        await pg.click('#confirm-cancel'); check('cancel changes nothing', await ev(ST), paid)
        await save(); await pg.click('#confirm-ok')
        check('untick restores', [await ev(ST), await ev(INV)], [START, 'A:Submitted B:Submitted'])
        # link both to the same payment, then delete it
        await ev(f"openAxiomPaymentModal('{pid}')"); await tick('A'); await tick('B'); await save()
        check('one payment, two invoices', [await ev(INV), (await ev(ST))['p5'], (await ev(ST))['b3']], ['A:Paid B:Paid', 'Paid*', 'Waved Off'])
        await ev(f"deleteAxiomPayment('{pid}')"); print('     confirm:', await pg.inner_text('#confirm-message')); await pg.click('#confirm-ok')
        check('delete payment restores', [await ev(ST), await ev(INV)], [START, 'A:Submitted B:Submitted'])
        # invoice edit works again, keeps its status
        await ev("openInvoiceModal('A')"); check('open invoice editable', await hidden('invoice-modal'), False); await ev("closeInvoiceModal()")
        # Editor without the Edit right
        await ev("window.__cd = canDo; canDo = (m, a) => a !== 'edit' && window.__cd(m, a); openAxiomPaymentModal()")
        check('no Edit right: nothing to tick', await ev("document.querySelectorAll('#pay-invoices input').length"), 0)
        await ev("closeRecordModal(); switchFinancialTab('invoices')"); check('no Edit right: status read-only', await ev("document.querySelectorAll('#financial-invoices-tbody select').length"), 0)
        print('audit:', len(await ev("window.__audits.filter(a => a.startsWith('Financial'))")), '| page errors:', errs)
        await b.close()
    print('RESULT:', 'FAILED ' + str(fails) if fails or errs else 'all passed')
asyncio.run(main())
