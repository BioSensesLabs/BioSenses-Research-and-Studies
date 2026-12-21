# BioSenses R&D Hub (SOP) — architecture

The app is a static website (GitHub Pages) with no build step: plain HTML, CSS and JavaScript files,
using Firebase (Realtime Database + Authentication) from Google's servers.

## Folder layout

```
index.html              Page head and the ordered list of the app's parts (BS_PARTS); no layout or code
js/boot/loader.js       Assembles the page from the parts, in order (see "How the page is assembled")
css/                    Styles
js/core/                Shared code: settings, data, sync, sign-in, permissions, audit, save handler, helpers
js/core/layout/         Shared screens: sign-in, header, Home, module frame, shared pop-ups, footer
js/modules/<module>/    One folder per module: its screen (.html), its pop-ups (-modals.html) and its code (.js)
js/addons/              Later additions (side menu, backup, admin tabs, home dashboard): layout notes + code
assets/                 Logo and tab icons
legacy/index.html       The previous single-file version (instant rollback, see below)
docs/                   This document and the change log
tests/                  Automated checks used before every release
database.rules.json     Firebase Realtime Database rules (paste into the Firebase console to apply)
```

## How the page is assembled

`index.html` keeps the page head (styles, Google libraries, Firebase) and a list of the app's parts in order
(`window.BS_PARTS`). `js/boot/loader.js` then:

1. downloads all the screen files in parallel;
2. joins neighbouring screen files back into one text and inserts it, so the browser reads exactly the same layout
   as the old single file (a screen file can therefore open a container that a later file closes, for example
   `main-open.html` ... `module-shell-close.html`);
3. runs the code files in the listed order (neighbouring code files download in parallel, but always run in order);
4. holds the browser's "page ready" signals (DOMContentLoaded / load, and `document.readyState`) while it works and
   releases them, in their original order, once everything is in place, as the old page did.

If a file cannot be downloaded, the page shows "The app could not finish loading" with a Reload button.
Because the parts are downloaded, the app must be opened through a web server (GitHub Pages, or
`python3 -m http.server` locally), not by double-clicking `index.html`.

### Screens (in page order)

| File | Contains |
|------|----------|
| `js/core/layout/login.html` | Sign-in screen |
| `js/core/layout/header.html` | Top header |
| `js/core/layout/main-open.html` | Opens the main area; role banner |
| `js/core/layout/home.html` | Home (dashboard area and module cards) |
| `js/core/layout/module-shell-open.html` | Module frame: Back to Home, title, Help (opens the module area) |
| `js/modules/reports/executive-reports.html` | Executive Reports |
| `js/modules/risks/risks.html` | Risks & Callouts |
| `js/modules/help/help.html` | Help & Guide |
| `js/modules/sourcing/sourcing-reference.html` | Sourcing Reference |
| `js/modules/pipeline/pipeline.html` | Patients Pipeline |
| `js/modules/recruitment/recruitment.html` | Patient Recruitment |
| `js/modules/repository/repository.html` | Patient Repository |
| `js/modules/templates/survey-templates.html` | Survey Templates |
| `js/modules/templates/icf-templates.html` | ICF Templates |
| `js/modules/scheduling/scheduling.html` | Patient Scheduling |
| `js/modules/sop/sop-execution.html` | SOP Execution |
| `js/modules/patient-dashboard/patient-dashboard.html` | Patients Dashboard |
| `js/modules/inventory/inventory.html` | Inventory |
| `js/modules/financial/financial.html` | Financial |
| `js/modules/contracting/contracting.html` | Contracting & Agreements |
| `js/modules/admin/administration.html` | Administration |
| `js/modules/patient-benefits/patient-benefits.html` | Patients Benefits (benefit types, patient benefits) |
| `js/modules/field-services/field-services.html` | Field Services (providers, surveys, transactions) |
| `js/core/layout/module-shell-close.html` | Closes the module area and the main area |
| `js/core/layout/account-modals.html` | Switch to email sign-in, reset password pop-ups |
| `js/core/layout/record-modal.html` | Shared add/edit record pop-up |
| `js/core/layout/bulk-upload-inputs.html` | Hidden file pickers for bulk uploads |
| `js/modules/inventory/inventory-modals.html` | Supplier and inventory item pop-ups |
| `js/modules/financial/financial-modals.html` | Invoice and financial transaction pop-ups |
| `js/modules/repository/repository-modals.html` | Patient profile, Drive scan and document upload pop-ups |
| `js/modules/risks/risks-modals.html` | Risk and risk update pop-ups |
| `js/modules/contracting/contracting-modals.html` | Agreement pop-up |
| `js/modules/field-services/field-services-modals.html` | Provider, survey and transaction pop-ups |
| `js/modules/patient-benefits/patient-benefits-modals.html` | Benefit type and assign-benefit pop-ups |
| `js/core/layout/confirm-and-toast.html` | Confirmation pop-up and notification toast |
| `js/core/layout/footer.html` | Footer |

Then the code files below run in order. The add-ons each bring a small layout file (`js/addons/*.html`, the side
menu itself and notes) and a style sheet, inserted at the same point as in the old page.

## Load order (important)

The JavaScript files are classic scripts that share one global scope, exactly like the single file they came from.
Buttons in the screen files call functions by name (for example `onclick="openModule('sop')"`), so those functions are global.
**The files must load in this order**; a later file may use anything from an earlier one.

