# Change log

## 2027.01.01-1 — Settle invoices from an AXIOM payment
- Financial → AXIOM Payments: the payment window has an optional "Settles invoice(s)" list of open invoices. Saving marks each ticked
  invoice and its Pending transactions (patient and batch) as Paid. A linked payment settles the invoice in full; any difference in JOD is shown first.
  Cancelled and Waved Off transactions are left alone. A linked payment needs a JOD amount.
- Financial → Invoices: new Payment Status column. Generated (default) and Submitted are chosen on the row; Paid comes only from a linked payment.
  A Paid invoice cannot be edited or deleted until it is unlinked.
- Unticking an invoice or deleting its payment (both ask first) reopens the invoice and returns the transactions that payment settled to Pending.
- Data: axiomPayments[].invoiceIds, invoices[].payStatus, settledBy on settled transactions. Existing records are not changed. No database rules change.

## 2026.12.29-4 — Invoice table tidy-up
- Word invoice: the empty cell under "Qty" in the "Total Due" row no longer shows side borders (a stray box). Nothing else changed.

## 2026.12.29-3 — Stamp and signature on invoices
- Word invoices carry the BioSenses stamp and signature in the "Stamp / Signature" area: a cleaned, high-resolution picture
  (transparent background, so the letterhead watermark shows through) placed to the right of the two labels.
- New option in the invoice form, on by default: "Add the company stamp and signature". The picture is in js/modules/financial/financial-stamp.js.

## 2026.12.29-2 — Invoice annex with the detailed breakdown
- The Word invoice can end with an annex page, "Annex — Detailed Invoice Breakdown": every transaction with its date, patient code (or Batch),
  transaction type, full description and amount, grouped by type with subtotals, and the total (and USD at the invoice rate).
- New option in the invoice form, on by default: "Append the detailed breakdown (annex)". Page 1 of the invoice is unchanged.
- The invoice keeps a copy of the transactions as billed, so the annex stays the same if a transaction is edited later.
  Invoices saved before this version build their annex from the transactions they cover.

## 2026.12.29-1 — Financial transaction types from Administration
- Administration → Master Lookup Tables has two new lists: "12. Patients Transactions · Transaction Types" and
  "13. Batch Transactions · Transaction Types". Financial → Patients / Batch Transactions now offer the values from these lists.
- Starting values are exactly today's types. "Medical Tests" drives the test-price calculation, so it cannot be renamed or deleted.
- Records keep their type if it is removed from a list: the edit form still offers it, and dashboards and summaries still count it.
- No database rules change (the lists are saved with the other lookups).

## 2026.12.26-1 — Notification Center
- Company per user account (BioSenses or AXIOM), set by the Super Admin in Administration → User Accounts (new Company
  column, and a Company picker when adding an account). The Super Admin belongs to both and sees every notification.
  Accounts without a company get no notifications; the Notification Rules screen lists them.
