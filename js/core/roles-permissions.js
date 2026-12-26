        // ==================== ROLES & PERMISSIONS ====================
        // Roles live in Firebase "roles/<id>": { id, name, description, perms: { <module>: { view, add, edit, delete, hidden: [tab keys] } } }.
        // "Super Admin" is built in: it always has every permission, and it alone manages roles and user passwords.
        const SUPER_ADMIN_ROLE = "Super Admin";
        const PERM_ACTIONS = ["view", "add", "edit", "delete"];
        const PERM_ACTION_LABEL = { view: "View", add: "Add", edit: "Edit", delete: "Delete" };

        // Every module whose access can be granted, with the actions that apply and its sub-tabs.
        function permModules() {
            const tabsOf = list => list.map(t => [t.key, t.label]);
            return [
                { key: "sourcing", name: "Sourcing Reference", actions: PERM_ACTIONS,
                    tabs: [[SOURCING_ALL, "All"]].concat(Object.keys(SOURCING_REF_SPECS).map(k => [k, k])) },
                { key: "pipeline", name: "Patients Pipeline", actions: PERM_ACTIONS, tabs: [] },
                { key: "recruitment", name: "Patient Recruitment", actions: PERM_ACTIONS,
                    tabs: [["__all", "All"]].concat(Object.keys((appState.recruitment && appState.recruitment.sheets) || {}).map(k => [k, k])) },
                { key: "repository", name: "Patient Repository", actions: PERM_ACTIONS,
                    tabs: [["diseases", "Diseases Repository"], ["patients", "Patients Repository"], ["dashboard", "Dashboard"]] },
                { key: "surveys", name: "Survey Templates", actions: PERM_ACTIONS, tabs: [] },
                { key: "icf", name: "ICF Templates", actions: PERM_ACTIONS, tabs: [] },
                { key: "scheduling", name: "Patient Scheduling", actions: PERM_ACTIONS, tabs: [] },
                { key: "sop", name: "SOP Execution", actions: PERM_ACTIONS,
                    tabs: [["entry", "SOP Execution Form"], ["historical", "Historical Records"], ["analytics", "Analytics Dashboard"]] },
                { key: "inventory", name: "Inventory", actions: PERM_ACTIONS, tabs: tabsOf(INVENTORY_TABS) },
                { key: "financial", name: "Financial", actions: PERM_ACTIONS, tabs: tabsOf(FINANCIAL_TABS) },
                { key: "contracting", name: "Contracting & Agreements", actions: PERM_ACTIONS, tabs: tabsOf(CONTRACTING_TABS) },
                { key: "risks", name: "Risks & Callouts", actions: PERM_ACTIONS, tabs: [] },
                { key: "patientBenefits", name: "Patients Benefits", actions: PERM_ACTIONS,
                    tabs: [["categories", "Benefits Categories"], ["assignments", "Patients Benefits"]] },
                { key: "fieldServices", name: "Field Services", actions: PERM_ACTIONS,
                    tabs: [["providers", "Field Services Providers"], ["surveys", "Field Services Survey"], ["transactions", "Financial Transactions"]] },
                { key: "feasibility", name: "Feasibility Studies", actions: PERM_ACTIONS,
                    tabs: [["document", "Document & BioSenses Review"], ["axiom", "AXIOM Review"], ["decision", "Decision & Notes"], ["history", "History"],
                        ["side_bs", "Acts for BioSenses (comments, BioSenses decision)"], ["side_ax", "Acts for AXIOM (feedback, AXIOM decision)"]] },
                { key: "patientDashboard", name: "Patients Dashboard (incl. Show Patient Data)", actions: ["view"], tabs: [] },
                { key: "reports", name: "Executive Reports", actions: ["view", "add", "delete"],
                    tabs: [["financial", "Financial figures"], ["team", "Team activity"], ["saved", "Saved reports"]] },
                { key: "admin", name: "Administration", actions: PERM_ACTIONS,
                    tabs: [["users", "User accounts"], ["config", "Configuration & maintenance"], ["lookups", "Lookup tables & criteria"], ["audit", "Audit trail"]] }
            ];
        }

        function permFull(actions) { const p = {}; (actions || PERM_ACTIONS).forEach(a => { p[a] = true; }); return p; }
        function permViewOnly() { return { view: true, add: false, edit: false, delete: false }; }
        function permNone() { return { view: false, add: false, edit: false, delete: false }; }

        // Starting roles: the same access the fixed roles had before roles became configurable.
        function defaultRoleDefs() {
            const all = (fn) => { const o = {}; permModules().forEach(m => { o[m.key] = fn(m); }); return o; };
            const admin = all(m => permFull(m.actions));
            const editor = all(m => ["admin", "contracting", "patientDashboard"].includes(m.key) ? permNone() : permFull(m.actions));
            const viewer = all(m => ["admin", "contracting", "patientDashboard", "fieldServices"].includes(m.key) ? permNone() : permViewOnly());
            viewer.reports.hidden = ["financial"];
            const external = all(m => ["admin", "contracting", "patientDashboard", "sourcing", "pipeline", "scheduling", "risks", "fieldServices"].includes(m.key) ? permNone() : permViewOnly());
            external.reports.hidden = ["financial", "team"];
            // Feasibility Studies: Admin and Editor act for BioSenses; nobody acts for AXIOM until the Super Admin shows
            // the "Acts for AXIOM" chip on a role. Viewer reads; External View has no access until it is given.
            admin.feasibility.hidden = ["side_ax"]; editor.feasibility.hidden = ["side_ax"];
            viewer.feasibility = permViewOnly(); viewer.feasibility.hidden = ["side_bs", "side_ax"];
            external.feasibility = permNone();
            // Patients Benefits is open to every role.
            viewer.patientBenefits = permFull(PERM_ACTIONS);
            external.patientBenefits = permFull(PERM_ACTIONS);
            return [
                { id: "admin", name: "Admin", description: "Full access to every module, including Administration.", perms: admin },
                { id: "editor", name: "Editor", description: "Adds, edits and deletes records in every module except Administration, Contracting and the Patients Dashboard.", perms: editor },
                { id: "viewer", name: "Viewer", description: "Read-only access to the working modules; no financial figures in reports.", perms: viewer },
                { id: "external_view", name: "External View", description: "Read-only access to Recruitment, Repository, Surveys, ICF, SOP, Inventory, Financial and Reports.", perms: external }
            ];
        }

        // Created on first use: the tab lists it reads are defined further down the page.
        let roleDefs = null;
        let rolesLoaded = false;
        function getRoleDefs() { return roleDefs || (roleDefs = defaultRoleDefs()); }

        function findRoleDef(name) {
            const n = String(name || "").trim().toLowerCase();
            return getRoleDefs().find(r => String(r.name || "").trim().toLowerCase() === n) || null;
        }

        function currentRoleName() { return appState.currentUser ? appState.currentUser.role : ""; }
        function isSuperAdmin() { return !!appState.currentUser && appState.currentUser.role === SUPER_ADMIN_ROLE; }

        function roleCan(roleName, mod, action) {
            if (mod === "help" || mod === "home") return true;
            if (roleName === SUPER_ADMIN_ROLE) return true;
            const def = findRoleDef(roleName);
            const p = def && def.perms && def.perms[mod];
            if (!p || !p.view) return false;
            return (action || "view") === "view" ? true : !!p[action];
        }

        function canDo(mod, action) { return !!appState.currentUser && roleCan(appState.currentUser.role, mod, action); }
        function canAnyWrite(mod) { return canDo(mod, "add") || canDo(mod, "edit") || canDo(mod, "delete"); }
        // Class for a control: hidden when the current role lacks the permission.
        function pv(mod, action) { return canDo(mod, action) ? "" : " perm-hidden"; }

        // Hidden sub-tabs; Firebase may hand a list back as an object keyed 0, 1, 2...
        function permHidden(p) {
            const h = p && p.hidden;
            return Array.isArray(h) ? h.filter(Boolean) : (h && typeof h === "object" ? Object.keys(h).map(k => h[k]).filter(Boolean) : []);
        }

        function roleTabVisible(roleName, mod, tab) {
            if (roleName === SUPER_ADMIN_ROLE) return true;
            const def = findRoleDef(roleName);
            const p = def && def.perms && def.perms[mod];
            const hidden = permHidden(p);
            return hidden.indexOf(tab) === -1;
        }
        function tabVisible(mod, tab) { return !!appState.currentUser && roleTabVisible(appState.currentUser.role, mod, tab); }
        // The tab to open: the one asked for when it is visible, otherwise the first visible one.
        function firstVisibleTab(mod, wanted, keys) {
            if (tabVisible(mod, wanted)) return wanted;
            return keys.find(k => tabVisible(mod, k)) || wanted;
        }

        function roleCanAccessModule(role, modKey) { return roleCan(role, modKey, "view"); }

        // True when the role can change anything at all (used by history tracking and generic forms).
        function canWrite() {
            if (!appState.currentUser) return false;
            if (isSuperAdmin()) return true;
            // Field Services and Patients Benefits check their own permissions; write access there does not
            // count as write access to the rest of the app (e.g. a Viewer who records patient benefits).
            return permModules().some(m => m.key !== "fieldServices" && m.key !== "patientBenefits" && m.key !== "feasibility" && canAnyWrite(m.key));
        }

        function isAdmin() { return canDo("admin", "view"); }

        // ---------- Roles in Firebase ----------
        function attachRolesListener() {
            if (!db || window.__rolesListenerAttached) return;
            window.__rolesListenerAttached = true;
            db.ref("roles").on("value", snap => {
                const val = unsanitizeFromFirebase(snap.val());
                const list = val && typeof val === "object" ? Object.keys(val).map(k => val[k]).filter(r => r && r.name && r.name !== SUPER_ADMIN_ROLE) : [];
                if (!list.length) {
                    // First run: publish the starting roles so they can be managed.
                    roleDefs = defaultRoleDefs();
                    if (appState.currentUser && (isSuperAdmin() || appState.currentUser.role === "Admin")) {
                        roleDefs.forEach(r => db.ref("roles/" + r.id).set(sanitizeForFirebase(JSON.parse(JSON.stringify(r)))).catch(() => {}));
                    }
                } else {
                    roleDefs = list.map(r => Object.assign({ perms: {} }, r)).sort((a, b) => String(a.name).localeCompare(String(b.name)));
                    // Modules added after a role was saved: the built-in roles get their usual access, other roles none,
                    // until the Super Admin saves the role with its own choice.
                    const defaults = defaultRoleDefs();
                    roleDefs.forEach(r => {
                        if (!r.perms || typeof r.perms !== "object") r.perms = {};
                        const base = defaults.find(d => d.id === r.id || String(d.name).toLowerCase() === String(r.name || "").toLowerCase());
                        ["risks", "fieldServices", "patientBenefits", "feasibility"].forEach(k => { if (!r.perms[k]) r.perms[k] = base && base.perms[k] ? JSON.parse(JSON.stringify(base.perms[k])) : (k === "patientBenefits" ? permFull(PERM_ACTIONS) : permNone()); });
                    });
                }
                rolesLoaded = true;
                if (appState.currentUser) refreshPermissionsEverywhere();
            }, err => { window.__rolesListenerAttached = false; console.warn("Roles read failed:", err); });
        }

        // Re-apply permissions after a role or account change, and leave a module the role can no longer open.
        function refreshPermissionsEverywhere() {
            if (typeof helpBuilt !== "undefined") helpBuilt = false;
            applyRolePermissions();
            const mod = appState.activeModule;
            if (mod && mod !== "home" && !roleCanAccessModule(currentRoleName(), mod)) {
                goHome();
                showToast("Your role no longer includes that module.", "amber");
                return;
            }
            if (mod === "admin") { try { renderAdminUsers(); renderRolesManager(); } catch (e) {} }
            else if (mod && mod !== "home") { try { rerenderActiveModule(); } catch (e) {} }
        }

        function applyRolePermissions() {
            const role = currentRoleName() || "";
            const def = findRoleDef(role);
            const banner = document.getElementById("role-status-banner");
            const bannerText = document.getElementById("role-banner-text");
            const readOnlyTag = document.getElementById("viewer-read-only-tag");
            const writes = canWrite();
            if (banner && bannerText) {
                let tone = "bg-amber-50 border-amber-200 text-amber-900", desc;
                if (isSuperAdmin()) { tone = "bg-violet-50 border-violet-200 text-violet-900"; desc = "Full access to everything, including Roles & Permissions and user passwords."; }
                else if (!appState.currentUser) { tone = "bg-slate-100 border-slate-200 text-slate-700"; desc = ""; }
                else if (!def) desc = "This role is not defined. Ask the Super Admin to set up its permissions.";
                else { desc = def.description || ""; if (writes) tone = canDo("admin", "view") ? "bg-blue-50 border-blue-200 text-blue-900" : "bg-emerald-50 border-emerald-200 text-emerald-900"; }
                banner.className = "p-3 rounded-xl border flex items-center justify-between text-xs font-semibold no-print " + tone;
                if (appState.currentUser) bannerText.innerHTML = "Active Role: <strong>" + escapeHtml(role) + "</strong>" + (desc ? " — " + escapeHtml(desc) : "");
            }
            if (readOnlyTag) readOnlyTag.classList.toggle("hidden", !appState.currentUser || writes);

            // Controls tagged with a permission: data-perm="module:action".
            document.querySelectorAll("[data-perm]").forEach(el => {
                const [mod, action] = String(el.getAttribute("data-perm")).split(":");
                el.classList.toggle("perm-hidden", !canDo(mod, action || "view"));
            });
            // Any older write control without a tag follows the general write permission.
            document.querySelectorAll(".btn-write:not([data-perm])").forEach(btn => {
                btn.disabled = !writes;
                btn.classList.toggle("opacity-40", !writes);
                btn.classList.toggle("cursor-not-allowed", !writes);
            });

            // Home cards: only the modules this role may open.
            permModules().forEach(m => {
                const cards = Array.from(document.querySelectorAll(`#home-view [onclick="openModule('${m.key}')"]`));
                if (m.key === "patientDashboard") { const c = document.getElementById("home-card-patient-dashboard"); if (c) cards.push(c); }
                const allowed = roleCanAccessModule(role, m.key);
                cards.forEach(card => {
                    card.classList.toggle("hidden", !allowed);
                    if (allowed) card.removeAttribute("aria-hidden"); else card.setAttribute("aria-hidden", "true");
                });
            });
            const showPatient = document.getElementById("rec-show-patient-link");
            if (showPatient && !canDo("patientDashboard", "view")) showPatient.classList.add("hidden");

            // Sub-tabs with fixed buttons.
            const tabSets = { repository: ["repo-tab-", ["diseases", "patients", "dashboard"]], sop: ["sop-tab-", ["entry", "historical", "analytics"]],
                financial: ["financial-tab-", FINANCIAL_TABS.map(t => t.key)], inventory: ["inventory-tab-", INVENTORY_TABS.map(t => t.key)],
                contracting: ["contracting-tab-", CONTRACTING_TABS.map(t => t.key)] };
            Object.keys(tabSets).forEach(mod => {
                const [prefix, keys] = tabSets[mod];
                keys.forEach(k => { const b = document.getElementById(prefix + k); if (b) b.classList.toggle("perm-hidden", !tabVisible(mod, k)); });
            });
            // Administration sections; Roles & Permissions is for the Super Admin only.
            ["users", "config", "lookups", "audit"].forEach(k => {
                const sec = document.getElementById("admin-sec-" + k);
                if (sec) sec.classList.toggle("perm-hidden", !tabVisible("admin", k));
            });
            const rolesSec = document.getElementById("admin-sec-roles");
            if (rolesSec) rolesSec.classList.toggle("perm-hidden", !isSuperAdmin());
            const notifySec = document.getElementById("admin-sec-notify");
            if (notifySec) notifySec.classList.toggle("perm-hidden", !isSuperAdmin());
            const savedSec = document.getElementById("report-saved-section");
            if (savedSec) savedSec.classList.toggle("perm-hidden", !tabVisible("reports", "saved"));
        }

        function goHome() {
            appState.activeModule = "home";
            document.getElementById("home-view").classList.remove("hidden");
            document.getElementById("module-view").classList.add("hidden");
            document.getElementById("header-home-btn").classList.add("hidden");
            document.getElementById("active-module-subtitle").innerText = "Research & Development Hub • Science you can trust";
            updateHomeSummaryCounts();
            resetViewScroll("home-view");
        }

        function openModule(modKey) {
            const role = appState.currentUser ? appState.currentUser.role : null;
            // Each role opens only the modules its permissions include (Help is open to everyone).
            if (!roleCanAccessModule(role, modKey)) {
                showToast("Your role (" + (role || "none") + ") does not include this module.", "amber");
                return;
            }
            const arrivingFromElsewhere = appState.activeModule !== modKey;
            if (arrivingFromElsewhere) resetModuleFilters(modKey);
            appState.activeModule = modKey;
            document.getElementById("home-view").classList.add("hidden");
            document.getElementById("module-view").classList.remove("hidden");
            document.getElementById("header-home-btn").classList.remove("hidden");

            document.querySelectorAll(".module-panel").forEach(p => p.classList.add("hidden"));

            const meta = {
                sourcing: { title: "Sourcing Reference", desc: "Directory of Doctors, Groups & Communities and Medical Centers", panel: "mod-sourcing-ref" },
                pipeline: { title: "Patients Pipeline", desc: "Patient master list with auto-generated Patient Codes", panel: "mod-patients-pipeline" },
                recruitment: { title: "Patient Recruitment", desc: "Exact structure & records from Patients Recruitment.xlsx", panel: "mod-recruitment" },
                repository: { title: "Patient Repository", desc: "Google Drive bioregistry repository & patient record links", panel: "mod-repository" },
                surveys: { title: "Survey Templates", desc: "8 Axiom CRF v1.0 templates with download, upload & delete", panel: "mod-surveys" },
                icf: { title: "ICF Templates", desc: "Informed Consent Form templates (EN & AR) with download, upload & delete", panel: "mod-icf" },
                scheduling: { title: "Patient Scheduling", desc: "Exact structure & monthly tabs from Patient Scheduling.xlsx", panel: "mod-scheduling" },
                sop: { title: "SOP Execution", desc: "AXIOM-PBMC-SOP isolation, viability calculation, logs & analytics", panel: "mod-sop" },
                contracting: { title: "Contracting & Agreements", desc: "Contracts with disease-level case scope and Pricing Agreements with item-level scope \u2014 auto IDs, dates, values and multi-file attachments (Admin only)", panel: "mod-contracting" },
                inventory: { title: "Inventory", desc: "Suppliers Directory, Inventory Items with UOM and minimum thresholds, stock health & coverage dashboards", panel: "mod-inventory" },
                financial: { title: "Financial", desc: "AXIOM payments, patient and batch expenses with status tracking, balance and executive dashboards", panel: "mod-financial" },
                admin: { title: "Administration", desc: "User roles, lookup tables, bioregistry configuration & seed data controls", panel: "mod-admin" },
                patientDashboard: { title: "Patients Dashboard", desc: "One patient across every module \u2014 pipeline, recruitment, scheduling, repository, specimens and activity", panel: "mod-patient-dashboard" },
                help: { title: "Help & Guide", desc: "How to use every module, the A-to-Z flow, step-by-step guides and FAQs", panel: "mod-help" },
                risks: { title: "Risks & Callouts", desc: "Project risks and callouts with owner, impact, due date and status \u2014 open items feed the Weekly Summary Report", panel: "mod-risks" },
                patientBenefits: { title: "Patients Benefits", desc: "Benefit types and the benefits given to patients with a Completed appointment in Patient Scheduling", panel: "mod-patient-benefits" },
                feasibility: { title: "Feasibility Studies", desc: "Feasibility documents reviewed by BioSenses and AXIOM \u2014 edit the Word document, comment, give feedback and decide", panel: "mod-feasibility" },
                fieldServices: { title: "Field Services", desc: "Field service providers, home and hospital visit surveys, and provider payments", panel: "mod-field-services" },
                reports: { title: "Executive Reports", desc: "Progress across all modules for any period \u2014 headline numbers, attention items, movement, team activity; Word & PDF export", panel: "mod-reports" }
            };

            const info = meta[modKey] || meta.sourcing;
            const moduleHelpBtn = document.getElementById("module-help-btn");
            if (moduleHelpBtn) moduleHelpBtn.classList.toggle("hidden", modKey === "help");
            document.getElementById("module-title").innerText = info.title;
            document.getElementById("module-description").innerText = info.desc;
            document.getElementById("active-module-subtitle").innerText = info.title;
            document.getElementById(info.panel).classList.remove("hidden");

            if (modKey === "sourcing") {
                renderSourcingTabs();
                renderSourcingTable();
                renderSourcingStatsAndCharts();
            } else if (modKey === "pipeline") {
                normalizePatients();
                renderPipelineTable();
                renderPipelineStats();
            } else if (modKey === "recruitment") {
                applyRecruitmentAutoStatuses();
                renderRecruitmentTabs();
                renderRecruitmentBulkPicker();
                renderRecruitmentTable();
                renderRecruitmentStatsAndCharts();
            } else if (modKey === "repository") {
                switchRepoTab(repoTab);
            } else if (modKey === "surveys") {
                renderTemplateGrid("surveys");
            } else if (modKey === "icf") {
                renderTemplateGrid("icf");
            } else if (modKey === "scheduling") {
                renderSchedulingTabs();
                renderSchedulingTable();
                renderSchedulingStatsAndCharts();
            } else if (modKey === "sop") {
                initSopModule();
            } else if (modKey === "patientDashboard") {
                initDashPatientSelect();
            } else if (modKey === "contracting") {
                renderContractingTabs();
            } else if (modKey === "inventory") {
                renderInventoryTabs();
            } else if (modKey === "financial") {
                renderFinancialTabs();
            } else if (modKey === "risks") {
                renderRisksModule();
            } else if (modKey === "patientBenefits") {
                renderPatientBenefitsModule();
            } else if (modKey === "feasibility") {
                renderFeasibilityModule();
            } else if (modKey === "fieldServices") {
                renderFieldServicesModule();
            } else if (modKey === "reports") {
                renderReportsModule();
            } else if (modKey === "help") {
                if (!helpBuilt) buildHelpPage();
                const hs = document.getElementById("help-search");
                if (hs && hs.value) { hs.value = ""; filterHelp(); }
                window.scrollTo({ top: 0 });
            } else if (modKey === "admin") {
                renderAdminUsers();
                renderRolesManager();
                applyRolePermissions();
                loadAdminConfigInputs();
                initLookupSelector();
                renderLookupTable();
                renderAuditTrail();
            }
            applyRolePermissions();
            resetViewScroll(info.panel);
        }

        function updateHomeSummaryCounts() {
            try {
                const pipeCount = (appState.patients || []).filter(Boolean).length;
                const sopCount = (Array.isArray(sopRecordsList) && sopRecordsList.length) ? sopRecordsList.length : (appState.sopRecords || []).length;
                const recCount = Object.values((appState.recruitment && appState.recruitment.sheets) || {}).reduce((acc, s) => acc + (s && Array.isArray(s.cases) ? s.cases.length : 0), 0);
                const schCount = Object.values(appState.scheduling || {}).reduce((acc, s) => acc + (s && Array.isArray(s.rows) ? s.rows.length : 0), 0);
                setTextIfExists("home-pipeline-count", pipeCount);
                setTextIfExists("home-recruitment-count", recCount);
                setTextIfExists("home-scheduling-count", schCount);
                setTextIfExists("home-sop-count", sopCount);
                // Each count shows only to roles that can open its module.
                const role = appState.currentUser ? appState.currentUser.role : "";
                [["pipeline", "pipeline"], ["recruitment", "recruitment"], ["scheduling", "scheduling"], ["sop", "sop"]].forEach(([id, mod]) => {
                    const el = document.getElementById("home-stat-" + id);
                    if (el) el.classList.toggle("hidden", !!role && !roleCanAccessModule(role, mod));
                });
            } catch (e) {
                console.warn("Failed to update summary counts:", e);
            }
        }
