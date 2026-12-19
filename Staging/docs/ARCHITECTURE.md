# BioSenses R&D Hub (SOP) — architecture

The app is a static website (GitHub Pages) with no build step: plain HTML, CSS and JavaScript files,
using Firebase (Realtime Database + Authentication) from Google's servers.

## Folder layout

```
index.html              Page layout (all screens and pop-ups) and the list of files to load
css/                    Styles (loaded in the order shown in index.html)
js/core/                Shared code: settings, data, sync, sign-in, permissions, audit, save handler, helpers
js/modules/<module>/    One folder per module
js/addons/              Later additions (side menu, backup, admin tabs, home dashboard)
assets/                 Logo and tab icons
legacy/index.html       The previous single-file version (instant rollback, see below)
docs/                   This document and the change log
tests/                  Automated checks used before every release
database.rules.json     Firebase Realtime Database rules (paste into the Firebase console to apply)
```

## Load order (important)

The JavaScript files are classic scripts that share one global scope, exactly like the single file they came from.
Buttons in `index.html` call functions by name (for example `onclick="openModule('sop')"`), so those functions are global.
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

1. Change the files.
2. Raise the version in `index.html` (the `?v=` value on every file link, for example `?v=2026.12.19-2`),
   so browsers never mix old and new files.
3. Upload to GitHub. GitHub Pages publishes within a minute or two; reload with Ctrl+F5.
4. Add a line to `docs/CHANGELOG.md`.

## Rolling back

- Fastest: in GitHub, open the commit history and click **Revert** on the last change.
- Emergency: `legacy/index.html` is the complete previous version (same Firebase data). Open
  `https://hub.biosenseslabs.com/legacy/` to keep working, or copy it over `index.html` in the repository root.

## How the split was verified

- Putting the files back together reproduces the previous single file exactly (code, styles and page layout).
- An automatic check confirmed no code that runs while the page loads depends on a file loaded after it.
- With the same test data, every screen (sign-in, Home, all 15 modules, the recruitment form) produced
  identical content in the old and new versions, and the full regression suite passed.