| # | File | Contains |
|---|------|----------|
| 1 | `js/core/config-and-state.js` | Firebase settings and start-up, CRF/ICF templates, starter data (INITIAL_SEED), the in-memory app state (appState), saving to and loading from the browser. |
| 2 | `js/core/firebase-sync.js` | Live sync with the Firebase database: listeners, pushing changes, merging updates from other users. |
| 3 | `js/core/sign-in.js` | Sign-in screen and Firebase Authentication. |
| 4 | `js/core/roles-permissions.js` | Roles, permissions, which modules and tabs each role sees (canDo, applyRolePermissions). |
| 5 | `js/modules/financial/financial.js` | Financial module (budgets, invoices, payments; includes the invoice Word template). |
| 6 | `js/modules/contracting/contracting.js` | Contracting & Agreements module. |
| 7 | `js/modules/inventory/inventory.js` | Inventory module. |
| 8 | `js/modules/sourcing/sourcing.js` | Patient Sourcing module. |
| 9 | `js/modules/reports/executive-reports.js` | Executive Reports: change history, daily snapshots, report builder. |
| 10 | `js/modules/risks/risks.js` | Risks & Callouts module. |
| 11 | `js/modules/reports/weekly-summary.js` | Weekly summary report. |
| 12 | `js/core/audit-trail.js` | Audit trail (logAudit and the Audit Trail screen). |
| 13 | `js/modules/sourcing/sourcing-reference.js` | Sourcing reference lists. |
| 14 | `js/modules/pipeline/pipeline.js` | Patients Pipeline module. |
| 15 | `js/modules/recruitment/recruitment.js` | Patient Recruitment module (sheets, table, form, automatic statuses). |
| 16 | `js/modules/recruitment/recruitment-schema.js` | Recruitment field definitions and helpers. |
| 17 | `js/core/bulk-upload.js` | Excel templates and bulk upload for all modules. |
| 18 | `js/modules/patient-dashboard/patient-dashboard.js` | Patients Dashboard (Admin). |
| 19 | `js/modules/repository/repository.js` | Patient Repository module. |
| 20 | `js/modules/repository/profile-folders.js` | Patient profile folders (Google Drive links). |
| 21 | `js/modules/repository/repository-tabs.js` | Patient Repository tabs, uploads and dashboard. |
| 22 | `js/modules/help/help.js` | Help & Guide. |
| 23 | `js/modules/templates/survey-icf-templates.js` | Survey Templates and ICF Templates modules. |
| 24 | `js/modules/scheduling/scheduling.js` | Patient Scheduling module. |
| 25 | `js/core/modal-save.js` | The shared Save handler for add/edit pop-ups (handleRecordModalSave). |
| 26 | `js/modules/sop/sop-execution.js` | SOP Execution module. |
| 27 | `js/modules/sop/sop-patient-selection.js` | Patient selection inside SOP Execution. |
| 27a | `js/modules/patient-benefits/patient-benefits.js` | Patients Benefits (its own data only). |
| 27b | `js/modules/field-services/field-services.js` | Field Services: providers, surveys, transactions (its own data only). |
| 28 | `js/modules/admin/administration.js` | Administration: users, configuration, lookup tables. |
| 29 | `js/core/utilities-and-startup.js` | Shared helpers (escapeHtml, showToast, charts...), navigation behaviour and app start-up. Must stay last of the core files. |
| 30 | `js/addons/side-menu.js` | Side menu built from the Home cards. |
| 31 | `js/addons/backup.js` | Administration → Backup & Restore (computer and Google Drive). |
| 32 | `js/addons/admin-tabs.js` | Tabs on the Administration page. |
| 33 | `js/addons/home-dashboard.js` | Home dashboard, automatic recruitment updates, recruitment form tabs and stage cards, Scheduling opens on the current month. |

## Styles

| File | Contains |
|------|----------|
| `css/tailwind.css` | Tailwind utility classes (pre-built). |
| `css/app.css` | Original app styles. |
| `css/theme.css` | BioSenses theme: colours, side menu, cards, logo. |
| `css/addons/backup.css` | Backup & Restore styles. |
| `css/addons/admin-tabs.css` | Administration tabs styles. |
| `css/addons/home-dashboard.css` | Home dashboard, stage cards and form tabs styles. |

## Releasing a change

1. Change the files (a module's screen and code are both in `js/modules/<module>/`).
2. Raise the version in `index.html`: replace the old version text everywhere in the file (the `?v=` values in the
   head and `BS_APP_VERSION`, for example `2026.12.19-2` → `2026.12.19-3`), so browsers never mix old and new files.
3. Run the automated checks in `tests/`.
4. Upload to GitHub. GitHub Pages publishes within a minute or two; reload with Ctrl+F5.
5. Add a line to `docs/CHANGELOG.md`.

## Rolling back

- Fastest: in GitHub, open the commit history and click **Revert** on the last change.
- Emergency: `legacy/index.html` is the complete single-file version from before the restructuring (same Firebase data). Open
  `https://hub.biosenseslabs.com/legacy/` to keep working, or copy it over `index.html` in the repository root.

## How the split was verified

- Putting the files back together reproduces the previous single file exactly (code, styles and page layout).
- An automatic check confirmed no code that runs while the page loads depends on a file loaded after it.
- With the same test data, every screen (sign-in, Home, all 15 modules, the recruitment form) produced
  identical content in the old and new versions, and the full regression suite passed.

## How the screen split was verified (2026.12.19-2)

- Joining the screen files and code links in order reproduces the previous page layout exactly.
- Right after start-up, the complete page is identical to the previous version; every screen (sign-in, Home,
  side menu, all 15 modules, the recruitment form) and the app data are identical to both the previous version and
  `legacy/index.html` (apart from the random id of audit entries, which differs on every run).
- Screenshots are pixel-identical; the full regression suite passes.
- `tests/t_loader.py` checks the loader against the browser's own behaviour, with slow files and slow images,
  and checks the Reload message when a file cannot be downloaded.
