        // ==================== PATIENTS BENEFITS ====================
        // Benefit types (categories) and the benefits given to patients with a Completed appointment in Patient Scheduling.
        // Self-contained: its data (appState.patientBenefits) is not read by any dashboard, report or other module.
        //   categories:  { id, name, amount, description, ... }
        //   assignments: { id, patientCode, patientName, disease, categoryId, categoryName, amount, status, mslTests (true/false), date, notes, ... }
        // An assignment keeps the amount it was given with; changing a category's amount affects new assignments only.
        // Each patient code has only one entry.
        const PB_MODULE = "Patients Benefits";
        const PB_TABS = [{ key: "categories", label: "Benefits Categories" }, { key: "assignments", label: "Patients Benefits" }];
        const PB_STATUSES = ["Pending", "Completed"];
        const PB_STATUS_STYLE = {
            "Completed": "background:#ecfdf5;color:#047857;border-color:#a7f3d0",
            "Pending": "background:#fef3c7;color:#92400e;border-color:#fcd34d"
        };
        let pbTab = "categories";
        const pbSort = { categories: { key: "name", dir: "asc" }, assignments: { key: "date", dir: "desc" } };

        // ---------- data ----------
        function pbList(v) { return Array.isArray(v) ? v.filter(x => x && typeof x === "object") : (v && typeof v === "object" ? Object.keys(v).map(k => v[k]).filter(x => x && typeof x === "object") : []); }
        function normalizePatientBenefits() {
            const d = appState.patientBenefits && typeof appState.patientBenefits === "object" ? appState.patientBenefits : {};
            d.categories = pbList(d.categories);
            d.assignments = pbList(d.assignments);
            appState.patientBenefits = d;
            return d;
        }
        function pbData() { return normalizePatientBenefits(); }
        function pbId(prefix) { return prefix + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7); }
        function pbNum(v) { const n = Number(v); return isFinite(n) ? n : 0; }
        function pbMoney(v) { return pbNum(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
        function pbVal(id) { const e = document.getElementById(id); return e ? String(e.value || "").trim() : ""; }
        function pbSet(id, v) { const e = document.getElementById(id); if (e) e.value = v == null ? "" : v; }
        function pbStamp(rec, isNew) {
            const now = new Date().toISOString(), user = appState.currentUser ? appState.currentUser.username : "";
            if (isNew) { rec.createdAt = now; rec.createdBy = user; }
            rec.updatedAt = now; rec.updatedBy = user;
        }
        function pbToday() { const t = new Date(); return t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") + "-" + String(t.getDate()).padStart(2, "0"); }
        function pbPill(text, style) { return `<span class="inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold border" style="${style || "background:#f8fafc;color:#334155;border-color:#e2e8f0"}">${escapeHtml(text)}</span>`; }
        function pbCard(label, value, sub, color) {
            return `<div class="bg-white rounded-xl border border-slate-200 p-4"><div class="text-xs text-slate-500">${escapeHtml(label)}</div><div class="text-2xl font-extrabold mt-1 truncate" style="color:${color}" title="${escapeHtml(String(value))}">${escapeHtml(String(value))}</div><div class="text-[10px] text-slate-400 mt-0.5">${escapeHtml(sub || "")}</div></div>`;
        }
        function closePbModal(id) { const m = document.getElementById(id); if (m) m.classList.add("hidden"); }
        function pbCategoryUsage(catId) {
            const list = pbData().assignments.filter(a => a.categoryId === catId);
            return { count: list.length, total: list.reduce((s, a) => s + pbNum(a.amount), 0) };
        }

        // Patients with a Completed appointment in Patient Scheduling (any month). Name and disease come from the
        // appointment, or from Patients Pipeline when the appointment leaves them blank.
        function pbCompletedPatients() {
            const map = new Map();
            Object.keys(appState.scheduling || {}).forEach(month => {
                const sheet = appState.scheduling[month];
                (sheet && Array.isArray(sheet.rows) ? sheet.rows : []).forEach(r => {
                    if (!r || String(r["Appointment Status"] || "").trim().toLowerCase() !== "completed") return;
                    const code = String(r["Patient Code"] || "").trim();
                    if (!code) return;
                    const k = code.toUpperCase();
                    const e = map.get(k) || { code: code, name: "", disease: "" };
                    if (!e.name) e.name = String(r["Patient Name"] || "").trim();
                    if (!e.disease) e.disease = String(r["Disease"] || "").trim();
                    map.set(k, e);
                });
            });
            map.forEach(e => {
                if (e.name && e.disease) return;
                let p = null;
                try { p = typeof findPatient === "function" ? findPatient(e.code) : null; } catch (err) { p = null; }
                if (p) { if (!e.name) e.name = p.patientName || ""; if (!e.disease) e.disease = p.disease || ""; }
            });
            return Array.from(map.values()).sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true, sensitivity: "base" }));
        }

        // ---------- sorting (click a column header; click again to reverse) ----------
        function pbSortRows(rows, table, getters) {
            const s = pbSort[table], g = getters[s.key];
            if (!g) return rows;
            const dir = s.dir === "asc" ? 1 : -1;
            return rows.slice().sort((a, b) => {
                const x = g(a), y = g(b);
                if (typeof x === "number" && typeof y === "number") return (x - y) * dir;
                return String(x == null ? "" : x).localeCompare(String(y == null ? "" : y), undefined, { numeric: true, sensitivity: "base" }) * dir;
            });
        }
        function pbHeader(table, cols) {
            const s = pbSort[table];
            return "<tr>" + cols.map(c => {
                if (!c.key) return `<th class="px-4 py-2.5"></th>`;
                const on = s.key === c.key;
                const arrow = on ? (s.dir === "asc" ? "\u25B2" : "\u25BC") : "\u21C5";
                return `<th class="px-4 py-2.5 ${c.right ? "text-right" : "text-left"} whitespace-nowrap cursor-pointer select-none hover:bg-slate-700" onclick="pbSetSort('${table}','${c.key}')" title="Sort by ${escapeHtml(c.label)}">${escapeHtml(c.label)} <span style="opacity:${on ? 1 : 0.4}">${arrow}</span></th>`;
            }).join("") + "</tr>";
        }
        function pbSetSort(table, key) {
            const s = pbSort[table];
            if (s.key === key) s.dir = s.dir === "asc" ? "desc" : "asc";
            else { s.key = key; s.dir = (key === "date" || key === "amount" || key === "count" || key === "total" || key === "msl") ? "desc" : "asc"; }
            if (table === "categories") renderPbCategories(); else renderPbAssignments();
        }
        function pbRowActions(kind, id) {
            const b = "px-2 py-1 rounded-md text-[11px] font-bold";
            const view = kind === "as" ? `<button type="button" title="View" onclick="openPbAssignModal('${id}', true)" class="${b} bg-slate-100 text-slate-700 hover:bg-slate-200"><i class="fa-solid fa-eye"></i></button>` : "";
            return `<div class="flex gap-1.5 justify-end whitespace-nowrap">${view}
                <button type="button" title="Edit" data-perm="patientBenefits:edit" onclick="${kind === "cat" ? "openPbCategoryModal" : "openPbAssignModal"}('${id}')" class="${b} bg-slate-100 text-slate-700 hover:bg-slate-200${pv("patientBenefits", "edit")}"><i class="fa-solid fa-pen"></i></button>
                <button type="button" title="Delete" data-perm="patientBenefits:delete" onclick="pbDelete('${kind}','${id}')" class="${b}${pv("patientBenefits", "delete")}" style="background:#fff1f2;color:#be123c"><i class="fa-solid fa-trash"></i></button>
            </div>`;
        }

        // ---------- module & tabs ----------
        function renderPatientBenefitsModule() {
            pbData();
            pbTab = firstVisibleTab("patientBenefits", pbTab, PB_TABS.map(t => t.key));
            switchPbTab(pbTab);
        }
        function switchPbTab(tab) {
            pbTab = firstVisibleTab("patientBenefits", tab, PB_TABS.map(t => t.key));
            PB_TABS.forEach(t => {
                const btn = document.getElementById("pb-tab-" + t.key), panel = document.getElementById("pb-panel-" + t.key);
                const on = t.key === pbTab;
                if (btn) {
                    btn.className = "px-4 py-2 rounded-lg text-xs font-bold " + (on ? "text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200");
                    btn.style.background = on ? "#0f766e" : "";
                    btn.classList.toggle("perm-hidden", !tabVisible("patientBenefits", t.key));
                }
                if (panel) panel.classList.toggle("hidden", !on);
            });
            renderPbCurrentTab();
        }
        function renderPbCurrentTab() {
            if (pbTab === "categories") renderPbCategories(); else renderPbAssignments();
            if (typeof applyRolePermissions === "function") applyRolePermissions();
        }

        // ==================== BENEFITS CATEGORIES ====================
        const PB_CAT_GETTERS = {
            name: c => c.name || "", amount: c => pbNum(c.amount), description: c => c.description || "",
            count: c => pbCategoryUsage(c.id).count, total: c => pbCategoryUsage(c.id).total
        };
        function pbFilteredCategories() {
            const q = pbVal("pb-cat-search").toLowerCase(), use = pbVal("pb-cat-usage");
            const rows = pbData().categories.filter(c => {
                if (q && !((c.name || "") + " " + (c.description || "")).toLowerCase().includes(q)) return false;
                if (use) { const n = pbCategoryUsage(c.id).count; if (use === "used" ? !n : n) return false; }
                return true;
            });
            return pbSortRows(rows, "categories", PB_CAT_GETTERS);
        }
        function renderPbCategories() {
            const d = pbData(), all = d.categories;
            const avg = all.length ? all.reduce((s, c) => s + pbNum(c.amount), 0) / all.length : 0;
            let top = null, topN = 0;
            all.forEach(c => { const n = pbCategoryUsage(c.id).count; if (n > topN) { topN = n; top = c; } });
            const cards = document.getElementById("pb-cat-cards");
            if (cards) cards.innerHTML =
                pbCard("Benefit types", all.length, "in the catalogue", "#0f766e") +
                pbCard("Average amount (JOD)", all.length ? pbMoney(avg) : "\u2014", "per benefit type", "#6d28d9") +
                pbCard("Assigned", d.assignments.length, "patient benefits", "#0369a1") +
                pbCard("Most used", top ? top.name : "\u2014", top ? topN + " assignment" + (topN === 1 ? "" : "s") : "none assigned yet", "#047857");
            const head = document.getElementById("pb-cat-thead");
            if (head) head.innerHTML = pbHeader("categories", [
                { key: "name", label: "Benefit Type" }, { key: "amount", label: "Amount (JOD)", right: true }, { key: "description", label: "Description" },
                { key: "count", label: "Times Assigned", right: true }, { key: "total", label: "Total Assigned (JOD)", right: true }, {}]);
            const rows = pbFilteredCategories();
            const tbody = document.getElementById("pb-cat-tbody");
            if (!tbody) return;
            if (!rows.length) {
                tbody.innerHTML = `<tr><td colspan="6" class="px-4 py-8 text-center text-slate-500">${all.length ? "No benefit types match the current filters." : "No benefit types yet. Click Add Benefit Type to add the first one."}</td></tr>`;
                return;
            }
            tbody.innerHTML = rows.map(c => {
                const u = pbCategoryUsage(c.id);
                return `<tr ondblclick="if(canDo('patientBenefits','edit')) openPbCategoryModal('${c.id}')" class="hover:bg-slate-50/90 cursor-pointer">
                    <td class="px-4 py-3 font-bold text-slate-900">${escapeHtml(c.name || "")}</td>
                    <td class="px-4 py-3 text-right font-mono font-bold">${pbMoney(c.amount)}</td>
                    <td class="px-4 py-3 text-slate-600 whitespace-pre-line">${escapeHtml(c.description || "")}</td>
                    <td class="px-4 py-3 text-right">${u.count}</td>
                    <td class="px-4 py-3 text-right font-mono">${pbMoney(u.total)}</td>
                    <td class="px-4 py-3">${pbRowActions("cat", c.id)}</td></tr>`;
            }).join("");
        }
        function openPbCategoryModal(id) {
            const c = id ? pbData().categories.find(x => x.id === id) : null;
            if (id && !c) return;
            if (!canDo("patientBenefits", c ? "edit" : "add")) { showToast("Your role does not allow this in Patients Benefits.", "amber"); return; }
            document.getElementById("pb-category-modal-title").textContent = c ? "Edit Benefit Type" : "Add Benefit Type";
            pbSet("pb-c-id", c ? c.id : "");
            pbSet("pb-c-name", c ? c.name : "");
            pbSet("pb-c-amount", c ? c.amount : "");
            pbSet("pb-c-desc", c ? c.description : "");
            document.getElementById("pb-c-note").classList.toggle("hidden", !(c && pbCategoryUsage(c.id).count));
            document.getElementById("pb-category-modal").classList.remove("hidden");
        }
        function savePbCategory(e) {
            if (e) e.preventDefault();
            const id = pbVal("pb-c-id");
            if (!canDo("patientBenefits", id ? "edit" : "add")) { showToast("Your role does not allow this in Patients Benefits.", "amber"); return; }
            const name = pbVal("pb-c-name"), amountRaw = pbVal("pb-c-amount"), amount = pbNum(amountRaw);
            if (!name) { showToast("Enter the benefit type.", "amber"); return; }
            if (amountRaw === "" || amount < 0) { showToast("Enter the amount (0 or more).", "amber"); return; }
            const d = pbData();
            if (d.categories.some(c => c.id !== id && String(c.name || "").trim().toLowerCase() === name.toLowerCase())) { showToast("This benefit type already exists.", "amber"); return; }
            const c = id ? d.categories.find(x => x.id === id) : { id: pbId("pbc") };
            if (!c) return;
            const before = id ? { name: c.name, amount: c.amount } : null;
            Object.assign(c, { name: name, amount: Math.round(amount * 100) / 100, description: pbVal("pb-c-desc") });
            pbStamp(c, !id);
            if (!id) d.categories.push(c);
            // Assigned benefits show the type's current name (their amounts stay as given).
            d.assignments.forEach(a => { if (a.categoryId === c.id) a.categoryName = c.name; });
            saveToLocalStorage();
            logAudit(PB_MODULE, id ? "Update" : "Create", (id ? "Updated" : "Added") + " benefit type " + c.name + " (JOD " + pbMoney(c.amount) + ")" +
                (before && (before.name !== c.name || pbNum(before.amount) !== c.amount) ? " (was " + before.name + ", JOD " + pbMoney(before.amount) + ")" : ""), { entity: c.name });
            closePbModal("pb-category-modal");
            showToast("Benefit type saved.", "emerald");
            renderPbCurrentTab();
        }

        // ==================== PATIENTS BENEFITS ====================
        const PB_AS_GETTERS = {
            patientCode: a => a.patientCode || "", patientName: a => a.patientName || "", disease: a => a.disease || "",
            categoryName: a => a.categoryName || "", amount: a => pbNum(a.amount), status: a => a.status || "", msl: a => (a.mslTests ? 1 : 0), date: a => a.date || "", notes: a => a.notes || ""
        };
        function pbFilteredAssignments() {
            const q = pbVal("pb-as-search").toLowerCase(), cat = pbVal("pb-as-category"), st = pbVal("pb-as-status"), dis = pbVal("pb-as-disease"), msl = pbVal("pb-as-msl");
            const from = pbVal("pb-as-from"), to = pbVal("pb-as-to");
            const rows = pbData().assignments.filter(a => {
                if (cat && a.categoryId !== cat) return false;
                if (st && a.status !== st) return false;
                if (dis && a.disease !== dis) return false;
                if (msl && (msl === "done") !== !!a.mslTests) return false;
                if (from && (!a.date || a.date < from)) return false;
                if (to && (!a.date || a.date > to)) return false;
                if (q && ![a.patientCode, a.patientName, a.disease, a.categoryName, a.notes, a.status].join(" ").toLowerCase().includes(q)) return false;
                return true;
            });
            return pbSortRows(rows, "assignments", PB_AS_GETTERS);
        }
        function pbFillSelect(id, options) {
            const sel = document.getElementById(id);
            if (!sel) return;
            const cur = sel.value;
            sel.innerHTML = options.map(o => `<option value="${escapeHtml(o[0])}">${escapeHtml(o[1])}</option>`).join("");
            if (options.some(o => o[0] === cur)) sel.value = cur;
        }
        function renderPbAssignments() {
            const d = pbData(), all = d.assignments;
            pbFillSelect("pb-as-category", [["", "All benefit types"]].concat(d.categories.slice().sort((a, b) => String(a.name).localeCompare(String(b.name))).map(c => [c.id, c.name])));
            const diseases = Array.from(new Set(all.map(a => a.disease).filter(Boolean))).sort();
            pbFillSelect("pb-as-disease", [["", "All diseases"]].concat(diseases.map(x => [x, x])));
            const sum = list => list.reduce((s, a) => s + pbNum(a.amount), 0);
            const done = all.filter(a => a.status === "Completed"), pend = all.filter(a => a.status !== "Completed");
            const patients = new Set(all.map(a => String(a.patientCode || "").toUpperCase()).filter(Boolean)).size;
            const cards = document.getElementById("pb-as-cards");
            if (cards) cards.innerHTML =
                pbCard("Patients", patients, "with at least one benefit", "#0f766e") +
                pbCard("Benefits assigned", all.length, "all statuses", "#0369a1") +
                pbCard("Completed (JOD)", pbMoney(sum(done)), done.length + " benefit" + (done.length === 1 ? "" : "s"), "#047857") +
                pbCard("Pending (JOD)", pbMoney(sum(pend)), pend.length + " benefit" + (pend.length === 1 ? "" : "s"), "#b45309") +
                pbCard("Total (JOD)", pbMoney(sum(all)), "completed + pending", "#6d28d9");
            const head = document.getElementById("pb-as-thead");
            if (head) head.innerHTML = pbHeader("assignments", [
                { key: "patientCode", label: "Patient Code" }, { key: "patientName", label: "Patient Name" }, { key: "disease", label: "Disease" },
                { key: "categoryName", label: "Benefit Type" }, { key: "amount", label: "Amount (JOD)", right: true }, { key: "status", label: "Status" },
                { key: "msl", label: "MSL Tests" }, { key: "date", label: "Date" }, { key: "notes", label: "Notes" }, {}]);
            const rows = pbFilteredAssignments();
            const tbody = document.getElementById("pb-as-tbody");
            if (!tbody) return;
            if (!rows.length) {
                tbody.innerHTML = `<tr><td colspan="10" class="px-4 py-8 text-center text-slate-500">${all.length ? "No benefits match the current filters." : "No benefits assigned yet. Click Assign Benefit to add the first one."}</td></tr>`;
                return;
            }
            tbody.innerHTML = rows.map(a => `<tr ondblclick="openPbAssignModal('${a.id}', !canDo('patientBenefits','edit'))" class="hover:bg-slate-50/90 cursor-pointer">
                    <td class="px-4 py-3 font-mono font-extrabold text-indigo-700">${escapeHtml(a.patientCode || "")}</td>
                    <td class="px-4 py-3">${escapeHtml(a.patientName || "")}</td>
                    <td class="px-4 py-3">${escapeHtml(a.disease || "")}</td>
                    <td class="px-4 py-3 font-semibold">${escapeHtml(a.categoryName || "")}</td>
                    <td class="px-4 py-3 text-right font-mono font-bold">${pbMoney(a.amount)}</td>
                    <td class="px-4 py-3">${pbPill(a.status || "", PB_STATUS_STYLE[a.status])}</td>
                    <td class="px-4 py-3">${a.mslTests ? pbPill("\u2713 Done", "background:#ecfdf5;color:#047857;border-color:#a7f3d0") : pbPill("Not done", "background:#f1f5f9;color:#64748b;border-color:#cbd5e1")}</td>
                    <td class="px-4 py-3 font-mono whitespace-nowrap">${escapeHtml(a.date || "")}</td>
                    <td class="px-4 py-3 text-slate-600 whitespace-pre-line">${escapeHtml(a.notes || "")}</td>
                    <td class="px-4 py-3">${pbRowActions("as", a.id)}</td></tr>`).join("");
        }
        function pbStatusPicker(value) {
            const form = document.getElementById("pb-assign-form");
            if (form && form.dataset.viewOnly && document.getElementById("pb-a-status").value) return;
            pbSet("pb-a-status", value);
            document.getElementById("pb-a-status-picker").innerHTML = PB_STATUSES.map(s =>
                `<button type="button" onclick="pbStatusPicker('${s}')" class="px-4 py-2 rounded-lg border text-xs font-bold" style="${s === value ? PB_STATUS_STYLE[s] : "background:#fff;border-color:#e2e8f0;color:#64748b"}">${s}</button>`).join("");
        }
        function pbAssignPatientChanged() {
            const sel = document.getElementById("pb-a-patient"), opt = sel.options[sel.selectedIndex];
            pbSet("pb-a-name", opt ? opt.dataset.name || "" : "");
        }
        function pbAssignCategoryChanged() {
            const c = pbData().categories.find(x => x.id === pbVal("pb-a-category"));
            if (c) pbSet("pb-a-amount", pbNum(c.amount).toFixed(2));
        }
        function openPbAssignModal(id, viewOnly) {
            const d = pbData();
            const a = id ? d.assignments.find(x => x.id === id) : null;
            if (id && !a) return;
            if (!a) viewOnly = false;
            if (!viewOnly && !canDo("patientBenefits", a ? "edit" : "add")) { showToast("Your role does not allow this in Patients Benefits.", "amber"); return; }
            if (!a && !d.categories.length) { showToast("Add a benefit type in Benefits Categories first.", "amber"); switchPbTab("categories"); return; }
            document.getElementById("pb-assign-modal-title").textContent = viewOnly ? "Patient Benefit" : (a ? "Edit Patient Benefit" : "Assign Benefit");
            const form = document.getElementById("pb-assign-form");
            form.dataset.viewOnly = "";
            pbSet("pb-a-status", "");
            pbSet("pb-a-id", a ? a.id : "");
            // One entry per patient: patients who already have one are not offered again (the entry being edited keeps its patient).
            const taken = new Set(d.assignments.filter(x => !a || x.id !== a.id).map(x => String(x.patientCode || "").trim().toUpperCase()));
            const pts = pbCompletedPatients().filter(p => !taken.has(p.code.toUpperCase()));
            if (a && !pts.some(p => p.code.toUpperCase() === String(a.patientCode).toUpperCase())) pts.unshift({ code: a.patientCode, name: a.patientName, disease: a.disease });
            const sel = document.getElementById("pb-a-patient");
            sel.innerHTML = `<option value="">${pts.length ? "Select patient" : "No patients left: every patient with a Completed appointment already has an entry"}</option>` +
                pts.map(p => `<option value="${escapeHtml(p.code)}" data-name="${escapeHtml(p.name)}" data-disease="${escapeHtml(p.disease)}">${escapeHtml(p.code + (p.name ? " \u00b7 " + p.name : ""))}</option>`).join("");
            sel.value = a ? (pts.find(p => p.code.toUpperCase() === String(a.patientCode).toUpperCase()) || {}).code || "" : "";
            pbAssignPatientChanged();
            if (a && !pbVal("pb-a-name")) pbSet("pb-a-name", a.patientName);
            const cats = d.categories.slice().sort((x, y) => String(x.name).localeCompare(String(y.name)));
            const csel = document.getElementById("pb-a-category");
            csel.innerHTML = `<option value="">Select benefit type</option>` + cats.map(c => `<option value="${c.id}">${escapeHtml(c.name + " \u00b7 JOD " + pbMoney(c.amount))}</option>`).join("");
            csel.value = a ? a.categoryId || "" : "";
            pbSet("pb-a-amount", a ? pbNum(a.amount).toFixed(2) : "");
            pbStatusPicker(a ? a.status : "Pending");
            pbSet("pb-a-date", a ? a.date : pbToday());
            pbSet("pb-a-notes", a ? a.notes : "");
            document.getElementById("pb-a-msl").checked = !!(a && a.mslTests);
            // View: everything read-only and no Save.
            form.querySelectorAll("input, select, textarea").forEach(el => { if (el.type !== "hidden" && el.id !== "pb-a-name") el.disabled = !!viewOnly; });
            form.querySelectorAll("#pb-a-status-picker button").forEach(b => { b.disabled = !!viewOnly; });
            document.getElementById("pb-a-save").classList.toggle("hidden", !!viewOnly);
            form.dataset.viewOnly = viewOnly ? "1" : "";
            document.getElementById("pb-assign-modal").classList.remove("hidden");
        }
        function savePbAssignment(e) {
            if (e) e.preventDefault();
            const id = pbVal("pb-a-id");
            if (!canDo("patientBenefits", id ? "edit" : "add")) { showToast("Your role does not allow this in Patients Benefits.", "amber"); return; }
            const sel = document.getElementById("pb-a-patient"), opt = sel.options[sel.selectedIndex];
            if (!sel.value || !opt) { showToast("Select the patient.", "amber"); return; }
            const d = pbData();
            if (d.assignments.some(x => x.id !== id && String(x.patientCode || "").trim().toUpperCase() === sel.value.trim().toUpperCase())) {
                showToast(sel.value + " already has a benefit entry. Edit that entry instead.", "amber"); return;
            }
            const c = d.categories.find(x => x.id === pbVal("pb-a-category"));
            if (!c) { showToast("Select the benefit type.", "amber"); return; }
            const amountRaw = pbVal("pb-a-amount"), amount = pbNum(amountRaw);
            if (amountRaw === "" || amount < 0) { showToast("Enter the amount (0 or more).", "amber"); return; }
            const status = PB_STATUSES.includes(pbVal("pb-a-status")) ? pbVal("pb-a-status") : "Pending";
            const a = id ? d.assignments.find(x => x.id === id) : { id: pbId("pba") };
            if (!a) return;
            const before = id ? { status: a.status, amount: a.amount, cat: a.categoryName, msl: !!a.mslTests } : null;
            const mslTests = !!document.getElementById("pb-a-msl").checked;
            Object.assign(a, {
                patientCode: sel.value, patientName: opt.dataset.name || (id ? a.patientName : "") || "", disease: opt.dataset.disease || (id ? a.disease : "") || "",
                categoryId: c.id, categoryName: c.name, amount: Math.round(amount * 100) / 100, status: status, mslTests: mslTests, date: pbVal("pb-a-date"), notes: pbVal("pb-a-notes")
            });
            pbStamp(a, !id);
            if (!id) d.assignments.push(a);
            saveToLocalStorage();
            let detail = (id ? "Updated" : "Assigned") + " " + a.categoryName + " (JOD " + pbMoney(a.amount) + ", " + a.status + ", MSL tests " + (a.mslTests ? "done" : "not done") + ") for " + a.patientCode;
            if (before && before.status !== a.status) detail += " (status " + before.status + " \u2192 " + a.status + ")";
            if (before && before.msl !== a.mslTests) detail += " (MSL tests " + (before.msl ? "done" : "not done") + " \u2192 " + (a.mslTests ? "done" : "not done") + ")";
            logAudit(PB_MODULE, id ? "Update" : "Create", detail, { entity: a.patientCode });
            closePbModal("pb-assign-modal");
            showToast("Patient benefit saved.", "emerald");
            renderPbCurrentTab();
        }

        // ==================== DELETE ====================
        function pbDelete(kind, id) {
            if (!canDo("patientBenefits", "delete")) { showToast("Your role does not allow deleting in Patients Benefits.", "amber"); return; }
            const d = pbData();
            if (kind === "cat") {
                const c = d.categories.find(x => x.id === id); if (!c) return;
                const n = pbCategoryUsage(id).count;
                if (n) { showToast(c.name + " is assigned to " + n + " patient benefit" + (n === 1 ? "" : "s") + " and cannot be deleted. You can still edit it.", "amber"); return; }
                askConfirm("Delete benefit type " + c.name + "?", () => {
                    d.categories = d.categories.filter(x => x.id !== id);
                    saveToLocalStorage();
                    logAudit(PB_MODULE, "Delete", "Deleted benefit type " + c.name + " (JOD " + pbMoney(c.amount) + ")", { entity: c.name });
                    renderPbCurrentTab();
                });
            } else {
                const a = d.assignments.find(x => x.id === id); if (!a) return;
                askConfirm("Delete " + a.categoryName + " (JOD " + pbMoney(a.amount) + ", " + a.status + ") for " + a.patientCode + "?", () => {
                    d.assignments = d.assignments.filter(x => x.id !== id);
                    saveToLocalStorage();
                    logAudit(PB_MODULE, "Delete", "Deleted " + a.categoryName + " (JOD " + pbMoney(a.amount) + ", " + a.status + ") for " + a.patientCode, { entity: a.patientCode });
                    renderPbCurrentTab();
                });
            }
        }

        // ==================== EXPORT ====================
        function exportPbExcel(kind) {
            if (typeof XLSX === "undefined") { showToast("Excel library unavailable.", "amber"); return; }
            let rows, name;
            if (kind === "categories") {
                name = "Benefits_Categories";
                rows = pbFilteredCategories().map(c => { const u = pbCategoryUsage(c.id); return { "Benefit Type": c.name, "Amount (JOD)": pbNum(c.amount), "Description": c.description || "", "Times Assigned": u.count, "Total Assigned (JOD)": Number(u.total.toFixed(2)) }; });
            } else {
                name = "Patients_Benefits";
                rows = pbFilteredAssignments().map(a => ({ "Patient Code": a.patientCode, "Patient Name": a.patientName || "", "Disease": a.disease || "", "Benefit Type": a.categoryName || "",
                    "Amount (JOD)": pbNum(a.amount), "Status": a.status || "", "MSL Tests Status": a.mslTests ? "Done" : "Not done", "Date": a.date || "", "Notes": a.notes || "" }));
            }
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.length ? rows : [{ "No records": "" }]), name.replace(/_/g, " "));
            XLSX.writeFile(wb, name + ".xlsx");
            logAudit(PB_MODULE, "Export", name.replace(/_/g, " ") + " exported to Excel (" + rows.length + " rows)");
            showToast("Export downloaded.", "emerald");
        }