- Bell in the top bar with a count, opening the Notification Center: "Action needed" (live counts that disappear when the
  work is done), "Updates" (what others did in Feasibility, marked read when you leave the tab) and "Settings".
  Each item opens the place where the work is, already filtered (e.g. Recruitment on Pending BioSenses Review,
  Scheduling on Pending update, the study's AXIOM Review tab).
- Sign-in summary of what needs your action: once a day, or again when something new arrives. "Remind me later" shows it
  again at the next sign-in; each person can switch it off under Settings.
- Side-menu counts next to Patient Recruitment, Patient Scheduling and Feasibility Studies.
- Administration → Notification Rules (Super Admin only): for each notification, the action owner (BioSenses, AXIOM or
  both companies), the right it also needs (e.g. Patient Recruitment · Edit, Feasibility · Acts for AXIOM) and on/off.
  Defaults: BioSenses — Pending BioSenses Review, Pending Entries, Pending Scheduling, Visits pending update,
  Feasibility Pending BS, AXIOM feedback received, AXIOM decision made; AXIOM — Pending AXIOM Review, Feasibility
  Pending AXIOM, comments to answer, AXIOM decision needed, BioSenses decision made, new document version.
  Cryovials pending shipment is available but off.
- Counts are worked out from data the Hub already has; no existing record or module changes. New database places:
  users/<key>/company, hubNotify/rules (Super Admin writes) and hubNotify/seen/<user> (each person's own);
  database.rules.json adds hubNotify (paste into Firebase).

## 2026.12.25-1 — New module: Feasibility Studies
- New standalone module (Documents Center) for feasibility studies reviewed by BioSenses and AXIOM:
  Name, FS Start Date, FS Completion Date, FS Status (Open, Pending BS, Pending AXIOM, In-Progress, Cancelled,
  Approved, Rejected — set by hand), owner and description; list with search, filters, counts and Excel export.
- Word document (.docx, up to 2 MB) shown in the page and editable (bold, italic, headings, lists, undo); edits are
  saved with a warning if someone else saved a newer copy. New versions can be uploaded; earlier versions and their
  comments stay readable. Downloads: edited with comments (highlighted, listed with AXIOM feedback), edited clean, or the
  original file. Uses mammoth 1.8.0 and html-docx-js 0.3.1 from jsDelivr, loaded only when a document is opened.
- BioSenses review: select text and comment (Major / Minor / Question); edit, resolve or delete comments.
  AXIOM review: response (Agreed / Partly agreed / Not agreed / Needs discussion) and feedback on each comment.
  Decision & Notes: separate Approve / Reject for BioSenses and AXIOM, overall notes from both sides. History tab.
- Rights: View / Add / Edit / Delete, plus two role chips: "Acts for BioSenses" and "Acts for AXIOM". Defaults: Admin
  and Editor act for BioSenses, Viewer reads only, External View has no access; nobody acts for AXIOM until the
  Super Admin shows that chip on a role.
- Data in its own database places (feasibility, feasibilityDocs), outside the main Hub sync; database.rules.json
  adds them (paste into Firebase). Both are included in Backup.

## 2026.12.23-5 — Weekly Progress Report: cryovials match the dashboard and SOP Execution
- "Cryovials pending shipment" (Week at a glance and Needs attention) now uses the Home dashboard's own calculation:
  cryovials of all released SOP records. Previously only records whose recruitment case had Record Status
  Pending Shipment were counted, which left out samples whose case was in another status.

## 2026.12.23-4 — Weekly Progress Report: one cryovial figure
- "Cryovials produced" (last 7 days) is replaced by "Cryovials pending shipment": all cryovials of the samples pending
  shipment, not only this week's, the same figure as in Needs attention. Stored in the daily snapshot for the
  week-on-week comparison. Highlights no longer mention a 7-day cryovial count.

## 2026.12.23-3 — Weekly Progress Report: cryovials pending shipment
- Needs attention shows the total cryovials pending shipment: released SOP records of the cases in Record Status
  Pending Shipment (linked by patient code or sample ID, as on the Home dashboard), split by disease when there are
  several, and flags pending-shipment cases that have no released SOP record with cryovials.

## 2026.12.23-2 — Pending reviews counted like the Recruitment work queues
- Weekly Progress Report and Home dashboard now count pending reviews exactly as the Recruitment cards do:
  BioSenses = Record Status Pending Review with BioSenses Pending/In-Progress; AXIOM = Record Status Pending Review,
  BioSenses Accepted, AXIOM Pending/In-Progress. Previously any case with an open review field was counted
  (including cases still in entry, completed or cancelled), and AXIOM before BioSenses had accepted.
- Daily snapshots also store the work-queue counts (for the report's "a week ago" column).

## 2026.12.23-1 — Weekly Progress Report
- Replaces the Weekly Summary Report. Period: the last 7 days including today, compared with the 7 days before;
  tagged with the ISO week number. Sections: executive summary with Highlights and Needs attention, week at a glance
  (8 figures vs last week), study progress by disease (the Home dashboard cards, with points gained this week and a
  table), recruitment pipeline now vs a week ago, visits (pending update list, next 7 days), inventory & financials,
  risks & callouts. Same layout on screen and in the PDF.
- "Behind" rule: a disease 15+ points below the overall average, or with no samples processed this week.
- Daily snapshots now also store per-disease progress (for "progress last week").
- Weekly reports saved before this version open in their original layout.
- Files: `js/modules/reports/weekly-summary.js`, `executive-reports.js`, `executive-reports.html`, `js/addons/home-dashboard.js`.

## 2026.12.21-6 — Field Services Survey: Completed visits
- The Survey's patient list now shows Home and Hospital visits in Patient Scheduling with a Completed appointment
  (previously Scheduled or Confirmed). Saved surveys keep their visit.

## 2026.12.21-5 — Patients Benefits: one entry per patient
- A patient code can have only one benefit entry: patients who already have one are not offered when assigning,
  and saving a second entry for the same patient is blocked (edit the existing entry instead).

## 2026.12.21-4 — Patients Benefits: Completed appointments and MSL Tests Status
- The patient list now comes from Patient Scheduling: patient codes with a Completed appointment (any month);
  name and disease from the appointment (Patients Pipeline when blank). Saved benefits keep their patient.
- New "MSL Tests Status" checkbox in the add/edit form, shown in the new read-only View, as a sortable
  "MSL Tests" column with a filter, and in the Excel export.

## 2026.12.21-3 — New module: Patients Benefits
- Under Patients. Tabs: Benefits Categories (benefit type, amount in JOD, description; usage counts) and Patients
  Benefits (patients with a processed sample in SOP Execution, benefit type, amount from the type and editable,
  status Pending/Completed, date, notes). Search, filters, sortable columns, statistics and Excel export on both tabs.
- Assigned benefits keep their amount when a type's amount changes; a type in use cannot be deleted.
- Open to every role (full access by default, adjustable in Roles & Permissions); write access here does not give
  write access anywhere else. Kept to its own module like Field Services; saved, synced and backed up; audit trail.
- New files: `js/modules/patient-benefits/patient-benefits.html`, `patient-benefits-modals.html`, `patient-benefits.js`.

## 2026.12.21-2 — New module: Field Services
- Tabs: Field Services Providers (name, POC, mobile, star rating, status, staff list, comments), Field Services Survey
  (Scheduled/Confirmed home and hospital visits from Patient Scheduling, Active providers and their staff, 7 ratings,
  notes, sample receiving time) and Financial Transactions (one per surveyed visit: charged amount, payments,
  per-provider totals). Search, filters, statistics and Excel export on every tab.
- Kept to its own module: not shown on the Home dashboard, in Executive Reports, the Patients Dashboard or any other
  module. Its data is saved, synced and included in Backup & Restore; changes are in the Administration audit trail.
- Access: Super Admin, Admin and Editor (full); Viewer and External View none. Adjustable per role and per tab.
- New files: `js/modules/field-services/field-services.html`, `field-services-modals.html`, `field-services.js`.
  Hook-ups: `index.html`, `js/core/roles-permissions.js`, `config-and-state.js`, `firebase-sync.js`,
  `utilities-and-startup.js`, `js/core/layout/home.html`, `js/addons/side-menu.js`,
  `js/modules/reports/executive-reports.js`, `js/modules/patient-dashboard/patient-dashboard.js`.

## 2026.12.21-1 — Patient Scheduling: colour-coded statuses and "Pending update"
- Appointment statuses shown as coloured badges (Scheduled blue, Confirmed purple, Completed green, Cancelled grey)
  with a legend above the table.
- A Scheduled or Confirmed visit whose date and time have passed shows as "Pending update" (amber row; with no time,
  after the day ends). Display only: the saved status is unchanged. Status filter option, "Pending Update" card,
  refresh every minute while the screen is open.
- Home dashboard: "Pending update" tile under Scheduling & processing; "Visits scheduled" now counts upcoming visits only.
- Files: `js/modules/scheduling/scheduling.html`, `scheduling.js`, `js/addons/home-dashboard.js`, `js/modules/help/help.js`.

## 2026.12.19-4 — Patients Consolidation reads the same SOP records as the Historical Log
- The starter example record kept in the older local list (no patient code, not shown in SOP Execution) is no longer counted.

## 2026.12.19-3 — Financial: Patients Consolidation tab
- New read-only tab in Financial: every patient code processed in SOP Execution with Total Paid, Total Pending and
  Total Transactions Amount from Patients Transactions, or "Missing input" when nothing is recorded.
  Cancelled and Waved Off transactions are not counted. Search, Recorded / Missing input filter, totals row, Excel export.
- Files: `js/modules/financial/financial.html`, `financial.js`; one refresh line in `js/modules/sop/sop-execution.js`;
  help text in `js/modules/help/help.js`.

## 2026.12.19-2 — screens split into module files (no functional change)
- The page layout moved out of `index.html` (3,869 → 112 lines) into 36 screen files: each module's screen and
  pop-ups now sit in its own folder next to its code; shared screens are in `js/core/layout/`.
- New `js/boot/loader.js` assembles the page in the original order and releases the "page ready" signals as before;
  shows a Reload message if a file cannot be downloaded.
- Verified identical to the previous version (page after start-up, all screens, data, screenshots, regression suite).

## 2026.12.19-1 — structured code (no functional change)
- The single 19,767-line `index.html` is split into 33 JavaScript files, 6 style files and 4 image files.
- Code is unchanged: the files put back together reproduce the previous version exactly.
- Logo and tab icons are now image files in `assets/` instead of being embedded in the code.
- Previous version kept as `legacy/index.html` for rollback.

## Earlier (single-file versions)
- Home dashboard (summary cards, one card per disease, patients pipeline), automatic Appointment / Record Status /
  Processing Completed in Patient Recruitment, recruitment form stage cards and tabs, read-only sample requirements,
  Scheduling opens on the current month.
- Administration tabs, Backup & Restore (computer and Google Drive), side menu, BioSenses theme and logo.
