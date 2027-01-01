        // ==================== HELP & GUIDE ====================
        // Content lives here as data so the page can be searched, filtered and printed.
        // Each module's "? Help" button opens its section (HELP_MODULE_SECTION).

        const HELP_MODULE_SECTION = {
            sourcing: "help-sourcing", pipeline: "help-pipeline", recruitment: "help-recruitment",
            repository: "help-repository", surveys: "help-templates", icf: "help-templates",
            scheduling: "help-scheduling", sop: "help-sop", patientDashboard: "help-patient-dashboard",
            inventory: "help-inventory", financial: "help-financial", contracting: "help-contracting",
            admin: "help-admin", help: "help-start", reports: "help-reports", risks: "help-risks"
        };

        // Numbered step chips joined by arrows: helpSteps(["Disease", "Patient", "Create"]).
        function helpSteps(steps, color) {
            const c = color || "blue";
            return `<div class="help-steps flex flex-wrap items-center gap-1.5 my-3">${steps.map((s, i) =>
                `${i ? '<i class="fa-solid fa-arrow-right text-slate-300 text-xs"></i>' : ""}<span class="inline-flex items-center gap-1.5 bg-${c}-50 border border-${c}-200 text-${c}-900 rounded-lg px-2.5 py-1 text-xs font-semibold"><span class="w-5 h-5 rounded-full bg-${c}-600 text-white text-[10px] font-bold flex items-center justify-center">${i + 1}</span>${s}</span>`
            ).join("")}</div>`;
        }

        function helpTip(html, tone) {
            const t = tone === "warn" ? ["amber", "fa-triangle-exclamation"] : tone === "ok" ? ["emerald", "fa-circle-check"] : ["blue", "fa-lightbulb"];
            return `<div class="flex gap-2 bg-${t[0]}-50 border border-${t[0]}-200 text-${t[0]}-900 rounded-lg px-3 py-2 text-xs my-3"><i class="fa-solid ${t[1]} mt-0.5"></i><div>${html}</div></div>`;
        }

        function helpOpenBtn(modKey, label) {
            return `<button type="button" onclick="openModule('${modKey}')" class="no-print inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 hover:underline"><i class="fa-solid fa-arrow-up-right-from-square"></i>${label || "Open module"}</button>`;
        }

        // The A-to-Z flow as a clickable diagram (two rows, read left to right then right to left).
        function helpFlowSvg() {
            const steps = [
                { t: "Setup", s: "Administration", id: "help-setup", c: "#e11d48" },
                { t: "Templates", s: "Survey & ICF", id: "help-templates", c: "#d97706" },
                { t: "Disease Profiles", s: "Patient Repository", id: "help-repository", c: "#059669" },
                { t: "Sourcing", s: "Sourcing Reference", id: "help-sourcing", c: "#2563eb" },
                { t: "Register Patient", s: "Patients Pipeline", id: "help-pipeline", c: "#2563eb" },
                { t: "Patient Profile", s: "Patient Repository", id: "help-repository", c: "#059669" },
                { t: "Recruit", s: "Patient Recruitment", id: "help-recruitment", c: "#4f46e5" },
                { t: "Schedule", s: "Patient Scheduling", id: "help-scheduling", c: "#7c3aed" },
                { t: "Process Sample", s: "SOP Execution", id: "help-sop", c: "#0891b2" },
                { t: "Documents", s: "Upload / Scan Drive", id: "help-repository", c: "#059669" },
                { t: "Costs & Stock", s: "Financial · Inventory", id: "help-financial", c: "#475569" },
                { t: "Monitor", s: "Dashboards · Audit", id: "help-patient-dashboard", c: "#475569" }
            ];
            const W = 150, H = 64, GX = 30, X0 = 20, Y1 = 30, Y2 = 170;
            let out = "";
            steps.forEach((st, i) => {
                const row = i < 6 ? 0 : 1;
                const col = row === 0 ? i : 11 - i;
                const x = X0 + col * (W + GX), y = row === 0 ? Y1 : Y2;
                out += `<g class="help-flow-node" style="cursor:pointer" onclick="helpGo('${st.id}')">
                    <rect x="${x}" y="${y}" width="${W}" height="${H}" rx="12" fill="#fff" stroke="${st.c}" stroke-width="2"/>
                    <circle cx="${x + 18}" cy="${y + 18}" r="11" fill="${st.c}"/>
                    <text x="${x + 18}" y="${y + 22}" text-anchor="middle" font-size="11" font-weight="700" fill="#fff">${i + 1}</text>
                    <text x="${x + 36}" y="${y + 23}" font-size="12.5" font-weight="700" fill="#0f172a">${st.t}</text>
                    <text x="${x + 12}" y="${y + 47}" font-size="10.5" fill="#64748b">${st.s}</text>
                </g>`;
                if (i < steps.length - 1) {
                    if (i === 5) {
                        const ax = x + W / 2;
                        out += `<path d="M${ax} ${y + H} L${ax} ${Y2 - 6}" stroke="#94a3b8" stroke-width="2" marker-end="url(#help-arrow)"/>`;
                    } else if (row === 0) {
                        out += `<path d="M${x + W} ${y + H / 2} L${x + W + GX - 6} ${y + H / 2}" stroke="#94a3b8" stroke-width="2" marker-end="url(#help-arrow)"/>`;
                    } else {
                        out += `<path d="M${x} ${y + H / 2} L${x - GX + 6} ${y + H / 2}" stroke="#94a3b8" stroke-width="2" marker-end="url(#help-arrow)"/>`;
                    }
                }
            });
            return `<svg viewBox="0 0 ${X0 * 2 + 6 * W + 5 * GX} 260" class="w-full h-auto" role="img" aria-label="End-to-end flow">
                <defs><marker id="help-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="#94a3b8"/></marker></defs>
                ${out}</svg>`;
        }

        function helpDriveTree() {
            const line = (indent, icon, text, cls) => `<div style="padding-left:${indent * 18}px" class="${cls || ""}"><i class="${icon} mr-1.5"></i>${text}</div>`;
            return `<div class="font-mono text-[11px] bg-slate-50 border border-slate-200 rounded-lg p-3 my-3 leading-6">
                ${line(0, "fa-brands fa-google-drive text-emerald-600", "Rheumatoid Arthritis <span class='text-slate-400'>← disease folder (Diseases Repository link)</span>")}
                ${line(1, "fa-solid fa-folder text-amber-500", "RA-001 <span class='text-slate-400'>← Patient Profile (one per Patient Code)</span>", "font-bold")}
                ${line(2, "fa-regular fa-folder text-slate-400", "BioSenses Lab Report")}
                ${line(2, "fa-regular fa-folder text-slate-400", "Doctor Diagnosis Report")}
                ${line(2, "fa-regular fa-folder text-slate-400", "ICF")}
                ${line(2, "fa-regular fa-folder text-slate-400", "Imaging Report")}
                ${line(2, "fa-regular fa-folder text-slate-400", "Lab History Report")}
                ${line(2, "fa-regular fa-folder text-slate-400", "Survey")}
                ${line(3, "fa-regular fa-file-word text-blue-600", "RA-001 - Axiom RA CRF v1.0.docx <span class='text-slate-400'>← copied from the disease's survey template</span>")}
            </div>`;
        }

        function helpCaseLifecycle() {
            const flags = ["Survey Completed", "ICF Completed", "Sample Collected", "Processing Completed", "Shipment Completed"];
            return `<div class="my-3 space-y-2">
                <div class="text-[11px] font-bold text-slate-600 uppercase tracking-wide">Reviews</div>
                ${helpSteps(["Record Status: Pending Review / In-Progress", "BioSenses Review", "AXIOM Review", "Record Status: Pending Scheduling"], "indigo")}
                <div class="text-[11px] font-bold text-slate-600 uppercase tracking-wide">Then the progress flags, ticked as each step is done</div>
                ${helpSteps(flags, "emerald")}
                <div class="text-[11px] text-slate-500">Record Status can also be Pending Scheduling (set automatically once both reviews are Accepted), Scheduled (needs the Appointment), Pending Sample Collection, Completed, Pending Shipment, Cancelled or Failed. Review values: Pending, In-Progress, Accepted, Rejected.</div>
            </div>`;
        }

        // Built from the live role definitions, so it always matches Roles & Permissions.
        function helpRolesTable() {
            const y = '<i class="fa-solid fa-check text-emerald-600" title="View, add, edit and delete"></i>', n = '<i class="fa-solid fa-minus text-slate-300" title="No access"></i>', v = '<span class="text-[11px] text-slate-500">view</span>';
            const roles = [SUPER_ADMIN_ROLE].concat(getRoleDefs().map(r => r.name));
            const cell = (role, m) => {
                if (!roleCan(role, m.key, "view")) return n;
                const acts = m.actions.filter(a => a !== "view");
                const has = acts.filter(a => roleCan(role, m.key, a));
                if (!acts.length || !has.length) return v;
                if (has.length === acts.length) return y;
                return '<span class="text-[11px] text-slate-600">view + ' + has.map(a => PERM_ACTION_LABEL[a].toLowerCase()).join(", ") + "</span>";
            };
            return `<div class="overflow-x-auto my-3"><table class="min-w-full text-xs border border-slate-200 rounded-lg overflow-hidden">
                <thead class="bg-slate-100 text-slate-700"><tr><th class="px-3 py-2 text-left">Module</th>${roles.map(r => `<th class="px-3 py-2">${escapeHtml(r)}</th>`).join("")}</tr></thead>
                <tbody class="divide-y divide-slate-100">${permModules().map(m => `<tr><td class="px-3 py-2 text-slate-700">${escapeHtml(m.name)}</td>${roles.map(r => `<td class="px-3 py-2 text-center">${cell(r, m)}</td>`).join("")}</tr>`).join("")}</tbody>
            </table><p class="text-[11px] text-slate-500 mt-1">${y} view, add, edit and delete &nbsp;\u00b7&nbsp; view = read only &nbsp;\u00b7&nbsp; ${n} not available. Roles may also hide some sub-tabs. The Super Admin sets all of this under Administration \u2192 Roles &amp; Permissions.</p></div>`;
        }

        function helpList(items, ordered) {
            const tag = ordered ? "ol" : "ul";
            return `<${tag} class="${ordered ? "list-decimal" : "list-disc"} pl-5 space-y-1.5 text-sm text-slate-700 my-2">${items.map(i => `<li>${i}</li>`).join("")}</${tag}>`;
        }

        function helpH(text) {
            return `<h4 class="text-sm font-bold text-slate-900 mt-5 mb-1">${text}</h4>`;
        }

        function helpP(text) {
            return `<p class="text-sm text-slate-700 leading-relaxed my-2">${text}</p>`;
        }

        const HELP_SECTIONS = [
            {
                id: "help-start", group: "Basics", icon: "fa-door-open", title: "Getting Started",
                body: () => helpP("The BioSenses AXIOM Hub keeps every step of a patient's journey in one place, from first referral to the processed sample, with documents in Google Drive. Everything you save is stored in the cloud (Firebase), so all users and devices see the same data.") +
                    helpH("Signing in") +
                    helpList([
                        "Sign in with your <strong>email address</strong> and password. Sign-in needs an internet connection.",
                        "<strong>First time on the new sign-in?</strong> Enter your old username and password once. The app asks for your email and (if your password is shorter than 6 characters) a new password, then secures your account. After that, always use your email.",
                        "<strong>Forgot your password?</strong> Type your email on the sign-in screen and click <em>Forgot password?</em> \u2014 a reset link arrives by email (check spam too).",
                        "Your name and role show at the top right. <strong>Logout</strong> is next to them."
                    ]) +
                    helpH("Moving around") +
                    helpList([
                        "The <strong>Home</strong> page shows one card per module. Click a card to open it.",
                        "<strong>Back to Home</strong> (or <strong>Home</strong> at the top) returns to the cards.",
                        "Every module has a <strong>? Help</strong> button at the top that opens its section of this guide. <strong>Help</strong> in the top bar opens the whole guide."
                    ]) +
                    helpH("Is my work saved?") +
                    helpP("Watch the cloud badge at the top: <strong>Saving...</strong> while it uploads, <strong>Saved to cloud</strong> when done. <strong>Local only</strong> or <strong>Cloud save failed</strong> means the change is not in the cloud yet — check your internet and keep the page open until it says Saved to cloud.") +
                    helpTip("When a new version of the app is published, <strong>refresh every open tab on every computer</strong>. An old version left open can bring back records that were deleted.", "warn") +
                    helpH("Roles: who can do what") + helpRolesTable()
            },
            {
                id: "help-flow", group: "Basics", icon: "fa-route", title: "The A-to-Z Flow",
                body: () => helpP("Follow these steps in order for each disease and patient. Click any box to jump to its instructions.") +
                    `<div class="bg-white border border-slate-200 rounded-xl p-3 my-3">${helpFlowSvg()}</div>` +
                    helpList([
                        "<strong>Setup</strong> (once, Admin): diseases and lookup lists, user accounts, Google Drive connection.",
                        "<strong>Templates</strong> (once per disease): one survey (CRF) template per disease; ICF templates.",
                        "<strong>Disease Profiles</strong> (once per disease): link each disease to its Google Drive folder.",
                        "<strong>Sourcing</strong>: record the doctors, groups and medical centers that refer patients.",
                        "<strong>Register Patient</strong>: add the patient to the Patients Pipeline. The Patient Code is generated (e.g. <span class='font-mono'>RA-004</span>).",
                        "<strong>Patient Profile</strong>: create the patient's Drive folder, sub-folders and survey copy (one or many patients at once).",
                        "<strong>Recruit</strong>: open a recruitment case; run BioSenses and AXIOM reviews; tick the progress flags.",
                        "<strong>Schedule</strong>: book the visit in the month's tab.",
                        "<strong>Process Sample</strong>: complete the SOP Execution form for the sample.",
                        "<strong>Documents</strong>: upload reports, ICF and survey to the patient's folders, or run Scan Drive.",
                        "<strong>Costs & Stock</strong>: record patient and batch transactions; keep inventory up to date.",
                        "<strong>Monitor</strong>: dashboards, the Patients Dashboard and the audit trail."
                    ], true)
            },
            {
                id: "help-setup", group: "Basics", icon: "fa-list-check", title: "One-Time Setup Checklist",
                body: () => helpP("An Admin does this once before the team starts. Tick through it in order.") +
                    helpList([
                        "<strong>Replace the default accounts.</strong> Administration → add your own Admin account, sign in with it, then delete the starter accounts (admin, editor, viewer…).",
                        "<strong>Create user accounts</strong> for each team member with the right role (see Roles).",
                        "<strong>Check the lookup lists</strong> in Administration: Diseases, Sourcing Types, Specialties, Visit Statuses, Sample Types, Core Tests, Sample Requirements, Inclusion/Exclusion Criteria, Appointment Statuses, Visit Models.",
                        "<strong>Connect Google Drive:</strong> paste the Google OAuth Client ID in Administration → System Configuration and save (see FAQ “Google Drive setup”).",
                        "<strong>Upload a survey template for every disease</strong> in Survey Templates, and the ICF templates in ICF Templates.",
                        "<strong>Add a Disease Profile for every disease</strong> in Patient Repository → Diseases Repository, with the link to that disease's Drive folder."
                    ], true) +
                    helpTip("Each team member who creates patient profiles or uploads documents needs <strong>edit access</strong> to the disease folders in Google Drive, and must be listed as a test user in Google Cloud if your Google app is in Testing mode.")
            },
            {
                id: "help-sourcing", group: "Modules", icon: "fa-address-book", title: "Sourcing Reference", module: "sourcing",
                body: () => helpP("A directory of the doctors, groups &amp; communities and medical centers that refer patients, with the diseases they cover and visit tracking.") + helpOpenBtn("sourcing") +
                    helpH("Tabs") + helpP("<strong>All</strong> lists every reference with a Type column; <strong>Doctors</strong>, <strong>Groups &amp; Communities</strong> and <strong>Medical Centers</strong> show one type each.") +
                    helpH("Add a reference") +
                    helpList([
                        "Click <strong>Add Reference</strong>. On the All tab, choose the <strong>Reference Type</strong> at the top of the form first.",
                        "Fill in Name, Disease(s), Address/Location, Contact Number and E-mail (Doctors also have Speciality).",
                        "Track visits with Visit Status, Visit Date and Visit Time; add Comments.",
                        "Click <strong>Save</strong>."
                    ], true) +
                    helpH("Many at once") + helpList(["Open the Doctors, Groups &amp; Communities or Medical Centers tab.", "Click <strong>Template</strong>, fill the Excel file, then <strong>Bulk Upload</strong> it.", "<strong>Export XLSX</strong> downloads the current list."], true) +
                    helpTip("Edit or delete with the pencil and bin on each row, or double-click a row to edit.")
            },
            {
                id: "help-pipeline", group: "Modules", icon: "fa-users", title: "Patients Pipeline", module: "pipeline",
                body: () => helpP("The master list of patients. Every other module finds patients here by their <strong>Patient Code</strong>.") + helpOpenBtn("pipeline") +
                    helpH("Add a patient") +
                    helpList([
                        "Click <strong>Add Patient</strong>.",
                        "Choose the <strong>Disease</strong> first — the Patient Code is generated from it: the disease acronym and the next number, e.g. <span class='font-mono'>APS-004</span>.",
                        "Add any <strong>Additional Diseases</strong>, the <strong>Sourcing Type</strong>, contact details, National ID, Gender, Age and Record Date.",
                        "Click <strong>Save</strong>."
                    ], true) +
                    helpTip("The disease a patient is tagged with decides where they appear later: recruitment tabs, patient profiles, survey template and upload lists. Patients with Additional Diseases appear under those diseases too.") +
                    helpH("Find patients") + helpP("Search by code, name or disease, and filter by <strong>Source Type</strong> or <strong>Disease</strong>.") +
                    helpH("Many at once") + helpP("<strong>Template</strong> → fill → <strong>Bulk Upload</strong>. <strong>Export XLSX</strong> downloads the list.")
            },
            {
                id: "help-repository", group: "Modules", icon: "fa-folder-tree", title: "Patient Repository", module: "repository",
                body: () => helpP("Connects the hub to Google Drive. It has three tabs: <strong>Diseases Repository</strong>, <strong>Patients Repository</strong> and <strong>Dashboard</strong>. This is how the folders are organised:") + helpOpenBtn("repository") +
                    helpDriveTree() +
                    helpH("1. Diseases Repository — one profile per disease") +
                    helpSteps(["Add Disease Profile", "Disease (from Administration)", "Drive folder link", "Update Date", "Save"], "emerald") +
                    helpP("Copy the link from the disease's folder in Google Drive (it contains <span class='font-mono'>/folders/</span>). A disease can have only one profile; deleting it never deletes anything in Drive.") +
                    helpH("2. Create Patient Profiles (one or many)") +
                    helpSteps(["Create Patient Profile", "Disease", "Tick patients", "Create", "Sign in to Google (first time)"], "emerald") +
                    helpList([
                        "Only patients tagged with that disease in the Pipeline are listed. Use the search box, or <strong>Select all without profile</strong>.",
                        "For each patient the hub creates the folder, its six sub-folders and copies the disease's survey template into <strong>Survey</strong>.",
                        "Running it again for a patient who already has a profile re-uses the folder and only adds what is missing.",
                        "If one patient fails, the others continue; the failed ones stay ticked so <strong>Try Again</strong> retries only them.",
                        "The folder link is saved and fills the <strong>Patient Profile</strong> field of the patient's recruitment cases automatically."
                    ]) +
                    helpH("3. Upload Patient Documents") +
                    helpSteps(["Upload Patient Documents", "Disease", "Patient", "Document type", "Files", "Upload"], "blue") +
                    helpP("Files go into the chosen sub-folder of the patient's profile. Patients without a profile are greyed out — create the profile first. Several files of the same type can be uploaded at once; large files (e.g. imaging) are supported. The upload button on a patient's row opens the form for that patient.") +
                    helpH("4. Scan Drive — status from what is in Drive") +
                    helpList([
                        "Click <strong>Scan Drive</strong>, pick a disease or All diseases, then <strong>Start Scan</strong>.",
                        "Every file found in a patient's sub-folders (and folders inside them) is marked <strong>Uploaded</strong>; files deleted from Drive are removed; moved files change type.",
                        "Keep <strong>Also link existing patient folders</strong> ticked to link folders that were made outside the hub.",
                        "The blank survey copied by Create Patient Profile does not count as an uploaded survey. The scan never changes anything in Drive."
                    ]) +
                    helpP("The <strong>Document Status</strong> column shows the six types for each patient: green ✓ = uploaded, grey = missing.") +
                    helpH("Delete a patient profile") +
                    helpP("Use the bin on the patient's row. The profile, its links and document records are removed; the patient stays in the Pipeline. Options: clear the Patient Profile link on their recruitment cases, and move the folder to the Google Drive trash (restorable for 30 days). Without the Drive option the folder stays, and creating the profile again re-uses it.") +
                    helpH("Dashboard") + helpP("Disease profiles, patient profiles, patients still without a profile, survey documents and uploaded documents, with coverage by disease and the latest uploads.")
            },
            {
                id: "help-recruitment", group: "Modules", icon: "fa-user-plus", title: "Patient Recruitment", module: "recruitment",
                body: () => helpP("One recruitment case per patient, organised in a tab per disease (<strong>All</strong> shows every case). The case carries the reviews, criteria and progress flags.") + helpOpenBtn("recruitment") +
                    helpH("Add a case") +
                    helpSteps(["Add Case", "Disease", "Patient Code", "Review & criteria", "Save"], "indigo") +
                    helpList([
                        "Choose the <strong>Disease</strong> first. The Patient Code list then shows only Pipeline patients with that disease (those that already have a case are greyed out).",
                        "Picking the patient fills <strong>Gender</strong> and <strong>Age</strong> from the Pipeline, and the disease fills Core Tests, Sample Type, Sample Requirements and the Inclusion/Exclusion Criteria.",
                        "<strong>Patient Profile</strong> is filled and locked when the patient has a profile in Patient Repository. Without one you can paste a link meanwhile.",
                        "Enter the core test results, tick the criteria that are met, set the BioSenses and AXIOM reviews and the Record Status.",
                        "Tick the progress flags as the patient moves on. <strong>Open survey</strong> next to Survey Completed opens the patient's survey document."
                    ], true) +
                    helpCaseLifecycle() +
                    helpH("Many at once") +
                    helpList([
                        "<strong>Template</strong> downloads a file with only <strong>Patient Code</strong> and <strong>Patient Profile</strong> (an <em>Available Patients</em> sheet lists the codes you can use).",
                        "<strong>Bulk Upload</strong> fills everything else: gender and age from the Pipeline, the disease's tests, sample type and requirements, criteria (unticked for the reviewer), BioSenses Review = Pending, AXIOM Review = Pending, Record Status = In-Progress.",
                        "Codes that are unknown, already have a case, have no disease or repeat in the file are skipped; the message after uploading tells you how many and why."
                    ]) +
                    helpH("Record Status") +
                    helpList([
                        "Order: In-Progress, Pending Review, Pending Scheduling, Scheduled, Pending Sample Collection, Completed, Pending Shipment, Cancelled, Failed.",
                        "<strong>Pending Scheduling</strong> is set automatically when BioSenses Review and AXIOM Review are both Accepted and the Record Status is Pending Review \u2014 in the form as you choose the reviews, and when you save.",
                        "<strong>Failed</strong> is set automatically when BioSenses Review and AXIOM Review are both Rejected.",
                        "<strong>Pending Shipment</strong> is set automatically when both reviews are Accepted and <em>Processing Completed</em> is ticked (and <em>Shipment Completed</em> is not). A case you set to Cancelled or Failed keeps that status.",
                        "When the Record Status is <strong>Pending Review</strong>, a BioSenses Review still at Pending moves to <strong>In-Progress</strong> automatically.",
                        "<strong>Scheduled</strong> requires the <strong>Appointment</strong> field; the case is not saved without it."
                    ]) +
                    helpH("Quick filter cards") +
                    helpP("Four cards above the filters count the work waiting in the open tab: <strong>Pending Entries</strong> (Record Status In-Progress), <strong>Pending Scheduling</strong> (Record Status Pending Scheduling \u2014 set automatically when BioSenses and AXIOM are both Accepted while the record is Pending Review), <strong>Pending BioSenses Review</strong> (BioSenses Pending or In-Progress, Record Status Pending Review) and <strong>Pending AXIOM Review</strong> (BioSenses Accepted, AXIOM Pending or In-Progress, Record Status Pending Review). Click a card to show only those cases; click it again, or <strong>Clear filters</strong>, to show all. The card works together with the other filters and the search box.") +
                    helpP("The <strong>Records by Record Status</strong> cards work the same way: click a status (In-Progress, Pending Review \u2026 Failed) to show only those cases \u2014 it sets the Record Status filter, and the card is outlined while active. Click it again to clear. When that dashboard counts <em>All sheets</em>, the table switches to the All tab so the list matches the count.") +
                    helpH("Filters") +
                    helpP("The <strong>Filters</strong> bar narrows the table: BioSenses Review and AXIOM Review (Pending, In-Progress, Accepted, Rejected), Record Status, Acceptance, a progress flag done / not done, Patient Profile linked or missing, Gender, Sample Type and an Age range. They combine with the search box and the disease tab. The bar shows how many cases match; <strong>Clear filters</strong> resets them and <strong>Export filtered</strong> downloads only the cases shown.") +
                    helpTip("A case is saved under its disease's tab. Changing a case's disease moves it to that tab.")
            },
            {
                id: "help-templates", group: "Modules", icon: "fa-file-lines", title: "Survey & ICF Templates", module: "surveys",
                body: () => helpH("Survey Templates — one per disease") +
                    helpSteps(["Upload Survey Template", "Disease", "File (.docx)", "Title", "Save"], "amber") +
                    helpList([
                        "Diseases that already have a template are greyed out. To change one, click <strong>Edit</strong> on its card and upload the new file there.",
                        "This template is copied into every new Patient Profile's Survey folder as <span class='font-mono'>&lt;Patient Code&gt; - &lt;Title&gt;.docx</span>.",
                        "A card marked “No file attached” has no document yet — use Edit to upload it, otherwise patient profiles of that disease get no survey.",
                        "A red label on a card means it is not linked to a disease or shares its disease with another card."
                    ]) + helpOpenBtn("surveys", "Open Survey Templates") +
                    helpH("ICF Templates") +
                    helpP("Informed Consent Form templates (English and Arabic). Download a template to print it, or upload a new version. Signed ICFs belong in the patient's <strong>ICF</strong> folder — use Upload Patient Documents in Patient Repository.") + helpOpenBtn("icf", "Open ICF Templates")
            },
            {
                id: "help-scheduling", group: "Modules", icon: "fa-calendar-days", title: "Patient Scheduling", module: "scheduling",
                body: () => helpP("Appointments organised in one tab per month, ordered by date (e.g. Nov 2026 before Jan 2027).") + helpOpenBtn("scheduling") +
                    helpH("Add a month") + helpSteps(["New Month / Year", "Month", "Year", "Save"], "violet") +
                    helpP("To change a tab's month or year, open the tab and click <strong>Edit Month / Year</strong>; its appointments move with it.") +
                    helpH("Add an appointment") +
                    helpList([
                        "Open the month's tab and click <strong>Add Appointment</strong>.",
                        "Fill in Batch ID, Disease, Patient Code, Patient Name, Mobile Number, Appointment Status, Visit Model, Visit Date and Time, the visit location for home visits, and Comments.",
                        "Click <strong>Save</strong>. <strong>Export XLSX</strong> downloads the month."
                    ], true) +
                    helpH("Status colours and Pending update") +
                    helpP("Each status has its own colour: Scheduled (blue), Confirmed (purple), Completed (green), Cancelled (grey). A Scheduled or Confirmed visit whose date and time have passed shows as <strong>Pending update</strong> (amber row) until you edit it to Completed, Cancelled or a new date; a visit with no time turns amber after its day ends. Filter by <strong>Pending update</strong> to list them. The saved status itself is not changed.")
            },
            {
                id: "help-sop", group: "Modules", icon: "fa-vial", title: "SOP Execution", module: "sop",
                body: () => helpP("The electronic record of the AXIOM PBMC isolation and cryopreservation procedure, one record per processed sample.") + helpOpenBtn("sop") +
                    helpH("Record a sample") +
                    helpList([
                        "Open the <strong>SOP Execution Form</strong> tab and click <strong>New Record</strong>.",
                        "Choose the <strong>Disease</strong>, then the <strong>Patient Code</strong>.",
                        "Work through each section in order: times, operator and checker initials, checklists, measurements, materials, cryovials and any deviations (<strong>Add Cryovial Row</strong>, <strong>Add New Deviation Record</strong>).",
                        "Click <strong>Save Record</strong>. Every field, initial and checkbox is saved."
                    ], true) +
                    helpH("Historical Logs") +
                    helpList([
                        "<strong>View</strong> opens a record read-only (nothing can be changed).",
                        "<strong>Edit</strong> opens it for changes (Admin and Editor); <strong>Edit This Record</strong> switches from View to Edit.",
                        "<strong>Close / Cancel Edit</strong> leaves the record without saving. <strong>Print Document</strong> prints the form."
                    ]) +
                    helpH("Analytics Dashboard") + helpP("Charts of processing results and quality across records.") +
                    helpTip("Records saved before the full-form update may show some fields empty (for example 5.4 initials) because those values were never stored.", "warn")
            },
            {
                id: "help-patient-dashboard", group: "Modules", icon: "fa-id-card", title: "Patients Dashboard", module: "patientDashboard",
                body: () => helpP("One patient across every module on a single page. By default only the Admin role opens it.") + helpOpenBtn("patientDashboard") +
                    helpList([
                        "Type a Patient Code or name and click <strong>View</strong>.",
                        "See the pipeline details, recruitment case and progress, appointments, the repository and Patient Profile folder, the survey document, SOP records and the patient's activity history."
                    ], true) +
                    helpP("Each module also has its own dashboard or statistics, and Administration keeps the <strong>audit trail</strong> of who changed what.")
            },
            {
                id: "help-inventory", group: "Modules", icon: "fa-boxes-stacked", title: "Inventory", module: "inventory",
                body: () => helpP("Suppliers and laboratory items, with low-stock warnings.") + helpOpenBtn("inventory") +
                    helpList([
                        "<strong>Suppliers Directory</strong>: <strong>Add Supplier</strong> with name, point of contact and mobile number.",
                        "<strong>Inventory Items</strong>: <strong>Add Item</strong> with Item Name, UOM, Current Quantity, Minimum Quantity and its Suppliers.",
                        "When the current quantity is at or below the minimum, the item is flagged low stock and listed on the <strong>Dashboard</strong> (Low Stock Watchlist)."
                    ], true)
            },
            {
                id: "help-financial", group: "Modules", icon: "fa-coins", title: "Financial", module: "financial",
                body: () => helpP("Payments received from AXIOM, and the expenses: patient and batch transactions with status tracking.") + helpOpenBtn("financial") +
                    helpH("AXIOM Payments") +
                    helpList([
                        "Open the <strong>AXIOM Payments</strong> tab and click <strong>Add Payment</strong>. The Payment ID (e.g. <span class='font-mono'>PAY-0001</span>) is generated.",
                        "Enter the Payment Description, Payment Date, the amount in USD and/or JOD, and Notes. Edit or delete with the pencil and bin.",
                        "<strong>Settles invoice(s)</strong>: tick one or more open invoices. Saving marks each invoice and its Pending transactions as <strong>Paid</strong>, even if the amount differs (the difference is shown before you save). Unticking an invoice, or deleting the payment, reopens the invoice and returns those transactions to Pending."
                    ], true) +
                    helpH("Add a transaction") +
                    helpList([
                        "Open <strong>Patients Transactions</strong> or <strong>Batch Transactions</strong> and click <strong>Add Transaction</strong>.",
                        "Choose the Transaction Type (patients: Medical Tests, Sample Processing, BS - Labor, BS - Consumables, Transportation, Benefits, Others), for patients the Patient Code, then Description, Amount, Date and Status (Pending, Paid, Cancelled, Waved Off).",
                        "Click <strong>Save</strong>."
                    ], true) +
                    helpP("Patients Transactions are <strong>grouped by Patient Code</strong>: each patient has a summary row (count, Paid, Pending, Total) with their transactions under it. Click the summary row to fold or unfold it.") +
                    helpH("Patients Consolidation") +
                    helpP("Lists every patient code processed in <strong>SOP Execution</strong> with the patient's Total Paid, Total Pending and Total Transactions Amount from Patients Transactions. Patients with no transaction show <strong>Missing input</strong> in red, so nothing is left unrecorded. Cancelled and Waved Off transactions are not counted. Use the search and the All / Recorded / Missing input filter; <strong>Export</strong> downloads the view to Excel.") +
                    helpH("Medical Tests") +
                    helpSteps(["Type = Medical Tests", "Search tests", "Pick one or more", "Amount = total"], "emerald") +
                    helpP("The list shows every Pricing Agreement item marked <strong>Is Medical Test</strong> (Contracting &amp; Agreements). The amount is the sum of the selected tests' prices and cannot be typed over; the description fills itself unless you write your own. Each transaction keeps the price at the time it was saved.") +
                    helpH("Invoices") +
                    helpSteps(["Create New Invoice", "Date & Attn.", "Date range", "Tick transactions", "Summary & Body", "Save & Download Word"], "violet") +
                    helpList([
                        "The Invoice No. is the invoice date plus a sequence for that day (e.g. <span class='font-mono'>2026120501</span>).",
                        "The range brings in every <strong>Pending</strong> transaction (Patient and/or Batch) not already on another invoice; untick any you do not want.",
                        "<strong>Detailed Breakdown</strong>: by category (one row per transaction type, with Qty and Unit Cost) or one row per transaction. Enter a USD rate to show USD next to JOD.",
                        "In the Body, one line = one paragraph; start a line with <span class='font-mono'>- </span> for a bullet and use <span class='font-mono'>**bold**</span>. {TOTAL_JOD}, {TOTAL_USD}, {COUNT}, {FROM} and {TO} are filled in automatically.",
                        "The Word file keeps the BioSenses letterhead header and footer; Stamp and Signature are left blank for signing.",
                        "Transactions on an invoice show a violet invoice tag. Deleting the invoice makes them available again. Edit and Download are on each invoice row.",
                        "<strong>Payment Status</strong>: Generated (default) or Submitted, chosen on the invoice row. <strong>Paid</strong> is set only by linking an AXIOM payment; a Paid invoice cannot be edited or deleted until it is unlinked."
                    ]) +
                    helpH("Dashboard") + helpP("<strong>Balance (JOD)</strong> = Total Payments (JOD) \u2212 <strong>Paid</strong> expenses. Pending transactions are not deducted until they are paid. <strong>Total Expenses</strong> = Paid + Pending transactions; Cancelled and Waved Off are shown separately and not counted. Below: status and type breakdowns and the monthly trend.")
            },
            {
                id: "help-reports", group: "Modules", icon: "fa-chart-line", title: "Executive Reports", module: "reports",
                body: () => helpP("An executive summary of the progress made across all modules in the last 24 hours or any period you choose.") + helpOpenBtn("reports") +
                    helpSteps(["Pick a period", "Read the report", "Word or PDF", "Save report (optional)"], "indigo") +
                    helpList([
                        "Choose <strong>Last 24 hours</strong>, Today, Yesterday, Last 7 days, Last 30 days, This month, Last month, or <strong>Custom range</strong> (From and To date and time, then Apply).",
                        "<strong>Compare with previous period</strong> shows each headline number against the period of the same length just before it (\u2191 / \u2193).",
                        "The report has: a written <strong>summary</strong>, <strong>headline numbers</strong>, <strong>Needs attention</strong> (reviews waiting 7+ days, rejected cases, missing profile links, ICF or sample still missing after both acceptances, low stock, un-invoiced pending transactions, balance), <strong>recruitment status movement</strong> (e.g. Pending \u2192 Accepted), <strong>progress by module</strong>, <strong>position at the start vs the end</strong> of the period, <strong>by disease</strong> and <strong>team activity</strong>.",
                        "<strong>Word</strong> downloads the report on the BioSenses letterhead. <strong>PDF</strong> opens the print dialog \u2014 choose <em>Save as PDF</em>.",
                        "<strong>Save report</strong> (Admin, Editor) keeps the report in Firebase exactly as generated; reopen, download or delete it under <strong>Saved reports</strong>."
                    ], true) +
                    helpH("Weekly Summary Report") +
                    helpP("Click <strong>Weekly Summary Report</strong> at the top of the module. It is built from live data for the current week (Monday to Sunday, international week numbers) and has:") +
                    helpList([
                        "<strong>Report date</strong>, <strong>week number</strong> with the week's dates, and who prepared it.",
                        "<strong>Executive summary</strong>: a short written summary, then cards for patient flow (with the change since the end of last week), the recruitment breakdown, inventory (low and healthy stock, with the low items named) and financials.",
                        "<strong>This week and next</strong>: new patients added this week, samples processed this week, visits booked for the next 7 days and open risks / callouts.",
                        "<strong>Risks</strong> and <strong>Callouts</strong>: every item from the Risks &amp; Callouts module that is not Closed, each with its action items (owner, due date, status and latest update). Overdue action items are marked in red.",
                        "<strong>PDF</strong> opens the print dialog \u2014 choose <em>Save as PDF</em>. <strong>Save report</strong> keeps that week's report in Firebase; it appears under Saved reports marked <em>Weekly</em>."
                    ]) +
                    helpH("Where the numbers come from") +
                    helpP("Every save by an Admin or Editor records what changed (record created, field old \u2192 new, record deleted) in Firebase <span class='font-mono'>axiomHistory</span>, and the main totals are stored once a day in <span class='font-mono'>axiomSnapshots</span>. Financial figures use each transaction's, payment's and invoice's own date; profiles and documents use their creation and upload time; team activity uses the audit log.") +
                    helpTip("Financial figures appear only for roles that can view the Financial module and have the report's <em>Financial figures</em> tab switched on in Roles &amp; Permissions (by default Admin and Editor). Each role also sees only the modules it can open, in the report and in the Word and PDF files.") +
                    helpTip("Change history starts on the day this feature was first used. For earlier periods, status changes and the start position are not available; the report says so.", "warn")
            },
            {
                id: "help-risks", group: "Modules", icon: "fa-triangle-exclamation", title: "Risks & Callouts", module: "risks",
                body: () => helpP("A running log of project risks and callouts. Items stay until they are closed, so the Weekly Summary Report always lists everything still open.") + helpOpenBtn("risks") +
                    helpSteps(["Add Risk or Add Callout", "Add its action items", "Owners post updates", "Close when done"], "indigo") +
                    helpList([
                        "<strong>Risk</strong>: Risk ID (R-001, generated), Risk Description, Owner, Impact (High, Medium, Low), Status, and a <strong>mitigation plan made of action items</strong>.",
                        "<strong>Callout</strong>: Callout ID (C-001, generated), Callout Description, Owner, Status and its <strong>action items</strong>.",
                        "<strong>Action items</strong>: add as many as needed with <em>Add action item</em>. Each has its own Action, Owner, Due Date and Status (Open, In Progress, Done). Pick the owner from the app users so they can update it.",
                        "<strong>Updates</strong>: click <em>Update</em> on an action item to post a comment and/or change its status. The action's owner can always do this; other users need edit rights on the module. Every update is kept with who wrote it and when.",
                        "Rows show progress (\u201c2 of 3 done\u201d) and the next due date; the chevron, <em>Expand all</em> and <em>Collapse all</em> show or hide the action items. An open action past its due date is <strong>Overdue</strong> in red.",
                        "Filters: not closed (default), a status, items with overdue action items, or <strong>My open action items</strong>. The cards at the top filter the list when clicked.",
                        "Items record who created, updated and closed them; every change and update is also in the audit trail and the change history."
                    ], true) +
                    helpTip("By default Admin and Editor can add, edit and delete, Viewer can only view, and External View cannot open the module. The Super Admin can change this in Roles &amp; Permissions.")
            },
            {
                id: "help-contracting", group: "Modules", icon: "fa-file-contract", title: "Contracting & Agreements", module: "contracting",
                body: () => helpP("Contracts and pricing agreements with their attachments. By default only the Admin role opens it.") + helpOpenBtn("contracting") +
                    helpH("Contracting") + helpP("<strong>Add Contract</strong>: Batch ID, Contract Date, Contract Value, the number of cases agreed per disease, and attachments. The Contract ID is generated.") +
                    helpH("Pricing Agreement") +
                    helpList([
                        "Add a pricing agreement with its name, date and attachments.",
                        "In <strong>Pricing Scope</strong>, add one row per item: Item Name, Description, Item Price, and tick <strong>Is Medical Test</strong> for tests that Financial should offer.",
                        "The list shows each agreement's scope as a table."
                    ], true)
            },
            {
                id: "help-admin", group: "Modules", icon: "fa-user-shield", title: "Administration", module: "admin",
                body: () => helpP("Users, roles, lookup lists, configuration and maintenance. By default only the Admin role opens it; <strong>Roles &amp; Permissions</strong> and passwords are for the Super Admin only.") + helpOpenBtn("admin") +
                    helpH("Roles & Permissions (Super Admin)") + helpList([
                        "Pick a role on the left, or <strong>New role</strong> / <strong>Duplicate</strong>.",
                        "For each module tick <strong>View</strong> (opens it), <strong>Add</strong>, <strong>Edit</strong> and <strong>Delete</strong>. <em>Full</em>, <em>View</em> and <em>None</em> set a whole row; the buttons above the table set every module.",
                        "Click a sub-tab chip to hide it (struck through) or show it again. For Sourcing and Recruitment, a hidden tab is also left out of the All tab.",
                        "<strong>Save role</strong>. Renaming a role keeps its accounts. A role can only be deleted when no account uses it.",
                        "The Super Admin role itself is fixed and always has every permission."
                    ], true) +
                    helpH("User accounts") + helpP("Add a user with a username, their <strong>email</strong> (they sign in with it), a password of at least 6 characters and a role; remove with <strong>Remove</strong>. Passwords are kept by Firebase Authentication, so nobody \u2014 not even the Super Admin \u2014 can read them. The Super Admin sends a <strong>reset email</strong> instead, and changes an account's role from the list. The <em>Sign-in</em> column shows who has switched to email; accounts that have not switched yet still show the old password tools until they do. Accounts are stored in the cloud, so a deleted account stops working everywhere at once.") +
                    helpH("Lookup tables") + helpP("Choose a list (Diseases, Sourcing Types, Medical Specialties, Visit Statuses, Sample Types, Core Tests, Sample Requirements, Inclusion and Exclusion Criteria, Appointment Statuses, Visit Models) and add, edit or delete entries. Per-disease lists drive what the Recruitment form fills in.") +
                    helpH("System Configuration") + helpP("Site number, sponsor, the main Drive link and the <strong>Google OAuth Client ID</strong> used for Google Drive. Click <strong>Save Configuration</strong>.") +
                    helpH("Reset Patient Repository") +
                    helpList([
                        "Clears all patient profiles and uploaded-document records to start fresh. Disease profiles and disease folders are kept.",
                        "Options: clear the Patient Profile link on recruitment cases, and move the patient folders to the Google Drive trash (restorable for 30 days).",
                        "Type <span class='font-mono'>RESET</span> to confirm. Never delete data in the Firebase console instead — open copies of the app would upload it again."
                    ]) +
                    helpH("Audit trail") + helpP("Every create, update, delete, upload, scan and sign-in, with user and time. Filter by module, action, user and date, and export it.")
            }
        ];

        const HELP_FAQ = [
            { cat: "Google Drive", q: "How do I connect Google Drive (Google OAuth Client ID)?", a: helpList([
                "In Google Cloud Console, open the project that holds your Firebase database and enable the <strong>Google Drive API</strong>.",
                "Google Auth Platform → <strong>Branding</strong>: app name and support e-mail. <strong>Audience</strong>: Internal (Google Workspace) or External + Testing with your team as Test users.",
                "<strong>Data Access</strong>: add the scope <span class='font-mono'>.../auth/drive</span>.",
                "<strong>Clients</strong> → Create client → Web application. Under Authorized JavaScript origins add your app's address without any path, e.g. <span class='font-mono'>https://biosenseslabs.github.io</span>.",
                "Copy the Client ID into Administration → System Configuration → Google OAuth Client ID and save."
            ], true) },
            { cat: "Google Drive", q: "“Access blocked: … has not completed the Google verification process”", a: helpP("Your Google app is in Testing mode and this Google account is not a test user. In Google Cloud → Google Auth Platform → Audience → Test users, add the e-mail and try again. Do not click “Publish app”. On the “Google hasn't verified this app” screen, click Continue.") },
            { cat: "Google Drive", q: "“Error 400: origin_mismatch” in the Google window", a: helpP("The app's address is not listed exactly under Authorized JavaScript origins. Add it with https, without a path or a trailing slash (e.g. <span class='font-mono'>https://biosenseslabs.github.io</span>). Changes can take a few minutes to apply.") },
            { cat: "Google Drive", q: "The Google sign-in window was blocked or closed", a: helpP("Allow pop-ups for the app's site (icon at the right of the address bar) and try again. If the window showed an error before closing, fix that setting in Google Cloud (see the questions above).") },
            { cat: "Google Drive", q: "“Drive folder not found or no access”", a: helpP("The account signed in to Google has no edit access to that folder, or the Diseases Repository link is not a folder link. Share the disease folder with the user as Editor, or correct the link.") },
            { cat: "Patient Repository", q: "A patient is not in the list when creating a profile or uploading", a: helpP("Lists only show Pipeline patients tagged with the chosen disease (main or additional). Upload also needs the patient to have a profile — patients without one are greyed out.") },
            { cat: "Patient Repository", q: "“No survey template for this disease — survey skipped”", a: helpP("That disease's Survey Template card has no file. Upload it via Edit in Survey Templates, then run Create Patient Profile again for those patients (or use the re-check button on their rows) — the survey is added without duplicating anything.") },
            { cat: "Patient Repository", q: "I added or deleted files directly in Google Drive", a: helpP("Run <strong>Scan Drive</strong> in Patients Repository. It updates every patient's document status to match Drive.") },
            { cat: "Patient Repository", q: "How do I start again with patient profiles?", a: helpP("Administration → <strong>Reset Patient Profiles &amp; Documents</strong>. Disease profiles and disease folders are kept; you can choose to move patient folders to the Drive trash.") },
            { cat: "Recruitment", q: "Why is the Patient Profile field locked?", a: helpP("The patient has a Patient Profile in Patient Repository, and the case always uses that folder. It is managed there; without a profile the field is free to type in.") },
            { cat: "Recruitment", q: "Why were rows skipped in Bulk Upload?", a: helpP("Rows are skipped when the code is not in the Pipeline, the patient has no disease, the patient already has a case, the code repeats in the file, or the code is empty. The message after uploading gives the count for each reason.") },
            { cat: "Recruitment", q: "The Record Status or flags are not what I expect after upload", a: helpP("Uploaded cases start with BioSenses Review = Pending, AXIOM Review = Pending and Record Status = In-Progress, with no criteria ticked. The reviewer updates them in the case form.") },
            { cat: "Data & saving", q: "A deleted record came back", a: helpP("Another tab or computer is running an older version of the app. Refresh every open copy of the app, then delete the record again.") },
            { cat: "Data & saving", q: "The cloud badge says “Local only” or “Cloud save failed”", a: helpP("The change is not in the cloud yet. Check the internet connection and keep the page open; it retries automatically and shows “Saved to cloud” when done.") },
            { cat: "Data & saving", q: "How is the Patient Code created?", a: helpP("From the patient's main disease: its acronym and the next free number, e.g. <span class='font-mono'>APS-004</span>.") },
            { cat: "Access", q: "I cannot see Administration, Contracting or the Patients Dashboard", a: helpP("These are for the Admin role only. Ask an Admin if you need access.") },
            { cat: "Access", q: "I cannot add or edit anything", a: helpP("Your role does not include Add, Edit or Delete for that module. The Super Admin can change your role, or the permissions of your role, under Administration \u2192 Roles & Permissions.") },
            { cat: "Access", q: "Why do I sign in with my email now?", a: helpP("Passwords are now kept by Google's Firebase Authentication instead of in the app's own database, so nobody \u2014 including the Super Admin \u2014 can read them, and the data can be locked to signed-in users only. Your role and permissions did not change.") },
            { cat: "Access", q: "I forgot my password", a: helpP("On the sign-in screen, type your email and click <strong>Forgot password?</strong>. Open the link in the email (check spam), choose a new password, and sign in. The Super Admin can also send you the link from Administration.") },
            { cat: "Access", q: "What is the Super Admin?", a: helpP("A built-in role with access to everything. It is the only role that can create and edit roles, see and reset passwords, and give the Super Admin role to another account. There must always be at least one Super Admin.") },
            { cat: "Access", q: "How do I create a new role?", a: helpP("Sign in as the Super Admin, open Administration \u2192 Roles & Permissions and click <strong>New role</strong> (or <strong>Duplicate</strong> an existing one). Name it, tick View, Add, Edit and Delete for each module, click a sub-tab to hide or show it, then <strong>Save role</strong>. Assign it to accounts in User & Role Management. Changes reach signed-in users straight away.") },
            { cat: "Templates", q: "A template card says “No file attached”", a: helpP("The card has no document yet. Survey Templates: click Edit and upload the file. ICF Templates: use the card's upload option.") },
            { cat: "SOP", q: "Some values are empty in an old SOP record", a: helpP("Records saved before the full-form update did not store every field (for example the 5.4 initials or the section 9 checklist). Newer records store every field.") },
            { cat: "Reports", q: "Why does an older period show few status changes?", a: helpP("Status changes are recorded from the day the Executive Reports feature was first used. Before that, the report can still count profiles, documents, financial records and audit-log actions by their own dates, but not which reviews changed. The report shows a note when the period starts before the history does.") },
            { cat: "Reports", q: "Why can't I see financial figures in the report?", a: helpP("Your role either cannot view the Financial module or has the report's <em>Financial figures</em> tab hidden in Roles & Permissions. You get the same report without the financial numbers, also in the Word and PDF files.") },
            { cat: "Reports", q: "How do I get the report as a PDF?", a: helpP("Click <strong>PDF</strong>. The browser's print dialog opens on a clean copy of the report; choose <strong>Save as PDF</strong> as the destination and save.") },
            { cat: "Financial", q: "Why is a transaction missing from my invoice?", a: helpP("An invoice lists only <strong>Pending</strong> transactions inside the From\u2013To range, of the kinds ticked (Patient / Batch), that are not already on another invoice. The note under the list says how many were left out and why \u2014 widen the range, tick the kind, or change the status. A new invoice starts with a range covering every pending transaction not yet invoiced.") },
            { cat: "Financial", q: "The Medical Tests list is empty", a: helpP("Only Pricing Agreement items marked <strong>Is Medical Test</strong> appear. An Admin ticks it in Contracting &amp; Agreements → Pricing Agreement → Pricing Scope.") }
        ];

        const HELP_GLOSSARY = [
            ["Patient Code", "The patient's ID across the hub, generated in the Patients Pipeline from the disease acronym, e.g. RA-004."],
            ["Disease Profile", "A disease and the link to its Google Drive folder (Patient Repository → Diseases Repository)."],
            ["Patient Profile", "The patient's folder in Google Drive with its six sub-folders and survey copy."],
            ["Recruitment case", "A patient's record in Patient Recruitment: reviews, criteria, progress flags."],
            ["BioSenses / AXIOM Review", "The two review steps of a case: Pending, In-Progress, Accepted or Rejected."],
            ["Record Status", "Overall state of a case: In-Progress, Pending Review, Pending Scheduling, Scheduled, Pending Sample Collection, Completed, Pending Shipment, Cancelled, Failed."],
            ["Survey Template / CRF", "The disease's Case Report Form, copied into each Patient Profile."],
            ["ICF", "Informed Consent Form."],
            ["Scan Drive", "Reads the patients' folders and updates the document status to match Drive."],
            ["Lookup tables", "The lists in Administration that fill the dropdowns (diseases, tests, criteria, statuses…)."]
        ];

        let helpBuilt = false;

        function buildHelpPage() {
            const nav = document.getElementById("help-nav");
            const content = document.getElementById("help-content");
            if (!nav || !content) return;
            const groups = ["Basics", "Modules"];
            nav.innerHTML = groups.map(g => `<div class="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-2 mt-3 mb-1">${g}</div>` +
                HELP_SECTIONS.filter(s => s.group === g).map(s =>
                    `<a href="javascript:void(0)" onclick="helpGo('${s.id}')" data-help-nav="${s.id}" class="help-nav-link flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-100"><i class="fa-solid ${s.icon} w-4 text-slate-400"></i>${s.title}</a>`
                ).join("")).join("") +
                `<div class="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-2 mt-3 mb-1">Help</div>
                 <a href="javascript:void(0)" onclick="helpGo('help-faq')" data-help-nav="help-faq" class="help-nav-link flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-100"><i class="fa-solid fa-circle-question w-4 text-slate-400"></i>FAQs &amp; Troubleshooting</a>
                 <a href="javascript:void(0)" onclick="helpGo('help-glossary')" data-help-nav="help-glossary" class="help-nav-link flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-100"><i class="fa-solid fa-book w-4 text-slate-400"></i>Glossary</a>`;

            const faqCats = Array.from(new Set(HELP_FAQ.map(f => f.cat)));
            content.innerHTML = HELP_SECTIONS.map(s => `
                <section id="${s.id}" class="help-section bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6 scroll-mt-24">
                    <div class="flex items-center gap-2 mb-2"><span class="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center"><i class="fa-solid ${s.icon} text-sm"></i></span><h3 class="text-lg font-extrabold text-slate-900">${s.title}</h3></div>
                    ${s.body()}
                </section>`).join("") + `
                <section id="help-faq" class="help-section bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6 scroll-mt-24">
                    <div class="flex items-center gap-2 mb-3"><span class="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center"><i class="fa-solid fa-circle-question text-sm"></i></span><h3 class="text-lg font-extrabold text-slate-900">FAQs &amp; Troubleshooting</h3></div>
                    ${faqCats.map(cat => `<div class="help-faq-group mb-4"><div class="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">${cat}</div>
                        ${HELP_FAQ.filter(f => f.cat === cat).map(f => `<details class="help-faq-item border border-slate-200 rounded-lg mb-1.5 group">
                            <summary class="cursor-pointer list-none px-3 py-2 text-sm font-semibold text-slate-800 flex items-center justify-between gap-2"><span>${f.q}</span><i class="fa-solid fa-chevron-down text-[10px] text-slate-400 group-open:rotate-180 transition-transform"></i></summary>
                            <div class="px-3 pb-3">${f.a}</div></details>`).join("")}</div>`).join("")}
                </section>
                <section id="help-glossary" class="help-section bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6 scroll-mt-24">
                    <div class="flex items-center gap-2 mb-3"><span class="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center"><i class="fa-solid fa-book text-sm"></i></span><h3 class="text-lg font-extrabold text-slate-900">Glossary</h3></div>
                    <dl class="grid sm:grid-cols-2 gap-x-6 gap-y-3">${HELP_GLOSSARY.map(g => `<div class="help-gloss-item"><dt class="text-sm font-bold text-slate-900">${g[0]}</dt><dd class="text-sm text-slate-600">${g[1]}</dd></div>`).join("")}</dl>
                </section>
                <div id="help-no-results" class="hidden bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">Nothing matches your search. Try another word, or browse the sections on the left.</div>`;
            helpBuilt = true;
        }

        function openHelp(sectionId) {
            openModule("help");
            if (sectionId) setTimeout(() => helpGo(sectionId), 30);
        }

        function openHelpForModule() {
            const from = appState.activeModule;
            openHelp(HELP_MODULE_SECTION[from] || "help-start");
        }

        function helpGo(id) {
            const search = document.getElementById("help-search");
            if (search && search.value) { search.value = ""; filterHelp(); }
            const el = document.getElementById(id);
            if (!el) return;
            if (el.tagName === "DETAILS") el.open = true;
            el.scrollIntoView({ behavior: "smooth", block: "start" });
            document.querySelectorAll(".help-nav-link").forEach(a => {
                const on = a.getAttribute("data-help-nav") === id;
                a.classList.toggle("bg-blue-50", on);
                a.classList.toggle("text-blue-800", on);
            });
            el.classList.add("ring-2", "ring-blue-300");
            setTimeout(() => el.classList.remove("ring-2", "ring-blue-300"), 1400);
        }

        // Shows only the sections (and FAQ questions) containing every typed word.
        function filterHelp() {
            const q = (document.getElementById("help-search").value || "").toLowerCase().trim();
            const words = q.split(/\s+/).filter(Boolean);
            const hit = (el) => { const t = el.textContent.toLowerCase(); return words.every(w => t.includes(w)); };
            let shown = 0;
            document.querySelectorAll("#help-content .help-section").forEach(sec => {
                if (sec.id === "help-faq") {
                    let any = 0;
                    sec.querySelectorAll(".help-faq-group").forEach(g => {
                        let n = 0;
                        g.querySelectorAll(".help-faq-item").forEach(it => {
                            const ok = !words.length || hit(it);
                            it.classList.toggle("hidden", !ok);
                            if (words.length) it.open = ok;
                            else it.open = false;
                            if (ok) n++;
                        });
                        g.classList.toggle("hidden", !n);
                        any += n;
                    });
                    sec.classList.toggle("hidden", !any);
                    if (any) shown++;
                } else if (sec.id === "help-glossary") {
                    let n = 0;
                    sec.querySelectorAll(".help-gloss-item").forEach(it => { const ok = !words.length || hit(it); it.classList.toggle("hidden", !ok); if (ok) n++; });
                    sec.classList.toggle("hidden", !n);
                    if (n) shown++;
                } else {
                    const ok = !words.length || hit(sec);
                    sec.classList.toggle("hidden", !ok);
                    if (ok) shown++;
                }
            });
            document.getElementById("help-no-results").classList.toggle("hidden", shown > 0);
            const count = document.getElementById("help-search-count");
            if (count) count.innerText = words.length ? shown + " section" + (shown === 1 ? "" : "s") + " found" : "";
        }

        function printHelp() {
            const search = document.getElementById("help-search");
            if (search && search.value) { search.value = ""; filterHelp(); }
            document.querySelectorAll("#help-content details").forEach(d => d.open = true);
            document.body.classList.add("printing-help");
            const done = () => {
                document.body.classList.remove("printing-help");
                document.querySelectorAll("#help-content details").forEach(d => d.open = false);
                window.removeEventListener("afterprint", done);
            };
            window.addEventListener("afterprint", done);
            window.print();
            setTimeout(done, 1500);
        }
