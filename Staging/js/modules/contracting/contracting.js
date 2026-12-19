        // ==================== CONTRACTING & AGREEMENTS ====================
        // Admin-only module. Two record families share auto-IDs, multi-file
        // attachments and a repeatable scope table.
        const CONTRACTING_TABS = [
            { key: "contracts", label: "Contracting" },
            { key: "pricing", label: "Pricing Agreement" }
        ];
        let contractingTab = "contracts";
        let agreementDraftFiles = [];
        let agreementScopeRows = [];
        const ATTACH_MAX_BYTES = 2 * 1024 * 1024;

        function agrData() {
            if (!appState.contracting || typeof appState.contracting !== "object") appState.contracting = {};
            if (!Array.isArray(appState.contracting.contracts)) appState.contracting.contracts = [];
            if (!Array.isArray(appState.contracting.pricing)) appState.contracting.pricing = [];
            return appState.contracting;
        }

        // Sequential per calendar year, e.g. CON-2026-001.
        function nextAgreementId(kind) {
            const prefix = kind === "pricing" ? "PA" : "CON";
            const list = kind === "pricing" ? agrData().pricing : agrData().contracts;
            const year = joParts(Date.now()).y;
            let max = 0;
            list.forEach(r => {
                const m = String(r.id || "").match(new RegExp("^" + prefix + "-\\d{4}-(\\d+)$"));
                if (m) max = Math.max(max, parseInt(m[1], 10) || 0);
            });
            return prefix + "-" + year + "-" + String(max + 1).padStart(3, "0");
        }

        function agrEsc(v) { return escapeHtml(String(v === null || v === undefined ? "" : v)); }

        function fileSizeLabel(bytes) {
            const n = Number(bytes) || 0;
            if (n >= 1024 * 1024) return (n / (1024 * 1024)).toFixed(1) + " MB";
            return Math.max(1, Math.round(n / 1024)) + " KB";
        }

        function fileIcon(name, mime) {
            const ext = String(name || "").split(".").pop().toLowerCase();
            const m = String(mime || "").toLowerCase();
            if (m.indexOf("pdf") >= 0 || ext === "pdf") return "fa-file-pdf text-rose-600";
            if (["doc", "docx"].includes(ext) || m.indexOf("word") >= 0) return "fa-file-word text-blue-600";
            if (["xls", "xlsx", "csv"].includes(ext) || m.indexOf("excel") >= 0 || m.indexOf("spreadsheet") >= 0) return "fa-file-excel text-emerald-600";
            if (m.indexOf("image") >= 0 || ["png", "jpg", "jpeg", "gif", "webp", "bmp", "tif", "tiff"].includes(ext)) return "fa-file-image text-violet-600";
            return "fa-file text-slate-500";
        }

        function switchContractingTab(tab) {
            tab = firstVisibleTab("contracting", tab, CONTRACTING_TABS.map(t => t.key));
            contractingTab = tab;
            CONTRACTING_TABS.forEach(t => {
                const panel = document.getElementById("contracting-panel-" + t.key);
                if (panel) panel.classList.toggle("hidden", t.key !== tab);
                const btn = document.getElementById("contracting-tab-" + t.key);
                if (btn) btn.className = t.key === tab
                    ? "px-4 py-2 rounded-lg text-xs font-bold bg-indigo-600 text-white"
                    : "px-4 py-2 rounded-lg text-xs font-bold bg-slate-100 text-slate-700 hover:bg-slate-200";
            });
            const addBtn = document.getElementById("contracting-add-btn");
            if (addBtn) addBtn.innerHTML = tab === "pricing"
                ? '<i class="fa-solid fa-plus"></i><span>Add Pricing Agreement</span>'
                : '<i class="fa-solid fa-plus"></i><span>Add Contract</span>';
            applyRolePermissions();
            renderContractingCurrentTab();
        }

        function renderContractingTabs() {
            const box = document.getElementById("contracting-tabs");
            if (!box) return;
            box.innerHTML = CONTRACTING_TABS.map(t =>
                `<button id="contracting-tab-${t.key}" onclick="switchContractingTab('${t.key}')">${t.label}</button>`
            ).join("");
            switchContractingTab(contractingTab);
        }

        function renderContractingCurrentTab() {
            if (!document.getElementById("mod-contracting")) return;
            if (contractingTab === "pricing") renderPricingTable();
            else renderContractsTable();
        }

        function contractTotalCases(c) {
            return (Array.isArray(c.diseaseScope) ? c.diseaseScope : [])
                .reduce((a, r) => a + (Number(r.cases) || 0), 0);
        }

        function pricingTotal(p) {
            return (Array.isArray(p.pricingScope) ? p.pricingScope : [])
                .reduce((a, r) => a + (Number(r.price) || 0), 0);
        }

        function attachmentCell(list) {
            const files = Array.isArray(list) ? list : [];
            if (!files.length) return `<span class="text-slate-400">—</span>`;
            return files.map((f, i) => `
                <button onclick="downloadAgreementFile('${escapeAttr(f.id)}')" title="${escapeAttr(f.name)}"
                        class="inline-flex items-center gap-1 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded px-1.5 py-0.5 mr-1 mb-1 text-[10px] font-semibold text-slate-700">
                    <i class="fa-solid ${fileIcon(f.name, f.mime)}"></i><span class="max-w-[110px] truncate">${agrEsc(f.name)}</span>
                </button>`).join("");
        }

        function renderContractsTable() {
            const tbody = document.getElementById("contract-tbody");
            if (!tbody) return;
            const q = ((document.getElementById("contracting-search") || {}).value || "").trim().toLowerCase();
            const all = agrData().contracts;
            const rows = all.filter(c => !q || [c.id, c.batchId, c.contractValue, c.contractDate,
                (c.diseaseScope || []).map(d => d.disease).join(" ")].some(v => String(v || "").toLowerCase().includes(q)));

            const cards = document.getElementById("contracting-contract-cards");
            if (cards) {
                const totalCases = all.reduce((a, c) => a + contractTotalCases(c), 0);
                const batches = new Set(all.map(c => String(c.batchId || "").trim()).filter(Boolean));
                const diseases = new Set();
                all.forEach(c => (c.diseaseScope || []).forEach(d => { if (d.disease) diseases.add(d.disease); }));
                const withFiles = all.filter(c => (c.attachments || []).length).length;
                cards.innerHTML = `
                    <div class="bg-white rounded-xl border border-slate-200 p-4"><div class="text-xs text-slate-500">Contracts</div><div class="text-2xl font-extrabold text-slate-900 mt-1">${all.length}</div></div>
                    <div class="bg-white rounded-xl border border-slate-200 p-4"><div class="text-xs text-slate-500">Batches Covered</div><div class="text-2xl font-extrabold text-indigo-600 mt-1">${batches.size}</div></div>
                    <div class="bg-white rounded-xl border border-slate-200 p-4"><div class="text-xs text-slate-500">Total Cases in Scope</div><div class="text-2xl font-extrabold text-slate-900 mt-1">${totalCases}</div></div>
                    <div class="bg-white rounded-xl border border-slate-200 p-4"><div class="text-xs text-slate-500">Diseases Covered</div><div class="text-2xl font-extrabold text-indigo-600 mt-1">${diseases.size}</div><div class="text-[10px] text-slate-400 mt-1">${withFiles} with attachments</div></div>`;
            }

            if (!rows.length) {
                tbody.innerHTML = `<tr><td colspan="8" class="px-3 py-8 text-center text-slate-500">${all.length ? "No contracts match your search." : "No contracts yet. Add your first contract."}</td></tr>`;
                return;
            }
            tbody.innerHTML = rows.map(c => {
                const scope = Array.isArray(c.diseaseScope) ? c.diseaseScope : [];
                return `<tr>
                    <td class="px-3 py-2 font-mono font-bold text-indigo-700">${agrEsc(c.id)}</td>
                    <td class="px-3 py-2 font-mono">${agrEsc(c.batchId)}</td>
                    <td class="px-3 py-2 text-slate-700">${scope.length
                        ? scope.map(d => `<span class="inline-block bg-indigo-50 text-indigo-800 border border-indigo-200 rounded px-1.5 py-0.5 mr-1 mb-1 text-[10px] font-semibold">${agrEsc(d.disease)}${d.cases ? " (" + agrEsc(d.cases) + ")" : ""}</span>`).join("")
                        : `<span class="text-slate-400">—</span>`}</td>
                    <td class="px-3 py-2 text-right font-bold">${contractTotalCases(c)}</td>
                    <td class="px-3 py-2 text-right font-mono font-bold text-slate-900">${agrEsc(c.contractValue)}</td>
                    <td class="px-3 py-2 font-mono text-slate-600">${agrEsc(c.contractDate)}</td>
                    <td class="px-3 py-2">${attachmentCell(c.attachments)}</td>
                    <td class="px-3 py-2">
                        <div class="flex items-center gap-2">
                            <button onclick="openAgreementModal('contracts','${escapeAttr(c.id)}')" class="btn-write${pv("contracting", "edit")} text-blue-600 hover:text-blue-800" title="Edit"><i class="fa-solid fa-pen"></i></button>
                            <button onclick="deleteAgreement('contracts','${escapeAttr(c.id)}')" class="btn-write${pv("contracting", "delete")} text-rose-600 hover:text-rose-800" title="Delete"><i class="fa-solid fa-trash"></i></button>
                        </div>
                    </td>
                </tr>`;
            }).join("");
        }

        function renderPricingTable() {
            const tbody = document.getElementById("pricing-tbody");
            if (!tbody) return;
            const q = ((document.getElementById("contracting-search") || {}).value || "").trim().toLowerCase();
            const all = agrData().pricing;
            const rows = all.filter(p => !q || [p.id, p.name, p.pricingDate,
                (p.pricingScope || []).map(i => i.itemName + " " + i.itemDescription).join(" ")].some(v => String(v || "").toLowerCase().includes(q)));

            const cards = document.getElementById("contracting-pricing-cards");
            if (cards) {
                const items = all.reduce((a, p) => a + ((p.pricingScope || []).length), 0);
                const medItems = all.reduce((a, p) => a + ((p.pricingScope || []).filter(i => i && i.isMedicalTest === true).length), 0);
                const withFiles = all.filter(p => (p.attachments || []).length).length;
                cards.innerHTML = `
                    <div class="bg-white rounded-xl border border-slate-200 p-4"><div class="text-xs text-slate-500">Pricing Agreements</div><div class="text-2xl font-extrabold text-slate-900 mt-1">${all.length}</div></div>
                    <div class="bg-white rounded-xl border border-slate-200 p-4"><div class="text-xs text-slate-500">Priced Items</div><div class="text-2xl font-extrabold text-indigo-600 mt-1">${items}</div></div>
                    <div class="bg-white rounded-xl border border-slate-200 p-4"><div class="text-xs text-slate-500">Medical Test Items</div><div class="text-2xl font-extrabold text-emerald-600 mt-1">${medItems}</div></div>
                    <div class="bg-white rounded-xl border border-slate-200 p-4"><div class="text-xs text-slate-500">With Attachments</div><div class="text-2xl font-extrabold text-slate-900 mt-1">${withFiles}</div></div>`;
            }

            if (!rows.length) {
                tbody.innerHTML = `<tr><td colspan="7" class="px-3 py-8 text-center text-slate-500">${all.length ? "No pricing agreements match your search." : "No pricing agreements yet. Add your first one."}</td></tr>`;
                return;
            }
            tbody.innerHTML = rows.map(p => {
                const scope = Array.isArray(p.pricingScope) ? p.pricingScope : [];
                return `<tr>
                    <td class="px-3 py-2 font-mono font-bold text-indigo-700">${agrEsc(p.id)}</td>
                    <td class="px-3 py-2 font-semibold text-slate-900">${agrEsc(p.name)}</td>
                    <td class="px-3 py-2 text-slate-700 align-top">${pricingScopeViewTable(scope)}</td>
                    <td class="px-3 py-2 text-right font-bold align-top">${scope.length}</td>
                    <td class="px-3 py-2 font-mono text-slate-600">${agrEsc(p.pricingDate)}</td>
                    <td class="px-3 py-2">${attachmentCell(p.attachments)}</td>
                    <td class="px-3 py-2">
                        <div class="flex items-center gap-2">
                            <button onclick="openAgreementModal('pricing','${escapeAttr(p.id)}')" class="btn-write${pv("contracting", "edit")} text-blue-600 hover:text-blue-800" title="Edit"><i class="fa-solid fa-pen"></i></button>
                            <button onclick="deleteAgreement('pricing','${escapeAttr(p.id)}')" class="btn-write${pv("contracting", "delete")} text-rose-600 hover:text-rose-800" title="Delete"><i class="fa-solid fa-trash"></i></button>
                        </div>
                    </td>
                </tr>`;
            }).join("");
        }

        // Read-only copy of the Add/Edit pricing scope table, for the list view.
        function pricingScopeViewTable(scope) {
            if (!scope.length) return `<span class="text-slate-400">—</span>`;
            const money = v => (Number(v) || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
            return `<table class="min-w-[420px] w-full text-left border border-indigo-100 rounded text-[11px]">
                <thead><tr class="bg-indigo-50 text-[10px] font-bold uppercase text-slate-600">
                    <th class="px-2 py-1 w-6">#</th><th class="px-2 py-1">Item Name</th><th class="px-2 py-1">Item Description</th>
                    <th class="px-2 py-1 text-right">Item Price</th><th class="px-2 py-1 text-center">Is Medical Test</th>
                </tr></thead>
                <tbody class="divide-y divide-indigo-50">${scope.map((i, n) => `<tr>
                    <td class="px-2 py-1 text-slate-500 font-bold">${n + 1}</td>
                    <td class="px-2 py-1 font-semibold text-slate-800">${agrEsc(i.itemName)}</td>
                    <td class="px-2 py-1 text-slate-600">${agrEsc(i.itemDescription) || "—"}</td>
                    <td class="px-2 py-1 text-right font-mono">${money(i.price)}</td>
                    <td class="px-2 py-1 text-center">${i.isMedicalTest === true
                        ? '<span class="inline-block px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[10px]">Yes</span>'
                        : '<span class="text-slate-400">No</span>'}</td>
                </tr>`).join("")}</tbody></table>`;
        }

        // ---- scope rows ----
        function addDiseaseScopeRow(disease, cases) {
            agreementScopeRows.push({ disease: disease || "", cases: cases === undefined || cases === null ? "" : String(cases) });
            renderDiseaseScopeRows();
        }

        function addPricingScopeRow(itemName, itemDescription, price, isMedicalTest) {
            agreementScopeRows.push({
                itemName: itemName || "",
                itemDescription: itemDescription || "",
                price: price === undefined || price === null ? "" : String(price),
                isMedicalTest: isMedicalTest === true
            });
            renderPricingScopeRows();
        }

        function renderDiseaseScopeRows() {
            const tbody = document.getElementById("disease-scope-tbody");
            if (!tbody) return;
            const diseases = (appState.lookups.diseases || []).map(d => d.name).filter(Boolean);
            if (!agreementScopeRows.length) {
                tbody.innerHTML = `<tr><td colspan="4" class="px-2 py-3 text-center text-[11px] text-slate-500">No diseases added yet.</td></tr>`;
            } else {
                tbody.innerHTML = agreementScopeRows.map((r, i) => `
                    <tr>
                        <td class="px-2 py-1 text-center font-bold text-slate-500">${i + 1}</td>
                        <td class="px-2 py-1">
                            <input type="text" list="disease-scope-options" value="${escapeAttr(r.disease)}"
                                   oninput="updateScopeRow(${i},'disease',this.value)" class="table-input" placeholder="Disease name">
                        </td>
                        <td class="px-2 py-1">
                            <input type="number" min="0" step="1" value="${escapeAttr(r.cases)}"
                                   oninput="updateScopeRow(${i},'cases',this.value)" class="table-input text-right" placeholder="0">
                        </td>
                        <td class="px-2 py-1 text-center">
                            <button type="button" onclick="removeScopeRow(${i})" class="text-rose-500 hover:text-rose-700"><i class="fa-solid fa-trash-can"></i></button>
                        </td>
                    </tr>`).join("");
            }
            let list = document.getElementById("disease-scope-options");
            if (!list) {
                list = document.createElement("datalist");
                list.id = "disease-scope-options";
                document.body.appendChild(list);
            }
            list.innerHTML = diseases.map(d => `<option value="${escapeAttr(d)}"></option>`).join("");
            const total = agreementScopeRows.reduce((a, r) => a + (Number(r.cases) || 0), 0);
            const el = document.getElementById("disease-scope-total");
            if (el) el.textContent = total;
        }

        function renderPricingScopeRows() {
            const tbody = document.getElementById("pricing-scope-tbody");
            if (!tbody) return;
            if (!agreementScopeRows.length) {
                tbody.innerHTML = `<tr><td colspan="6" class="px-2 py-3 text-center text-[11px] text-slate-500">No items added yet.</td></tr>`;
            } else {
                tbody.innerHTML = agreementScopeRows.map((r, i) => `
                    <tr>
                        <td class="px-2 py-1 text-center font-bold text-slate-500">${i + 1}</td>
                        <td class="px-2 py-1"><input type="text" value="${escapeAttr(r.itemName)}" oninput="updateScopeRow(${i},'itemName',this.value)" class="table-input" placeholder="Item name"></td>
                        <td class="px-2 py-1"><input type="text" value="${escapeAttr(r.itemDescription)}" oninput="updateScopeRow(${i},'itemDescription',this.value)" class="table-input" placeholder="Description"></td>
                        <td class="px-2 py-1"><input type="text" value="${escapeAttr(r.price)}" oninput="updateScopeRow(${i},'price',this.value)" class="table-input text-right" placeholder="0.00"></td>
                        <td class="px-2 py-1 text-center"><input type="checkbox" ${r.isMedicalTest ? "checked" : ""} onchange="updateScopeRow(${i},'isMedicalTest',this.checked)" class="w-4 h-4 accent-indigo-600" title="Is Medical Test"></td>
                        <td class="px-2 py-1 text-center">
                            <button type="button" onclick="removeScopeRow(${i})" class="text-rose-500 hover:text-rose-700"><i class="fa-solid fa-trash-can"></i></button>
                        </td>
                    </tr>`).join("");
            }
            const total = agreementScopeRows.reduce((a, r) => a + (Number(r.price) || 0), 0);
            const el = document.getElementById("pricing-scope-total");
            if (el) el.textContent = total.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        }

        function updateScopeRow(idx, field, value) {
            if (!agreementScopeRows[idx]) return;
            agreementScopeRows[idx][field] = value;
            if (field === "cases" || field === "price") {
                if (contractingTab === "pricing") renderPricingScopeTotalsOnly();
                else renderDiseaseScopeRows();
            }
        }

        function renderPricingScopeTotalsOnly() {
            const total = agreementScopeRows.reduce((a, r) => a + (Number(r.price) || 0), 0);
            const el = document.getElementById("pricing-scope-total");
            if (el) el.textContent = total.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        }

        function removeScopeRow(idx) {
            agreementScopeRows.splice(idx, 1);
            if (contractingTab === "pricing") renderPricingScopeRows();
            else renderDiseaseScopeRows();
        }

        // ---- attachments ----
        function renderAgreementFileList() {
            const box = document.getElementById("agreement-file-list");
            if (!box) return;
            if (!agreementDraftFiles.length) {
                box.innerHTML = `<p class="text-[11px] text-slate-500">No files attached yet.</p>`;
                return;
            }
            box.innerHTML = agreementDraftFiles.map((f, i) => `
                <div class="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-2 py-1.5">
                    <div class="flex items-center gap-2 min-w-0">
                        <i class="fa-solid ${fileIcon(f.name, f.mime)}"></i>
                        <span class="text-[11px] font-semibold text-slate-700 truncate">${agrEsc(f.name)}</span>
                        <span class="text-[10px] text-slate-400 shrink-0">${fileSizeLabel(f.size)}</span>
                    </div>
                    <button type="button" onclick="removeAgreementFile(${i})" class="text-rose-500 hover:text-rose-700 shrink-0"><i class="fa-solid fa-xmark"></i></button>
                </div>`).join("");
        }

        function removeAgreementFile(idx) {
            agreementDraftFiles.splice(idx, 1);
            renderAgreementFileList();
        }

        function handleAgreementFiles(event) {
            const files = Array.from((event.target && event.target.files) || []);
            if (!files.length) return;
            const allowed = /\.(pdf|doc|docx|xls|xlsx|csv|png|jpe?g|gif|webp|bmp|tiff?)$/i;
            let pending = files.length;

            files.forEach(file => {
                if (!allowed.test(file.name)) {
                    showToast("Skipped " + file.name + " — only PDF, Word, Excel and image files are allowed.", "amber");
                    if (--pending === 0) renderAgreementFileList();
                    return;
                }
                if (file.size > ATTACH_MAX_BYTES) {
                    showToast("Skipped " + file.name + " — larger than 2 MB.", "amber");
                    if (--pending === 0) renderAgreementFileList();
                    return;
                }
                const reader = new FileReader();
                reader.onload = function () {
                    agreementDraftFiles.push({
                        id: "att-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
                        name: file.name,
                        mime: file.type || "",
                        size: file.size,
                        dataUrl: String(reader.result || "")
                    });
                    if (--pending === 0) renderAgreementFileList();
                };
                reader.onerror = function () {
                    showToast("Could not read " + file.name + ".", "amber");
                    if (--pending === 0) renderAgreementFileList();
                };
                reader.readAsDataURL(file);
            });
            event.target.value = "";
        }

        function downloadAgreementFile(fileId) {
            const data = agrData();
            const all = data.contracts.concat(data.pricing);
            let found = null;
            all.forEach(r => (r.attachments || []).forEach(f => { if (f.id === fileId) found = f; }));
            if (!found) { showToast("Attachment not found.", "amber"); return; }
            if (!found.dataUrl) { showToast("This attachment has no stored bytes — re-attach the file.", "amber"); return; }
            try {
                const raw = String(found.dataUrl);
                const comma = raw.indexOf(",");
                if (comma < 0) throw new Error("Malformed data URL");
                const meta = raw.slice(0, comma);
                const payload = raw.slice(comma + 1);
                const mime = (meta.match(/^data:([^;,]+)/) || [])[1] || found.mime || "application/octet-stream";
                let blob;
                if (/;base64/i.test(meta)) {
                    const binary = atob(payload);
                    const bytes = new Uint8Array(binary.length);
                    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
                    blob = new Blob([bytes], { type: mime });
                } else {
                    blob = new Blob([decodeURIComponent(payload)], { type: mime });
                }
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download = found.name || "attachment";
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                setTimeout(() => URL.revokeObjectURL(url), 1500);
            } catch (e) {
                showToast("Could not rebuild " + found.name + ".", "amber");
            }
        }

        // ---- modal ----
        // Adding always follows the tab you are on, so the Pricing tab can never
        // open the Contract form (the toolbar button carries no channel of its own).
        function openAgreementAdd() {
            openAgreementModal(contractingTab === "pricing" ? "pricing" : "contracts");
        }

        function openAgreementModal(kind, id) {
            if (!(canDo("contracting", id ? "edit" : "add"))) { showToast("Your role does not allow this in Contracting & Agreements.", "amber"); return; }
            const k = kind === "pricing" ? "pricing" : "contracts";
            const list = k === "pricing" ? agrData().pricing : agrData().contracts;
            const rec = id ? list.find(r => r.id === id) : null;

            document.getElementById("agreement-kind").value = k;
            document.getElementById("agreement-id").value = rec ? rec.id : "";
            document.getElementById("agreement-modal-title").innerText =
                (rec ? "Edit " : "Add ") + (k === "pricing" ? "Pricing Agreement" : "Contract");
            document.getElementById("agreement-modal-sub").innerText =
                rec ? "ID " + rec.id : "An ID is generated when you save.";

            document.getElementById("agreement-contract-fields").classList.toggle("hidden", k !== "contracts");
            document.getElementById("agreement-pricing-fields").classList.toggle("hidden", k !== "pricing");
            // The inactive half of the form is disabled outright, so no control in it can
            // ever participate in validation or contribute stray values.
            document.querySelectorAll("#agreement-contract-fields input").forEach(el => { el.disabled = (k !== "contracts"); });
            document.querySelectorAll("#agreement-pricing-fields input").forEach(el => { el.disabled = (k !== "pricing"); });

            agreementDraftFiles = rec && Array.isArray(rec.attachments) ? rec.attachments.map(f => Object.assign({}, f)) : [];
            agreementScopeRows = [];

            if (k === "contracts") {
                document.getElementById("contract-id-display").value = rec ? rec.id : nextAgreementId("contracts");
                document.getElementById("contract-batch-id").value = rec ? (rec.batchId || "") : "";
                document.getElementById("contract-date").value = rec ? (rec.contractDate || "") : joToday();
                document.getElementById("contract-value").value = rec ? (rec.contractValue || "") : "";
                const scope = rec && Array.isArray(rec.diseaseScope) && rec.diseaseScope.length ? rec.diseaseScope : [{}];
                scope.forEach(r => agreementScopeRows.push({ disease: r.disease || "", cases: r.cases === undefined || r.cases === null ? "" : String(r.cases) }));
                renderDiseaseScopeRows();
            } else {
                document.getElementById("pricing-id-display").value = rec ? rec.id : nextAgreementId("pricing");
                document.getElementById("pricing-name").value = rec ? (rec.name || "") : "";
                document.getElementById("pricing-date").value = rec ? (rec.pricingDate || "") : joToday();
                const scope = rec && Array.isArray(rec.pricingScope) && rec.pricingScope.length ? rec.pricingScope : [{}];
                scope.forEach(r => agreementScopeRows.push({
                    itemName: r.itemName || "",
                    itemDescription: r.itemDescription || "",
                    price: r.price === undefined || r.price === null ? "" : String(r.price),
                    isMedicalTest: r.isMedicalTest === true
                }));
                renderPricingScopeRows();
            }
            renderAgreementFileList();
            document.getElementById("agreement-modal").classList.remove("hidden");
        }

        function closeAgreementModal() {
            document.getElementById("agreement-modal").classList.add("hidden");
            agreementDraftFiles = [];
            agreementScopeRows = [];
        }

        function saveAgreement(event) {
            if (event) event.preventDefault();
            if (!(canAnyWrite("contracting"))) { showToast("Your role does not allow this in Contracting & Agreements.", "amber"); return; }
            const k = document.getElementById("agreement-kind").value === "pricing" ? "pricing" : "contracts";
            const data = agrData();
            const list = k === "pricing" ? data.pricing : data.contracts;
            const existingId = document.getElementById("agreement-id").value;

            if (k === "contracts") {
                const batchId = document.getElementById("contract-batch-id").value.trim();
                const contractDate = document.getElementById("contract-date").value;
                const contractValue = document.getElementById("contract-value").value.trim();
                if (!batchId) { showToast("Batch ID is required.", "amber"); return; }
                if (!contractDate) { showToast("Contract Date is required.", "amber"); return; }
                if (!contractValue) { showToast("Contract Value is required.", "amber"); return; }

                const scope = agreementScopeRows
                    .map(r => ({ disease: String(r.disease || "").trim(), cases: Number(r.cases) || 0 }))
                    .filter(r => r.disease);
                if (!scope.length) { showToast("Add at least one disease to the Disease Scope.", "amber"); return; }

                if (existingId) {
                    const rec = list.find(r => r.id === existingId);
                    if (!rec) return;
                    Object.assign(rec, { batchId, contractDate, contractValue, diseaseScope: scope, attachments: agreementDraftFiles, updatedAt: new Date().toISOString() });
                    logAudit("Contracting", "Update", "Contract updated: " + existingId, { entity: existingId });
                    showToast("Contract updated.", "emerald");
                } else {
                    const id = nextAgreementId("contracts");
                    list.push({ id, batchId, contractDate, contractValue, diseaseScope: scope, attachments: agreementDraftFiles, createdAt: new Date().toISOString() });
                    logAudit("Contracting", "Create", "Contract created: " + id, { entity: id });
                    showToast("Contract saved as " + id + ".", "emerald");
                }
            } else {
                const name = document.getElementById("pricing-name").value.trim();
                const pricingDate = document.getElementById("pricing-date").value;
                if (!name) { showToast("Pricing Agreement Name is required.", "amber"); return; }
                if (!pricingDate) { showToast("Pricing Agreement Date is required.", "amber"); return; }

                const scope = agreementScopeRows
                    .map(r => ({
                        itemName: String(r.itemName || "").trim(),
                        itemDescription: String(r.itemDescription || "").trim(),
                        price: Number(String(r.price || "").replace(/[^0-9.\-]/g, "")) || 0,
                        isMedicalTest: r.isMedicalTest === true
                    }))
                    .filter(r => r.itemName);
                if (!scope.length) { showToast("Add at least one item to the Pricing Scope.", "amber"); return; }

                if (existingId) {
                    const rec = list.find(r => r.id === existingId);
                    if (!rec) return;
                    Object.assign(rec, { name, pricingDate, pricingScope: scope, attachments: agreementDraftFiles, updatedAt: new Date().toISOString() });
                    logAudit("Contracting", "Update", "Pricing agreement updated: " + existingId, { entity: existingId });
                    showToast("Pricing agreement updated.", "emerald");
                } else {
                    const id = nextAgreementId("pricing");
                    list.push({ id, name, pricingDate, pricingScope: scope, attachments: agreementDraftFiles, createdAt: new Date().toISOString() });
                    logAudit("Contracting", "Create", "Pricing agreement created: " + id, { entity: id });
                    showToast("Pricing agreement saved as " + id + ".", "emerald");
                }
            }

            const saved = saveToLocalStorage();
            closeAgreementModal();
            renderContractingCurrentTab();
            if (!saved) showToast("Saved in this session, but browser storage is full — attachments may not persist.", "amber");
        }

        function deleteAgreement(kind, id) {
            if (!(canDo("contracting", "delete"))) { showToast("Your role does not allow this in Contracting & Agreements.", "amber"); return; }
            const k = kind === "pricing" ? "pricing" : "contracts";
            const data = agrData();
            const list = k === "pricing" ? data.pricing : data.contracts;
            const rec = list.find(r => r.id === id);
            if (!rec) return;
            const label = k === "pricing" ? (rec.name || rec.id) : rec.id;
            askConfirm("Delete " + (k === "pricing" ? "pricing agreement" : "contract") + " \u201c" + label + "\u201d? Any attachments will be removed too.", function () {
                const idx = list.findIndex(r => r.id === id);
                if (idx >= 0) list.splice(idx, 1);
                logAudit("Contracting", "Delete", (k === "pricing" ? "Pricing agreement deleted: " : "Contract deleted: ") + id, { entity: id });
                saveToLocalStorage();
                showToast("Deleted.", "emerald");
                renderContractingCurrentTab();
            });
        }

        function exportContractingExcel() {
            if (!(canDo("contracting", "view"))) { showToast("Your role does not allow this in Contracting & Agreements.", "amber"); return; }
            if (typeof XLSX === "undefined") { showToast("Excel library unavailable.", "amber"); return; }
            const data = agrData();
            const wb = XLSX.utils.book_new();

            const contractRows = [];
            data.contracts.forEach(c => {
                (c.diseaseScope || []).forEach(d => contractRows.push({
                    "Contract ID": c.id,
                    "Batch ID": c.batchId,
                    "Disease Name": d.disease,
                    "Number Of Cases": d.cases,
                    "Contract Date": c.contractDate,
                    "Contract Value": c.contractValue,
                    "Attachments": (c.attachments || []).map(f => f.name).join("; ")
                }));
            });
            const pricingRows = [];
            data.pricing.forEach(p => {
                (p.pricingScope || []).forEach(i => pricingRows.push({
                    "Pricing Agreement ID": p.id,
                    "Pricing Agreement Name": p.name,
                    "Item Name": i.itemName,
                    "Item Description": i.itemDescription,
                    "Item Price": i.price,
                    "Is Medical Test": i.isMedicalTest === true ? "Yes" : "No",
                    "Pricing Agreement Date": p.pricingDate,
                    "Attachments": (p.attachments || []).map(f => f.name).join("; ")
                }));
            });

            XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(
                contractRows.length ? contractRows : [{ "Contract ID": "", "Batch ID": "", "Disease Name": "", "Number Of Cases": "", "Contract Date": "", "Contract Value": "", "Attachments": "" }]
            ), "Contracts");
            XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(
                pricingRows.length ? pricingRows : [{ "Pricing Agreement ID": "", "Pricing Agreement Name": "", "Item Name": "", "Item Description": "", "Item Price": "", "Is Medical Test": "", "Pricing Agreement Date": "", "Attachments": "" }]
            ), "Pricing Agreements");
            XLSX.writeFile(wb, "Contracting_and_Agreements_Export.xlsx");
            logAudit("Contracting", "Export", "Contracting & Agreements exported to Excel");
            showToast("Export downloaded.", "emerald");
        }
