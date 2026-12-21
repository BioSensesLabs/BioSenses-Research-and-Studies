        // ==================== FIELD SERVICES ====================
        // Field service providers, surveys of home/hospital visits, and the transactions used to settle
        // payments with the providers. This module is self-contained: its data (appState.fieldServices)
        // is not read by any dashboard, report or other module.
        //   providers:    { id, name, pocName, pocMobile, rating (0-5), status, staff: [{ id, name, mobile }], comments, ... }
        //   surveys:      { id, visitKey, patientCode, patientName, visitDate, visitTime, visitModel, providerId, providerName,
        //                   staffId, staffName, ratings: { <question key>: 1-5 }, followUpNotes, sampleReceivingTime, sampleQualityNotes, ... }
        //   transactions: { id, surveyId, patientCode, providerId, providerName, visitDate, visitTime, amount, notes,
        //                   payments: [{ id, date, amount, method, reference }], ... }
        const FS_MODULE = "Field Services";
        const FS_TABS = [
            { key: "providers", label: "Field Services Providers" },
            { key: "surveys", label: "Field Services Survey" },
            { key: "transactions", label: "Financial Transactions" }
        ];
        const FS_RATING_LABELS = ["Not rated", "Very Poor", "Poor", "Average", "Very Good", "Excellent"];
        const FS_PROVIDER_STATUSES = ["Active", "Blocked", "On-Hold", "Cancelled"];
        const FS_PAYMENT_METHODS = ["Cash", "CliQ", "Bank Transfer", "Cheque"];
        const FS_QUESTIONS = [
            { key: "professionalism", label: "الاحترافية وحسن التعامل", rtl: true },
            { key: "punctuality", label: "الالتزام بالموعد", rtl: true },
            { key: "cleanliness", label: "النظافة والسلامة", rtl: true },
            { key: "samplingSkill", label: "المهارة في سحب العينات", rtl: true },
            { key: "overall", label: "الرضا العام", rtl: true },
            { key: "comfort", label: "الاهتمام براحة المريض", rtl: true },
            { key: "sampleQuality", label: "Quality Of Sample", rtl: false }
        ];
        const FS_STATUS_STYLE = {
            "Active": "background:#ecfdf5;color:#047857;border-color:#a7f3d0",
            "Blocked": "background:#fff1f2;color:#be123c;border-color:#fecdd3",
            "On-Hold": "background:#fef3c7;color:#92400e;border-color:#fcd34d",
            "Cancelled": "background:#f1f5f9;color:#64748b;border-color:#cbd5e1",
            "Paid": "background:#ecfdf5;color:#047857;border-color:#a7f3d0",
            "Partially paid": "background:#fef3c7;color:#92400e;border-color:#fcd34d",
            "Unpaid": "background:#fff1f2;color:#be123c;border-color:#fecdd3"
        };
        let fsTab = "providers";
        let fsDraftRatings = {};

        // ---------- data ----------
        function fsList(v) { return Array.isArray(v) ? v.filter(x => x && typeof x === "object") : (v && typeof v === "object" ? Object.keys(v).map(k => v[k]).filter(x => x && typeof x === "object") : []); }
        function normalizeFieldServices() {
            const d = appState.fieldServices && typeof appState.fieldServices === "object" ? appState.fieldServices : {};
            d.providers = fsList(d.providers);
            d.surveys = fsList(d.surveys);
            d.transactions = fsList(d.transactions);
            d.providers.forEach(p => { p.staff = fsList(p.staff); });
            d.surveys.forEach(s => { if (!s.ratings || typeof s.ratings !== "object") s.ratings = {}; });
            d.transactions.forEach(t => { t.payments = fsList(t.payments); });
            appState.fieldServices = d;
            return d;
        }
        function fsData() { return normalizeFieldServices(); }
        function fsId(prefix) { return prefix + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7); }
        function fsNum(v) { const n = Number(v); return isFinite(n) ? n : 0; }
        function fsMoney(v) { return fsNum(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
        function fsStamp(rec, isNew) {
            const now = new Date().toISOString(), user = appState.currentUser ? appState.currentUser.username : "";
            if (isNew) { rec.createdAt = now; rec.createdBy = user; }
            rec.updatedAt = now; rec.updatedBy = user;
        }
        function fsVal(id) { const e = document.getElementById(id); return e ? String(e.value || "").trim() : ""; }
        function fsSet(id, v) { const e = document.getElementById(id); if (e) e.value = v == null ? "" : v; }
        function fsPill(text, style) { return `<span class="inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold border" style="${style || "background:#f8fafc;color:#334155;border-color:#e2e8f0"}">${escapeHtml(text)}</span>`; }
        function fsStars(n, label) {
            const r = Math.max(0, Math.min(5, Math.round(fsNum(n))));
            let s = '<span class="inline-flex items-center gap-0.5 whitespace-nowrap">';
            for (let i = 1; i <= 5; i++) s += `<i class="fa-solid fa-star text-[11px]" style="color:${i <= r ? "#f59e0b" : "#cbd5e1"}"></i>`;
            return s + (label ? `<span class="text-[11px] font-semibold text-slate-600 ml-1.5">${escapeHtml(label)}</span>` : "") + "</span>";
        }
        function fsCard(label, value, sub, color) {
            return `<div class="bg-white rounded-xl border border-slate-200 p-4"><div class="text-xs text-slate-500">${escapeHtml(label)}</div><div class="text-2xl font-extrabold mt-1" style="color:${color}">${value}</div><div class="text-[10px] text-slate-400 mt-0.5">${escapeHtml(sub || "")}</div></div>`;
        }
        function fsRowActions(kind, id) {
            const b = "px-2 py-1 rounded-md text-[11px] font-bold";
            return `<div class="flex gap-1.5 justify-end whitespace-nowrap">
                <button type="button" title="View" onclick="fsOpen('${kind}','${id}',true)" class="${b} bg-slate-100 text-slate-700 hover:bg-slate-200"><i class="fa-solid fa-eye"></i></button>
                <button type="button" title="Edit" data-perm="fieldServices:edit" onclick="fsOpen('${kind}','${id}',false)" class="${b} bg-slate-100 text-slate-700 hover:bg-slate-200${pv("fieldServices", "edit")}"><i class="fa-solid fa-pen"></i></button>
                <button type="button" title="Delete" data-perm="fieldServices:delete" onclick="fsDelete('${kind}','${id}')" class="${b}${pv("fieldServices", "delete")}" style="background:#fff1f2;color:#be123c"><i class="fa-solid fa-trash"></i></button>
            </div>`;
        }
        function fsOpen(kind, id, viewOnly) {
            if (kind === "provider") openFsProviderModal(id, viewOnly);
            else if (kind === "survey") openFsSurveyModal(id, viewOnly);
            else openFsTxModal(id, viewOnly);
        }
        function closeFsModal(id) { const m = document.getElementById(id); if (m) m.classList.add("hidden"); }
        // View mode: every field read-only, no Save and no add/remove buttons.
        function fsSetViewMode(formId, saveId, viewOnly, extraButtons) {
            const form = document.getElementById(formId);
            form.querySelectorAll("input, select, textarea").forEach(el => {
                if (el.type === "hidden") return;
                if (el.dataset.fsLocked === "1") return;
                el.disabled = !!viewOnly;
            });
            const save = document.getElementById(saveId);
            if (save) save.classList.toggle("hidden", !!viewOnly);
            (extraButtons || []).forEach(id => { const b = document.getElementById(id); if (b) b.classList.toggle("hidden", !!viewOnly); });
            form.querySelectorAll("[data-fs-edit-only]").forEach(el => el.classList.toggle("hidden", !!viewOnly));
            form.dataset.viewOnly = viewOnly ? "1" : "";
        }
        function fsStatusOf(t) {
            const paid = fsPaid(t), amount = fsNum(t.amount);
            if (paid <= 0) return "Unpaid";
            return paid + 0.0001 >= amount ? "Paid" : "Partially paid";
        }
        function fsPaid(t) { return fsList(t && t.payments).reduce((a, p) => a + fsNum(p.amount), 0); }
        function fsSurveyAverage(s) {
            const vals = FS_QUESTIONS.map(q => fsNum(s && s.ratings && s.ratings[q.key])).filter(v => v > 0);
            return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
        }
        function fsProviderById(id) { return fsData().providers.find(p => p.id === id) || null; }
        function fsVisitText(date, time) { return [date, time].filter(Boolean).join(" "); }

        // ---------- module & tabs ----------
        function renderFieldServicesModule() {
            fsData();
            fsTab = firstVisibleTab("fieldServices", fsTab, FS_TABS.map(t => t.key));
            switchFsTab(fsTab);
        }
        function switchFsTab(tab) {
            fsTab = firstVisibleTab("fieldServices", tab, FS_TABS.map(t => t.key));
            FS_TABS.forEach(t => {
                const btn = document.getElementById("fs-tab-" + t.key), panel = document.getElementById("fs-panel-" + t.key);
                const on = t.key === fsTab;
                if (btn) {
                    btn.className = "px-4 py-2 rounded-lg text-xs font-bold " + (on ? "text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200");
                    btn.style.background = on ? "#0f766e" : "";
                    btn.classList.toggle("perm-hidden", !tabVisible("fieldServices", t.key));
                }
                if (panel) panel.classList.toggle("hidden", !on);
            });
            renderFsCurrentTab();
        }
        function renderFsCurrentTab() {
            if (fsTab === "providers") renderFsProviders();
            else if (fsTab === "surveys") renderFsSurveys();
            else renderFsTransactions();
            if (typeof applyRolePermissions === "function") applyRolePermissions();
        }

        // ==================== PROVIDERS ====================
        function fsFilteredProviders() {
            const q = fsVal("fs-prov-search").toLowerCase(), st = fsVal("fs-prov-status"), rt = fsVal("fs-prov-rating");
            return fsData().providers.filter(p => {
                if (st && p.status !== st) return false;
                if (rt !== "" && Math.round(fsNum(p.rating)) !== Number(rt)) return false;
                if (q) {
                    const hay = [p.name, p.pocName, p.pocMobile, p.status, p.comments].concat(fsList(p.staff).map(s => s.name + " " + s.mobile)).join(" ").toLowerCase();
                    if (!hay.includes(q)) return false;
                }
                return true;
            }).sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), undefined, { sensitivity: "base" }));
        }
        function renderFsProviders() {
            const all = fsData().providers, rows = fsFilteredProviders();
            const cnt = s => all.filter(p => p.status === s).length;
            const rated = all.filter(p => fsNum(p.rating) > 0);
            const avg = rated.length ? rated.reduce((a, p) => a + fsNum(p.rating), 0) / rated.length : 0;
            const staff = all.reduce((a, p) => a + fsList(p.staff).length, 0);
            const cards = document.getElementById("fs-prov-cards");
            if (cards) cards.innerHTML =
                fsCard("Providers", all.length, "all statuses", "#0f766e") +
                fsCard("Active", cnt("Active"), "can be selected in surveys", "#047857") +
                fsCard("On-Hold / Blocked", cnt("On-Hold") + cnt("Blocked"), cnt("On-Hold") + " on-hold \u00b7 " + cnt("Blocked") + " blocked \u00b7 " + cnt("Cancelled") + " cancelled", "#b45309") +
                fsCard("Staff members", staff, "across all providers", "#6d28d9") +
                fsCard("Average rating", rated.length ? avg.toFixed(1) + " / 5" : "\u2014", rated.length ? FS_RATING_LABELS[Math.round(avg)] : "no ratings yet", "#d97706");
            const tbody = document.getElementById("fs-prov-tbody");
            if (!tbody) return;
            if (!rows.length) {
                tbody.innerHTML = `<tr><td colspan="8" class="px-4 py-8 text-center text-slate-500">${all.length ? "No providers match the current filters." : "No providers yet. Click Add Provider to add the first one."}</td></tr>`;
                return;
            }
            tbody.innerHTML = rows.map(p => {
                const staff = fsList(p.staff);
                return `<tr ondblclick="fsOpen('provider','${p.id}',!canDo('fieldServices','edit'))" class="hover:bg-slate-50/90 cursor-pointer">
                    <td class="px-4 py-3 font-bold text-slate-900">${escapeHtml(p.name || "")}</td>
                    <td class="px-4 py-3">${escapeHtml(p.pocName || "")}</td>
                    <td class="px-4 py-3 font-mono whitespace-nowrap">${escapeHtml(p.pocMobile || "")}</td>
                    <td class="px-4 py-3">${fsNum(p.rating) > 0 ? fsStars(p.rating, FS_RATING_LABELS[Math.round(fsNum(p.rating))]) : '<span class="text-slate-300">\u2014</span>'}</td>
                    <td class="px-4 py-3">${fsPill(p.status || "", FS_STATUS_STYLE[p.status])}</td>
                    <td class="px-4 py-3"><div class="flex flex-wrap gap-1 max-w-[260px]">${staff.length ? staff.map(s => `<span title="${escapeHtml(s.mobile || "")}">${fsPill(s.name || "")}</span>`).join("") : '<span class="text-slate-300">\u2014</span>'}</div></td>
                    <td class="px-4 py-3 text-slate-600 whitespace-pre-line">${escapeHtml(p.comments || "")}</td>
                    <td class="px-4 py-3">${fsRowActions("provider", p.id)}</td></tr>`;
            }).join("");
        }

        function fsRatingPicker(containerId, hiddenId, value, onPick) {
            const box = document.getElementById(containerId);
            const v = Math.round(fsNum(value));
            fsSet(hiddenId, v || "");
            box.innerHTML = [1, 2, 3, 4, 5].map(n => {
                const on = n === v;
                return `<button type="button" data-fs-rate="${n}" class="px-2.5 py-1.5 rounded-lg border text-[11px] font-bold" style="${on ? "background:#fffbeb;border-color:#f59e0b;color:#92400e" : "background:#fff;border-color:#e2e8f0;color:#64748b"}">${fsStars(n)} <span class="ml-1">${FS_RATING_LABELS[n]}</span></button>`;
            }).join("");
            box.querySelectorAll("[data-fs-rate]").forEach(b => b.addEventListener("click", () => {
                if (b.closest("form").dataset.viewOnly) return;
                const n = Number(b.getAttribute("data-fs-rate"));
                fsRatingPicker(containerId, hiddenId, n === v ? 0 : n, onPick);
                if (onPick) onPick(n === v ? 0 : n);
            }));
        }
        function fsAddStaffRow(s) {
            const box = document.getElementById("fs-p-staff");
            const row = document.createElement("div");
            row.className = "flex gap-2 fs-staff-row";
            row.dataset.staffId = (s && s.id) || fsId("st");
            row.innerHTML = `<input type="text" placeholder="Name" class="table-input w-full fs-staff-name" value="${escapeHtml((s && s.name) || "")}">
                <input type="text" placeholder="Mobile Number" class="table-input w-full fs-staff-mobile" value="${escapeHtml((s && s.mobile) || "")}">
                <button type="button" data-fs-edit-only onclick="this.parentNode.remove()" class="px-3 rounded-lg" style="background:#fff1f2;color:#be123c" title="Remove"><i class="fa-solid fa-xmark"></i></button>`;
            box.appendChild(row);
        }
        function openFsProviderModal(id, viewOnly) {
            const p = id ? fsProviderById(id) : null;
            if (id && !p) return;
            if (!viewOnly && !canDo("fieldServices", p ? "edit" : "add")) { showToast("Your role does not allow this in Field Services.", "amber"); return; }
            document.getElementById("fs-provider-modal-title").textContent = viewOnly ? "Field Services Provider" : (p ? "Edit Field Services Provider" : "Add Field Services Provider");
            fsSet("fs-p-id", p ? p.id : "");
            fsSet("fs-p-name", p ? p.name : "");
            fsSet("fs-p-status", p ? p.status : "Active");
            fsSet("fs-p-poc", p ? p.pocName : "");
            fsSet("fs-p-mobile", p ? p.pocMobile : "");
            fsSet("fs-p-comments", p ? p.comments : "");
            document.getElementById("fs-p-staff").innerHTML = "";
            (p ? fsList(p.staff) : []).forEach(s => fsAddStaffRow(s));
            if (!p) fsAddStaffRow();
            fsRatingPicker("fs-p-rating-picker", "fs-p-rating", p ? p.rating : 0);
            fsSetViewMode("fs-provider-form", "fs-p-save", viewOnly, ["fs-p-add-staff"]);
            document.getElementById("fs-provider-modal").classList.remove("hidden");
        }
        function saveFsProvider(e) {
            if (e) e.preventDefault();
            const id = fsVal("fs-p-id");
            if (!canDo("fieldServices", id ? "edit" : "add")) { showToast("Your role does not allow this in Field Services.", "amber"); return; }
            const name = fsVal("fs-p-name");
            if (!name) { showToast("Enter the provider name.", "amber"); return; }
            const d = fsData();
            if (d.providers.some(p => p.id !== id && String(p.name || "").trim().toLowerCase() === name.toLowerCase())) { showToast("A provider with this name already exists.", "amber"); return; }
            const staff = Array.from(document.querySelectorAll("#fs-p-staff .fs-staff-row")).map(r => ({
                id: r.dataset.staffId,
                name: r.querySelector(".fs-staff-name").value.trim(),
                mobile: r.querySelector(".fs-staff-mobile").value.trim()
            })).filter(s => s.name || s.mobile);
            if (staff.some(s => !s.name)) { showToast("Each staff member needs a name.", "amber"); return; }
            const p = id ? fsProviderById(id) : { id: fsId("fsp") };
            if (!p) return;
            Object.assign(p, {
                name: name, status: fsVal("fs-p-status") || "Active", pocName: fsVal("fs-p-poc"), pocMobile: fsVal("fs-p-mobile"),
                rating: fsNum(fsVal("fs-p-rating")), staff: staff, comments: fsVal("fs-p-comments")
            });
            fsStamp(p, !id);
            if (!id) d.providers.push(p);
            // Keep names shown on surveys and transactions current.
            d.surveys.forEach(s => {
                if (s.providerId !== p.id) return;
                s.providerName = p.name;
                const st = staff.find(x => x.id === s.staffId);
                if (st) s.staffName = st.name;
            });
            d.transactions.forEach(t => { if (t.providerId === p.id) t.providerName = p.name; });
            saveToLocalStorage();
            logAudit(FS_MODULE, id ? "Update" : "Create", (id ? "Updated" : "Added") + " provider " + name + " (" + p.status + ", " + staff.length + " staff)", { entity: name });
            closeFsModal("fs-provider-modal");
            showToast("Provider saved.", "emerald");
            renderFsCurrentTab();
        }

        // ==================== SURVEYS ====================
        function fsVisitKey(code, date, time) { return [String(code || "").trim().toUpperCase(), String(date || "").trim(), String(time || "").trim()].join("|"); }
        // Home and Hospital visits in Patient Scheduling that are Scheduled or Confirmed.
        function fsEligibleVisits() {
            const out = [];
            Object.keys(appState.scheduling || {}).forEach(month => {
                const sheet = appState.scheduling[month];
                (sheet && Array.isArray(sheet.rows) ? sheet.rows : []).forEach(r => {
                    if (!r || !String(r["Patient Code"] || "").trim()) return;
                    const model = String(r["Visit Model"] || "").trim().toLowerCase();
                    const st = String(r["Appointment Status"] || "").trim().toLowerCase();
                    if (model !== "home visit" && model !== "hospital visit") return;
                    if (st !== "scheduled" && st !== "confirmed") return;
                    const v = {
                        patientCode: String(r["Patient Code"]).trim(), patientName: String(r["Patient Name"] || "").trim(),
                        visitDate: String(r["Visit Date"] || "").trim(), visitTime: String(r["Visit Time"] || "").trim(),
                        visitModel: String(r["Visit Model"] || "").trim(), status: String(r["Appointment Status"] || "").trim()
                    };
                    v.key = fsVisitKey(v.patientCode, v.visitDate, v.visitTime);
                    v.sort = typeof schedulingSortKey === "function" ? schedulingSortKey(r) : 0;
                    if (!out.some(x => x.key === v.key)) out.push(v);
                });
            });
            return out.sort((a, b) => a.patientCode.localeCompare(b.patientCode, undefined, { numeric: true }) || a.sort - b.sort);
        }
        function fsFilteredSurveys() {
            const q = fsVal("fs-sur-search").toLowerCase(), pr = fsVal("fs-sur-provider"), st = fsVal("fs-sur-staff");
            const from = fsVal("fs-sur-from"), to = fsVal("fs-sur-to");
            return fsData().surveys.filter(s => {
                if (pr && s.providerId !== pr) return false;
                if (st && String(s.staffName || "") !== st) return false;
                const iso = fsIsoDate(s.visitDate);
                if (from && (!iso || iso < from)) return false;
                if (to && (!iso || iso > to)) return false;
                if (q && ![s.patientCode, s.patientName, s.providerName, s.staffName, s.followUpNotes, s.sampleQualityNotes].join(" ").toLowerCase().includes(q)) return false;
                return true;
            }).sort((a, b) => String(fsIsoDate(b.visitDate) + b.visitTime).localeCompare(String(fsIsoDate(a.visitDate) + a.visitTime)));
        }
        // Visit dates in Patient Scheduling can be yyyy-mm-dd or dd/mm/yyyy.
        function fsIsoDate(d) {
            const s = String(d || "").trim(); let m;
            if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return m[1] + "-" + m[2].padStart(2, "0") + "-" + m[3].padStart(2, "0");
            if ((m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/))) return m[3] + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0");
            return "";
        }
        function fsFillSelect(id, options, keep) {
            const sel = document.getElementById(id);
            if (!sel) return;
            const cur = keep ? sel.value : "";
            sel.innerHTML = options.map(o => `<option value="${escapeHtml(o[0])}">${escapeHtml(o[1])}</option>`).join("");
            if (keep && options.some(o => o[0] === cur)) sel.value = cur;
        }
        function renderFsSurveys() {
            const d = fsData(), all = d.surveys;
            fsFillSelect("fs-sur-provider", [["", "All providers"]].concat(d.providers.map(p => [p.id, p.name])), true);
            const staffNames = Array.from(new Set(all.map(s => s.staffName).filter(Boolean))).sort();
            fsFillSelect("fs-sur-staff", [["", "All staff"]].concat(staffNames.map(n => [n, n])), true);
            const rows = fsFilteredSurveys();
            const avgs = all.map(fsSurveyAverage).filter(v => v > 0);
            const avg = avgs.length ? avgs.reduce((a, b) => a + b, 0) / avgs.length : 0;
            const byProv = {};
            all.forEach(s => { const a = fsSurveyAverage(s); if (a > 0) { const k = s.providerName || "\u2014"; (byProv[k] = byProv[k] || []).push(a); } });
            let best = "", bestAvg = 0;
            Object.keys(byProv).forEach(k => { const a = byProv[k].reduce((x, y) => x + y, 0) / byProv[k].length; if (a > bestAvg) { bestAvg = a; best = k; } });
            const low = all.filter(s => { const a = fsSurveyAverage(s); return a > 0 && a < 3; }).length;
            const cards = document.getElementById("fs-sur-cards");
            if (cards) cards.innerHTML =
                fsCard("Surveys", all.length, "home & hospital visits", "#0f766e") +
                fsCard("Average score", avgs.length ? avg.toFixed(1) + " / 5" : "\u2014", "all questions", "#d97706") +
                fsCard("Best provider", best ? escapeHtml(best) : "\u2014", best ? bestAvg.toFixed(1) + " average" : "no ratings yet", "#047857") +
                fsCard("Low scores", low, "survey average below 3", "#be123c");
            const tbody = document.getElementById("fs-sur-tbody");
            if (!tbody) return;
            if (!rows.length) {
                tbody.innerHTML = `<tr><td colspan="8" class="px-4 py-8 text-center text-slate-500">${all.length ? "No surveys match the current filters." : "No surveys yet. Click Add Survey to add the first one."}</td></tr>`;
                return;
            }
            tbody.innerHTML = rows.map(s => {
                const a = fsSurveyAverage(s);
                return `<tr ondblclick="fsOpen('survey','${s.id}',!canDo('fieldServices','edit'))" class="hover:bg-slate-50/90 cursor-pointer">
                    <td class="px-4 py-3 font-mono font-extrabold text-indigo-700">${escapeHtml(s.patientCode || "")}</td>
                    <td class="px-4 py-3">${escapeHtml(s.patientName || "")}</td>
                    <td class="px-4 py-3 font-mono whitespace-nowrap">${escapeHtml(fsVisitText(s.visitDate, s.visitTime))}</td>
                    <td class="px-4 py-3 font-semibold">${escapeHtml(s.providerName || "")}</td>
                    <td class="px-4 py-3">${escapeHtml(s.staffName || "")}</td>
                    <td class="px-4 py-3">${a > 0 ? fsStars(a, a.toFixed(1)) : '<span class="text-slate-300">\u2014</span>'}</td>
                    <td class="px-4 py-3 font-mono whitespace-nowrap">${escapeHtml(String(s.sampleReceivingTime || "").replace("T", " "))}</td>
                    <td class="px-4 py-3">${fsRowActions("survey", s.id)}</td></tr>`;
            }).join("");
        }
        function fsRenderSurveyRatings() {
            const box = document.getElementById("fs-s-ratings");
            box.innerHTML = FS_QUESTIONS.map(q => {
                const v = fsNum(fsDraftRatings[q.key]);
                return `<div class="px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100">
                    <div ${q.rtl ? 'dir="rtl"' : ""} class="text-sm font-bold text-slate-800">${escapeHtml(q.label)}</div>
                    <div class="flex flex-wrap gap-1.5">${[1, 2, 3, 4, 5].map(n => `<button type="button" data-q="${q.key}" data-n="${n}" class="fs-q-btn px-2 py-1 rounded-md border text-[11px] font-bold" style="${n === v ? "background:#fffbeb;border-color:#f59e0b;color:#92400e" : "background:#fff;border-color:#e2e8f0;color:#94a3b8"}">${FS_RATING_LABELS[n]}</button>`).join("")}</div></div>`;
            }).join("");
            box.querySelectorAll(".fs-q-btn").forEach(b => b.addEventListener("click", () => {
                if (document.getElementById("fs-survey-form").dataset.viewOnly) return;
                const k = b.getAttribute("data-q"), n = Number(b.getAttribute("data-n"));
                fsDraftRatings[k] = fsNum(fsDraftRatings[k]) === n ? 0 : n;
                fsRenderSurveyRatings();
            }));
            const a = fsSurveyAverage({ ratings: fsDraftRatings });
            document.getElementById("fs-s-average").innerHTML = a > 0 ? fsStars(a, a.toFixed(1) + " / 5") : '<span class="text-slate-400 text-xs font-semibold">No ratings yet</span>';
        }
        function fsSurveyProviderOptions(currentId) {
            // Active providers only; a survey keeps the provider it was saved with.
            return fsData().providers.filter(p => p.status === "Active" || p.id === currentId)
                .sort((a, b) => String(a.name).localeCompare(String(b.name)))
                .map(p => [p.id, p.name + (p.status !== "Active" ? " (" + p.status + ")" : "")]);
        }
        function fsSurveyProviderChanged(keepStaff) {
            const p = fsProviderById(fsVal("fs-s-provider"));
            const cur = keepStaff || "";
            const opts = [["", p ? "Select staff member" : "Select a provider first"]].concat(p ? fsList(p.staff).map(s => [s.id, s.name]) : []);
            fsFillSelect("fs-s-staff", opts, false);
            if (cur && opts.some(o => o[0] === cur)) fsSet("fs-s-staff", cur);
        }
        function fsSurveyVisitChanged() {
            const sel = document.getElementById("fs-s-visit");
            const opt = sel.options[sel.selectedIndex];
            fsSet("fs-s-name", opt ? opt.dataset.name || "" : "");
            fsSet("fs-s-visitdt", opt ? opt.dataset.when || "" : "");
        }
        function openFsSurveyModal(id, viewOnly) {
            const d = fsData();
            const s = id ? d.surveys.find(x => x.id === id) : null;
            if (id && !s) return;
            if (!viewOnly && !canDo("fieldServices", s ? "edit" : "add")) { showToast("Your role does not allow this in Field Services.", "amber"); return; }
            document.getElementById("fs-survey-modal-title").textContent = viewOnly ? "Field Services Survey" : (s ? "Edit Field Services Survey" : "Add Field Services Survey");
            fsSet("fs-s-id", s ? s.id : "");
            // Visits not surveyed yet (one survey per visit); the survey being edited keeps its own visit.
            const taken = new Set(d.surveys.filter(x => !s || x.id !== s.id).map(x => x.visitKey));
            const visits = fsEligibleVisits().filter(v => !taken.has(v.key));
            if (s && !visits.some(v => v.key === s.visitKey)) visits.unshift({ key: s.visitKey, patientCode: s.patientCode, patientName: s.patientName, visitDate: s.visitDate, visitTime: s.visitTime, visitModel: s.visitModel, status: "saved" });
            const sel = document.getElementById("fs-s-visit");
            sel.innerHTML = `<option value="">${visits.length ? "Select patient" : "No Scheduled or Confirmed home/hospital visits to survey"}</option>` + visits.map(v =>
                `<option value="${escapeHtml(v.key)}" data-code="${escapeHtml(v.patientCode)}" data-name="${escapeHtml(v.patientName)}" data-date="${escapeHtml(v.visitDate)}" data-time="${escapeHtml(v.visitTime)}" data-model="${escapeHtml(v.visitModel)}" data-when="${escapeHtml(fsVisitText(v.visitDate, v.visitTime))}">${escapeHtml(v.patientCode + " \u00b7 " + fsVisitText(v.visitDate, v.visitTime) + " \u00b7 " + v.visitModel + (v.status && v.status !== "saved" ? " \u00b7 " + v.status : ""))}</option>`).join("");
            sel.value = s ? s.visitKey : "";
            fsSurveyVisitChanged();
            if (s) { fsSet("fs-s-name", s.patientName); fsSet("fs-s-visitdt", fsVisitText(s.visitDate, s.visitTime)); }
            fsFillSelect("fs-s-provider", [["", "Select provider"]].concat(fsSurveyProviderOptions(s && s.providerId)), false);
            fsSet("fs-s-provider", s ? s.providerId : "");
            fsSurveyProviderChanged(s ? s.staffId : "");
            if (s && s.staffId && fsVal("fs-s-staff") !== s.staffId && s.staffName) {
                // Staff member no longer listed under the provider: keep the saved name.
                const o = document.createElement("option"); o.value = s.staffId; o.textContent = s.staffName; document.getElementById("fs-s-staff").appendChild(o); fsSet("fs-s-staff", s.staffId);
            }
            fsSet("fs-s-received", s ? s.sampleReceivingTime : "");
            fsSet("fs-s-followup", s ? s.followUpNotes : "");
            fsSet("fs-s-qnotes", s ? s.sampleQualityNotes : "");
            fsDraftRatings = Object.assign({}, s ? s.ratings : {});
            fsRenderSurveyRatings();
            fsSetViewMode("fs-survey-form", "fs-s-save", viewOnly);
            document.getElementById("fs-survey-modal").classList.remove("hidden");
        }
        function saveFsSurvey(e) {
            if (e) e.preventDefault();
            const id = fsVal("fs-s-id");
            if (!canDo("fieldServices", id ? "edit" : "add")) { showToast("Your role does not allow this in Field Services.", "amber"); return; }
            const sel = document.getElementById("fs-s-visit");
            const opt = sel.options[sel.selectedIndex];
            if (!sel.value || !opt) { showToast("Select the patient.", "amber"); return; }
            const providerId = fsVal("fs-s-provider");
            const provider = fsProviderById(providerId);
            if (!provider) { showToast("Select the field services provider.", "amber"); return; }
            const d = fsData();
            if (d.surveys.some(x => x.id !== id && x.visitKey === sel.value)) { showToast("This visit already has a survey.", "amber"); return; }
            const staffSel = document.getElementById("fs-s-staff");
            const staffId = staffSel.value;
            const staffName = staffId ? (staffSel.options[staffSel.selectedIndex] || {}).textContent || "" : "";
            const s = id ? d.surveys.find(x => x.id === id) : { id: fsId("fss") };
            if (!s) return;
            const ratings = {};
            FS_QUESTIONS.forEach(q => { const v = fsNum(fsDraftRatings[q.key]); if (v > 0) ratings[q.key] = v; });
            Object.assign(s, {
                visitKey: sel.value, patientCode: opt.dataset.code, patientName: opt.dataset.name || "", visitDate: opt.dataset.date || "",
                visitTime: opt.dataset.time || "", visitModel: opt.dataset.model || "",
                providerId: provider.id, providerName: provider.name, staffId: staffId, staffName: staffName,
                ratings: ratings, followUpNotes: fsVal("fs-s-followup"), sampleReceivingTime: fsVal("fs-s-received"), sampleQualityNotes: fsVal("fs-s-qnotes")
            });
            fsStamp(s, !id);
            if (!id) d.surveys.push(s);
            // The transaction for this visit follows the survey's provider and visit.
            d.transactions.forEach(t => {
                if (t.surveyId !== s.id) return;
                Object.assign(t, { patientCode: s.patientCode, providerId: s.providerId, providerName: s.providerName, visitDate: s.visitDate, visitTime: s.visitTime });
            });
            saveToLocalStorage();
            const a = fsSurveyAverage(s);
            logAudit(FS_MODULE, id ? "Update" : "Create", (id ? "Updated" : "Added") + " survey for " + s.patientCode + " (" + fsVisitText(s.visitDate, s.visitTime) + ", " + s.providerName + (a ? ", average " + a.toFixed(1) : "") + ")", { entity: s.patientCode });
            closeFsModal("fs-survey-modal");
            showToast("Survey saved.", "emerald");
            renderFsCurrentTab();
        }

        // ==================== TRANSACTIONS ====================
        function fsFilteredTransactions() {
            const q = fsVal("fs-tx-search").toLowerCase(), pr = fsVal("fs-tx-provider"), st = fsVal("fs-tx-status");
            return fsData().transactions.filter(t => {
                if (pr && t.providerId !== pr) return false;
                if (st && fsStatusOf(t) !== st) return false;
                if (q && ![t.patientCode, t.providerName, t.notes].concat(fsList(t.payments).map(p => p.reference + " " + p.method)).join(" ").toLowerCase().includes(q)) return false;
                return true;
            }).sort((a, b) => String(fsIsoDate(b.visitDate) + b.visitTime).localeCompare(String(fsIsoDate(a.visitDate) + a.visitTime)));
        }
        function renderFsTransactions() {
            const d = fsData(), all = d.transactions;
            fsFillSelect("fs-tx-provider", [["", "All providers"]].concat(d.providers.map(p => [p.id, p.name])), true);
            const charged = all.reduce((a, t) => a + fsNum(t.amount), 0);
            const paid = all.reduce((a, t) => a + fsPaid(t), 0);
            const payCount = all.reduce((a, t) => a + fsList(t.payments).length, 0);
            const open = all.filter(t => fsStatusOf(t) !== "Paid").length;
            const provs = {};
            all.forEach(t => {
                const k = t.providerId || t.providerName || "\u2014";
                const p = provs[k] || (provs[k] = { name: t.providerName || "\u2014", visits: 0, charged: 0, paid: 0 });
                p.visits++; p.charged += fsNum(t.amount); p.paid += fsPaid(t);
            });
            const provList = Object.keys(provs).map(k => provs[k]).sort((a, b) => (b.charged - b.paid) - (a.charged - a.paid) || a.name.localeCompare(b.name));
            const cards = document.getElementById("fs-tx-cards");
            if (cards) cards.innerHTML =
                fsCard("Total charged (JOD)", fsMoney(charged), all.length + " transaction" + (all.length === 1 ? "" : "s"), "#0f766e") +
                fsCard("Total paid (JOD)", fsMoney(paid), payCount + " payment" + (payCount === 1 ? "" : "s"), "#047857") +
                fsCard("Outstanding (JOD)", fsMoney(charged - paid), open + " transaction" + (open === 1 ? "" : "s") + " not fully paid", "#be123c") +
                fsCard("Providers", provList.length, "with transactions", "#6d28d9");
            const pt = document.getElementById("fs-tx-provider-tbody");
            if (pt) {
                pt.innerHTML = provList.length ? provList.map(p => {
                    const out = p.charged - p.paid, pct = p.charged > 0 ? Math.min(100, Math.round(p.paid / p.charged * 100)) : 0;
                    return `<tr><td class="px-4 py-2.5 font-bold">${escapeHtml(p.name)}</td><td class="px-4 py-2.5">${p.visits}</td>
                        <td class="px-4 py-2.5 text-right font-mono font-bold">${fsMoney(p.charged)}</td>
                        <td class="px-4 py-2.5 text-right font-mono font-bold" style="color:#047857">${fsMoney(p.paid)}</td>
                        <td class="px-4 py-2.5 text-right font-mono font-extrabold" style="color:${out > 0.0001 ? "#be123c" : "#94a3b8"}">${fsMoney(out)}</td>
                        <td class="px-4 py-2.5"><div title="${pct}% paid" style="height:8px;width:160px;background:#f1f5f9;border-radius:9px;overflow:hidden"><div style="height:8px;width:${pct}%;background:#10b981"></div></div></td></tr>`;
                }).join("") + `<tr class="bg-slate-50 font-bold"><td class="px-4 py-2.5">Total</td><td class="px-4 py-2.5">${all.length}</td>
                        <td class="px-4 py-2.5 text-right font-mono">${fsMoney(charged)}</td><td class="px-4 py-2.5 text-right font-mono" style="color:#047857">${fsMoney(paid)}</td>
                        <td class="px-4 py-2.5 text-right font-mono" style="color:#be123c">${fsMoney(charged - paid)}</td><td></td></tr>`
                    : `<tr><td colspan="6" class="px-4 py-6 text-center text-slate-500">No transactions yet.</td></tr>`;
            }
            const rows = fsFilteredTransactions();
            const tbody = document.getElementById("fs-tx-tbody");
            if (!tbody) return;
            if (!rows.length) {
                tbody.innerHTML = `<tr><td colspan="9" class="px-4 py-8 text-center text-slate-500">${all.length ? "No transactions match the current filters." : "No transactions yet. Click Add Transaction to add the first one."}</td></tr>`;
                return;
            }
            tbody.innerHTML = rows.map(t => {
                const pd = fsPaid(t), out = fsNum(t.amount) - pd, st = fsStatusOf(t);
                return `<tr ondblclick="fsOpen('tx','${t.id}',!canDo('fieldServices','edit'))" class="hover:bg-slate-50/90 cursor-pointer">
                    <td class="px-4 py-3 font-mono font-extrabold text-indigo-700">${escapeHtml(t.patientCode || "")}</td>
                    <td class="px-4 py-3 font-semibold">${escapeHtml(t.providerName || "")}</td>
                    <td class="px-4 py-3 font-mono whitespace-nowrap">${escapeHtml(fsVisitText(t.visitDate, t.visitTime))}</td>
                    <td class="px-4 py-3 text-right font-mono font-bold">${fsMoney(t.amount)}</td>
                    <td class="px-4 py-3 text-right font-mono font-bold" style="color:#047857">${fsMoney(pd)}</td>
                    <td class="px-4 py-3 text-right font-mono font-bold" style="color:${out > 0.0001 ? "#be123c" : "#94a3b8"}">${fsMoney(out)}</td>
                    <td class="px-4 py-3">${fsPill(st, FS_STATUS_STYLE[st])}</td>
                    <td class="px-4 py-3">${fsList(t.payments).length}</td>
                    <td class="px-4 py-3">${fsRowActions("tx", t.id)}</td></tr>`;
            }).join("");
        }
        function fsAddPaymentRow(p) {
            const tb = document.getElementById("fs-t-payments");
            const tr = document.createElement("tr");
            tr.className = "border-t border-slate-100 fs-pay-row";
            tr.dataset.payId = (p && p.id) || fsId("pay");
            const today = new Date(), iso = today.getFullYear() + "-" + String(today.getMonth() + 1).padStart(2, "0") + "-" + String(today.getDate()).padStart(2, "0");
            tr.innerHTML = `<td class="px-4 py-2"><input type="date" class="table-input fs-pay-date" value="${escapeHtml((p && p.date) || iso)}"></td>
                <td class="px-4 py-2"><input type="number" min="0" step="0.01" oninput="fsTxTotals()" class="table-input fs-pay-amount" value="${p ? escapeHtml(String(p.amount)) : ""}"></td>
                <td class="px-4 py-2" style="min-width:140px"><select class="table-input fs-pay-method">${FS_PAYMENT_METHODS.map(m => `<option${p && p.method === m ? " selected" : ""}>${m}</option>`).join("")}</select></td>
                <td class="px-4 py-2"><input type="text" class="table-input fs-pay-ref" value="${escapeHtml((p && p.reference) || "")}"></td>
                <td class="px-4 py-2"><button type="button" data-fs-edit-only onclick="this.closest('tr').remove(); fsTxTotals()" class="px-2.5 py-1.5 rounded-lg" style="background:#fff1f2;color:#be123c" title="Delete payment"><i class="fa-solid fa-trash"></i></button></td>`;
            tb.appendChild(tr);
            fsTxTotals();
        }
        function fsReadPayments() {
            return Array.from(document.querySelectorAll("#fs-t-payments .fs-pay-row")).map(r => ({
                id: r.dataset.payId, date: r.querySelector(".fs-pay-date").value, amount: fsNum(r.querySelector(".fs-pay-amount").value),
                method: r.querySelector(".fs-pay-method").value, reference: r.querySelector(".fs-pay-ref").value.trim()
            }));
        }
        function fsTxTotals() {
            const box = document.getElementById("fs-t-totals");
            if (!box) return;
            const t = { amount: fsNum(fsVal("fs-t-amount")), payments: fsReadPayments() };
            const pd = fsPaid(t), out = t.amount - pd, st = fsStatusOf(t);
            const empty = !document.querySelectorAll("#fs-t-payments .fs-pay-row").length;
            box.innerHTML = `<span>Charged <span class="font-mono">${fsMoney(t.amount)}</span></span>
                <span style="color:#047857">Paid <span class="font-mono">${fsMoney(pd)}</span></span>
                <span style="color:${out > 0.0001 ? "#be123c" : "#64748b"}">Outstanding <span class="font-mono">${fsMoney(out)}</span></span>
                ${empty ? '<span class="text-xs font-semibold text-slate-400">No payments yet</span>' : ""}
                ${out < -0.0001 ? '<span class="text-xs font-bold" style="color:#be123c">Payments are more than the charged amount</span>' : ""}
                <span class="ml-auto">${out < -0.0001 ? fsPill("Overpaid", FS_STATUS_STYLE.Unpaid) : fsPill(st, FS_STATUS_STYLE[st])}</span>`;
        }
        function fsTxSurveyChanged() {
            const s = fsData().surveys.find(x => x.id === fsVal("fs-t-survey"));
            fsSet("fs-t-provider", s ? s.providerName : "");
            fsSet("fs-t-visitdt", s ? fsVisitText(s.visitDate, s.visitTime) : "");
        }
        function openFsTxModal(id, viewOnly) {
            const d = fsData();
            const t = id ? d.transactions.find(x => x.id === id) : null;
            if (id && !t) return;
            if (!viewOnly && !canDo("fieldServices", t ? "edit" : "add")) { showToast("Your role does not allow this in Field Services.", "amber"); return; }
            document.getElementById("fs-tx-modal-title").textContent = viewOnly ? "Transaction" : (t ? "Edit Transaction" : "Add Transaction");
            fsSet("fs-t-id", t ? t.id : "");
            // Surveyed visits without a transaction yet (one transaction per visit).
            const used = new Set(d.transactions.filter(x => !t || x.id !== t.id).map(x => x.surveyId));
            const surveys = d.surveys.filter(s => !used.has(s.id)).sort((a, b) => String(a.patientCode).localeCompare(String(b.patientCode), undefined, { numeric: true }));
            const sel = document.getElementById("fs-t-survey");
            sel.innerHTML = `<option value="">${surveys.length ? "Select patient" : "No surveyed visits without a transaction"}</option>` +
                surveys.map(s => `<option value="${s.id}">${escapeHtml(s.patientCode + " \u00b7 " + (s.patientName || "") + " \u00b7 " + fsVisitText(s.visitDate, s.visitTime))}</option>`).join("");
            if (t && !surveys.some(s => s.id === t.surveyId)) {
                // The survey was removed later: keep the transaction's own details.
                const o = document.createElement("option"); o.value = t.surveyId || ""; o.textContent = t.patientCode + " \u00b7 " + fsVisitText(t.visitDate, t.visitTime); sel.appendChild(o);
            }
            sel.value = t ? (t.surveyId || "") : "";
            fsTxSurveyChanged();
            if (t && !fsVal("fs-t-provider")) { fsSet("fs-t-provider", t.providerName); fsSet("fs-t-visitdt", fsVisitText(t.visitDate, t.visitTime)); }
            fsSet("fs-t-amount", t ? t.amount : "");
            fsSet("fs-t-notes", t ? t.notes : "");
            document.getElementById("fs-t-payments").innerHTML = "";
            (t ? fsList(t.payments) : []).forEach(p => fsAddPaymentRow(p));
            fsTxTotals();
            ["fs-t-provider", "fs-t-visitdt"].forEach(i => { document.getElementById(i).dataset.fsLocked = "1"; });
            fsSetViewMode("fs-tx-form", "fs-t-save", viewOnly, ["fs-t-add-pay"]);
            document.getElementById("fs-tx-modal").classList.remove("hidden");
        }
        function saveFsTx(e) {
            if (e) e.preventDefault();
            const id = fsVal("fs-t-id");
            if (!canDo("fieldServices", id ? "edit" : "add")) { showToast("Your role does not allow this in Field Services.", "amber"); return; }
            const d = fsData();
            const surveyId = fsVal("fs-t-survey");
            const s = d.surveys.find(x => x.id === surveyId);
            const t = id ? d.transactions.find(x => x.id === id) : { id: fsId("fst") };
            if (!t) return;
            if (!s && !(id && t.surveyId === surveyId)) { showToast("Select the patient.", "amber"); return; }
            if (d.transactions.some(x => x.id !== id && x.surveyId === surveyId)) { showToast("This visit already has a transaction.", "amber"); return; }
            const amountRaw = fsVal("fs-t-amount");
            const amount = fsNum(amountRaw);
            if (amountRaw === "" || amount <= 0) { showToast("Enter the charging amount.", "amber"); return; }
            const payments = fsReadPayments();
            if (payments.some(p => !p.date || p.amount <= 0)) { showToast("Each payment needs a date and an amount above zero.", "amber"); return; }
            const paid = payments.reduce((a, p) => a + p.amount, 0);
            if (paid - amount > 0.0001) { showToast("Payments (" + fsMoney(paid) + ") are more than the charged amount (" + fsMoney(amount) + ").", "amber"); return; }
            const before = id ? { amount: t.amount, paid: fsPaid(t) } : null;
            Object.assign(t, { surveyId: surveyId, amount: Math.round(amount * 100) / 100, notes: fsVal("fs-t-notes"), payments: payments });
            if (s) Object.assign(t, { patientCode: s.patientCode, providerId: s.providerId, providerName: s.providerName, visitDate: s.visitDate, visitTime: s.visitTime });
            fsStamp(t, !id);
            if (!id) d.transactions.push(t);
            saveToLocalStorage();
            logAudit(FS_MODULE, id ? "Update" : "Create", (id ? "Updated" : "Added") + " transaction for " + t.patientCode + " (" + t.providerName + "): charged JOD " + fsMoney(t.amount) + ", paid JOD " + fsMoney(paid) +
                (before && (before.amount !== t.amount || Math.abs(before.paid - paid) > 0.0001) ? " (was charged " + fsMoney(before.amount) + ", paid " + fsMoney(before.paid) + ")" : ""), { entity: t.patientCode });
            closeFsModal("fs-tx-modal");
            showToast("Transaction saved.", "emerald");
            renderFsCurrentTab();
        }

        // ==================== DELETE ====================
        function fsDelete(kind, id) {
            if (!canDo("fieldServices", "delete")) { showToast("Your role does not allow deleting in Field Services.", "amber"); return; }
            const d = fsData();
            if (kind === "provider") {
                const p = fsProviderById(id); if (!p) return;
                const n = d.surveys.filter(s => s.providerId === id).length + d.transactions.filter(t => t.providerId === id).length;
                if (n) { showToast(p.name + " is used in " + n + " survey(s) or transaction(s). Set its status to Cancelled instead.", "amber"); return; }
                askConfirm("Delete provider " + p.name + "?", () => {
                    d.providers = d.providers.filter(x => x.id !== id);
                    saveToLocalStorage();
                    logAudit(FS_MODULE, "Delete", "Deleted provider " + p.name, { entity: p.name });
                    renderFsCurrentTab();
                });
            } else if (kind === "survey") {
                const s = d.surveys.find(x => x.id === id); if (!s) return;
                if (d.transactions.some(t => t.surveyId === id)) { showToast("This visit has a financial transaction. Delete the transaction first.", "amber"); return; }
                askConfirm("Delete the survey for " + s.patientCode + " (" + fsVisitText(s.visitDate, s.visitTime) + ")?", () => {
                    d.surveys = d.surveys.filter(x => x.id !== id);
                    saveToLocalStorage();
                    logAudit(FS_MODULE, "Delete", "Deleted survey for " + s.patientCode + " (" + fsVisitText(s.visitDate, s.visitTime) + ", " + s.providerName + ")", { entity: s.patientCode });
                    renderFsCurrentTab();
                });
            } else {
                const t = d.transactions.find(x => x.id === id); if (!t) return;
                askConfirm("Delete the transaction for " + t.patientCode + " (charged JOD " + fsMoney(t.amount) + ", " + fsList(t.payments).length + " payment(s))?", () => {
                    d.transactions = d.transactions.filter(x => x.id !== id);
                    saveToLocalStorage();
                    logAudit(FS_MODULE, "Delete", "Deleted transaction for " + t.patientCode + " (" + t.providerName + "): charged JOD " + fsMoney(t.amount) + ", paid JOD " + fsMoney(fsPaid(t)), { entity: t.patientCode });
                    renderFsCurrentTab();
                });
            }
        }

        // ==================== EXPORT ====================
        function exportFsExcel(kind) {
            if (typeof XLSX === "undefined") { showToast("Excel library unavailable.", "amber"); return; }
            let rows = [], name = "";
            if (kind === "providers") {
                name = "Field_Services_Providers";
                rows = fsFilteredProviders().map(p => ({
                    "Provider Name": p.name || "", "POC Name": p.pocName || "", "POC Mobile Number": p.pocMobile || "",
                    "Star Rating": fsNum(p.rating) > 0 ? FS_RATING_LABELS[Math.round(fsNum(p.rating))] : "", "Status": p.status || "",
                    "Staff": fsList(p.staff).map(s => s.name + (s.mobile ? " (" + s.mobile + ")" : "")).join("; "), "Comments": p.comments || ""
                }));
            } else if (kind === "surveys") {
                name = "Field_Services_Surveys";
                rows = fsFilteredSurveys().map(s => {
                    const r = { "Patient Code": s.patientCode, "Patient Name": s.patientName || "", "Visit Date": s.visitDate || "", "Visit Time": s.visitTime || "", "Visit Model": s.visitModel || "",
                        "Field Services Provider": s.providerName || "", "Provider Staff Name": s.staffName || "" };
                    FS_QUESTIONS.forEach(q => { const v = fsNum(s.ratings && s.ratings[q.key]); r[q.label] = v ? FS_RATING_LABELS[v] : ""; });
                    const a = fsSurveyAverage(s);
                    r["Survey Average"] = a ? Number(a.toFixed(2)) : "";
                    r["Follow up Notes"] = s.followUpNotes || ""; r["Sample Receiving Time"] = String(s.sampleReceivingTime || "").replace("T", " "); r["Sample Quality Notes"] = s.sampleQualityNotes || "";
                    return r;
                });
            } else {
                name = "Field_Services_Transactions";
                rows = fsFilteredTransactions().map(t => ({
                    "Patient Code": t.patientCode, "Field Services Provider": t.providerName || "", "Visit Date": fsVisitText(t.visitDate, t.visitTime),
                    "Charged (JOD)": fsNum(t.amount), "Paid (JOD)": Number(fsPaid(t).toFixed(2)), "Outstanding (JOD)": Number((fsNum(t.amount) - fsPaid(t)).toFixed(2)),
                    "Payment Status": fsStatusOf(t), "Payments": fsList(t.payments).map(p => p.date + " " + fsMoney(p.amount) + " " + p.method + (p.reference ? " (" + p.reference + ")" : "")).join("; "),
                    "Notes": t.notes || ""
                }));
            }
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.length ? rows : [{ "No records": "" }]), name.replace(/_/g, " ").slice(0, 31));
            XLSX.writeFile(wb, name + ".xlsx");
            logAudit(FS_MODULE, "Export", name.replace(/_/g, " ") + " exported to Excel (" + rows.length + " rows)");
            showToast("Export downloaded.", "emerald");
        }
