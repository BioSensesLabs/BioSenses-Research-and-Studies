        // ==================== FINANCIAL MODULE ====================
        // Transaction types: edited in Administration → Master Lookup Tables (12 and 13). These are the starting values,
        // used until the lookup has entries. "Medical Tests" drives the test-price calculation, so it is always offered.
        const PATIENT_TX_TYPES = ["Medical Tests", "Sample Processing", "BS - Labor", "BS - Consumables", "Transportation", "Benefits", "Others"];
        const BATCH_TX_TYPES = ["Doctors Onboarding", "Medical Centers Onboarding", "Community Onboarding", "Social Media Campaign", "Equipments and Materials", "Others"];
        const FIN_TX_LOOKUPS = { patientTxTypes: PATIENT_TX_TYPES, batchTxTypes: BATCH_TX_TYPES };
        const FIN_LOCKED_TX_TYPES = { patientTxTypes: ["Medical Tests"], batchTxTypes: [] };
        /** Fill the two lookups with their starting values when they are missing or empty (in memory; saved with the next lookup change). */
        function ensureFinTxTypeLookups() {
            if (!appState.lookups || typeof appState.lookups !== "object") appState.lookups = {};
            Object.keys(FIN_TX_LOOKUPS).forEach(key => {
                const cur = appState.lookups[key];
                if (!Array.isArray(cur) || !cur.filter(x => x && String(x.value || "").trim()).length)
                    appState.lookups[key] = FIN_TX_LOOKUPS[key].map((v, i) => ({ id: key.slice(0, 3) + "-" + (i + 1), value: v }));
            });
        }
        function finTxTypeList(key) {
            ensureFinTxTypeLookups();
            const vals = appState.lookups[key].map(x => String((x && x.value) || "").trim()).filter(Boolean);
            (FIN_LOCKED_TX_TYPES[key] || []).forEach(v => { if (vals.indexOf(v) < 0) vals.unshift(v); });
            return vals.filter((v, i) => vals.indexOf(v) === i);
        }
        /** Types for charts and summaries: the list, plus any type still used by older records. */
        function finTypesWithData(key, list) {
            const types = finTxTypeList(key);
            list.forEach(t => { const v = String((t && t.type) || "").trim(); if (v && types.indexOf(v) < 0) types.push(v); });
            return types;
        }
        const TX_STATUSES = ["Pending", "Paid", "Cancelled", "Waved Off"];

        const FINANCIAL_TABS = [
            { key: "dashboard", label: "Dashboard" },
            { key: "payments", label: "AXIOM Payments" },
            { key: "invoices", label: "Invoices" },
            { key: "patients", label: "Patients Transactions" },
            { key: "batch", label: "Batch Transactions" },
            { key: "consolidation", label: "Patients Consolidation" }
        ];
        let financialTab = "dashboard";

        function finData() {
            if (!appState.financial || typeof appState.financial !== "object") appState.financial = {};
            if (!Array.isArray(appState.financial.patientTxns)) appState.financial.patientTxns = [];
            if (!Array.isArray(appState.financial.batchTxns)) appState.financial.batchTxns = [];
            // Payments received from AXIOM: { id, paymentId, description, date, amountUSD, amountJOD, notes, invoiceIds }
            if (!Array.isArray(appState.financial.axiomPayments)) appState.financial.axiomPayments = [];
            // Invoices: { id, invoiceNo, date, attn, summary, body, from, to, channels, style, usdRate, txRefs, lines, totalJOD, payStatus, ... }
            if (!Array.isArray(appState.financial.invoices)) appState.financial.invoices = [];
            return appState.financial;
        }

        function finId(prefix) {
            return prefix + "-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6);
        }

        function transferTypes(channel) {
            return finTxTypeList(channel === "batch" ? "batchTxTypes" : "patientTxTypes");
        }

        function transferList(channel) {
            const d = finData();
            return channel === "batch" ? d.batchTxns : d.patientTxns;
        }

        function normalizeFinStatus(v) {
            const raw = String(v || "").trim().toLowerCase().replace(/\s+/g, " ");
            const map = {
                "pending": "Pending",
                "paid": "Paid",
                "cancelled": "Cancelled",
                "canceled": "Cancelled",
                "waved off": "Waved Off",
                "waived": "Waved Off",
                "waived off": "Waved Off",
                "waved": "Waved Off"
            };
            return map[raw] || "Pending";
        }

        function money(n) {
            const v = Number(n);
            const safe = isFinite(v) ? v : 0;
            return safe.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        }

        function finStatusBadge(status) {
            const palette = {
                "Paid": "bg-emerald-100 text-emerald-700 border-emerald-200",
                "Pending": "bg-amber-100 text-amber-700 border-amber-200",
                "Cancelled": "bg-slate-200 text-slate-600 border-slate-300",
                "Waved Off": "bg-sky-100 text-sky-700 border-sky-200"
            };
            return `<span class="inline-block rounded-full border px-2 py-0.5 text-[10px] font-bold ${palette[status] || palette.Pending}">${escapeHtml(status)}</span>`;
        }

        function switchFinancialTab(tab) {
            tab = firstVisibleTab("financial", tab, ["dashboard", "payments", "invoices", "patients", "batch", "consolidation"]);
            financialTab = tab;
            ["dashboard", "payments", "invoices", "patients", "batch", "consolidation"].forEach(t => {
                const panel = document.getElementById("financial-panel-" + t);
                if (panel) panel.classList.toggle("hidden", t !== tab);
                const btn = document.getElementById("financial-tab-" + t);
                if (btn) btn.className = t === tab
                    ? "px-4 py-2 rounded-lg text-xs font-bold bg-amber-600 text-white"
                    : "px-4 py-2 rounded-lg text-xs font-bold bg-slate-100 text-slate-700 hover:bg-slate-200";
            });
            // Toolbar follows the tab: payments have no status; the dashboard adds nothing.
            const addBtn = document.getElementById("financial-add-btn");
            if (addBtn) {
                const lbl = addBtn.querySelector("span");
                if (lbl) lbl.textContent = tab === "payments" ? "Add Payment" : tab === "invoices" ? "New Invoice" : "Add Transaction";
            }
            const stFilter = document.getElementById("financial-status-filter");
            if (stFilter) stFilter.style.display = tab === "payments" || tab === "invoices" || tab === "consolidation" ? "none" : "";
            const search = document.getElementById("financial-search");
            if (search) search.placeholder = tab === "invoices" ? "Search invoice no., attn., summary..." : tab === "payments" ? "Search payment ID, description, notes..." : tab === "patients" ? "Search patient code, name, description..." : "Search description, type...";
            // Patients Consolidation is read-only and has its own search: no top search or Add button.
            if (search) search.style.display = tab === "consolidation" ? "none" : "";
            applyRolePermissions();
            if (addBtn) addBtn.style.display = tab === "dashboard" || tab === "consolidation" ? "none" : "";
            renderFinancialCurrentTab();
        }

        function renderFinancialTabs() {
            const box = document.getElementById("financial-tabs");
            if (!box) return;
            box.innerHTML = FINANCIAL_TABS.map(t =>
                `<button id="financial-tab-${t.key}" onclick="switchFinancialTab('${t.key}')">${t.label}</button>`
            ).join("");
            switchFinancialTab(financialTab);
        }

        function renderFinancialCurrentTab() {
            if (!document.getElementById("mod-financial")) return;
            if (financialTab === "dashboard") renderFinancialDashboard();
            else if (financialTab === "payments") renderAxiomPaymentsTable();
            else if (financialTab === "invoices") renderInvoicesTable();
            else if (financialTab === "patients") renderFinancialTxTable("patients");
            else if (financialTab === "consolidation") renderFinancialConsolidation();
            else renderFinancialTxTable("batch");
        }

        function finFilteredRows(channel) {
            const q = ((document.getElementById("financial-search") || {}).value || "").trim().toLowerCase();
            const st = ((document.getElementById("financial-status-filter") || {}).value || "");
            return transferList(channel).filter(t => {
                if (st && normalizeFinStatus(t.status) !== st) return false;
                if (!q) return true;
                const pt = channel === "patients" && t.patientCode ? (findPatient(t.patientCode) || {}) : {};
                return [t.type, t.patientCode, pt.patientName, t.description, t.status, t.date].some(v => String(v || "").toLowerCase().includes(q));
            });
        }

        // Patient groups the user folded away (patient code, upper-case).
        const finCollapsedGroups = new Set();

        function toggleFinGroup(k) {
            if (finCollapsedGroups.has(k)) finCollapsedGroups.delete(k); else finCollapsedGroups.add(k);
            renderFinancialTxTable("patients");
        }

        function renderFinancialTxTable(channel) {
            const tbody = document.getElementById(channel === "batch" ? "financial-batch-tbody" : "financial-patient-tbody");
            if (!tbody) return;
            const rows = finFilteredRows(channel);
            const all = transferList(channel);

            const txRow = (t, grouped) => `
                    <tr${grouped ? ' class="bg-white"' : ""}>
                        <td class="px-3 py-2"><span class="inline-block bg-slate-100 text-slate-700 border border-slate-200 rounded px-1.5 py-0.5 text-[10px] font-bold">${escapeHtml(t.type)}</span></td>
                        ${channel === "patients" ? `<td class="px-3 py-2 font-mono font-bold text-indigo-700">${escapeHtml(t.patientCode || "\u2014")}</td>` : ""}
                        <td class="px-3 py-2 text-slate-700">${escapeHtml(t.description || "")}${Array.isArray(t.medicalTests) && t.medicalTests.length
                            ? `<div class="mt-1 flex flex-wrap gap-1">${t.medicalTests.map(x => `<span class="inline-block bg-emerald-50 text-emerald-800 border border-emerald-200 rounded px-1.5 py-0.5 text-[10px] font-semibold">${escapeHtml(x.itemName)} \u00b7 ${money(x.price)}</span>`).join("")}</div>` : ""}</td>
                        <td class="px-3 py-2 text-right font-mono font-bold ${normalizeFinStatus(t.status) === "Paid" ? "text-emerald-700" : "text-slate-900"}">${money(t.amount)}</td>
                        <td class="px-3 py-2 font-mono text-slate-600">${escapeHtml(t.date || "")}</td>
                        <td class="px-3 py-2">${finStatusBadge(normalizeFinStatus(t.status))}${t.invoiceNo ? `<div class="mt-1"><span class="inline-block rounded border border-violet-200 bg-violet-50 text-violet-800 px-1.5 py-0.5 text-[10px] font-bold" title="On invoice ${escapeAttr(t.invoiceNo)}"><i class="fa-solid fa-file-invoice mr-1"></i>${escapeHtml(t.invoiceNo)}</span></div>` : ""}</td>
                        <td class="px-3 py-2">
                            <div class="flex items-center gap-2">
                                <button onclick="openFinancialTxModal('${escapeAttr(t.id)}','${channel}')" class="btn-write${pv("financial", "edit")} text-blue-600 hover:text-blue-800" title="Edit"><i class="fa-solid fa-pen"></i></button>
                                <button onclick="deleteFinancialTx('${escapeAttr(t.id)}','${channel}')" class="btn-write${pv("financial", "delete")} text-rose-600 hover:text-rose-800" title="Delete"><i class="fa-solid fa-trash"></i></button>
                            </div>
                        </td>
                    </tr>`;
            const byDate = (a, b) => String(b.date || "").localeCompare(String(a.date || ""));

            if (!rows.length) {
                tbody.innerHTML = `<tr><td colspan="${channel === "batch" ? 6 : 7}" class="px-3 py-8 text-center text-slate-500">${all.length ? "No transactions match the current filters." : "No transactions recorded yet."}</td></tr>`;
            } else if (channel === "patients") {
                // One group per patient: a summary row, then that patient's transactions.
                const NONE = "~none";
                const groups = {};
                rows.forEach(t => {
                    const k = String(t.patientCode || "").trim().toUpperCase() || NONE;
                    (groups[k] = groups[k] || []).push(t);
                });
                const keys = Object.keys(groups).sort((a, b) => a === NONE ? 1 : b === NONE ? -1 : a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }));
                tbody.innerHTML = keys.map(k => {
                    const list = groups[k].slice().sort(byDate);
                    const code = k === NONE ? "" : (list[0].patientCode || k);
                    const pt = code ? (findPatient(code) || {}) : {};
                    const sumBy = st => list.filter(t => normalizeFinStatus(t.status) === st).reduce((a, t) => a + (Number(t.amount) || 0), 0);
                    const total = list.reduce((a, t) => a + (Number(t.amount) || 0), 0);
                    const open = !finCollapsedGroups.has(k);
                    const head = `<tr class="fin-group-head bg-indigo-50/70 border-t-2 border-indigo-100 cursor-pointer select-none" onclick="toggleFinGroup(${escapeAttr(JSON.stringify(k))})">
                        <td colspan="7" class="px-3 py-2">
                            <div class="flex flex-wrap items-center justify-between gap-2">
                                <div class="flex items-center gap-2">
                                    <i class="fa-solid fa-chevron-${open ? "down" : "right"} text-[10px] text-indigo-400 w-3"></i>
                                    <span class="font-mono font-extrabold text-indigo-800">${escapeHtml(code || "No patient code")}</span>
                                    ${pt.patientName ? `<span class="text-xs text-slate-600">${escapeHtml(pt.patientName)}</span>` : ""}
                                    <span class="text-[10px] font-bold text-slate-500 bg-white border border-slate-200 rounded-full px-2 py-0.5">${list.length} transaction${list.length === 1 ? "" : "s"}</span>
                                </div>
                                <div class="flex flex-wrap items-center gap-3 text-[11px]">
                                    <span class="text-slate-500">Paid <span class="font-mono font-bold text-emerald-700">${money(sumBy("Paid"))}</span></span>
                                    <span class="text-slate-500">Pending <span class="font-mono font-bold text-amber-700">${money(sumBy("Pending"))}</span></span>
                                    <span class="text-slate-500">Total <span class="font-mono font-extrabold text-slate-900">${money(total)}</span></span>
                                </div>
                            </div>
                        </td></tr>`;
                    return head + (open ? list.map(t => txRow(t, true)).join("") : "");
                }).join("");
            } else {
                tbody.innerHTML = rows.slice().sort(byDate).map(t => txRow(t, false)).join("");
            }

            // Channel totals (respecting the active filters) + status mini cards.
            const visibleTotal = rows.reduce((a, t) => a + (Number(t.amount) || 0), 0);
            const totalEl = document.getElementById(channel === "batch" ? "financial-batch-total" : "financial-patient-total");
            if (totalEl) {
                totalEl.innerHTML = `${rows.length} of ${all.length} transaction${all.length === 1 ? "" : "s"} shown — visible total <span class="font-mono text-slate-900">${money(visibleTotal)}</span>`;
            }

            const cards = document.getElementById(channel === "batch" ? "financial-batch-cards" : "financial-patient-cards");
            if (cards) {
                const sum = st => rows.filter(t => normalizeFinStatus(t.status) === st).reduce((a, t) => a + (Number(t.amount) || 0), 0);
                // Patients: number of patients (profiles) behind the transactions shown.
                const caseCount = new Set(rows.map(t => String(t.patientCode || "").trim().toUpperCase()).filter(Boolean)).size;
                cards.className = "grid grid-cols-2 gap-4 " + (channel === "patients" ? "md:grid-cols-5" : "md:grid-cols-4");
                cards.innerHTML = (channel === "patients" ? `
                    <div class="bg-white rounded-xl border border-indigo-200 p-4"><div class="text-xs text-slate-500">Number of Cases</div><div class="text-xl font-extrabold text-indigo-700 mt-1">${caseCount}</div><div class="text-[10px] text-slate-400 mt-0.5">patient profiles</div></div>` : "") + `
                    <div class="bg-white rounded-xl border border-slate-200 p-4"><div class="text-xs text-slate-500">Total</div><div class="text-xl font-extrabold text-slate-900 mt-1">${money(visibleTotal)}</div></div>
                    <div class="bg-white rounded-xl border border-emerald-200 p-4"><div class="text-xs text-slate-500">Paid</div><div class="text-xl font-extrabold text-emerald-600 mt-1">${money(sum("Paid"))}</div></div>
                    <div class="bg-white rounded-xl border border-amber-200 p-4"><div class="text-xs text-slate-500">Pending</div><div class="text-xl font-extrabold text-amber-600 mt-1">${money(sum("Pending"))}</div></div>
                    <div class="bg-white rounded-xl border border-slate-200 p-4"><div class="text-xs text-slate-500">Cancelled / Waved Off</div><div class="text-xl font-extrabold text-slate-500 mt-1">${money(sum("Cancelled") + sum("Waved Off"))}</div></div>`;
            }
        }

        function renderFinancialDashboard() {
            const d = finData();
            const all = d.patientTxns.concat(d.batchTxns);
            const total = all.reduce((a, t) => a + (Number(t.amount) || 0), 0);
            const byStatus = {};
            TX_STATUSES.forEach(s => byStatus[s] = { count: 0, amount: 0 });
            all.forEach(t => {
                const s = normalizeFinStatus(t.status);
                byStatus[s].count++;
                byStatus[s].amount += Number(t.amount) || 0;
            });
            const patientTotal = d.patientTxns.reduce((a, t) => a + (Number(t.amount) || 0), 0);
            const batchTotal = d.batchTxns.reduce((a, t) => a + (Number(t.amount) || 0), 0);

            // Balance = payments from AXIOM minus the expenses already Paid.
            // Total Expenses still shows Paid + Pending (Cancelled and Waved Off are not spent or owed).
            const pays = d.axiomPayments;
            const payJOD = pays.reduce((a, x) => a + (Number(x.amountJOD) || 0), 0);
            const payUSD = pays.reduce((a, x) => a + (Number(x.amountUSD) || 0), 0);
            const expenses = byStatus["Paid"].amount + byStatus["Pending"].amount;
            const balance = payJOD - byStatus["Paid"].amount;
            const summary = document.getElementById("financial-summary-cards");
            if (summary) {
                const neg = balance < 0;
                summary.innerHTML = `
                    <div class="rounded-xl p-4 border-2 ${neg ? "border-rose-300 bg-rose-50" : "border-emerald-300 bg-emerald-50"}">
                        <div class="text-xs font-bold ${neg ? "text-rose-700" : "text-emerald-700"}">Balance (JOD)</div>
                        <div class="text-3xl font-extrabold ${neg ? "text-rose-700" : "text-emerald-700"} mt-1">${money(balance)}</div>
                        <div class="text-[10px] text-slate-500 mt-1">Total Payments \u2212 Total Expenses (Paid)</div>
                    </div>
                    <div class="bg-white rounded-xl border border-blue-200 p-4">
                        <div class="text-xs text-slate-500">Total Payments (JOD)</div>
                        <div class="text-3xl font-extrabold text-blue-700 mt-1">${money(payJOD)}</div>
                        <div class="text-[10px] text-slate-400 mt-1">${pays.length} AXIOM payment${pays.length === 1 ? "" : "s"} \u00b7 USD ${money(payUSD)}</div>
                    </div>
                    <div class="bg-white rounded-xl border border-slate-300 p-4">
                        <div class="text-xs text-slate-500">Total Expenses</div>
                        <div class="text-3xl font-extrabold text-slate-900 mt-1">${money(expenses)}</div>
                        <div class="text-[10px] text-slate-400 mt-1">Paid + Pending \u00b7 ${byStatus["Paid"].count + byStatus["Pending"].count} entr${byStatus["Paid"].count + byStatus["Pending"].count === 1 ? "y" : "ies"}</div>
                    </div>`;
            }

            const cards = document.getElementById("financial-stats-cards");
            if (cards) {
                cards.innerHTML = `
                    <div class="bg-white rounded-xl border border-emerald-200 p-4">
                        <div class="text-xs text-slate-500">Total Expenses \u2013 Paid</div>
                        <div class="text-2xl font-extrabold text-emerald-600 mt-1">${money(byStatus["Paid"].amount)}</div>
                        <div class="text-[10px] text-slate-400 mt-1">${byStatus["Paid"].count} entr${byStatus["Paid"].count === 1 ? "y" : "ies"}</div>
                    </div>
                    <div class="bg-white rounded-xl border border-amber-200 p-4">
                        <div class="text-xs text-slate-500">Total Expenses \u2013 Pending</div>
                        <div class="text-2xl font-extrabold text-amber-600 mt-1">${money(byStatus["Pending"].amount)}</div>
                        <div class="text-[10px] text-slate-400 mt-1">${byStatus["Pending"].count} entr${byStatus["Pending"].count === 1 ? "y" : "ies"}</div>
                    </div>
                    <div class="bg-white rounded-xl border border-slate-200 p-4">
                        <div class="text-xs text-slate-500">Total Expenses \u2013 Cancelled</div>
                        <div class="text-2xl font-extrabold text-slate-500 mt-1">${money(byStatus["Cancelled"].amount)}</div>
                        <div class="text-[10px] text-slate-400 mt-1">${byStatus["Cancelled"].count} entr${byStatus["Cancelled"].count === 1 ? "y" : "ies"}</div>
                    </div>
                    <div class="bg-white rounded-xl border border-sky-200 p-4">
                        <div class="text-xs text-slate-500">Total Expenses \u2013 Waved Off</div>
                        <div class="text-2xl font-extrabold text-sky-600 mt-1">${money(byStatus["Waved Off"].amount)}</div>
                        <div class="text-[10px] text-slate-400 mt-1">${byStatus["Waved Off"].count} entr${byStatus["Waved Off"].count === 1 ? "y" : "ies"}</div>
                    </div>`;
            }

            // Status breakdown table
            const statusBody = document.getElementById("financial-status-tbody");
            if (statusBody) {
                statusBody.innerHTML = TX_STATUSES.map(s => {
                    const share = total > 0 ? (byStatus[s].amount / total) * 100 : 0;
                    return `<tr>
                        <td class="px-3 py-2">${finStatusBadge(s)}</td>
                        <td class="px-3 py-2 text-right font-bold">${byStatus[s].count}</td>
                        <td class="px-3 py-2 text-right font-mono">${money(byStatus[s].amount)}</td>
                        <td class="px-3 py-2 text-right font-mono text-slate-500">${share.toFixed(1)}%</td>
                    </tr>`;
                }).join("") + `<tr class="bg-slate-50 font-bold">
                        <td class="px-3 py-2">Total</td>
                        <td class="px-3 py-2 text-right">${all.length}</td>
                        <td class="px-3 py-2 text-right font-mono">${money(total)}</td>
                        <td class="px-3 py-2 text-right">100.0%</td>
                    </tr>`;
            }

            // Type breakdown table
            const typeBody = document.getElementById("financial-type-tbody");
            if (typeBody) {
                const rows = [];
                [["Patients", d.patientTxns, finTypesWithData("patientTxTypes", d.patientTxns)], ["Batch", d.batchTxns, finTypesWithData("batchTxTypes", d.batchTxns)]].forEach(([label, list, types]) => {
                    types.forEach(tp => {
                        const hits = list.filter(t => t.type === tp);
                        if (!hits.length) return;
                        rows.push({
                            channel: label,
                            type: tp,
                            count: hits.length,
                            amount: hits.reduce((a, t) => a + (Number(t.amount) || 0), 0)
                        });
                    });
                });
                rows.sort((a, b) => b.amount - a.amount);
                typeBody.innerHTML = rows.length
                    ? rows.map(r => `<tr>
                        <td class="px-3 py-2 text-slate-500">${r.channel}</td>
                        <td class="px-3 py-2 font-semibold text-slate-800">${escapeHtml(r.type)}</td>
                        <td class="px-3 py-2 text-right font-bold">${r.count}</td>
                        <td class="px-3 py-2 text-right font-mono">${money(r.amount)}</td>
                    </tr>`).join("")
                    : `<tr><td colspan="4" class="px-3 py-6 text-center text-slate-500">No categorised transactions yet.</td></tr>`;
            }

            if (typeof Chart === "undefined") return;

            destroyChart("finStatus");
            const statusCanvas = document.getElementById("chart-fin-status");
            if (statusCanvas) {
                charts.finStatus = new Chart(statusCanvas.getContext("2d"), {
                    type: "doughnut",
                    data: {
                        labels: TX_STATUSES,
                        datasets: [{
                            data: TX_STATUSES.map(s => byStatus[s].amount),
                            backgroundColor: ["#f59e0b", "#10b981", "#94a3b8", "#0ea5e9"],
                            borderWidth: 0
                        }]
                    },
                    options: { responsive: true, maintainAspectRatio: false, cutout: "60%" }
                });
            }

            destroyChart("finChannel");
            const channelCanvas = document.getElementById("chart-fin-channel");
            if (channelCanvas) {
                charts.finChannel = new Chart(channelCanvas.getContext("2d"), {
                    type: "bar",
                    data: {
                        labels: ["Patients Transactions", "Batch Transactions"],
                        datasets: [{
                            label: "Amount",
                            data: [patientTotal, batchTotal],
                            backgroundColor: ["#f59e0b", "#8b5cf6"]
                        }]
                    },
                    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }
                });
            }

            const typeChart = (key, canvasId, list, types) => {
                destroyChart(key);
                const canvas = document.getElementById(canvasId);
                if (!canvas) return;
                charts[key] = new Chart(canvas.getContext("2d"), {
                    type: "bar",
                    data: {
                        labels: types,
                        datasets: [{
                            label: "Amount",
                            data: types.map(tp => list.filter(t => t.type === tp).reduce((a, t) => a + (Number(t.amount) || 0), 0)),
                            backgroundColor: "#0ea5e9"
                        }]
                    },
                    options: { responsive: true, maintainAspectRatio: false, indexAxis: "y", plugins: { legend: { display: false } } }
                });
            };
            typeChart("finPatientType", "chart-fin-patient-type", d.patientTxns, finTypesWithData("patientTxTypes", d.patientTxns));
            typeChart("finBatchType", "chart-fin-batch-type", d.batchTxns, finTypesWithData("batchTxTypes", d.batchTxns));

            // Monthly trend — keyed on YYYY-MM so it sorts correctly.
            destroyChart("finMonthly");
            const monthCanvas = document.getElementById("chart-fin-monthly");
            if (monthCanvas) {
                const months = {};
                all.forEach(t => {
                    const key = String(t.date || "").slice(0, 7);
                    if (!/^\d{4}-\d{2}$/.test(key)) return;
                    if (!months[key]) months[key] = { paid: 0, pending: 0 };
                    const amt = Number(t.amount) || 0;
                    const st = normalizeFinStatus(t.status);
                    if (st === "Paid") months[key].paid += amt;
                    else if (st === "Pending") months[key].pending += amt;
                });
                const keys = Object.keys(months).sort();
                charts.finMonthly = new Chart(monthCanvas.getContext("2d"), {
                    type: "line",
                    data: {
                        labels: keys.length ? keys : ["No data"],
                        datasets: [
                            { label: "Paid", data: keys.map(k => months[k].paid), borderColor: "#10b981", backgroundColor: "rgba(16,185,129,.15)", fill: true, tension: .35 },
                            { label: "Pending", data: keys.map(k => months[k].pending), borderColor: "#f59e0b", backgroundColor: "rgba(245,158,11,.15)", fill: true, tension: .35 }
                        ]
                    },
                    options: { responsive: true, maintainAspectRatio: false }
                });
            }
        }

        // Adding a transaction uses the channel of the tab you are currently on,
        // so the Batch tab never offers the Patients type list and vice versa.
        function openFinancialAddTx() {
            if (financialTab === "payments") { openAxiomPaymentModal(); return; }
            if (financialTab === "invoices") { openInvoiceModal(); return; }
            const ch = financialTab === "batch" ? "batch" : "patients";
            openFinancialTxModal(null, ch);
        }

        function openFinancialTxModal(id, channel) {
            if (!(canDo("financial", id ? "edit" : "add"))) { showToast("Your role cannot edit financial records.", "amber"); return; }
            const ch = channel === "batch" ? "batch" : "patients";
            const t = id ? transferList(ch).find(x => x.id === id) : null;
            document.getElementById("financial-tx-modal-title").innerText =
                (t ? "Edit " : "Add ") + (ch === "batch" ? "Batch" : "Patient") + " Transaction";
            document.getElementById("financial-tx-id").value = t ? t.id : "";
            document.getElementById("financial-tx-channel").value = ch;

            const typeSel = document.getElementById("financial-tx-type");
            const types = transferTypes(ch);
            if (t && t.type && types.indexOf(t.type) < 0) types.push(t.type);   // a type taken off the list stays on its records
            typeSel.innerHTML = types.map(tp => `<option value="${escapeAttr(tp)}">${escapeHtml(tp)}</option>`).join("");
            typeSel.value = t && types.includes(t.type) ? t.type : types[0];

            // Patient transactions must name the patient; batch ones have no patient.
            const patientBlock = document.getElementById("financial-tx-patient-block");
            const patientInput = document.getElementById("financial-tx-patient");
            const codeList = document.getElementById("financial-patient-codes");
            if (patientBlock) patientBlock.classList.toggle("hidden", ch !== "patients");
            if (patientInput) {
                patientInput.disabled = (ch !== "patients");
                patientInput.value = (ch === "patients" && t) ? (t.patientCode || "") : "";
            }
            if (codeList) {
                const codes = (appState.patients || []).map(p => p.patientCode).filter(Boolean).sort();
                codeList.innerHTML = codes.map(c => `<option value="${escapeAttr(c)}"></option>`).join("");
            }
            document.getElementById("financial-tx-description").value = t ? (t.description || "") : "";
            document.getElementById("financial-tx-amount").value = t ? t.amount : "";
            finTxSelectedTests = (t && Array.isArray(t.medicalTests)) ? t.medicalTests.map(x => Object.assign({}, x)) : [];
            finTxAutoDescription = null;
            const testSearch = document.getElementById("financial-tx-test-search");
            if (testSearch) testSearch.value = "";
            updateFinTestBlock(true);
            document.getElementById("financial-tx-date").value = t ? (t.date || "") : joToday();
            document.getElementById("financial-tx-status").value = t ? normalizeFinStatus(t.status) : "Pending";
            document.getElementById("financial-tx-modal").classList.remove("hidden");
            document.getElementById("financial-tx-description").focus();
        }

        function closeFinancialTxModal() {
            document.getElementById("financial-tx-modal").classList.add("hidden");
            const opts = document.getElementById("financial-tx-test-options");
            if (opts) opts.classList.add("hidden");
        }

        // ---- Medical Tests picker (Patient Transactions, type "Medical Tests") ----
        const FIN_MEDICAL_TEST_TYPE = "Medical Tests";
        let finTxSelectedTests = [];
        let finTxAutoDescription = null;

        // Every pricing-scope item flagged Is Medical Test, across all agreements.
        function finMedicalTestCatalog() {
            const out = [];
            agrData().pricing.forEach(p => (Array.isArray(p.pricingScope) ? p.pricingScope : []).forEach(i => {
                if (!i || i.isMedicalTest !== true || !String(i.itemName || "").trim()) return;
                out.push({
                    key: p.id + "::" + String(i.itemName).trim(),
                    agreementId: p.id,
                    agreementName: p.name || "",
                    itemName: String(i.itemName).trim(),
                    itemDescription: i.itemDescription || "",
                    price: Number(i.price) || 0
                });
            }));
            return out.sort((a, b) => a.itemName.localeCompare(b.itemName));
        }

        function finTxIsMedicalTests() {
            return document.getElementById("financial-tx-channel").value === "patients" &&
                document.getElementById("financial-tx-type").value === FIN_MEDICAL_TEST_TYPE;
        }

        function updateFinTestBlock(opening) {
            const block = document.getElementById("financial-tx-tests-block");
            if (!block) return;
            const on = finTxIsMedicalTests();
            block.classList.toggle("hidden", !on);
            if (!on && !opening) finTxSelectedTests = [];
            renderFinTestSelected();
            const catalog = finMedicalTestCatalog();
            const note = document.getElementById("financial-tx-test-note");
            if (note) note.innerHTML = catalog.length
                ? catalog.length + " medical test" + (catalog.length === 1 ? "" : "s") + " available. Select one or more; the amount is the sum of their prices."
                : '<span class="text-amber-700 font-semibold">No medical tests yet. In Contracting &amp; Agreements, tick “Is Medical Test” on pricing-scope items.</span>';
        }

        function renderFinTestOptions(show) {
            const box = document.getElementById("financial-tx-test-options");
            const input = document.getElementById("financial-tx-test-search");
            if (!box || !input) return;
            const q = input.value.trim().toLowerCase();
            const chosen = new Set(finTxSelectedTests.map(x => x.key));
            const matches = finMedicalTestCatalog().filter(x => !q ||
                [x.itemName, x.itemDescription, x.agreementName, x.agreementId].some(v => String(v).toLowerCase().includes(q)));
            box.innerHTML = matches.length ? matches.slice(0, 60).map(x => {
                const picked = chosen.has(x.key);
                return `<button type="button" ${picked ? "disabled" : ""} onclick="addFinTest('${escapeAttr(x.key)}')"
                    class="w-full text-left px-3 py-2 flex items-center justify-between gap-3 ${picked ? "bg-slate-50 opacity-60 cursor-default" : "hover:bg-emerald-50"}">
                    <span class="min-w-0"><span class="block text-xs font-bold text-slate-800 truncate">${escapeHtml(x.itemName)}${picked ? " (selected)" : ""}</span>
                    <span class="block text-[10px] text-slate-500 truncate">${escapeHtml(x.agreementId)}${x.agreementName ? " \u2014 " + escapeHtml(x.agreementName) : ""}${x.itemDescription ? " \u00b7 " + escapeHtml(x.itemDescription) : ""}</span></span>
                    <span class="font-mono text-xs font-bold text-emerald-700 shrink-0">${money(x.price)}</span>
                </button>`;
            }).join("") : `<div class="px-3 py-2 text-[11px] text-slate-500">No medical tests match \u201c${escapeHtml(input.value)}\u201d.</div>`;
            if (show) box.classList.remove("hidden");
        }

        function addFinTest(key) {
            const item = finMedicalTestCatalog().find(x => x.key === key);
            if (!item || finTxSelectedTests.some(x => x.key === key)) return;
            finTxSelectedTests.push({ key: item.key, agreementId: item.agreementId, itemName: item.itemName, price: item.price });
            const input = document.getElementById("financial-tx-test-search");
            if (input) { input.value = ""; input.focus(); }
            renderFinTestSelected();
            renderFinTestOptions(true);
        }

        function removeFinTest(idx) {
            finTxSelectedTests.splice(idx, 1);
            renderFinTestSelected();
            renderFinTestOptions(false);
        }

        function finTestsTotal() {
            return finTxSelectedTests.reduce((a, x) => a + (Number(x.price) || 0), 0);
        }

        // Selected tests as a list, then amount (and an untouched description) kept in step.
        function renderFinTestSelected() {
            const box = document.getElementById("financial-tx-test-selected");
            const amount = document.getElementById("financial-tx-amount");
            const amountNote = document.getElementById("financial-tx-amount-note");
            const desc = document.getElementById("financial-tx-description");
            const active = finTxIsMedicalTests() && finTxSelectedTests.length > 0;
            if (box) {
                box.innerHTML = finTxIsMedicalTests() && finTxSelectedTests.length ? finTxSelectedTests.map((x, i) => `
                    <div class="flex items-center justify-between gap-2 bg-white border border-emerald-200 rounded-lg px-2.5 py-1.5">
                        <span class="text-xs font-semibold text-slate-800 truncate">${escapeHtml(x.itemName)} <span class="text-[10px] text-slate-400 font-mono">${escapeHtml(x.agreementId || "")}</span></span>
                        <span class="flex items-center gap-2 shrink-0"><span class="font-mono text-xs font-bold text-emerald-700">${money(x.price)}</span>
                        <button type="button" onclick="removeFinTest(${i})" class="text-rose-500 hover:text-rose-700" title="Remove"><i class="fa-solid fa-xmark"></i></button></span>
                    </div>`).join("") + `<div class="flex justify-between px-2.5 pt-1 text-xs font-bold text-emerald-900"><span>${finTxSelectedTests.length} test${finTxSelectedTests.length === 1 ? "" : "s"}</span><span class="font-mono">${money(finTestsTotal())}</span></div>`
                    : "";
            }
            if (amount) {
                amount.readOnly = active;
                amount.classList.toggle("bg-emerald-50", active);
                if (active) amount.value = finTestsTotal().toFixed(2);
            }
            if (amountNote) amountNote.classList.toggle("hidden", !active);
            if (desc && finTxIsMedicalTests()) {
                const auto = finTxSelectedTests.length ? "Medical Tests: " + finTxSelectedTests.map(x => x.itemName).join(", ") : "";
                // Only fill the description while the user has not written their own.
                if (!desc.value.trim() || desc.value === finTxAutoDescription) {
                    desc.value = auto;
                    finTxAutoDescription = auto;
                }
            }
        }

        document.addEventListener("click", function (e) {
            const picker = document.getElementById("financial-tx-test-picker");
            const box = document.getElementById("financial-tx-test-options");
            if (picker && box && !picker.contains(e.target)) box.classList.add("hidden");
        });

        function saveFinancialTx(event) {
            if (event) event.preventDefault();
            if (!(canAnyWrite("financial"))) { showToast("Your role cannot edit financial records.", "amber"); return; }
            const id = document.getElementById("financial-tx-id").value;
            const channel = document.getElementById("financial-tx-channel").value === "batch" ? "batch" : "patients";
            const list = transferList(channel);
            const type = document.getElementById("financial-tx-type").value;
            const description = document.getElementById("financial-tx-description").value.trim();
            const amountRaw = document.getElementById("financial-tx-amount").value;
            const date = document.getElementById("financial-tx-date").value;
            const status = normalizeFinStatus(document.getElementById("financial-tx-status").value);

            const prevTx = id ? list.find(x => x.id === id) : null;
            if (!type || !(transferTypes(channel).includes(type) || (prevTx && prevTx.type === type))) { showToast("Choose a valid transaction type.", "amber"); return; }
            let patientCode = null;
            if (channel === "patients") {
                const raw = String((document.getElementById("financial-tx-patient") || {}).value || "").trim();
                if (!raw) { showToast("Patient code is required for a patient transaction.", "amber"); return; }
                const known = (appState.patients || []).find(p => String(p.patientCode || "").toUpperCase() === raw.toUpperCase());
                if (!known) { showToast("Patient code " + raw + " is not in the Patients Pipeline. Add the patient there first.", "amber"); return; }
                patientCode = known.patientCode;
            }
            const medicalTests = (channel === "patients" && type === FIN_MEDICAL_TEST_TYPE && finTxSelectedTests.length)
                ? finTxSelectedTests.map(x => ({ key: x.key, agreementId: x.agreementId, itemName: x.itemName, price: Number(x.price) || 0 }))
                : null;
            const amountValue = medicalTests ? medicalTests.reduce((a, x) => a + x.price, 0) : Number(amountRaw);
            if (!description) { showToast("Transaction description is required.", "amber"); return; }
            if (!medicalTests && (amountRaw === "" || !isFinite(Number(amountRaw)) || Number(amountRaw) < 0)) { showToast("Transaction amount must be a positive number.", "amber"); return; }
            if (!date) { showToast("Transaction date is required.", "amber"); return; }

            if (id) {
                const t = list.find(x => x.id === id);
                if (!t) return;
                Object.assign(t, { type: type, patientCode: patientCode, description: description, amount: amountValue, date: date, status: status, medicalTests: medicalTests });
                logAudit("Financial", "Update", (channel === "batch" ? "Batch" : "Patient") + " transaction edited: " + description, { entity: description });
                showToast("Transaction updated.", "emerald");
            } else {
                list.push({ id: finId(channel === "batch" ? "btx" : "ptx"), type: type, patientCode: patientCode, description: description, amount: amountValue, date: date, status: status, medicalTests: medicalTests, createdAt: new Date().toISOString() });
                logAudit("Financial", "Create", (channel === "batch" ? "Batch" : "Patient") + " transaction added: " + description, { entity: description });
                showToast("Transaction added.", "emerald");
            }
            saveToLocalStorage();
            closeFinancialTxModal();
            renderFinancialCurrentTab();
        }

        // Invoice Word template: the supplied "AXIOM Project - Batch 1 Invoice" with its
        // letterhead header/footer, page border and styles kept; the dynamic parts are
        // tokens ({{DATE}}, {{INVOICE_NO}}, {{ATTN}}, {{SUMMARY}}, {{BODY}}, {{ROWS}}).
        const INVOICE_TEMPLATE_B64 = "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";
        const INVOICE_XML = {"para": "<w:p w:rsidR=\"00000000\" w:rsidDel=\"00000000\" w:rsidP=\"00000000\" w:rsidRDefault=\"00000000\" w:rsidRPr=\"00000000\" w14:paraId=\"00000007\"><w:pPr><w:spacing w:after=\"240\" w:before=\"240\" w:lineRule=\"auto\"/><w:rPr/></w:pPr>{{RUNS}}</w:p>", "bullet": "<w:p w:rsidR=\"00000000\" w:rsidDel=\"00000000\" w:rsidP=\"00000000\" w:rsidRDefault=\"00000000\" w:rsidRPr=\"00000000\" w14:paraId=\"00000009\"><w:pPr><w:numPr><w:ilvl w:val=\"0\"/><w:numId w:val=\"1\"/></w:numPr><w:spacing w:after=\"0\" w:afterAutospacing=\"0\" w:before=\"240\" w:lineRule=\"auto\"/><w:ind w:left=\"720\" w:hanging=\"360\"/></w:pPr>{{RUNS}}</w:p>", "run": "<w:r><w:rPr><w:rtl w:val=\"0\"/></w:rPr><w:t xml:space=\"preserve\">{{T}}</w:t></w:r>", "runBold": "<w:r><w:rPr><w:b w:val=\"1\"/><w:bCs w:val=\"1\"/><w:rtl w:val=\"0\"/></w:rPr><w:t xml:space=\"preserve\">{{T}}</w:t></w:r>", "runUnder": "<w:r><w:rPr><w:u w:val=\"single\"/><w:rtl w:val=\"0\"/></w:rPr><w:t xml:space=\"preserve\">{{T}}</w:t></w:r>", "row": "<w:tr><w:trPr><w:cantSplit w:val=\"0\"/><w:tblHeader w:val=\"0\"/></w:trPr><w:tc><w:tcPr><w:vAlign w:val=\"center\"/></w:tcPr><w:p w:rsidR=\"00000000\" w:rsidDel=\"00000000\" w:rsidP=\"00000000\" w:rsidRDefault=\"00000000\" w:rsidRPr=\"00000000\" w14:paraId=\"00000012\"><w:pPr><w:rPr><w:sz w:val=\"23\"/><w:szCs w:val=\"23\"/></w:rPr></w:pPr><w:r><w:rPr><w:sz w:val=\"18\"/><w:szCs w:val=\"18\"/><w:rtl w:val=\"0\"/></w:rPr><w:t xml:space=\"preserve\">{{C1}}</w:t></w:r><w:r><w:rPr><w:rtl w:val=\"0\"/></w:rPr></w:r></w:p></w:tc><w:tc><w:tcPr><w:vAlign w:val=\"center\"/></w:tcPr><w:p w:rsidR=\"00000000\" w:rsidDel=\"00000000\" w:rsidP=\"00000000\" w:rsidRDefault=\"00000000\" w:rsidRPr=\"00000000\" w14:paraId=\"00000013\"><w:pPr><w:rPr><w:sz w:val=\"23\"/><w:szCs w:val=\"23\"/></w:rPr></w:pPr><w:r><w:rPr><w:sz w:val=\"18\"/><w:szCs w:val=\"18\"/><w:rtl w:val=\"0\"/></w:rPr><w:t xml:space=\"preserve\">{{C2}}</w:t></w:r><w:r><w:rPr><w:rtl w:val=\"0\"/></w:rPr></w:r></w:p></w:tc><w:tc><w:tcPr><w:vAlign w:val=\"center\"/></w:tcPr><w:p w:rsidR=\"00000000\" w:rsidDel=\"00000000\" w:rsidP=\"00000000\" w:rsidRDefault=\"00000000\" w:rsidRPr=\"00000000\" w14:paraId=\"00000014\"><w:pPr><w:rPr><w:sz w:val=\"23\"/><w:szCs w:val=\"23\"/></w:rPr></w:pPr><w:r><w:rPr><w:sz w:val=\"18\"/><w:szCs w:val=\"18\"/><w:rtl w:val=\"0\"/></w:rPr><w:t xml:space=\"preserve\">{{C3}}</w:t></w:r><w:r><w:rPr><w:rtl w:val=\"0\"/></w:rPr></w:r></w:p></w:tc><w:tc><w:tcPr><w:vAlign w:val=\"center\"/></w:tcPr><w:p w:rsidR=\"00000000\" w:rsidDel=\"00000000\" w:rsidP=\"00000000\" w:rsidRDefault=\"00000000\" w:rsidRPr=\"00000000\" w14:paraId=\"00000015\"><w:pPr><w:rPr><w:sz w:val=\"23\"/><w:szCs w:val=\"23\"/></w:rPr></w:pPr><w:r><w:rPr><w:sz w:val=\"18\"/><w:szCs w:val=\"18\"/><w:rtl w:val=\"0\"/></w:rPr><w:t xml:space=\"preserve\">{{C4}}</w:t></w:r><w:r><w:rPr><w:rtl w:val=\"0\"/></w:rPr></w:r></w:p></w:tc><w:tc><w:tcPr><w:vAlign w:val=\"center\"/></w:tcPr><w:p w:rsidR=\"00000000\" w:rsidDel=\"00000000\" w:rsidP=\"00000000\" w:rsidRDefault=\"00000000\" w:rsidRPr=\"00000000\" w14:paraId=\"00000016\"><w:pPr><w:rPr><w:sz w:val=\"23\"/><w:szCs w:val=\"23\"/></w:rPr></w:pPr><w:r><w:rPr><w:sz w:val=\"18\"/><w:szCs w:val=\"18\"/><w:rtl w:val=\"0\"/></w:rPr><w:t xml:space=\"preserve\">{{C5}}</w:t></w:r><w:r><w:rPr><w:rtl w:val=\"0\"/></w:rPr></w:r></w:p></w:tc></w:tr>", "total": "<w:tr><w:trPr><w:cantSplit w:val=\"0\"/><w:trHeight w:val=\"266.982421875\" w:hRule=\"atLeast\"/><w:tblHeader w:val=\"0\"/></w:trPr><w:tc><w:tcPr><w:gridSpan w:val=\"2\"/><w:tcBorders><w:top w:color=\"000000\" w:space=\"0\" w:sz=\"8\" w:val=\"single\"/><w:left w:color=\"000000\" w:space=\"0\" w:sz=\"0\" w:val=\"nil\"/><w:bottom w:color=\"000000\" w:space=\"0\" w:sz=\"0\" w:val=\"nil\"/><w:right w:color=\"000000\" w:space=\"0\" w:sz=\"0\" w:val=\"nil\"/></w:tcBorders><w:shd w:fill=\"ffffff\" w:val=\"clear\"/><w:vAlign w:val=\"center\"/></w:tcPr><w:p w:rsidR=\"00000000\" w:rsidDel=\"00000000\" w:rsidP=\"00000000\" w:rsidRDefault=\"00000000\" w:rsidRPr=\"00000000\" w14:paraId=\"00000044\"><w:pPr><w:jc w:val=\"right\"/><w:rPr><w:b w:val=\"1\"/><w:bCs w:val=\"1\"/><w:color w:val=\"ffffff\"/><w:sz w:val=\"23\"/><w:szCs w:val=\"23\"/></w:rPr></w:pPr><w:r><w:rPr><w:rtl w:val=\"0\"/></w:rPr></w:r></w:p></w:tc><w:tc><w:tcPr><w:tcBorders><w:top w:color=\"434343\" w:space=\"0\" w:sz=\"8\" w:val=\"single\"/><w:left w:color=\"000000\" w:space=\"0\" w:sz=\"0\" w:val=\"nil\"/><w:bottom w:color=\"000000\" w:space=\"0\" w:sz=\"0\" w:val=\"nil\"/><w:right w:color=\"000000\" w:space=\"0\" w:sz=\"0\" w:val=\"nil\"/></w:tcBorders><w:shd w:fill=\"ffffff\" w:val=\"clear\"/><w:vAlign w:val=\"center\"/></w:tcPr><w:p w:rsidR=\"00000000\" w:rsidDel=\"00000000\" w:rsidP=\"00000000\" w:rsidRDefault=\"00000000\" w:rsidRPr=\"00000000\" w14:paraId=\"00000046\"><w:pPr><w:rPr><w:sz w:val=\"19\"/><w:szCs w:val=\"19\"/></w:rPr></w:pPr><w:r><w:rPr><w:rtl w:val=\"0\"/></w:rPr></w:r></w:p></w:tc><w:tc><w:tcPr><w:tcBorders><w:top w:color=\"434343\" w:space=\"0\" w:sz=\"8\" w:val=\"single\"/><w:left w:color=\"434343\" w:space=\"0\" w:sz=\"8\" w:val=\"single\"/><w:bottom w:color=\"434343\" w:space=\"0\" w:sz=\"8\" w:val=\"single\"/><w:right w:color=\"434343\" w:space=\"0\" w:sz=\"8\" w:val=\"single\"/></w:tcBorders><w:shd w:fill=\"cfe2f3\" w:val=\"clear\"/><w:vAlign w:val=\"center\"/></w:tcPr><w:p w:rsidR=\"00000000\" w:rsidDel=\"00000000\" w:rsidP=\"00000000\" w:rsidRDefault=\"00000000\" w:rsidRPr=\"00000000\" w14:paraId=\"00000047\"><w:pPr><w:rPr><w:sz w:val=\"19\"/><w:szCs w:val=\"19\"/></w:rPr></w:pPr><w:r><w:rPr><w:b w:val=\"1\"/><w:bCs w:val=\"1\"/><w:sz w:val=\"18\"/><w:szCs w:val=\"18\"/><w:rtl w:val=\"0\"/></w:rPr><w:t xml:space=\"preserve\">{{TL}}</w:t></w:r><w:r><w:rPr><w:rtl w:val=\"0\"/></w:rPr></w:r></w:p></w:tc><w:tc><w:tcPr><w:tcBorders><w:top w:color=\"434343\" w:space=\"0\" w:sz=\"8\" w:val=\"single\"/><w:left w:color=\"434343\" w:space=\"0\" w:sz=\"8\" w:val=\"single\"/><w:bottom w:color=\"434343\" w:space=\"0\" w:sz=\"8\" w:val=\"single\"/><w:right w:color=\"434343\" w:space=\"0\" w:sz=\"8\" w:val=\"single\"/></w:tcBorders><w:shd w:fill=\"cfe2f3\" w:val=\"clear\"/><w:vAlign w:val=\"center\"/></w:tcPr><w:p w:rsidR=\"00000000\" w:rsidDel=\"00000000\" w:rsidP=\"00000000\" w:rsidRDefault=\"00000000\" w:rsidRPr=\"00000000\" w14:paraId=\"00000048\"><w:pPr><w:rPr><w:b w:val=\"1\"/><w:bCs w:val=\"1\"/><w:sz w:val=\"23\"/><w:szCs w:val=\"23\"/></w:rPr></w:pPr><w:r><w:rPr><w:b w:val=\"1\"/><w:bCs w:val=\"1\"/><w:sz w:val=\"18\"/><w:szCs w:val=\"18\"/><w:rtl w:val=\"0\"/></w:rPr><w:t xml:space=\"preserve\">{{TV}}</w:t></w:r><w:r><w:rPr><w:rtl w:val=\"0\"/></w:rPr></w:r></w:p></w:tc></w:tr>"};

        // ---- Invoices ----
        const INVOICE_DEFAULT_SUMMARY = "Invoice Summary – AXIOM Bioregistry Study";
        const INVOICE_DEFAULT_BODY = [
            "We hereby submit the following invoice for the laboratory testing services provided by BioSenses Medical Labs in connection with the AXIOM Bioregistry Study, in accordance with the mutually agreed scope of work and applicable pricing terms.",
            "The total amount due for the period {FROM} to {TO} is **JOD {TOTAL_JOD} (USD {TOTAL_USD})**, covering {COUNT} pending transactions.",
            "The detailed breakdown of the applicable charges is presented below:"
        ].join("\n");
        let invoiceEditId = null;
        let invoiceSelected = new Set();   // "patients:id" / "batch:id"

        function invTodayStr() { return joToday(); }

        // e.g. Dec.05.2026 (the format used in the invoice template)
        function invDisplayDate(iso) {
            const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
            if (!m) return String(iso || "");
            return ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(m[2]) - 1] + "." + m[3] + "." + m[1];
        }

        // Invoice date as YYYYMMDD plus a two-digit sequence for that day: 2026120501.
        function nextInvoiceNo(dateIso, exceptId) {
            const prefix = String(dateIso || invTodayStr()).replace(/-/g, "");
            const max = finData().invoices.filter(x => x.id !== exceptId && String(x.invoiceNo || "").startsWith(prefix))
                .reduce((m, x) => Math.max(m, parseInt(String(x.invoiceNo).slice(prefix.length), 10) || 0), 0);
            return prefix + String(max + 1).padStart(2, "0");
        }

        // 1,200 for whole amounts, 32.50 otherwise (as in the invoice template).
        function invNum(v) {
            const n = Math.round((Number(v) || 0) * 100) / 100;
            const whole = Number.isInteger(n);
            return n.toLocaleString("en-US", { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 });
        }

        function invMoney(v) {
            return (Number(v) || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        }

        function invTxKey(channel, id) { return channel + ":" + id; }

        // Pending transactions in the range not billed on another invoice (plus this invoice's own).
        function invoiceCandidates() {
            const from = document.getElementById("inv-from").value;
            const to = document.getElementById("inv-to").value;
            const chans = [];
            if (document.getElementById("inv-ch-patients").checked) chans.push("patients");
            if (document.getElementById("inv-ch-batch").checked) chans.push("batch");
            const out = [];
            chans.forEach(ch => transferList(ch).forEach(t => {
                const mine = invoiceEditId && t.invoiceId === invoiceEditId;
                if (!mine && t.invoiceId && finData().invoices.some(x => x.id === t.invoiceId)) return;
                if (normalizeFinStatus(t.status) !== "Pending" && !mine) return;
                const d = String(t.date || "");
                if (from && d < from) return;
                if (to && d > to) return;
                out.push({ ch, t });
            }));
            return out.sort((a, b) => String(a.t.date || "").localeCompare(String(b.t.date || "")) ||
                String(a.t.patientCode || "").localeCompare(String(b.t.patientCode || ""), undefined, { numeric: true }));
        }

        // Why transactions of each kind are not in the list.
        function invoiceExclusionNote() {
            const from = document.getElementById("inv-from").value;
            const to = document.getElementById("inv-to").value;
            const onOtherInvoice = t => t.invoiceId && t.invoiceId !== invoiceEditId && finData().invoices.some(x => x.id === t.invoiceId);
            const parts = [];
            [["patients", "Patient"], ["batch", "Batch"]].forEach(([ch, label]) => {
                const all = transferList(ch);
                if (!document.getElementById("inv-ch-" + ch).checked) {
                    const pend = all.filter(t => normalizeFinStatus(t.status) === "Pending" && !onOtherInvoice(t)).length;
                    if (pend) parts.push(`<strong>${label}:</strong> ${pend} pending not included because “${label} transactions” is unticked`);
                    return;
                }
                const outside = [], status = {}, billed = {};
                all.forEach(t => {
                    const mine = invoiceEditId && t.invoiceId === invoiceEditId;
                    if (onOtherInvoice(t)) { billed[t.invoiceNo || "?"] = (billed[t.invoiceNo || "?"] || 0) + 1; return; }
                    const st = normalizeFinStatus(t.status);
                    if (st !== "Pending" && !mine) { status[st] = (status[st] || 0) + 1; return; }
                    const d = String(t.date || "");
                    if ((from && d < from) || (to && d > to)) outside.push(d);
                });
                const bits = [];
                if (outside.length) {
                    const ds = outside.filter(Boolean).sort();
                    bits.push(outside.length + " pending outside the date range" + (ds.length ? " (dated " + invDisplayDate(ds[0]) + (ds.length > 1 ? " – " + invDisplayDate(ds[ds.length - 1]) : "") + ")" : ""));
                }
                Object.keys(status).forEach(k => bits.push(status[k] + " " + k));
                Object.keys(billed).forEach(k => bits.push(billed[k] + " already on invoice " + k));
                if (!all.length) bits.push("none recorded");
                if (bits.length) parts.push(`<strong>${label}:</strong> ${bits.join(", ")}`);
            });
            return parts.length ? `<div class="mt-1.5 text-amber-900 bg-amber-50 border border-amber-200 rounded px-2 py-1.5"><i class="fa-solid fa-circle-info mr-1"></i>Not in the list — ${parts.join(" &nbsp;·&nbsp; ")}</div>` : "";
        }

        // A range covering every pending transaction not yet on an invoice.
        function invoiceDefaultRange() {
            const dates = [];
            ["patients", "batch"].forEach(ch => transferList(ch).forEach(t => {
                if (normalizeFinStatus(t.status) !== "Pending") return;
                if (t.invoiceId && finData().invoices.some(x => x.id === t.invoiceId)) return;
                if (/^\d{4}-\d{2}-\d{2}$/.test(String(t.date || ""))) dates.push(t.date);
            }));
            const today = invTodayStr();
            if (!dates.length) return { from: today.slice(0, 8) + "01", to: today };
            dates.sort();
            return { from: dates[0], to: dates[dates.length - 1] > today ? dates[dates.length - 1] : today };
        }

        function loadInvoiceCandidates(keepSelection) {
            const list = invoiceCandidates();
            if (!keepSelection) invoiceSelected = new Set(list.map(x => invTxKey(x.ch, x.t.id)));
            else invoiceSelected = new Set(Array.from(invoiceSelected).filter(k => list.some(x => invTxKey(x.ch, x.t.id) === k)));
            const body = document.getElementById("inv-candidates");
            body.innerHTML = list.length ? list.map(({ ch, t }) => {
                const k = invTxKey(ch, t.id);
                return `<tr class="${invoiceSelected.has(k) ? "" : "opacity-50"}">
                    <td class="px-2 py-1"><input type="checkbox" ${invoiceSelected.has(k) ? "checked" : ""} onchange="toggleInvoiceTx(${escapeAttr(JSON.stringify(k))}, this.checked)"></td>
                    <td class="px-2 py-1 font-mono">${escapeHtml(t.date || "")}</td>
                    <td class="px-2 py-1 font-mono font-bold">${ch === "batch" ? '<span class="text-violet-700">Batch</span>' : escapeHtml(t.patientCode || "—")}</td>
                    <td class="px-2 py-1">${escapeHtml(t.type || "")}</td>
                    <td class="px-2 py-1">${escapeHtml(t.description || "")}</td>
                    <td class="px-2 py-1 text-right font-mono">${invMoney(t.amount)}</td>
                </tr>`;
            }).join("") : `<tr><td colspan="6" class="px-2 py-4 text-center text-slate-400">No pending transactions in this range${document.getElementById("inv-from").value ? "" : " — choose the dates"}.</td></tr>`;
            renderInvoicePreview();
        }

        function toggleInvoiceTx(k, on) {
            if (on) invoiceSelected.add(k); else invoiceSelected.delete(k);
            loadInvoiceCandidates(true);
        }

        function setInvoiceSelection(all) {
            invoiceSelected = all ? new Set(invoiceCandidates().map(x => invTxKey(x.ch, x.t.id))) : new Set();
            loadInvoiceCandidates(true);
        }

        function selectedInvoiceTxs() {
            return invoiceCandidates().filter(x => invoiceSelected.has(invTxKey(x.ch, x.t.id)));
        }

        // Breakdown rows for the Word table.
        function buildInvoiceLines(items, style) {
            if (style === "detail") {
                return items.map(({ ch, t }) => ({
                    category: t.type + (t.description ? " – " + t.description : ""),
                    basis: ch === "batch" ? "Batch" : ("Patient " + (t.patientCode || "")).trim(),
                    qty: 1, unit: Number(t.amount) || 0, total: Number(t.amount) || 0
                }));
            }
            const groups = {};
            items.forEach(({ ch, t }) => {
                const key = ch + "|" + (t.type || "Others");
                (groups[key] = groups[key] || { ch, type: t.type || "Others", list: [] }).list.push(t);
            });
            return Object.values(groups).map(g => {
                const amounts = g.list.map(t => Number(t.amount) || 0);
                const total = amounts.reduce((a, b) => a + b, 0);
                const same = amounts.every(a => a === amounts[0]);
                return {
                    category: g.type,
                    basis: g.ch === "batch" ? "Per transaction" : "Per patient",
                    qty: g.list.length,
                    unit: same ? amounts[0] : null,
                    total
                };
            });
        }

        function invoiceRate() {
            const v = document.getElementById("inv-rate").value;
            return v === "" ? null : (Number(v) > 0 ? Number(v) : null);
        }

        function renderInvoicePreview() {
            const items = selectedInvoiceTxs();
            const lines = buildInvoiceLines(items, document.getElementById("inv-style").value);
            const total = lines.reduce((a, l) => a + l.total, 0);
            const rate = invoiceRate();
            document.getElementById("inv-preview").innerHTML = (lines.length ? lines.map(l => `<tr>
                    <td class="px-2 py-1">${escapeHtml(l.category)}</td><td class="px-2 py-1">${escapeHtml(l.basis)}</td>
                    <td class="px-2 py-1 text-right">${l.qty}</td><td class="px-2 py-1 text-right font-mono">${l.unit === null ? "Varies" : invNum(l.unit)}</td>
                    <td class="px-2 py-1 text-right font-mono">${invNum(l.total)}</td></tr>`).join("")
                : `<tr><td colspan="5" class="px-2 py-3 text-center text-slate-400">No transactions selected.</td></tr>`) +
                `<tr class="bg-blue-50 font-bold"><td colspan="4" class="px-2 py-1.5 text-right">Total Due</td><td class="px-2 py-1.5 text-right font-mono">JOD ${invNum(total)}${rate ? " = $" + invMoney(total * rate) : ""}</td></tr>`;
            const nP = items.filter(x => x.ch === "patients").length, nB = items.filter(x => x.ch === "batch").length;
            document.getElementById("inv-candidates-info").innerHTML = `<strong>${items.length}</strong> transaction${items.length === 1 ? "" : "s"} selected (${nP} patient, ${nB} batch) · total <strong class="font-mono">JOD ${invMoney(total)}</strong>${rate ? " (USD " + invMoney(total * rate) + ")" : ""}` + invoiceExclusionNote();
        }

        function onInvoiceDateChange() {
            if (invoiceEditId) return;   // an existing invoice keeps its number
            document.getElementById("inv-no").value = nextInvoiceNo(document.getElementById("inv-date").value || invTodayStr());
        }

        function openInvoiceModal(id) {
            if (!(canDo("financial", id ? "edit" : "add"))) { showToast("Your role cannot edit financial records.", "amber"); return; }
            const inv = id ? finData().invoices.find(x => x.id === id) : null;
            if (id && !inv) return;
            if (inv && invoicePayment(inv.id)) { showToast("This invoice is Paid by " + invoicePayment(inv.id).paymentId + ". Unlink it from the payment first.", "amber"); return; }
            invoiceEditId = inv ? inv.id : null;
            const today = invTodayStr();
            const monthStart = today.slice(0, 8) + "01";
            document.getElementById("invoice-modal-title").innerText = inv ? "Edit Invoice " + inv.invoiceNo : "New Invoice";
            document.getElementById("inv-date").value = inv ? inv.date : today;
            document.getElementById("inv-no").value = inv ? inv.invoiceNo : nextInvoiceNo(today);
            document.getElementById("inv-attn").value = inv ? (inv.attn || "") : "";
            document.getElementById("inv-summary").value = inv ? (inv.summary || "") : INVOICE_DEFAULT_SUMMARY;
            document.getElementById("inv-body").value = inv ? (inv.body || "") : INVOICE_DEFAULT_BODY;
            const defRange = invoiceDefaultRange();
            document.getElementById("inv-from").value = inv ? (inv.from || "") : defRange.from;
            document.getElementById("inv-to").value = inv ? (inv.to || "") : defRange.to;
            const ch = inv ? (inv.channels || ["patients", "batch"]) : ["patients", "batch"];
            document.getElementById("inv-ch-patients").checked = ch.includes("patients");
            document.getElementById("inv-ch-batch").checked = ch.includes("batch");
            document.getElementById("inv-style").value = inv ? (inv.style || "category") : "category";
            document.getElementById("inv-annex").checked = inv ? inv.annex !== false : true;
            document.getElementById("inv-stamp").checked = inv ? inv.stamp !== false : true;
            document.getElementById("inv-rate").value = inv ? (inv.usdRate === null || inv.usdRate === undefined ? "" : inv.usdRate) : "1.41";
            document.getElementById("inv-error").classList.add("hidden");
            if (inv) {
                invoiceSelected = new Set((inv.txRefs || []).map(r => invTxKey(r.ch, r.id)));
                loadInvoiceCandidates(true);
            } else {
                loadInvoiceCandidates(false);
            }
            document.getElementById("invoice-modal").classList.remove("hidden");
        }

        function closeInvoiceModal() {
            document.getElementById("invoice-modal").classList.add("hidden");
            invoiceEditId = null;
        }

        function saveInvoice(download) {
            if (!(canAnyWrite("financial"))) return;
            const err = (m) => { const e = document.getElementById("inv-error"); e.innerText = m; e.classList.remove("hidden"); };
            const date = document.getElementById("inv-date").value;
            const attn = document.getElementById("inv-attn").value.trim();
            const summary = document.getElementById("inv-summary").value.trim();
            const body = document.getElementById("inv-body").value.replace(/\r/g, "").trim();
            const from = document.getElementById("inv-from").value;
            const to = document.getElementById("inv-to").value;
            if (!date) return err("Choose the invoice date.");
            if (!attn) return err("Enter Attn. (who the invoice is addressed to).");
            if (!summary) return err("Enter the Invoice Summary.");
            if (!body) return err("Enter the Invoice Body.");
            if (!from || !to) return err("Choose the date range (From and To).");
            if (from > to) return err("The From date is after the To date.");
            const items = selectedInvoiceTxs();
            if (!items.length) return err("Select at least one pending transaction.");
            const style = document.getElementById("inv-style").value;
            const lines = buildInvoiceLines(items, style);
            const totalJOD = lines.reduce((a, l) => a + l.total, 0);
            const rate = invoiceRate();
            const channels = ["patients", "batch"].filter(c => document.getElementById("inv-ch-" + c).checked);
            const list = finData().invoices;
            let inv = invoiceEditId ? list.find(x => x.id === invoiceEditId) : null;
            const isNew = !inv;
            if (inv && invoicePayment(inv.id)) return err("This invoice is Paid by " + invoicePayment(inv.id).paymentId + ". Unlink it from the payment first.");
            if (isNew) {
                inv = { id: finId("inv"), invoiceNo: nextInvoiceNo(date), createdAt: new Date().toISOString(), createdBy: appState.currentUser ? appState.currentUser.username : "", payStatus: "Generated" };
                list.push(inv);
            }
            // Release the transactions this invoice no longer covers, then tag the selected ones.
            ["patients", "batch"].forEach(ch => transferList(ch).forEach(t => {
                if (t.invoiceId === inv.id) { delete t.invoiceId; delete t.invoiceNo; }
            }));
            items.forEach(({ t }) => { t.invoiceId = inv.id; t.invoiceNo = inv.invoiceNo; });
            Object.assign(inv, {
                date, attn, summary, body, from, to, channels, style, usdRate: rate,
                txRefs: items.map(({ ch, t }) => ({ ch, id: t.id })),
                lines, totalJOD, count: items.length,
                annex: document.getElementById("inv-annex").checked,
                stamp: document.getElementById("inv-stamp").checked,
                // the transactions as billed, for the annex (kept even if a transaction is changed later)
                details: items.map(({ ch, t }) => ({ ch, date: t.date || "", code: ch === "batch" ? "" : (t.patientCode || ""), type: t.type || "", description: t.description || "", amount: Number(t.amount) || 0 })),
                updatedAt: new Date().toISOString()
            });
            saveToLocalStorage();
            logAudit("Financial", isNew ? "Create" : "Update", (isNew ? "Invoice created: " : "Invoice updated: ") + inv.invoiceNo + " — " + items.length + " transactions, JOD " + invMoney(totalJOD), { entity: inv.invoiceNo });
            closeInvoiceModal();
            renderFinancialCurrentTab();
            showToast("Invoice " + inv.invoiceNo + " saved.", "emerald");
            if (download) downloadInvoiceWord(inv.id);
        }

        function deleteInvoice(id) {
            if (!(canDo("financial", "delete"))) { showToast("Your role cannot edit financial records.", "amber"); return; }
            const inv = finData().invoices.find(x => x.id === id);
            if (!inv) return;
            if (invoicePayment(id)) { showToast("This invoice is Paid by " + invoicePayment(id).paymentId + ". Unlink it from the payment first.", "amber"); return; }
            askConfirm(`Delete invoice ${inv.invoiceNo}? Its ${inv.count || 0} transaction(s) become available for a new invoice again.`, function () {
                if (invoicePayment(id)) { showToast("This invoice was just paid, so it was not deleted.", "amber"); return; }
                ["patients", "batch"].forEach(ch => transferList(ch).forEach(t => {
                    if (t.invoiceId === id) { delete t.invoiceId; delete t.invoiceNo; }
                }));
                const list = finData().invoices;
                const i = list.findIndex(x => x.id === id);
                if (i >= 0) list.splice(i, 1);
                logAudit("Financial", "Delete", "Invoice deleted: " + inv.invoiceNo, { entity: inv.invoiceNo });
                saveToLocalStorage();
                renderFinancialCurrentTab();
                showToast("Invoice " + inv.invoiceNo + " deleted.", "emerald");
            });
        }

        function renderInvoicesTable() {
            const tbody = document.getElementById("financial-invoices-tbody");
            if (!tbody) return;
            const all = finData().invoices;
            const q = ((document.getElementById("financial-search") || {}).value || "").trim().toLowerCase();
            const rows = all.filter(x => !q || [x.invoiceNo, x.attn, x.summary, x.date].some(v => String(v || "").toLowerCase().includes(q)))
                .slice().sort((a, b) => String(b.invoiceNo).localeCompare(String(a.invoiceNo), undefined, { numeric: true }));
            const statusCell = x => {
                const st = invoicePayStatus(x), pill = INV_STATUS_STYLE[st] + ";border-radius:999px;font-size:11px;font-weight:700;padding:3px 10px;white-space:nowrap";
                if (st === "Paid") return `<span class="inline-block" style="${pill}">Paid</span><div class="mt-1 font-mono text-[10px] font-bold text-blue-700">${escapeHtml(invoicePayment(x.id).paymentId)}</div>`;
                if (!canDo("financial", "edit")) return `<span class="inline-block" style="${pill}">${st}</span>`;
                return `<select style="${pill};padding-right:4px" title="Paid is set by linking an AXIOM payment" onchange="setInvoicePayStatus('${escapeAttr(x.id)}', this.value)">${INV_OPEN_STATUSES.map(s => `<option ${s === st ? "selected" : ""}>${s}</option>`).join("")}</select>`;
            };
            const locked = x => invoicePayment(x.id) ? ' style="opacity:.3"' : "";
            tbody.innerHTML = rows.length ? rows.map(x => `<tr>
                    <td class="px-3 py-2 font-mono font-bold text-violet-700 whitespace-nowrap">${escapeHtml(x.invoiceNo)}</td>
                    <td class="px-3 py-2 whitespace-nowrap">${escapeHtml(invDisplayDate(x.date))}</td>
                    <td class="px-3 py-2">${escapeHtml(x.attn || "")}</td>
                    <td class="px-3 py-2 text-slate-700">${escapeHtml(x.summary || "")}</td>
                    <td class="px-3 py-2 font-mono text-slate-600">${escapeHtml(x.from || "")} → ${escapeHtml(x.to || "")}</td>
                    <td class="px-3 py-2 text-right font-bold">${x.count || 0}</td>
                    <td class="px-3 py-2 text-right font-mono font-bold">${invMoney(x.totalJOD)}</td>
                    <td class="px-3 py-2">${statusCell(x)}</td>
                    <td class="px-3 py-2"><div class="flex items-center gap-2 whitespace-nowrap">
                        <button onclick="downloadInvoiceWord('${escapeAttr(x.id)}')" class="text-violet-700 hover:text-violet-900" title="Download Word"><i class="fa-solid fa-file-word"></i></button>
                        <button${locked(x)} onclick="openInvoiceModal('${escapeAttr(x.id)}')" class="btn-write${pv("financial", "edit")} text-blue-600 hover:text-blue-800" title="Edit"><i class="fa-solid fa-pen"></i></button>
                        <button${locked(x)} onclick="deleteInvoice('${escapeAttr(x.id)}')" class="btn-write${pv("financial", "delete")} text-rose-600 hover:text-rose-800" title="Delete"><i class="fa-solid fa-trash"></i></button>
                    </div></td></tr>`).join("")
                : `<tr><td colspan="9" class="px-3 py-8 text-center text-slate-500">${all.length ? "No invoices match your search." : "No invoices yet. Click “Create New Invoice”."}</td></tr>`;
        }

        // ---- Word file from the template ----
        function invXml(s) {
            return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
        }

        function invFill(proto, map) {
            // split/join, so "$" in values is never treated as a replacement pattern
            let out = proto.replace(/ w14:paraId="[^"]*"/g, "").replace(/ w14:textId="[^"]*"/g, "");
            Object.keys(map).forEach(k => { out = out.split("{{" + k + "}}").join(map[k]); });
            return out;
        }

        // "**bold**" segments become bold runs.
        function invRuns(text) {
            return String(text).split("**").map((seg, i) => seg ? invFill(i % 2 ? INVOICE_XML.runBold : INVOICE_XML.run, { T: invXml(seg) }) : "").join("");
        }

        // ---- Annex: detailed breakdown, one row per transaction (last page) ----
        function invoiceAnnexDetails(inv) {
            if (Array.isArray(inv.details) && inv.details.length) return inv.details;
            // invoices saved before the annex existed: rebuild from the transactions they cover
            return (inv.txRefs || []).map(ref => { const t = transferList(ref.ch).find(x => x.id === ref.id); return t ? { ch: ref.ch, date: t.date || "", code: ref.ch === "batch" ? "" : (t.patientCode || ""), type: t.type || "", description: t.description || "", amount: Number(t.amount) || 0 } : null; }).filter(Boolean);
        }
        function invoiceAnnexXml(inv) {
            const det = invoiceAnnexDetails(inv).slice().sort((a, b) => (a.ch === b.ch ? 0 : a.ch === "patients" ? -1 : 1) || String(a.type).localeCompare(String(b.type)) || String(a.date).localeCompare(String(b.date)) || String(a.code).localeCompare(String(b.code), undefined, { numeric: true }));
            if (!det.length) return "";
            const W = [520, 1250, 1500, 1900, 3365, 1500];   // = 10035, the width of the main table
            const run = (t, o = {}) => `<w:r><w:rPr>${o.b ? '<w:b w:val="1"/><w:bCs w:val="1"/>' : ""}<w:sz w:val="${o.sz || 18}"/><w:szCs w:val="${o.sz || 18}"/><w:rtl w:val="0"/></w:rPr><w:t xml:space="preserve">${invXml(t)}</w:t></w:r>`;
            const cell = (t, w, o = {}) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${o.span ? `<w:gridSpan w:val="${o.span}"/>` : ""}${o.fill ? `<w:shd w:fill="${o.fill}" w:val="clear"/>` : ""}<w:vAlign w:val="center"/></w:tcPr><w:p><w:pPr><w:spacing w:after="0" w:before="0"/>${o.right ? '<w:jc w:val="right"/>' : ""}</w:pPr>${String(t).split("\n").map((ln, i) => (i ? '<w:r><w:br/></w:r>' : "") + run(ln, o)).join("")}</w:p></w:tc>`;
            const row = (cells, header) => `<w:tr><w:trPr><w:cantSplit w:val="1"/>${header ? '<w:tblHeader w:val="1"/>' : ""}</w:trPr>${cells}</w:tr>`;
            const head = row(["#", "Date", "Patient / Batch", "Transaction Type", "Description", "Amount (JOD)"].map((h, i) => cell(h, W[i], { b: true, fill: "d9eaf7", right: i === 5 })).join(""), true);
            let body = "", n = 0, grand = 0;
            const groups = [];
            det.forEach(d => { const k = d.ch + "|" + d.type; let g = groups.find(x => x.k === k); if (!g) groups.push(g = { k, ch: d.ch, type: d.type, list: [] }); g.list.push(d); });
            groups.forEach(g => {
                g.list.forEach(d => {
                    n++; grand += d.amount;
                    body += row([cell(String(n), W[0]), cell(invDisplayDate(d.date), W[1]), cell(d.ch === "batch" ? "Batch" : (d.code || "—"), W[2]), cell(d.type || "—", W[3]), cell(d.description || "—", W[4]), cell(invNum(d.amount), W[5], { right: true })].join(""));
                });
                const sub = g.list.reduce((a, d) => a + d.amount, 0);
                body += row([cell(`Subtotal — ${g.ch === "batch" ? "Batch" : "Patients"} · ${g.type || "—"} (${g.list.length})`, W[0] + W[1] + W[2] + W[3] + W[4], { span: 5, b: true, fill: "f2f6fa", right: true }), cell(invNum(sub), W[5], { b: true, fill: "f2f6fa", right: true })].join(""));
            });
            const rate = inv.usdRate ? Number(inv.usdRate) : null;
            body += row([cell("Total", W[0] + W[1] + W[2] + W[3] + W[4], { span: 5, b: true, fill: "d9eaf7", right: true }), cell("JOD " + invNum(grand) + (rate ? "\n= $" + invMoney(grand * rate) : ""), W[5], { b: true, fill: "d9eaf7", right: true })].join(""));
            const tbl = `<w:tbl><w:tblPr><w:tblW w:w="10035" w:type="dxa"/><w:tblInd w:w="290" w:type="dxa"/><w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map(b => `<w:${b} w:color="000000" w:space="0" w:sz="4" w:val="single"/>`).join("")}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${W.map(w => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid>${head}${body}</w:tbl>`;
            const para = (runs, o = "") => `<w:p><w:pPr>${o}<w:ind w:left="290"/></w:pPr>${runs}</w:p>`;
            return `<w:p><w:r><w:br w:type="page"/></w:r></w:p>` +
                para(run("Annex — Detailed Invoice Breakdown", { b: true, sz: 26 }), '<w:spacing w:after="80"/>') +
                para(run(`Invoice ${inv.invoiceNo} · ${invDisplayDate(inv.from)} to ${invDisplayDate(inv.to)} · ${det.length} transaction${det.length === 1 ? "" : "s"}`, { sz: 18 }), '<w:spacing w:after="200"/>') +
                tbl + `<w:p><w:pPr><w:spacing w:after="0"/></w:pPr></w:p>`;
        }

        function invoiceDocumentXml(xml, inv) {
            const rate = inv.usdRate ? Number(inv.usdRate) : null;
            const total = Number(inv.totalJOD) || 0;
            const tokens = {
                "{TOTAL_JOD}": invNum(total),
                "{TOTAL_USD}": rate ? invMoney(total * rate) : "—",
                "{COUNT}": String(inv.count || 0),
                "{FROM}": invDisplayDate(inv.from),
                "{TO}": invDisplayDate(inv.to)
            };
            const fillTokens = (line) => Object.keys(tokens).reduce((s, k) => s.split(k).join(tokens[k]), line);
            const paragraphs = String(inv.body || "").split("\n").map(l => l.trim()).filter(Boolean).map(line => {
                const bullet = /^[-•]\s+/.test(line);
                const text = fillTokens(line.replace(/^[-•]\s+/, ""));
                return invFill(bullet ? INVOICE_XML.bullet : INVOICE_XML.para, { RUNS: invRuns(text) });
            }).join("");
            const rows = (inv.lines || []).map(l => invFill(INVOICE_XML.row, {
                C1: invXml(l.category), C2: invXml(l.basis), C3: invXml(String(l.qty)),
                C4: invXml(l.unit === null || l.unit === undefined ? "Varies" : invNum(l.unit)), C5: invXml(invNum(l.total))
            })).join("") + invFill(INVOICE_XML.total, {
                TL: "Total Due",
                TV: invXml("JOD " + invNum(total) + (rate ? "  = $" + invMoney(total * rate) : ""))
            });
            let out = invFill(xml, {
                DATE: invXml(invDisplayDate(inv.date)), INVOICE_NO: invXml(inv.invoiceNo), ATTN: invXml(inv.attn || ""),
                SUMMARY: invXml(inv.summary || ""), BODY: paragraphs, ROWS: rows
            });
            // the annex goes on its own last page, after the signature (before the page settings)
            if (inv.annex !== false) {
                const annex = invoiceAnnexXml(inv), at = out.lastIndexOf("<w:sectPr");
                if (annex && at > 0) out = out.slice(0, at) + annex + out.slice(at);
            }
            return out;
        }

        // ---- Stamp and signature: one transparent picture floating over the "Stamp :" / "Signature :" lines ----
        const INV_STAMP_REL = "rIdBsStamp";
        function invoiceStampRun() {
            const cmW = 6.6, emu = 360000;                                  // 6.6 cm wide, height from the picture's proportions
            const cx = Math.round(cmW * emu), cy = Math.round(cx * INVOICE_STAMP_SIZE.h / INVOICE_STAMP_SIZE.w);
            const x = Math.round(3.4 * emu), y = Math.round(-0.45 * emu);    // clear of the labels, from the "Stamp :" line down to "Signature :"
            return `<w:r><w:rPr><w:noProof/></w:rPr><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="251659264" behindDoc="0" locked="1" layoutInCell="1" allowOverlap="1">` +
                `<wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="column"><wp:posOffset>${x}</wp:posOffset></wp:positionH><wp:positionV relativeFrom="paragraph"><wp:posOffset>${y}</wp:posOffset></wp:positionV>` +
                `<wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="9101" name="BioSenses stamp and signature" descr="BioSenses stamp and signature"/>` +
                `<wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr>` +
                `<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">` +
                `<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="9101" name="stamp_signature.png"/><pic:cNvPicPr/></pic:nvPicPr>` +
                `<pic:blipFill><a:blip r:embed="${INV_STAMP_REL}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
                `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic>` +
                `</a:graphicData></a:graphic></wp:anchor></w:drawing></w:r>`;
        }
        function addInvoiceStamp(zip, xml) {
            const label = `<w:t xml:space="preserve">Stamp : </w:t></w:r>`;
            const at = xml.indexOf(label);
            if (at < 0 || typeof INVOICE_STAMP_PNG_B64 === "undefined") return Promise.resolve(xml);
            const out = xml.slice(0, at + label.length) + invoiceStampRun() + xml.slice(at + label.length);
            zip.file("word/media/stamp_signature.png", INVOICE_STAMP_PNG_B64, { base64: true });
            return Promise.all([zip.file("[Content_Types].xml").async("string"), zip.file("word/_rels/document.xml.rels").async("string")]).then(([ct, rels]) => {
                if (ct.indexOf('Extension="png"') < 0) zip.file("[Content_Types].xml", ct.replace("<Types ", "<Types ").replace(/(<Types[^>]*>)/, '$1<Default ContentType="image/png" Extension="png"/>'));
                if (rels.indexOf(INV_STAMP_REL) < 0) zip.file("word/_rels/document.xml.rels", rels.replace("</Relationships>", `<Relationship Id="${INV_STAMP_REL}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/stamp_signature.png"/></Relationships>`));
                return out;
            });
        }

        function buildInvoiceBlob(inv) {
            if (typeof JSZip === "undefined") return Promise.reject(new Error("The Word library (JSZip) did not load. Check the connection and reload the page."));
            return JSZip.loadAsync(INVOICE_TEMPLATE_B64, { base64: true }).then(zip =>
                zip.file("word/document.xml").async("string").then(xml => {
                    const filled = invoiceDocumentXml(xml, inv);
                    return (inv.stamp !== false ? addInvoiceStamp(zip, filled) : Promise.resolve(filled)).then(doc => {
                        zip.file("word/document.xml", doc);
                        return zip.generateAsync({ type: "blob", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", compression: "DEFLATE" });
                    });
                }));
        }

        function downloadInvoiceWord(id) {
            const inv = finData().invoices.find(x => x.id === id);
            if (!inv) return;
            buildInvoiceBlob(inv).then(blob => {
                const a = document.createElement("a");
                a.href = URL.createObjectURL(blob);
                a.download = "Invoice_" + inv.invoiceNo + ".docx";
                document.body.appendChild(a);
                a.click();
                setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
                logAudit("Financial", "Export", "Invoice downloaded: " + inv.invoiceNo, { entity: inv.invoiceNo });
            }).catch(e => showToast("Could not create the Word file: " + (e && e.message ? e.message : e), "rose"));
        }

        // ---- Payment status of invoices, set by a linked AXIOM payment ----
        // The link is kept in one place only: axiomPayments[].invoiceIds. An invoice is Paid while a payment lists it;
        // otherwise it shows its own payStatus (Generated, the default, or Submitted).
        // Transactions a payment settled carry settledBy (the payment id), so unlinking puts back only those.
        const INV_OPEN_STATUSES = ["Generated", "Submitted"];
        const INV_STATUS_STYLE = {
            "Generated": "background:#f1f5f9;color:#334155;border:1px solid #cbd5e1",
            "Submitted": "background:#dbeafe;color:#1d4ed8;border:1px solid #bfdbfe",
            "Paid": "background:#d1fae5;color:#047857;border:1px solid #a7f3d0"
        };

        function payInvoiceIds(x) {
            const v = x && x.invoiceIds;
            return Array.isArray(v) ? v.filter(Boolean) : (v && typeof v === "object" ? Object.keys(v).map(k => v[k]).filter(Boolean) : []);
        }

        function invoicePayment(invId) { return finData().axiomPayments.find(p => payInvoiceIds(p).includes(invId)) || null; }

        function invoiceOpenStatus(inv) { return INV_OPEN_STATUSES.includes(inv.payStatus) ? inv.payStatus : "Generated"; }

        function invoicePayStatus(inv) { return invoicePayment(inv.id) ? "Paid" : invoiceOpenStatus(inv); }

        function setInvoicePayStatus(id, status) {
            const inv = finData().invoices.find(x => x.id === id);
            if (!canDo("financial", "edit")) showToast("Your role cannot edit financial records.", "amber");
            else if (inv && invoicePayment(id)) showToast("This invoice is Paid by " + invoicePayment(id).paymentId + ".", "amber");
            else if (inv && INV_OPEN_STATUSES.includes(status) && status !== invoiceOpenStatus(inv)) {
                const before = invoiceOpenStatus(inv);
                inv.payStatus = status;
                logAudit("Financial", "Update", "Invoice " + inv.invoiceNo + " payment status: " + before + " \u2192 " + status, { entity: inv.invoiceNo });
                saveToLocalStorage();
                showToast("Invoice " + inv.invoiceNo + " is now " + status + ".", "emerald");
            }
            renderFinancialCurrentTab();
        }

        function invoiceTxs(invId) { return transferList("patients").concat(transferList("batch")).filter(t => t.invoiceId === invId); }

        // Pending transactions of the invoice become Paid; Cancelled, Waved Off and already Paid ones are left alone.
        function settleInvoice(inv, pay) {
            const txs = invoiceTxs(inv.id).filter(t => normalizeFinStatus(t.status) === "Pending");
            txs.forEach(t => { t.status = "Paid"; t.settledBy = pay.id; });
            logAudit("Financial", "Update", "Invoice " + inv.invoiceNo + " paid by " + pay.paymentId + " \u2014 " + txs.length + " transaction(s) set to Paid", { entity: inv.invoiceNo });
        }

        function settledTxs(invId, payId) { return invoiceTxs(invId).filter(t => t.settledBy === payId && normalizeFinStatus(t.status) === "Paid"); }

        function reopenInvoice(invId, pay) {
            const inv = finData().invoices.find(x => x.id === invId);
            const txs = settledTxs(invId, pay.id);
            txs.forEach(t => { t.status = "Pending"; });
            invoiceTxs(invId).forEach(t => { if (t.settledBy === pay.id) delete t.settledBy; });
            if (inv) logAudit("Financial", "Update", "Invoice " + inv.invoiceNo + " reopened (" + invoiceOpenStatus(inv) + "), no longer paid by " + pay.paymentId + " \u2014 " + txs.length + " transaction(s) back to Pending", { entity: inv.invoiceNo });
        }

        function reopenMessage(ids, payId) {
            const invs = finData().invoices.filter(x => ids.includes(x.id));
            const n = ids.reduce((a, id) => a + settledTxs(id, payId).length, 0);
            return (invs.length === 1 ? "Invoice " : "Invoices ") + invs.map(x => x.invoiceNo + " (" + invoiceOpenStatus(x) + ")").join(", ") +
                (invs.length === 1 ? " becomes" : " become") + " open again, and " + n + " transaction" + (n === 1 ? " goes" : "s go") + " back to Pending.";
        }

        // "Settles invoice(s)" in the payment window: open invoices, plus the ones this payment already settles.
        let payAutoAmounts = { usd: null, jod: null };

        function payInvoicePicker(x) {
            const mine = payInvoiceIds(x), edit = canDo("financial", "edit");
            const list = finData().invoices.filter(i => mine.includes(i.id) || (edit && !invoicePayment(i.id)))
                .sort((a, b) => String(b.invoiceNo).localeCompare(String(a.invoiceNo), undefined, { numeric: true }));
            const rows = list.map(i => {
                const n = invoiceTxs(i.id).length;
                return `<label class="flex items-center gap-2 px-3 py-2 border-b border-slate-100 ${edit ? "cursor-pointer" : ""}">
                    <input type="checkbox" name="payInvoice" value="${escapeAttr(i.id)}" ${mine.includes(i.id) ? "checked" : ""} ${edit ? "" : "disabled"} onchange="onPayInvoiceToggle()">
                    <span class="font-mono font-bold text-violet-700">${escapeHtml(i.invoiceNo)}</span>
                    <span>${escapeHtml(invDisplayDate(i.date))}</span>
                    <span class="text-slate-500">${invoicePayStatus(i)} \u00b7 ${n} transaction${n === 1 ? "" : "s"}</span>
                    <span class="font-mono font-bold" style="margin-left:auto">JOD ${invMoney(i.totalJOD)}</span></label>`;
            }).join("");
            return `<div class="sm:col-span-2"><label class="block font-bold text-slate-700 mb-1">Settles invoice(s) <span class="font-normal text-slate-500">(optional, open invoices only)</span></label>
                <div id="pay-invoices" class="border border-slate-300 rounded-lg overflow-y-auto" style="max-height:190px">${rows || '<div class="px-3 py-2 text-slate-500">No open invoices.</div>'}</div>
                <div id="pay-invoice-note" class="hidden mt-1.5 rounded-lg px-3 py-2"></div></div>`;
        }

        function payTickedIds() { return Array.from(document.querySelectorAll('#pay-invoices input[name="payInvoice"]:checked')).map(b => b.value); }

        // Fill the amounts from the ticked invoices, but never over an amount the user typed.
        function onPayInvoiceToggle() {
            const usd = document.querySelector('#record-modal-fields [name="payUSD"]'), jod = document.querySelector('#record-modal-fields [name="payJOD"]');
            const ids = payTickedIds(), invs = finData().invoices.filter(i => ids.includes(i.id));
            const sum = invs.reduce((a, i) => a + (Number(i.totalJOD) || 0), 0);
            const rated = invs.length && invs.every(i => Number(i.usdRate) > 0);
            const fill = (el, key, v) => {
                if (el.value !== "" && el.value !== payAutoAmounts[key]) return;
                el.value = v; payAutoAmounts[key] = v;
            };
            const wasUntouched = (jod.value === "" || jod.value === payAutoAmounts.jod) && (usd.value === "" || usd.value === payAutoAmounts.usd);
            fill(jod, "jod", invs.length ? sum.toFixed(2) : "");
            if (wasUntouched) fill(usd, "usd", rated ? invs.reduce((a, i) => a + (Number(i.totalJOD) || 0) * Number(i.usdRate), 0).toFixed(2) : "");
            renderPayInvoiceNote();
        }

        function renderPayInvoiceNote() {
            const box = document.getElementById("pay-invoice-note");
            if (!box) return;
            const ids = payTickedIds(), invs = finData().invoices.filter(i => ids.includes(i.id));
            box.classList.toggle("hidden", !invs.length);
            if (!invs.length) return;
            const raw = document.querySelector('#record-modal-fields [name="payJOD"]').value;
            const sum = invs.reduce((a, i) => a + (Number(i.totalJOD) || 0), 0);
            const diff = Math.round(((Number(raw) || 0) - sum) * 100) / 100;
            const cur = modalContext && modalContext.id ? finData().axiomPayments.find(p => p.id === modalContext.id) : null;
            const fresh = invs.filter(i => !payInvoiceIds(cur).includes(i.id));
            const txs = fresh.reduce((a, i) => a.concat(invoiceTxs(i.id)), []);
            const pend = txs.filter(t => normalizeFinStatus(t.status) === "Pending").length;
            const off = txs.filter(t => ["Cancelled", "Waved Off"].includes(normalizeFinStatus(t.status))).length;
            const ok = raw !== "" && diff === 0;
            box.style.cssText = ok ? "background:#ecfdf5;border:1px solid #a7f3d0;color:#065f46" : "background:#fffbeb;border:1px solid #fde68a;color:#92400e";
            box.innerHTML = `Invoices selected: <b>JOD ${invMoney(sum)}</b> \u00b7 ` +
                (raw === "" ? "<b>enter the payment amount in JOD</b>." : `Payment: <b>JOD ${invMoney(raw)}</b> \u00b7 ` + (diff === 0 ? "amounts match." : `<b>JOD ${invMoney(Math.abs(diff))} ${diff < 0 ? "less" : "more"}</b> than the invoice${invs.length === 1 ? "" : "s"}.`)) +
                (fresh.length ? ` Saving marks ${fresh.length} invoice${fresh.length === 1 ? "" : "s"} and ${pend} pending transaction${pend === 1 ? "" : "s"} as Paid.` : "") +
                (off ? ` ${off} Cancelled or Waved Off transaction${off === 1 ? " stays" : "s stay"} as ${off === 1 ? "it is" : "they are"}.` : "");
        }

        // ---- AXIOM Payments ----
        function nextAxiomPaymentId() {
            const max = finData().axiomPayments.reduce((m, x) => {
                const n = parseInt(String(x.paymentId || "").replace(/^\D+/, ""), 10);
                return isFinite(n) && n > m ? n : m;
            }, 0);
            return "PAY-" + String(max + 1).padStart(4, "0");
        }

        function payAmountCell(v, bold) {
            return v === "" || v === null || v === undefined
                ? '<span class="text-slate-300">\u2014</span>'
                : `<span class="${bold ? "font-bold" : ""}">${money(v)}</span>`;
        }

        function renderAxiomPaymentsTable() {
            const tbody = document.getElementById("financial-payments-tbody");
            if (!tbody) return;
            const all = finData().axiomPayments;
            const q = ((document.getElementById("financial-search") || {}).value || "").trim().toLowerCase();
            const rows = all.filter(x => !q || [x.paymentId, x.description, x.notes, x.date].some(v => String(v || "").toLowerCase().includes(q)))
                .slice().sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")) || String(b.paymentId).localeCompare(String(a.paymentId), undefined, { numeric: true }));
            tbody.innerHTML = rows.length ? rows.map(x => `
                <tr>
                    <td class="px-3 py-2 font-mono font-bold text-blue-700 whitespace-nowrap">${escapeHtml(x.paymentId)}</td>
                    <td class="px-3 py-2 text-slate-800">${escapeHtml(x.description || "")}${payInvoiceIds(x).map(i => finData().invoices.find(v => v.id === i)).filter(Boolean).map(v => `<span class="inline-block ml-1 rounded border border-violet-200 bg-violet-50 text-violet-800 px-1.5 py-0.5 text-[10px] font-bold" title="Settles invoice ${escapeAttr(v.invoiceNo)}"><i class="fa-solid fa-file-invoice mr-1"></i>${escapeHtml(v.invoiceNo)}</span>`).join("")}</td>
                    <td class="px-3 py-2 font-mono text-slate-600 whitespace-nowrap">${escapeHtml(x.date || "")}</td>
                    <td class="px-3 py-2 text-right font-mono">${payAmountCell(x.amountUSD)}</td>
                    <td class="px-3 py-2 text-right font-mono">${payAmountCell(x.amountJOD, true)}</td>
                    <td class="px-3 py-2 text-slate-600 whitespace-pre-line">${escapeHtml(x.notes || "")}</td>
                    <td class="px-3 py-2"><div class="flex items-center gap-2">
                        <button onclick="openAxiomPaymentModal('${escapeAttr(x.id)}')" class="btn-write${pv("financial", "edit")} text-blue-600 hover:text-blue-800" title="Edit"><i class="fa-solid fa-pen"></i></button>
                        <button onclick="deleteAxiomPayment('${escapeAttr(x.id)}')" class="btn-write${pv("financial", "delete")} text-rose-600 hover:text-rose-800" title="Delete"><i class="fa-solid fa-trash"></i></button>
                    </div></td>
                </tr>`).join("")
                : `<tr><td colspan="7" class="px-3 py-8 text-center text-slate-500">${all.length ? "No payments match your search." : "No AXIOM payments recorded yet."}</td></tr>`;
            const usd = rows.reduce((a, x) => a + (Number(x.amountUSD) || 0), 0);
            const jod = rows.reduce((a, x) => a + (Number(x.amountJOD) || 0), 0);
            document.getElementById("financial-payments-total").innerHTML = `${rows.length} of ${all.length} payment${all.length === 1 ? "" : "s"} shown \u2014 USD <span class="font-mono text-slate-900">${money(usd)}</span> \u00b7 JOD <span class="font-mono text-slate-900">${money(jod)}</span>`;
            document.getElementById("financial-payment-cards").innerHTML = `
                <div class="bg-white rounded-xl border border-slate-200 p-4"><div class="text-xs text-slate-500">Payments</div><div class="text-xl font-extrabold text-slate-900 mt-1">${rows.length}</div></div>
                <div class="bg-white rounded-xl border border-blue-200 p-4"><div class="text-xs text-slate-500">Total (USD)</div><div class="text-xl font-extrabold text-blue-700 mt-1">${money(usd)}</div></div>
                <div class="bg-white rounded-xl border border-emerald-200 p-4"><div class="text-xs text-slate-500">Total (JOD)</div><div class="text-xl font-extrabold text-emerald-700 mt-1">${money(jod)}</div></div>`;
        }

        function openAxiomPaymentModal(id) {
            if (!(canDo("financial", id ? "edit" : "add"))) { showToast("Your role cannot edit financial records.", "amber"); return; }
            const x = id ? finData().axiomPayments.find(p => p.id === id) : null;
            if (id && !x) return;
            modalContext = { type: "axiomPayment", id: x ? x.id : null };
            document.getElementById("record-modal-title").innerText = x ? "Edit AXIOM Payment \u2014 " + x.paymentId : "Add AXIOM Payment";
            const todayStr = joToday();
            const num = v => v === null || v === undefined ? "" : v;
            document.getElementById("record-modal-fields").innerHTML = `
                <div><label class="block font-bold text-slate-700 mb-1">Payment ID</label>
                    <input type="text" value="${escapeAttr(x ? x.paymentId : nextAxiomPaymentId())}" class="table-input font-mono bg-slate-100" readonly>
                    <p class="text-[11px] text-slate-500 mt-1">Generated automatically.</p></div>
                <div><label class="block font-bold text-slate-700 mb-1">Payment Date <span class="text-rose-600">*</span></label>
                    <input type="date" name="payDate" required value="${escapeAttr(x ? x.date : todayStr)}" class="table-input"></div>
                <div class="sm:col-span-2"><label class="block font-bold text-slate-700 mb-1">Payment Description <span class="text-rose-600">*</span></label>
                    <input type="text" name="payDescription" required value="${escapeAttr(x ? x.description : "")}" class="table-input" placeholder="e.g. Batch 3 settlement"></div>
                <div><label class="block font-bold text-slate-700 mb-1">Payment Amount (USD)</label>
                    <input type="number" step="0.01" min="0" name="payUSD" value="${escapeAttr(num(x ? x.amountUSD : ""))}" class="table-input" placeholder="0.00"></div>
                <div><label class="block font-bold text-slate-700 mb-1">Payment Amount (JOD)</label>
                    <input type="number" step="0.01" min="0" name="payJOD" value="${escapeAttr(num(x ? x.amountJOD : ""))}" class="table-input" placeholder="0.00" oninput="renderPayInvoiceNote()">
                    <p class="text-[11px] text-slate-500 mt-1">The JOD amount counts toward the Balance on the Dashboard.</p></div>
                ${payInvoicePicker(x)}
                <div class="sm:col-span-2"><label class="block font-bold text-slate-700 mb-1">Notes</label>
                    <textarea name="payNotes" rows="3" class="table-input">${escapeHtml(x ? (x.notes || "") : "")}</textarea></div>`;
            payAutoAmounts = { usd: null, jod: null };
            renderPayInvoiceNote();
            document.getElementById("record-modal").classList.remove("hidden");
        }

        function saveAxiomPaymentFromModal(fd) {
            const description = String(fd.get("payDescription") || "").trim();
            const date = String(fd.get("payDate") || "").trim();
            const usdRaw = String(fd.get("payUSD") || "").trim();
            const jodRaw = String(fd.get("payJOD") || "").trim();
            if (!description) { showToast("Payment description is required.", "amber"); return; }
            if (!date) { showToast("Payment date is required.", "amber"); return; }
            if (!usdRaw && !jodRaw) { showToast("Enter the amount in USD, JOD or both.", "amber"); return; }
            const bad = v => v !== "" && (!isFinite(Number(v)) || Number(v) < 0);
            if (bad(usdRaw) || bad(jodRaw)) { showToast("Amounts must be positive numbers.", "amber"); return; }
            const rec = {
                description, date,
                amountUSD: usdRaw === "" ? null : Number(usdRaw),
                amountJOD: jodRaw === "" ? null : Number(jodRaw),
                notes: String(fd.get("payNotes") || "").trim() || null
            };
            const payId = modalContext.id;
            const current = payId ? finData().axiomPayments.find(p => p.id === payId) : null;
            if (payId && !current) { showToast("This payment no longer exists.", "amber"); return; }
            const before = payInvoiceIds(current);
            // Without the Edit right the list is read-only, so the links stay as they are.
            const ids = canDo("financial", "edit") ? fd.getAll("payInvoice").map(String) : before;
            if (ids.length && !(Number(jodRaw) > 0)) { showToast("Enter the JOD amount of a payment that settles an invoice.", "amber"); return; }
            const removed = before.filter(i => !ids.includes(i));
            const commit = function () {
                const list = finData().axiomPayments;
                const added = ids.filter(i => !before.includes(i));
                // Someone else may have changed these while the window was open.
                const taken = added.some(i => !finData().invoices.some(v => v.id === i) || invoicePayment(i));
                let x = payId ? list.find(p => p.id === payId) : null;
                if (taken || (payId && (!x || payInvoiceIds(x).join() !== before.join()))) { showToast("The invoices or this payment changed meanwhile. Close this window and open it again.", "amber"); return; }
                rec.invoiceIds = ids.length ? ids : null;
                if (x) {
                    Object.assign(x, rec, { updatedAt: new Date().toISOString() });
                    logAudit("Financial", "Update", "AXIOM payment updated: " + x.paymentId + " \u2014 " + description, { entity: x.paymentId });
                } else {
                    x = Object.assign({ id: finId("pay"), paymentId: nextAxiomPaymentId(), createdAt: new Date().toISOString() }, rec);
                    list.push(x);
                    logAudit("Financial", "Create", "AXIOM payment added: " + x.paymentId + " \u2014 " + description, { entity: x.paymentId });
                }
                removed.forEach(i => reopenInvoice(i, x));
                added.forEach(i => settleInvoice(finData().invoices.find(v => v.id === i), x));
                saveToLocalStorage();
                closeRecordModal();
                renderFinancialCurrentTab();
                showToast("Payment " + x.paymentId + " saved." + (added.length ? " " + added.length + " invoice" + (added.length === 1 ? "" : "s") + " marked Paid." : ""), "emerald");
            };
            if (removed.length) askConfirm(reopenMessage(removed, payId), commit, { title: "Unlink from this payment?", okLabel: "Unlink and save" });
            else commit();
        }

        function deleteAxiomPayment(id) {
            if (!(canDo("financial", "delete"))) { showToast("Your role cannot edit financial records.", "amber"); return; }
            const x = finData().axiomPayments.find(p => p.id === id);
            if (!x) return;
            const linked = payInvoiceIds(x);
            askConfirm(`Delete payment ${x.paymentId} "${x.description}"?` + (linked.length ? " " + reopenMessage(linked, id) : ""), function () {
                const list = finData().axiomPayments;
                const i = list.findIndex(p => p.id === id);
                if (i >= 0) payInvoiceIds(list[i]).forEach(v => reopenInvoice(v, list[i]));
                if (i >= 0) list.splice(i, 1);
                logAudit("Financial", "Delete", "AXIOM payment deleted: " + x.paymentId + " \u2014 " + x.description, { entity: x.paymentId });
                saveToLocalStorage();
                showToast("Payment deleted.", "emerald");
                renderFinancialCurrentTab();
            });
        }

        function deleteFinancialTx(id, channel) {
            if (!(canDo("financial", "delete"))) { showToast("Your role cannot edit financial records.", "amber"); return; }
            const ch = channel === "batch" ? "batch" : "patients";
            const list = transferList(ch);
            const t = list.find(x => x.id === id);
            if (!t) return;
            askConfirm(`Delete transaction "${t.description}" (${money(t.amount)})?` + (t.invoiceNo ? ` It is on invoice ${t.invoiceNo}; the saved invoice keeps its amounts.` : ""), function () {
                const target = finData()[ch === "batch" ? "batchTxns" : "patientTxns"];
                const idx = target.findIndex(x => x.id === id);
                if (idx >= 0) target.splice(idx, 1);
                logAudit("Financial", "Delete", (ch === "batch" ? "Batch" : "Patient") + " transaction deleted: " + t.description, { entity: t.description });
                saveToLocalStorage();
                showToast("Transaction deleted.", "emerald");
                renderFinancialCurrentTab();
            });
        }

        function exportFinancialExcel() {
            if (typeof XLSX === "undefined") { showToast("Excel library unavailable.", "amber"); return; }
            if (financialTab === "consolidation") { exportFinancialConsolidation(); return; }
            const wb = XLSX.utils.book_new();
            const build = (list, withPatient) => list.map(t => {
                const row = { "Transaction Type": t.type };
                if (withPatient) row["Patient Code"] = t.patientCode || "";
                row["Transaction Description"] = t.description;
                if (withPatient) row["Medical Tests"] = Array.isArray(t.medicalTests) ? t.medicalTests.map(x => x.itemName + " (" + (Number(x.price) || 0) + ")").join("; ") : "";
                row["Transaction Amount"] = Number(t.amount) || 0;
                row["Transaction Date"] = t.date;
                row["Transaction Status"] = normalizeFinStatus(t.status);
                return row;
            });
            XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(build(finData().patientTxns, true)), "Patients Transactions");
            XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(build(finData().batchTxns, false)), "Batch Transactions");
            const payRows = finData().axiomPayments.map(x => ({
                "Payment ID": x.paymentId, "Payment Description": x.description, "Payment Date": x.date,
                "Payment Amount USD": x.amountUSD === null || x.amountUSD === undefined ? "" : Number(x.amountUSD),
                "Payment Amount JOD": x.amountJOD === null || x.amountJOD === undefined ? "" : Number(x.amountJOD),
                "Notes": x.notes || ""
            }));
            XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(payRows.length ? payRows : [{ "Payment ID": "", "Payment Description": "", "Payment Date": "", "Payment Amount USD": "", "Payment Amount JOD": "", "Notes": "" }]), "AXIOM Payments");
            XLSX.writeFile(wb, "Financial_Transactions_Export.xlsx");
            logAudit("Financial", "Export", "Financial transactions exported to Excel");
            showToast("Financial export downloaded.", "emerald");
        }


        // ==================== PATIENTS CONSOLIDATION (read-only) ====================
        // Every patient code processed in SOP Execution, with the patient's Paid, Pending and total
        // transaction amounts from Patients Transactions, or "Missing input" when nothing is recorded.
        // Cancelled and Waved Off transactions are not counted (Total = Paid + Pending).
        function finConsolidationRows() {
            const seen = new Set(), sop = [];
            const addRecords = list => (Array.isArray(list) ? list : []).forEach(r => {
                if (!r || typeof r !== "object") return;
                const key = r.id ? "id:" + r.id : null;
                if (key && seen.has(key)) return;
                if (key) seen.add(key);
                sop.push(r);
            });
            // The same records SOP Execution's Historical Log shows (the older local list only when there are none).
            const fromSop = typeof sopRecordsList !== "undefined" && Array.isArray(sopRecordsList) ? sopRecordsList : [];
            addRecords(fromSop.length ? fromSop : appState.sopRecords);

            const patients = new Map();       // upper-case code -> { code, paid, pending, count }
            let withoutCode = 0;
            sop.forEach(r => {
                const code = String(r.patientCode || "").trim();
                if (!code) { withoutCode++; return; }
                const k = code.toUpperCase();
                if (!patients.has(k)) patients.set(k, { code: code, paid: 0, pending: 0, count: 0 });
            });
            finData().patientTxns.forEach(t => {
                const p = patients.get(String((t && t.patientCode) || "").trim().toUpperCase());
                if (!p) return;
                const st = normalizeFinStatus(t.status);
                const amt = Number(t.amount) || 0;
                if (st === "Paid") { p.paid += amt; p.count++; }
                else if (st === "Pending") { p.pending += amt; p.count++; }
            });
            const rows = [...patients.values()].sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true, sensitivity: "base" }));
            rows.forEach(p => { p.recorded = p.count > 0; p.total = p.paid + p.pending; });
            return { rows: rows, withoutCode: withoutCode };
        }

        function finConsolidationFiltered() {
            const data = finConsolidationRows();
            const q = ((document.getElementById("fin-consol-search") || {}).value || "").trim().toLowerCase();
            const f = ((document.getElementById("fin-consol-filter") || {}).value || "");
            data.shown = data.rows.filter(p =>
                (!q || p.code.toLowerCase().includes(q)) &&
                (!f || (f === "recorded" ? p.recorded : !p.recorded)));
            return data;
        }

        function renderFinancialConsolidation() {
            const tbody = document.getElementById("fin-consol-tbody");
            if (!tbody) return;
            const data = finConsolidationFiltered();
            const all = data.rows, rows = data.shown;
            const missing = all.filter(p => !p.recorded).length;
            const summary = document.getElementById("fin-consol-summary");
            if (summary) {
                summary.innerHTML = `${all.length} patient${all.length === 1 ? "" : "s"} \u00b7 ${all.length - missing} recorded \u00b7 ` +
                    `<span class="${missing ? "text-rose-600 font-bold" : ""}">${missing} missing input</span>` +
                    (data.withoutCode ? ` \u00b7 <span class="text-amber-700">${data.withoutCode} SOP record${data.withoutCode === 1 ? "" : "s"} without a patient code</span>` : "");
            }
            const dash = '<span class="text-slate-300">\u2014</span>';
            const missingBadge = '<span class="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200"><i class="fa-solid fa-triangle-exclamation"></i>Missing input</span>';
            if (!rows.length) {
                tbody.innerHTML = `<tr><td colspan="4" class="px-4 py-8 text-center text-slate-500">${all.length ? "No patients match the current filters." : "No patients have been processed in SOP Execution yet."}</td></tr>`;
            } else {
                tbody.innerHTML = rows.map(p => `
                    <tr class="${p.recorded ? "" : "bg-rose-50/40"}">
                        <td class="px-4 py-2.5 font-mono font-extrabold text-indigo-700">${escapeHtml(p.code)}</td>
                        <td class="px-4 py-2.5 text-right">${p.recorded ? `<span class="font-mono font-bold text-emerald-700">${money(p.paid)}</span>` : dash}</td>
                        <td class="px-4 py-2.5 text-right">${p.recorded ? `<span class="font-mono font-bold text-amber-700">${money(p.pending)}</span>` : dash}</td>
                        <td class="px-4 py-2.5 text-right">${p.recorded ? `<span class="font-mono font-extrabold text-slate-900">${money(p.total)}</span>` : missingBadge}</td>
                    </tr>`).join("");
            }
            const tfoot = document.getElementById("fin-consol-tfoot");
            if (tfoot) {
                const sum = k => rows.reduce((a, p) => a + p[k], 0);
                tfoot.innerHTML = rows.length ? `<tr>
                    <td class="px-4 py-3 text-slate-700">Total</td>
                    <td class="px-4 py-3 text-right font-mono text-emerald-700">${money(sum("paid"))}</td>
                    <td class="px-4 py-3 text-right font-mono text-amber-700">${money(sum("pending"))}</td>
                    <td class="px-4 py-3 text-right font-mono text-slate-900">${money(sum("total"))}</td></tr>` : "";
            }
        }

        function exportFinancialConsolidation() {
            const rows = finConsolidationFiltered().shown.map(p => ({
                "Patient Code": p.code,
                "Total Paid (JOD)": p.recorded ? Number(p.paid.toFixed(2)) : "",
                "Total Pending (JOD)": p.recorded ? Number(p.pending.toFixed(2)) : "",
                "Total Transactions Amount (JOD)": p.recorded ? Number(p.total.toFixed(2)) : "Missing input"
            }));
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.length ? rows : [{ "Patient Code": "", "Total Paid (JOD)": "", "Total Pending (JOD)": "", "Total Transactions Amount (JOD)": "" }]), "Patients Consolidation");
            XLSX.writeFile(wb, "Financial_Patients_Consolidation.xlsx");
            logAudit("Financial", "Export", "Patients Consolidation exported to Excel");
            showToast("Patients Consolidation export downloaded.", "emerald");
        }

        // Called when SOP Execution records change, so an open Consolidation tab stays current.
        function refreshFinancialConsolidationIfOpen() {
            const panel = document.getElementById("financial-panel-consolidation");
            const mod = document.getElementById("mod-financial");
            if (financialTab === "consolidation" && panel && mod && !mod.classList.contains("hidden")) renderFinancialConsolidation();
        }
