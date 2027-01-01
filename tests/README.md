# Automated checks

Run before every release (needs Python 3, `pip install playwright pillow`, `playwright install chromium`).
From the repository root: `python3 -m http.server 8124`, then in `tests/`: `python3 <test>.py`.
Firebase is replaced by a stand-in (`fbcompat_mock.js`), so the checks never touch real data.

- `t_compare.py` — opens every screen in `legacy/index.html` and `index.html` with the same data and compares them.
  Other versions can be compared with `OLD=<url> NEW=<url> python3 t_compare.py` (also compares the whole page after start-up).
- `t_loader.py` — checks `js/boot/loader.js` against the browser's own behaviour (files in `loader-check/`).
- `t_pixels.py` — screenshot comparison of the same two versions.
- `t_sopdash.py`, `t_schedmonth.py` — Home dashboard, automatic recruitment updates, form tabs, current month.
- `t_sop2.py`, `t_cards.py`, `t_admtabs.py`, `t_sopbk.py`, `t_fav.py` — side menu, cards, Administration tabs, backup/restore, tab icon.
- `t_payinvoice.py` — AXIOM payments that settle invoices, and the invoice payment status.
