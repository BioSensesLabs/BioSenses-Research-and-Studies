        // ==================== OPTION H: ADMINISTRATION ====================
        const LOOKUP_CATEGORIES = [
            { key: "diseases", label: "1. Diseases & Target Cohorts", hint: "Master diseases list used across Patient Sourcing, Recruitment, Scheduling, and SOP. Grouped by Batch ID." },
            { key: "sourcingTypes", label: "2. Sourcing Types", hint: "Sourcing channels (Doctor, Medical Center, Group / Community, Social Media, Others)." },
            { key: "specialties", label: "3. Medical Specialties", hint: "Clinical specialties referenced in Patient Sourcing — stored with an English and an Arabic name." },
            { key: "visitStatuses", label: "4. Sourcing Visit Statuses", hint: "Visit status values (Completed, Scheduled, Pending)." },
            { key: "sampleTypes", label: "5. Sample Types per Disease", hint: "Specimen types (Blood, Blood & Urine, etc.) mapped by disease." },
            { key: "coreTests", label: "6. Core Tests per Disease", hint: "Required laboratory & pathology tests per disease. Grouped by disease." },
            { key: "sampleRequirements", label: "7. Sample Requirements per Disease", hint: "Tube types, volumes, and processing requirements per disease." },
            { key: "inclusionCriteria", label: "8. Inclusion Criteria per Disease (Table)", hint: "Manage multiple inclusion criteria rows per disease in a structured table. Grouped by disease." },
            { key: "exclusionCriteria", label: "9. Exclusion Criteria per Disease (Table)", hint: "Manage multiple exclusion criteria rows per disease in a structured table. Grouped by disease." },
            { key: "appointmentStatuses", label: "10. Appointment Statuses", hint: "Scheduling statuses (Scheduled, Confirmed, Completed, Cancelled)." },
            { key: "visitModels", label: "11. Visit Models", hint: "Visit delivery models (Home Visit, Clinic Visit, Hospital Visit)." },
            { key: "patientTxTypes", label: "12. Patients Transactions · Transaction Types", hint: "Transaction types offered in Financial → Patients Transactions. “Medical Tests” drives the test-price calculation, so it cannot be renamed or deleted. Records keep their type if you remove one." },
            { key: "batchTxTypes", label: "13. Batch Transactions · Transaction Types", hint: "Transaction types offered in Financial → Batch Transactions. Records keep their type if you remove one." }
        ];

        function initLookupSelector() {
            const sel = document.getElementById("admin-lookup-selector");
            if (!sel) return;
            sel.innerHTML = LOOKUP_CATEGORIES.map(c =>
                `<option value="${c.key}" ${c.key === appState.activeLookupCategory ? "selected" : ""}>${c.label}</option>`
            ).join("");
            updateLookupHintAndFilterBox();
        }

        function onSelectLookupCategory(catKey) {
            appState.activeLookupCategory = catKey;
            updateLookupHintAndFilterBox();
            renderLookupTable();
        }

        function isCriteriaLookupCategory(cat) {
            return cat === "inclusionCriteria" || cat === "exclusionCriteria";
        }

        function updateLookupHintAndFilterBox() {
            const cat = appState.activeLookupCategory;
            const meta = LOOKUP_CATEGORIES.find(c => c.key === cat) || LOOKUP_CATEGORIES[0];
            document.getElementById("admin-lookup-hint").innerText = meta.hint;

            const box = document.getElementById("admin-criteria-table-box");
            if (isCriteriaLookupCategory(cat)) {
                box.classList.remove("hidden");
                const filterSel = document.getElementById("admin-criteria-disease-filter");
                const currentFilter = filterSel.value || "";
                const diseases = (appState.lookups.diseases || []).map(d => d.name);
                filterSel.innerHTML = `<option value="">All Diseases (${diseases.length})</option>` +
                    diseases.map(d => `<option value="${escapeAttr(d)}" ${d === currentFilter ? "selected" : ""}>${escapeHtml(d)}</option>`).join("");
            } else {
                box.classList.add("hidden");
            }
        }

        // ===== Lookup rendering helpers (grouping) =====
        function lookupGroupHeaderRow(cols, label, count, icon) {
            return '<tr class="bg-slate-100">' +
                '<td colspan="' + cols + '" class="px-3 py-2 border-t-2 border-slate-300">' +
                    '<span class="inline-flex items-center gap-2">' +
                        '<i class="fa-solid ' + icon + ' text-slate-500 text-[11px]"></i>' +
                        '<span class="text-[11px] font-extrabold uppercase tracking-wider text-slate-700">' + escapeHtml(label) + '</span>' +
                        '<span class="px-2 py-0.5 rounded-full bg-white border border-slate-300 text-[10px] font-bold text-slate-600">' + count + '</span>' +
                    '</span>' +
                '</td>' +
            '</tr>';
        }

        function lookupEmptyRow(cols, msg) {
            return '<tr><td colspan="' + cols + '" class="px-4 py-6 text-center text-slate-400">' + escapeHtml(msg) + '</td></tr>';
        }

        function lookupActionCells(idx) {
            return '<td class="px-3 py-2 text-right space-x-1">' +
                '<button onclick="openLookupItemModal(' + idx + ')" class="btn-write' + pv("admin", "edit") + ' px-2 py-1 rounded bg-amber-100 text-amber-800 font-bold"><i class="fa-solid fa-pen"></i></button>' +
                '<button onclick="deleteLookupItem(' + idx + ')" class="btn-write' + pv("admin", "delete") + ' px-2 py-1 rounded bg-rose-100 text-rose-800 font-bold"><i class="fa-solid fa-trash"></i></button>' +
            '</td>';
        }

        function specialtyEnglish(item) {
            return String((item && item.value) || "");
        }

        function specialtyArabic(item) {
            return String((item && item.valueAr) || "");
        }
        // ===== end helpers =====

        function renderLookupTable() {
            if (typeof ensureFinTxTypeLookups === "function") ensureFinTxTypeLookups();
            const cat = appState.activeLookupCategory;
            const list = appState.lookups[cat] || [];
            const thead = document.getElementById("admin-lookup-thead");
            const tbody = document.getElementById("admin-lookup-tbody");

            // ---------- 1. DISEASES: grouped by Batch ID ----------
            if (cat === "diseases") {
                thead.innerHTML = '<tr>' +
                    '<th class="px-3 py-2 text-left w-12">#</th>' +
                    '<th class="px-3 py-2 text-left">Disease Name</th>' +
                    '<th class="px-3 py-2 text-left">Acronym</th>' +
                    '<th class="px-3 py-2 text-left">Target Cases</th>' +
                    '<th class="px-3 py-2 text-right w-28">Actions</th>' +
                '</tr>';

                if (!list.length) {
                    tbody.innerHTML = lookupEmptyRow(5, "No entries.");
                    applyRolePermissions();
                    return;
                }

                const indexed = list.map((item, idx) => ({ item, idx }));
                const groups = new Map();
                indexed.forEach(row => {
                    const batch = String((row.item && row.item.batchId) || "").trim();
                    const key = batch || "__NO_BATCH__";
                    if (!groups.has(key)) groups.set(key, []);
                    groups.get(key).push(row);
                });

                const groupKeys = Array.from(groups.keys()).sort((a, b) => {
                    if (a === "__NO_BATCH__") return 1;
                    if (b === "__NO_BATCH__") return -1;
                    return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
                });

                let html = "";
                groupKeys.forEach(key => {
                    const rows = groups.get(key).slice().sort((a, b) =>
                        String(a.item.name || "").localeCompare(String(b.item.name || ""), undefined, { sensitivity: "base" })
                    );
                    const label = key === "__NO_BATCH__" ? "No Batch ID assigned" : "Batch ID: " + key;
                    html += lookupGroupHeaderRow(5, label, rows.length, "fa-layer-group");
                    rows.forEach(({ item, idx }, i) => {
                        html += '<tr ondblclick="handleRowDoubleClick(event, () => openLookupItemModal(' + idx + '))" class="hover:bg-slate-50 cursor-pointer" title="Double-click to edit">' +
                            '<td class="px-3 py-2 font-mono text-slate-400">' + (i + 1) + '</td>' +
                            '<td class="px-3 py-2 font-semibold text-slate-900">' + escapeHtml(item.name || "") + '</td>' +
                            '<td class="px-3 py-2">' + escapeHtml(item.acronym || "") + '</td>' +
                            '<td class="px-3 py-2">' + escapeHtml(item.targetCases ?? "") + '</td>' +
                            lookupActionCells(idx) +
                        '</tr>';
                    });
                });
                tbody.innerHTML = html;

            // ---------- 2. CORE TESTS / INCLUSION / EXCLUSION: grouped by Disease ----------
            } else if (["coreTests", "inclusionCriteria", "exclusionCriteria"].includes(cat)) {
                thead.innerHTML = '<tr>' +
                    '<th class="px-3 py-2 text-left w-12">#</th>' +
                    '<th class="px-3 py-2 text-left">Criterion / Value</th>' +
                    '<th class="px-3 py-2 text-right w-28">Actions</th>' +
                '</tr>';

                const filterEl = document.getElementById("admin-criteria-disease-filter");
                const diseaseFilter = isCriteriaLookupCategory(cat) && filterEl ? filterEl.value : "";

                const rows = list
                    .map((item, idx) => ({ item, idx }))
                    .filter(({ item }) => !diseaseFilter || item.disease === diseaseFilter);

                if (!rows.length) {
                    tbody.innerHTML = lookupEmptyRow(3, diseaseFilter ? "No entries for this filter." : "No entries.");
                    applyRolePermissions();
                    return;
                }

                const groups = new Map();
                rows.forEach(row => {
                    const key = String(row.item.disease || "(No Disease)");
                    if (!groups.has(key)) groups.set(key, []);
                    groups.get(key).push(row);
                });

                const groupKeys = Array.from(groups.keys()).sort((a, b) =>
                    a.localeCompare(b, undefined, { sensitivity: "base" })
                );

                let html = "";
                groupKeys.forEach(key => {
                    const groupRows = groups.get(key).slice().sort((a, b) =>
                        String(a.item.value || "").localeCompare(String(b.item.value || ""), undefined, { sensitivity: "base" })
                    );
                    html += lookupGroupHeaderRow(3, key, groupRows.length, "fa-disease");
                    groupRows.forEach(({ item, idx }, i) => {
                        html += '<tr ondblclick="handleRowDoubleClick(event, () => openLookupItemModal(' + idx + '))" class="hover:bg-slate-50 cursor-pointer" title="Double-click to edit">' +
                            '<td class="px-3 py-2 font-mono text-slate-400">' + (i + 1) + '</td>' +
                            '<td class="px-3 py-2 whitespace-pre-line">' + escapeHtml(item.value || "") + '</td>' +
                            lookupActionCells(idx) +
                        '</tr>';
                    });
                });
                tbody.innerHTML = html;

            // ---------- 3. MEDICAL SPECIALTIES: English + Arabic ----------
            } else if (cat === "specialties") {
                thead.innerHTML = '<tr>' +
                    '<th class="px-3 py-2 text-left w-12">#</th>' +
                    '<th class="px-3 py-2 text-left">Name (English)</th>' +
                    '<th class="px-3 py-2 text-left">Name (Arabic)</th>' +
                    '<th class="px-3 py-2 text-right w-28">Actions</th>' +
                '</tr>';

                if (!list.length) {
                    tbody.innerHTML = lookupEmptyRow(4, "No entries.");
                    applyRolePermissions();
                    return;
                }

                tbody.innerHTML = list
                    .map((item, idx) => ({ item, idx }))
                    .sort((a, b) => specialtyEnglish(a.item).localeCompare(specialtyEnglish(b.item), undefined, { sensitivity: "base" }))
                    .map(({ item, idx }, i) =>
                        '<tr ondblclick="handleRowDoubleClick(event, () => openLookupItemModal(' + idx + '))" class="hover:bg-slate-50 cursor-pointer" title="Double-click to edit">' +
                            '<td class="px-3 py-2 font-mono text-slate-400">' + (i + 1) + '</td>' +
                            '<td class="px-3 py-2 font-semibold text-slate-900">' + escapeHtml(specialtyEnglish(item)) + '</td>' +
                            '<td class="px-3 py-2 text-right" dir="rtl">' + escapeHtml(specialtyArabic(item)) + '</td>' +
                            lookupActionCells(idx) +
                        '</tr>'
                    ).join("");

            // ---------- 4. SAMPLE TYPES / SAMPLE REQUIREMENTS: flat, disease column ----------
            } else if (["sampleTypes", "sampleRequirements"].includes(cat)) {
                thead.innerHTML = '<tr>' +
                    '<th class="px-3 py-2 text-left w-12">#</th>' +
                    '<th class="px-3 py-2 text-left">Disease</th>' +
                    '<th class="px-3 py-2 text-left">Criterion / Value</th>' +
                    '<th class="px-3 py-2 text-right w-28">Actions</th>' +
                '</tr>';
                tbody.innerHTML = list.map((item, idx) =>
                    '<tr ondblclick="handleRowDoubleClick(event, () => openLookupItemModal(' + idx + '))" class="hover:bg-slate-50 cursor-pointer" title="Double-click to edit">' +
                        '<td class="px-3 py-2 font-mono text-slate-400">' + (idx + 1) + '</td>' +
                        '<td class="px-3 py-2 font-semibold text-slate-900">' + escapeHtml(item.disease || "") + '</td>' +
                        '<td class="px-3 py-2 whitespace-pre-line">' + escapeHtml(item.value || "") + '</td>' +
                        lookupActionCells(idx) +
                    '</tr>'
                ).join("") || lookupEmptyRow(4, "No entries.");

            // ---------- 5. EVERYTHING ELSE: single value column ----------
            } else {
                thead.innerHTML = '<tr>' +
                    '<th class="px-3 py-2 text-left w-12">#</th>' +
                    '<th class="px-3 py-2 text-left">Lookup Value</th>' +
                    '<th class="px-3 py-2 text-right w-28">Actions</th>' +
                '</tr>';
                tbody.innerHTML = list.map((item, idx) =>
                    '<tr ondblclick="handleRowDoubleClick(event, () => openLookupItemModal(' + idx + '))" class="hover:bg-slate-50 cursor-pointer" title="Double-click to edit">' +
                        '<td class="px-3 py-2 font-mono text-slate-400">' + (idx + 1) + '</td>' +
                        '<td class="px-3 py-2 font-semibold text-slate-900">' + escapeHtml(item.value || "") + '</td>' +
                        lookupActionCells(idx) +
                    '</tr>'
                ).join("") || lookupEmptyRow(3, "No entries.");
            }
            applyRolePermissions();
        }

        function openLookupItemModal(idx = null) {
            if (!(canDo("admin", idx === null || idx === undefined ? "add" : "edit"))) return;
            const cat = appState.activeLookupCategory;
            const list = appState.lookups[cat] || [];
            const existing = idx !== null ? list[idx] : {};
            const meta = LOOKUP_CATEGORIES.find(c => c.key === cat);
            modalContext = { type: "lookupItem", category: cat, idx };
            document.getElementById("record-modal-title").innerText = (idx !== null ? "Edit" : "Add") + " — " + (meta ? meta.label : cat);

            const diseaseOptions = (appState.lookups.diseases || []).map(d => d.name);

            if (cat === "diseases") {
                document.getElementById("record-modal-fields").innerHTML = `
                    <div class="sm:col-span-2"><label class="block font-bold text-slate-700 mb-1">Batch ID</label><input type="text" name="batchId" value="${escapeAttr(existing.batchId || "")}" class="table-input" placeholder="e.g. BATCH-2026-A"></div>
                    <div class="sm:col-span-2"><label class="block font-bold text-slate-700 mb-1">Disease Name</label><input type="text" name="name" value="${escapeAttr(existing.name || "")}" class="table-input" required></div>
                    <div><label class="block font-bold text-slate-700 mb-1">Acronym</label><input type="text" name="acronym" value="${escapeAttr(existing.acronym || "")}" class="table-input"></div>
                    <div><label class="block font-bold text-slate-700 mb-1">Target Cases</label><input type="number" name="targetCases" value="${escapeAttr(existing.targetCases ?? 10)}" class="table-input"></div>
                `;
            } else if (cat === "specialties") {
                document.getElementById("record-modal-fields").innerHTML = `
                    <div class="sm:col-span-2"><label class="block font-bold text-slate-700 mb-1">Name (English)</label><input type="text" name="value" value="${escapeAttr(specialtyEnglish(existing))}" class="table-input" required></div>
                    <div class="sm:col-span-2"><label class="block font-bold text-slate-700 mb-1">Name (Arabic)</label><input type="text" name="valueAr" value="${escapeAttr(specialtyArabic(existing))}" class="table-input" dir="rtl" placeholder="الاسم باللغة العربية"></div>
                `;
            } else if (["sampleTypes", "coreTests", "sampleRequirements", "inclusionCriteria", "exclusionCriteria"].includes(cat)) {
                const filterSel = document.getElementById("admin-criteria-disease-filter");
                const defaultDisease = existing.disease || (filterSel && filterSel.value) || (diseaseOptions[0] || "");
                document.getElementById("record-modal-fields").innerHTML = `
                    <div class="sm:col-span-2"><label class="block font-bold text-slate-700 mb-1">Disease</label><select name="disease" class="table-input" required>${buildSelectOptions(diseaseOptions, defaultDisease, "-- Select Disease --")}</select></div>
                    <div class="sm:col-span-2"><label class="block font-bold text-slate-700 mb-1">Criterion / Lookup Value</label><textarea name="value" rows="3" class="table-input" required>${escapeHtml(existing.value || "")}</textarea></div>
                `;
            } else {
                document.getElementById("record-modal-fields").innerHTML = `
                    <div class="sm:col-span-2"><label class="block font-bold text-slate-700 mb-1">Value</label><input type="text" name="value" value="${escapeAttr(existing.value || "")}" class="table-input" required></div>
                `;
            }
            document.getElementById("record-modal").classList.remove("hidden");
        }

        function openCriteriaBatchModal() {
            if (!(canDo("admin", "add"))) return;
            const cat = appState.activeLookupCategory;
            if (!isCriteriaLookupCategory(cat)) return;

            const filterSel = document.getElementById("admin-criteria-disease-filter");
            const diseaseOptions = (appState.lookups.diseases || []).map(d => d.name);
            const selectedDisease = (filterSel && filterSel.value) || diseaseOptions[0] || "";

            const existingRows = (appState.lookups[cat] || [])
                .filter(entry => entry.disease === selectedDisease)
                .map(entry => entry.value || "")
                .join("\n");

            const label = cat === "inclusionCriteria" ? "Inclusion Criteria" : "Exclusion Criteria";
            modalContext = { type: "criteriaBatch", category: cat };
            document.getElementById("record-modal-title").innerText = `Batch Manage ${label} by Disease`;
            document.getElementById("record-modal-fields").innerHTML = `
                <div class="sm:col-span-2">
                    <label class="block font-bold text-slate-700 mb-1">Target Disease</label>
                    <select name="batchDisease" onchange="onBatchDiseaseChange(this.value)" class="table-input" required>
                        ${buildSelectOptions(diseaseOptions, selectedDisease, "-- Select Disease --")}
                    </select>
                </div>
                <div class="sm:col-span-2">
                    <label class="block font-bold text-slate-700 mb-1">Criteria Rows (one criterion per line — each line becomes a table row)</label>
                    <textarea id="batch-criteria-textarea" name="batchCriteriaRows" rows="7" class="table-input" placeholder="Enter one criterion per line...">${escapeHtml(existingRows)}</textarea>
                </div>
            `;
            document.getElementById("record-modal").classList.remove("hidden");
        }

        function onBatchDiseaseChange(diseaseName) {
            if (!modalContext || modalContext.type !== "criteriaBatch") return;
            const cat = modalContext.category;
            const textarea = document.getElementById("batch-criteria-textarea");
            if (!textarea) return;
            textarea.value = (appState.lookups[cat] || [])
                .filter(entry => entry.disease === diseaseName)
                .map(entry => entry.value || "")
                .join("\n");
        }

        function buildLookupItemFromForm(cat, fd, prev) {
            const baseId = prev && prev.id ? prev.id : (cat.slice(0, 3) + "-" + Date.now());
            if (cat === "diseases") {
                return {
                    id: baseId,
                    batchId: String(fd.get("batchId") || "").trim(),
                    name: fd.get("name"),
                    acronym: fd.get("acronym") || "",
                    targetCases: Number(fd.get("targetCases")) || 0
                };
            }
            if (cat === "specialties") {
                return {
                    id: baseId,
                    value: String(fd.get("value") || "").trim(),
                    valueAr: String(fd.get("valueAr") || "").trim()
                };
            }
            if (["sampleTypes", "coreTests", "sampleRequirements", "inclusionCriteria", "exclusionCriteria"].includes(cat)) {
                return {
                    id: baseId,
                    disease: fd.get("disease"),
                    value: fd.get("value")
                };
            }
            return {
                id: baseId,
                value: fd.get("value")
            };
        }

        function deleteLookupItem(idx) {
            if (!(canDo("admin", "delete"))) return;
            const cat = appState.activeLookupCategory;
            if (!appState.lookups[cat]) return;
            const item = appState.lookups[cat][idx];
            const label = item ? (item.name || item.value || item.valueAr || "this value") : "this value";
            if (typeof FIN_LOCKED_TX_TYPES !== "undefined" && (FIN_LOCKED_TX_TYPES[cat] || []).includes(item && item.value)) {
                showToast("\u201c" + label + "\u201d is used by the Financial calculations and cannot be deleted.", "rose"); return;
            }
            askConfirm("Delete \u201c" + String(label) + "\u201d from this lookup? Records already using it are not changed.", function () {
                appState.lookups[cat].splice(idx, 1);
                saveToLocalStorage();
                renderLookupTable();
                logAudit("Administration", "Delete", "Deleted lookup entry in " + cat + ": " + String(label), { entity: String(label) });
                showToast("Lookup entry deleted.", "amber");
            });
        }

        // ---------- User accounts ----------
        // Role choices for an account; only the Super Admin may hand out the Super Admin role.
        function userRoleOptionsHtml(selected) {
            const names = getRoleDefs().map(r => r.name);
            if (isSuperAdmin()) names.unshift(SUPER_ADMIN_ROLE);
            if (selected && names.indexOf(selected) === -1) names.push(selected);
            return names.map(n => `<option value="${escapeAttr(n)}" ${n === selected ? "selected" : ""}>${escapeHtml(n)}</option>`).join("");
        }

        function superAdminCount() { return (appState.users || []).filter(u => u.role === SUPER_ADMIN_ROLE).length; }

        let revealedPasswords = {};

        function renderAdminUsers() {
            const tbody = document.getElementById("admin-users-tbody");
            if (!tbody) return;
            const sel = document.getElementById("new-user-role");
            if (sel) { const cur = sel.value; sel.innerHTML = userRoleOptionsHtml(cur || "Viewer"); }
            const sup = isSuperAdmin();
            const thPass = document.getElementById("admin-users-th-pass");
            if (thPass) thPass.classList.toggle("hidden", !sup);
            const meUser = appState.currentUser;
            const users = appState.users || [];
            const pending = users.filter(u => !u.uid).length;
            const summary = document.getElementById("admin-users-switch-summary");
            if (summary) {
                summary.className = "text-[11px] font-semibold rounded-lg px-3 py-2 border " + (pending ? "bg-amber-50 border-amber-200 text-amber-800" : "bg-emerald-50 border-emerald-200 text-emerald-800");
                summary.innerHTML = pending
                    ? `<i class="fa-solid fa-hourglass-half mr-1"></i>${pending} of ${users.length} account${users.length === 1 ? "" : "s"} still sign in with a username. Each switches to email at their next sign-in.`
                    : `<i class="fa-solid fa-shield-halved mr-1"></i>All ${users.length} accounts sign in with their email.`;
            }
            tbody.innerHTML = users.map((u, idx) => {
                const isMe = !!meUser && (meUser.key ? u.key === meUser.key : u.username === meUser.username);
                const protectedSuper = u.role === SUPER_ADMIN_ROLE && !sup;
                const lastSuper = u.role === SUPER_ADMIN_ROLE && superAdminCount() <= 1;
                const unknown = u.role !== SUPER_ADMIN_ROLE && !findRoleDef(u.role);
                const roleCell = sup && !(isMe && lastSuper)
                    ? `<select onchange="changeUserRole(${idx}, this.value)" class="table-input text-xs py-1 max-w-[180px]">${userRoleOptionsHtml(u.role)}</select>`
                    : `<span class="px-2 py-0.5 rounded-full text-[11px] font-bold ${u.role === SUPER_ADMIN_ROLE ? "bg-violet-100 text-violet-800" : "bg-slate-100 text-slate-800"}">${escapeHtml(u.role || "")}</span>`;
                // Email: editable by the Super Admin until the account has switched (then it is the sign-in identity).
                const emailCell = u.uid
                    ? `<span class="text-xs">${escapeHtml(u.email)}</span>`
                    : (sup ? `<input type="email" value="${escapeAttr(u.email)}" onchange="setUserEmail(${idx}, this.value)" class="table-input text-xs py-1 min-w-[180px]" placeholder="name@company.com">`
                           : `<span class="text-xs ${u.email ? "" : "text-slate-400"}">${escapeHtml(u.email || "not set")}</span>`);
                const statusCell = u.uid
                    ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 whitespace-nowrap"><i class="fa-solid fa-shield-halved mr-1"></i>Email sign-in</span>`
                    : `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 whitespace-nowrap" title="Switches automatically at the next sign-in"><i class="fa-solid fa-hourglass-half mr-1"></i>Not switched yet</span>`;
                let passCell = "";
                if (sup) {
                    if (u.uid) {
                        passCell = `<td class="px-3 py-2 whitespace-nowrap"><span class="text-[11px] text-slate-400 mr-1">Protected</span><button onclick="sendUserResetEmail(${idx})" class="px-1.5 py-0.5 rounded bg-amber-100 hover:bg-amber-200 text-amber-800 font-bold text-[11px]" title="Email ${escapeAttr(u.email)} a link to set a new password"><i class="fa-solid fa-envelope mr-1"></i>Send reset email</button></td>`;
                    } else {
                        const shown = revealedPasswords[u.key];
                        passCell = `<td class="px-3 py-2 whitespace-nowrap"><span class="font-mono text-xs ${shown !== undefined ? "text-slate-900" : "text-slate-400"}">${shown !== undefined ? escapeHtml(shown) : "••••••"}</span>
                        <button onclick="toggleUserPassword(${idx})" class="ml-1.5 px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700" title="${shown !== undefined ? "Hide" : "Show"} password"><i class="fa-solid ${shown !== undefined ? "fa-eye-slash" : "fa-eye"}"></i></button>
                        <button onclick="openResetPasswordModal(${idx})" class="ml-1 px-1.5 py-0.5 rounded bg-amber-100 hover:bg-amber-200 text-amber-800 font-bold" title="Reset password"><i class="fa-solid fa-key"></i></button></td>`;
                    }
                }
                const canRemove = canDo("admin", "delete") && !isMe && !protectedSuper && !lastSuper;
                return `<tr>
                    <td class="px-3 py-2 font-semibold">${escapeHtml(u.username)}${isMe ? ' <span class="text-[10px] text-slate-400 font-normal">(you)</span>' : ""}</td>
                    <td class="px-3 py-2">${emailCell}</td>
                    <td class="px-3 py-2">${statusCell}</td>
                    <td class="px-3 py-2">${roleCell}${unknown ? ' <span class="text-[10px] text-rose-600" title="No role with this name exists, so this account has no access.">undefined role</span>' : ""}</td>
                    <td class="px-3 py-2">${typeof hubCompanyCell === "function" ? hubCompanyCell(u, idx) : escapeHtml(u.company || "")}</td>
                    ${passCell}
                    <td class="px-3 py-2 text-right">${canRemove
                        ? `<button onclick="deleteUser(${idx})" class="px-2 py-1 rounded bg-rose-100 text-rose-800 font-bold">Remove</button>`
                        : `<span class="text-slate-400">${isMe ? "Your account" : "Protected"}</span>`}</td>
                </tr>`;
            }).join("");
            if (typeof renderHubNotifyRules === "function") renderHubNotifyRules();
        }

        // A second Firebase app creates the new person's sign-in, so the admin creating it stays signed in.
        function accountCreatorAuth() {
            let app = (firebase.apps || []).find(a => a && a.name === "accountCreator");
            if (!app) app = firebase.initializeApp(firebaseConfig, "accountCreator");
            return app.auth();
        }

        function handleCreateUser(event) {
            event.preventDefault();
            if (!canDo("admin", "add")) { showToast("Your role cannot create accounts.", "amber"); return; }
            const username = document.getElementById("new-user-name").value.trim();
            const email = normEmail(document.getElementById("new-user-email").value);
            const password = document.getElementById("new-user-pass").value;
            const role = document.getElementById("new-user-role").value;
            const companyEl = document.getElementById("new-user-company");
            const company = companyEl && ["BioSenses", "AXIOM"].includes(companyEl.value) && role !== SUPER_ADMIN_ROLE ? companyEl.value : "";
            if (!username || !password) return;
            if (!looksLikeEmail(email)) { showToast("Enter the person's email address — they sign in with it.", "amber"); return; }
            if (password.length < MIN_PASSWORD) { showToast("Use a password of at least " + MIN_PASSWORD + " characters.", "amber"); return; }
            if (role === SUPER_ADMIN_ROLE && !isSuperAdmin()) { showToast("Only the Super Admin can create Super Admin accounts.", "amber"); return; }
            if (appState.users.some(u => String(u.username).toLowerCase() === username.toLowerCase())) { showToast("Username already exists.", "amber"); return; }
            if (appState.users.some(u => normEmail(u.email) === email)) { showToast("Another account already uses this email.", "amber"); return; }
            if (!db) { showToast("Cloud database unavailable — the account was not created.", "rose"); return; }
            const key = encodeFirebaseKey(username);
            const save = (uid) => db.ref("users").child(key).set(Object.assign(uid ? { username, email, role, uid } : { username, email, password, role }, company ? { company } : {}))
                .then(() => uid ? db.ref("authIndex/" + uid).set(key) : null);
            const created = fbAuth
                ? accountCreatorAuth().createUserWithEmailAndPassword(email, password).then(cred => {
                    const uid = cred.user.uid;
                    return accountCreatorAuth().signOut().catch(() => {}).then(() => save(uid));
                })
                : save(null);
            created.then(() => {
                document.getElementById("admin-user-form").reset();
                renderAdminUsers();
                logAudit("Administration", "Create", "Created user account " + username + " (" + email + ") with role " + role + (company ? ", company " + company : ""), { entity: username });
                showToast("User " + username + " added. They sign in with " + email + ".", "emerald");
            }).catch((err) => {
                const code = err && err.code;
                showToast(code === "auth/email-already-in-use" ? "This email already has a sign-in account. Use another email, or remove the old account in the Firebase console (Authentication → Users)."
                    : "Could not create the account: " + ((err && err.message) || code || "unknown error"), "rose");
            });
        }

        function setUserEmail(idx, value) {
            const u = appState.users[idx];
            if (!u || !isSuperAdmin() || !db || u.uid) return;
            const email = normEmail(value);
            if (email && !looksLikeEmail(email)) { showToast("That doesn't look like an email address.", "amber"); renderAdminUsers(); return; }
            if (email && appState.users.some((o, i) => i !== idx && normEmail(o.email) === email)) { showToast("Another account already uses this email.", "amber"); renderAdminUsers(); return; }
            db.ref("users/" + u.key + "/email").set(email || null).then(() => {
                u.email = email;
                logAudit("Administration", "Update", "Set the email of " + u.username + " to " + (email || "(none)"), { entity: u.username });
                showToast("Email saved for " + u.username + ".", "emerald");
            }).catch(err => showToast("Could not save the email: " + ((err && err.message) || err), "rose"));
        }

        function sendUserResetEmail(idx) {
            const u = appState.users[idx];
            if (!u || !isSuperAdmin() || !fbAuth || !u.email) return;
            fbAuth.sendPasswordResetEmail(normEmail(u.email)).then(() => {
                logAudit("Administration", "Update", "Sent a password reset email to " + u.username, { entity: u.username });
                showToast("Reset link sent to " + u.email + ". They choose the new password themselves.", "emerald");
            }).catch(err => showToast("Could not send the email: " + ((err && err.message) || err), "rose"));
        }

        function deleteUser(idx) {
            if (!canDo("admin", "delete")) return;
            const removed = appState.users[idx];
            if (!removed) return;
            const who = removed.username;
            if (removed.role === SUPER_ADMIN_ROLE && (!isSuperAdmin() || superAdminCount() <= 1)) { showToast("This Super Admin account is protected.", "amber"); return; }
            const meUser = appState.currentUser;
            if (meUser && (meUser.key ? removed.key === meUser.key : removed.username === meUser.username)) { showToast("You cannot delete your own account.", "amber"); return; }
            askConfirm("Delete the user account “" + who + "”? They will no longer be able to sign in.", function () {
                if (!db) { showToast("Cloud database unavailable — the account was not deleted.", "rose"); return; }
                db.ref("users").child(removed.key || encodeFirebaseKey(removed.username)).remove().catch((err) => {
                    showToast("Could not delete the account in Firebase: " + ((err && err.message) || "unknown error"), "rose");
                });
                if (removed.uid) db.ref("authIndex/" + removed.uid).remove().catch(() => {});
                appState.users.splice(idx, 1);
                renderAdminUsers();
                logAudit("Administration", "Delete", "Deleted user account " + who + (removed.role ? " (role " + removed.role + ")" : ""), { entity: who });
                showToast("User " + who + " removed." + (removed.uid ? " Their email can no longer open the app." : ""), "amber");
            });
        }

        function changeUserRole(idx, role) {
            const u = appState.users[idx];
            if (!u || !isSuperAdmin() || !db) { renderAdminUsers(); return; }
            if (u.role === role) return;
            if (u.role === SUPER_ADMIN_ROLE && superAdminCount() <= 1) { showToast("There must always be at least one Super Admin.", "amber"); renderAdminUsers(); return; }
            const old = u.role;
            db.ref("users/" + (u.key || encodeFirebaseKey(u.username)) + "/role").set(role).then(() => {
                u.role = role;
                renderAdminUsers();
                logAudit("Administration", "Update", "Changed role of " + u.username + " from " + old + " to " + role, { entity: u.username });
                showToast(u.username + " is now " + role + ".", "emerald");
            }).catch(err => { showToast("Could not change the role: " + ((err && err.message) || err), "rose"); renderAdminUsers(); });
        }

        // Only accounts that have not switched still hold a readable password.
        function toggleUserPassword(idx) {
            const u = appState.users[idx];
            if (!u || !isSuperAdmin() || !db || u.uid) return;
            if (revealedPasswords[u.key] !== undefined) { delete revealedPasswords[u.key]; renderAdminUsers(); return; }
            db.ref("users/" + (u.key || encodeFirebaseKey(u.username)) + "/password").once("value").then(snap => {
                revealedPasswords[u.key] = String(snap.val() ?? "");
                renderAdminUsers();
                logAudit("Administration", "View", "Viewed the password of " + u.username, { entity: u.username });
                setTimeout(() => { if (revealedPasswords[u.key] !== undefined) { delete revealedPasswords[u.key]; renderAdminUsers(); } }, 30000);
            }).catch(err => showToast("Could not read the password: " + ((err && err.message) || err), "rose"));
        }

        function openResetPasswordModal(idx) {
            const u = appState.users[idx];
            if (!u || !isSuperAdmin()) return;
            if (u.uid) { sendUserResetEmail(idx); return; }
            document.getElementById("pw-reset-user").innerText = u.username;
            document.getElementById("pw-reset-idx").value = idx;
            const inp = document.getElementById("pw-reset-input");
            inp.value = "";
            inp.type = "text";
            document.getElementById("pw-reset-error").classList.add("hidden");
            document.getElementById("pw-reset-modal").classList.remove("hidden");
            setTimeout(() => inp.focus(), 50);
        }

        function closeResetPasswordModal() { document.getElementById("pw-reset-modal").classList.add("hidden"); }

        function generatePassword() {
            const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
            const buf = new Uint32Array(10);
            (window.crypto || window.msCrypto).getRandomValues(buf);
            document.getElementById("pw-reset-input").value = Array.from(buf, n => chars[n % chars.length]).join("");
        }

        function saveResetPassword(event) {
            event.preventDefault();
            const u = appState.users[Number(document.getElementById("pw-reset-idx").value)];
            const pw = document.getElementById("pw-reset-input").value.trim();
            const err = document.getElementById("pw-reset-error");
            if (!u || !isSuperAdmin() || !db || u.uid) return;
            if (pw.length < MIN_PASSWORD) { err.innerText = "Use at least " + MIN_PASSWORD + " characters."; err.classList.remove("hidden"); return; }
            db.ref("users/" + (u.key || encodeFirebaseKey(u.username)) + "/password").set(pw).then(() => {
                closeResetPasswordModal();
                if (revealedPasswords[u.key] !== undefined) revealedPasswords[u.key] = pw;
                renderAdminUsers();
                logAudit("Administration", "Update", "Reset the password of " + u.username, { entity: u.username });
                showToast("Password for " + u.username + " has been reset.", "emerald");
            }).catch(e => { err.innerText = "Could not save: " + ((e && e.message) || e); err.classList.remove("hidden"); });
        }

        // ---------- Roles & Permissions editor (Super Admin) ----------
        let roleEditor = { id: null, draft: null, dirty: false };

        function roleUserCount(name) { return (appState.users || []).filter(u => u.role === name).length; }

        function renderRolesManager() {
            const box = document.getElementById("roles-manager");
            if (!box || !isSuperAdmin()) return;
            const roles = getRoleDefs();
            if (!roleEditor.draft || (roleEditor.id && !roleEditor.dirty && !roles.some(r => r.id === roleEditor.id))) selectRoleForEdit(roles[0] ? roles[0].id : null, true);
            const list = `<div class="space-y-1.5">
                <div class="rounded-xl border border-violet-200 bg-violet-50 px-3 py-2.5"><div class="flex items-center justify-between"><span class="text-xs font-bold text-violet-900"><i class="fa-solid fa-crown mr-1"></i>${SUPER_ADMIN_ROLE}</span><span class="text-[10px] text-violet-700">${roleUserCount(SUPER_ADMIN_ROLE)} user${roleUserCount(SUPER_ADMIN_ROLE) === 1 ? "" : "s"}</span></div><div class="text-[10px] text-violet-700 mt-0.5">Everything, including roles and passwords. Fixed.</div></div>
                ${roles.map(r => `<button onclick="selectRoleForEdit('${escapeAttr(r.id)}')" class="w-full text-left rounded-xl border px-3 py-2.5 ${roleEditor.id === r.id ? "border-indigo-500 bg-indigo-50" : "border-slate-200 bg-white hover:bg-slate-50"}"><div class="flex items-center justify-between"><span class="text-xs font-bold text-slate-900">${escapeHtml(r.name)}</span><span class="text-[10px] text-slate-500">${roleUserCount(r.name)} user${roleUserCount(r.name) === 1 ? "" : "s"}</span></div>${r.description ? `<div class="text-[10px] text-slate-500 mt-0.5 line-clamp-2">${escapeHtml(r.description)}</div>` : ""}</button>`).join("")}
                <button onclick="newRoleDraft()" class="w-full rounded-xl border border-dashed border-indigo-300 text-indigo-700 hover:bg-indigo-50 px-3 py-2 text-xs font-bold"><i class="fa-solid fa-plus mr-1"></i>New role</button>
            </div>`;
            box.innerHTML = `<div class="grid grid-cols-1 lg:grid-cols-4 gap-4"><div>${list}</div><div class="lg:col-span-3" id="role-editor"></div></div>`;
            renderRoleEditor();
        }

        function selectRoleForEdit(id, silent) {
            if (!silent && roleEditor.dirty && !confirm("Discard the unsaved changes to this role?")) return;
            const r = getRoleDefs().find(x => x.id === id);
            roleEditor = { id: r ? r.id : null, draft: r ? JSON.parse(JSON.stringify(r)) : null, dirty: false, isNew: false };
            if (!silent) renderRolesManager();
        }

        function newRoleDraft(copyFrom) {
            if (roleEditor.dirty && !confirm("Discard the unsaved changes to this role?")) return;
            const base = copyFrom ? JSON.parse(JSON.stringify(copyFrom)) : { perms: {} };
            if (!copyFrom) permModules().forEach(m => { base.perms[m.key] = permNone(); });
            roleEditor = { id: null, isNew: true, dirty: true, draft: { id: "", name: copyFrom ? copyFrom.name + " (copy)" : "", description: copyFrom ? copyFrom.description || "" : "", perms: base.perms } };
            renderRolesManager();
            const n = document.getElementById("role-edit-name");
            if (n) n.focus();
        }

        function duplicateRole() { if (roleEditor.draft) newRoleDraft(roleEditor.draft); }

        function rolePermOf(mod) {
            const d = roleEditor.draft;
            if (!d.perms) d.perms = {};
            if (!d.perms[mod]) d.perms[mod] = permNone();
            return d.perms[mod];
        }

        function setRolePerm(mod, action, on) {
            const p = rolePermOf(mod);
            p[action] = !!on;
            if (action === "view" && !on) { p.add = false; p.edit = false; p.delete = false; }
            if (action !== "view" && on) p.view = true;
            roleEditor.dirty = true;
            renderRoleEditor();
        }

        function setRoleRow(mod, preset) {
            const m = permModules().find(x => x.key === mod);
            const p = rolePermOf(mod);
            PERM_ACTIONS.forEach(a => { p[a] = preset === "full" ? m.actions.indexOf(a) !== -1 : preset === "view" ? a === "view" : false; });
            roleEditor.dirty = true;
            renderRoleEditor();
        }

        function setRoleAll(preset) {
            permModules().forEach(m => {
                const p = rolePermOf(m.key);
                PERM_ACTIONS.forEach(a => { p[a] = preset === "full" ? m.actions.indexOf(a) !== -1 : preset === "view" ? a === "view" : false; });
                if (preset === "full") p.hidden = [];
            });
            roleEditor.dirty = true;
            renderRoleEditor();
        }

        function setRoleTab(mod, tab, show) {
            const p = rolePermOf(mod);
            const hidden = permHidden(p);
            const i = hidden.indexOf(tab);
            if (show && i !== -1) hidden.splice(i, 1);
            if (!show && i === -1) hidden.push(tab);
            p.hidden = hidden;
            roleEditor.dirty = true;
            renderRoleEditor();
        }

        function setRoleField(field, value) {
            if (!roleEditor.draft) return;
            roleEditor.draft[field] = value;
            roleEditor.dirty = true;
            const st = document.getElementById("role-edit-status");
            if (st) st.innerHTML = '<span class="text-amber-700"><i class="fa-solid fa-circle-exclamation mr-1"></i>Unsaved changes</span>';
        }

        function renderRoleEditor() {
            const box = document.getElementById("role-editor");
            if (!box) return;
            const d = roleEditor.draft;
            if (!d) { box.innerHTML = '<p class="text-xs text-slate-500">Select a role or create a new one.</p>'; return; }
            const users = roleEditor.isNew ? 0 : roleUserCount((getRoleDefs().find(r => r.id === roleEditor.id) || {}).name);
            const rows = permModules().map(m => {
                const p = rolePermOf(m.key);
                const hidden = permHidden(p);
                const cells = PERM_ACTIONS.map(a => m.actions.indexOf(a) === -1
                    ? `<td class="px-2 py-2 text-center text-slate-300">—</td>`
                    : `<td class="px-2 py-2 text-center"><input type="checkbox" class="w-4 h-4 accent-indigo-600 cursor-pointer" ${p[a] ? "checked" : ""} onchange="setRolePerm('${m.key}','${a}',this.checked)" aria-label="${escapeAttr(m.name + " " + PERM_ACTION_LABEL[a])}"></td>`).join("");
                const tabs = m.tabs.length ? `<div class="flex flex-wrap gap-1 mt-1.5">${m.tabs.map(([k, label]) => {
                    const on = hidden.indexOf(k) === -1;
                    return `<button type="button" onclick="setRoleTab('${m.key}', decodeURIComponent('${encodeURIComponent(k).replace(/'/g, "%27")}'), ${!on})" ${p.view ? "" : "disabled"} class="px-2 py-0.5 rounded-full text-[10px] font-semibold border ${!p.view ? "opacity-40 cursor-not-allowed border-slate-200 text-slate-400" : on ? "bg-emerald-50 border-emerald-300 text-emerald-800" : "bg-slate-50 border-slate-200 text-slate-400 line-through"}" title="${on ? "Shown — click to hide" : "Hidden — click to show"}"><i class="fa-solid ${on ? "fa-eye" : "fa-eye-slash"} mr-1"></i>${escapeHtml(label)}</button>`;
                }).join("")}</div>` : "";
                return `<tr class="align-top ${p.view ? "" : "bg-slate-50/60"}">
                    <td class="px-3 py-2"><div class="text-xs font-bold ${p.view ? "text-slate-900" : "text-slate-400"}">${escapeHtml(m.name)}</div>${tabs}</td>
                    ${cells}
                    <td class="px-2 py-2 text-right whitespace-nowrap"><button type="button" onclick="setRoleRow('${m.key}','full')" class="px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-[10px] font-bold text-slate-700">Full</button> <button type="button" onclick="setRoleRow('${m.key}','view')" class="px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-[10px] font-bold text-slate-700">View</button> <button type="button" onclick="setRoleRow('${m.key}','none')" class="px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-[10px] font-bold text-slate-700">None</button></td>
                </tr>`;
            }).join("");
            box.innerHTML = `<div class="space-y-3">
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <label class="text-xs font-bold text-slate-700">Role name<input id="role-edit-name" value="${escapeAttr(d.name || "")}" oninput="setRoleField('name', this.value)" class="table-input mt-1" placeholder="e.g. Lab Analyst"></label>
                    <label class="text-xs font-bold text-slate-700 sm:col-span-2">Description<input value="${escapeAttr(d.description || "")}" oninput="setRoleField('description', this.value)" class="table-input mt-1" placeholder="What this role is for (shown in the banner after sign-in)"></label>
                </div>
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="flex items-center gap-1.5 text-[11px]"><span class="text-slate-500 font-semibold">Set every module:</span>
                        <button type="button" onclick="setRoleAll('full')" class="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 font-bold text-slate-700">Full access</button>
                        <button type="button" onclick="setRoleAll('view')" class="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 font-bold text-slate-700">View only</button>
                        <button type="button" onclick="setRoleAll('none')" class="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 font-bold text-slate-700">No access</button></div>
                    <span id="role-edit-status" class="text-[11px]">${roleEditor.dirty ? '<span class="text-amber-700"><i class="fa-solid fa-circle-exclamation mr-1"></i>Unsaved changes</span>' : roleEditor.isNew ? "" : `<span class="text-slate-500">${users} user${users === 1 ? "" : "s"} with this role</span>`}</span>
                </div>
                <div class="overflow-x-auto border border-slate-200 rounded-xl"><table class="w-full text-xs">
                    <thead class="bg-slate-800 text-white"><tr><th class="px-3 py-2 text-left">Module and its sub-tabs <span class="font-normal text-slate-300">(click a tab to show or hide it)</span></th>${PERM_ACTIONS.map(a => `<th class="px-2 py-2 text-center w-14">${PERM_ACTION_LABEL[a]}</th>`).join("")}<th class="px-2 py-2"></th></tr></thead>
                    <tbody class="divide-y divide-slate-100">${rows}</tbody></table></div>
                <p class="text-[11px] text-slate-500">View opens the module. Add, Edit and Delete each need View. <strong>Add</strong> also covers bulk upload, templates, creating profiles and uploading documents; <strong>Edit</strong> covers Drive scan and ticking criteria. The Executive Reports' financial figures also need View on Financial. Help is open to every role.</p>
                <div class="flex flex-wrap items-center justify-end gap-2 pt-1">
                    ${roleEditor.isNew ? "" : `<button type="button" onclick="duplicateRole()" class="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"><i class="fa-solid fa-copy mr-1"></i>Duplicate</button>
                    <button type="button" onclick="deleteRoleDef()" class="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold"><i class="fa-solid fa-trash mr-1"></i>Delete role</button>`}
                    ${roleEditor.dirty ? `<button type="button" onclick="selectRoleForEdit(roleEditor.id || ((getRoleDefs()[0] || {}).id), true); renderRolesManager();" class="px-3 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-bold">Discard</button>` : ""}
                    <button type="button" onclick="saveRoleDef()" class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"><i class="fa-solid fa-floppy-disk mr-1"></i>Save role</button>
                </div>
            </div>`;
        }

        function saveRoleDef() {
            if (!isSuperAdmin() || !roleEditor.draft) return;
            if (!db) { showToast("Cloud database unavailable — the role was not saved.", "rose"); return; }
            const d = JSON.parse(JSON.stringify(roleEditor.draft));
            d.name = String(d.name || "").trim();
            d.description = String(d.description || "").trim();
            if (!d.name) { showToast("Give the role a name.", "amber"); return; }
            if (d.name.toLowerCase() === SUPER_ADMIN_ROLE.toLowerCase()) { showToast("“Super Admin” is built in and cannot be used as a role name.", "amber"); return; }
            const clash = getRoleDefs().find(r => r.name.toLowerCase() === d.name.toLowerCase() && r.id !== roleEditor.id);
            if (clash) { showToast("A role named “" + d.name + "” already exists.", "amber"); return; }
            const old = roleEditor.isNew ? null : getRoleDefs().find(r => r.id === roleEditor.id);
            d.id = old ? old.id : "role_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
            d.updatedAt = new Date().toISOString();
            d.updatedBy = appState.currentUser.username;
            db.ref("roles/" + d.id).set(sanitizeForFirebase(d)).then(() => {
                // A renamed role keeps its accounts.
                if (old && old.name !== d.name) {
                    (appState.users || []).filter(u => u.role === old.name).forEach(u => {
                        db.ref("users/" + (u.key || encodeFirebaseKey(u.username)) + "/role").set(d.name).catch(() => {});
                        u.role = d.name;
                    });
                }
                const others = getRoleDefs().filter(r => r.id !== d.id);
                roleDefs = others.concat([d]).sort((a, b) => String(a.name).localeCompare(String(b.name)));
                roleEditor = { id: d.id, draft: JSON.parse(JSON.stringify(d)), dirty: false, isNew: false };
                logAudit("Administration", old ? "Update" : "Create", (old ? "Updated" : "Created") + " role " + d.name + (old && old.name !== d.name ? " (renamed from " + old.name + ")" : ""), { entity: d.name });
                showToast("Role “" + d.name + "” saved.", "emerald");
                refreshPermissionsEverywhere();
                renderRolesManager();
            }).catch(err => showToast("Could not save the role: " + ((err && err.message) || err), "rose"));
        }

        function deleteRoleDef() {
            if (!isSuperAdmin() || !roleEditor.id) return;
            const r = getRoleDefs().find(x => x.id === roleEditor.id);
            if (!r) return;
            const n = roleUserCount(r.name);
            if (n) { showToast(n + " user" + (n === 1 ? " has" : "s have") + " this role. Move them to another role first.", "amber"); return; }
            askConfirm("Delete the role “" + r.name + "”? This cannot be undone.", () => {
                db.ref("roles/" + r.id).remove().then(() => {
                    roleDefs = getRoleDefs().filter(x => x.id !== r.id);
                    roleEditor = { id: null, draft: null, dirty: false };
                    logAudit("Administration", "Delete", "Deleted role " + r.name, { entity: r.name });
                    showToast("Role deleted.", "amber");
                    renderRolesManager();
                    renderAdminUsers();
                }).catch(err => showToast("Could not delete the role: " + ((err && err.message) || err), "rose"));
            });
        }

        // No Super Admin yet: offer it to the first Admin who signs in.
        function offerSuperAdminClaim(accounts, user) {
            if (!db || !user || user.role !== "Admin") return;
            if (!accounts || !accounts.length || accounts.some(a => a && a.role === SUPER_ADMIN_ROLE)) return;
            askConfirm("There is no Super Admin yet. Make your account “" + user.username + "” the Super Admin? The Super Admin has access to everything, and is the only role that can manage roles and see or reset passwords.", () => {
                db.ref("users/" + (user.key || encodeFirebaseKey(user.username)) + "/role").set(SUPER_ADMIN_ROLE).then(() => {
                    appState.currentUser.role = SUPER_ADMIN_ROLE;
                    document.getElementById("current-role-pill").innerText = SUPER_ADMIN_ROLE;
                    logAudit("Administration", "Update", user.username + " became the Super Admin", { entity: user.username });
                    showToast("You are now the Super Admin.", "emerald");
                    refreshPermissionsEverywhere();
                });
            }, { title: "Set up the Super Admin", okLabel: "Make me Super Admin" });
        }

        function loadAdminConfigInputs() {
            document.getElementById("cfg-site-number").value = appState.config.siteNumber || "962001";
            document.getElementById("cfg-sponsor-name").value = appState.config.sponsorName || "Axiom Bioregistry";
            document.getElementById("cfg-drive-url").value = appState.config.driveUrl || "https://drive.google.com/drive/folders/1PwlZRf9EnH2h4JNL0idrVc9ksIh4TLjd";
            const cidEl = document.getElementById("cfg-google-client-id");
            if (cidEl) cidEl.value = appState.config.googleClientId || "";
        }

        function saveAdminConfig() {
            if (!(canDo("admin", "edit"))) return;
            appState.config.siteNumber = document.getElementById("cfg-site-number").value.trim() || "962001";
            appState.config.sponsorName = document.getElementById("cfg-sponsor-name").value.trim() || "Axiom Bioregistry";
            appState.config.driveUrl = document.getElementById("cfg-drive-url").value.trim() || "https://drive.google.com/drive/folders/1PwlZRf9EnH2h4JNL0idrVc9ksIh4TLjd";
            const cidEl = document.getElementById("cfg-google-client-id");
            if (cidEl) {
                const cid = cidEl.value.trim();
                if (cid !== (appState.config.googleClientId || "")) { driveTokenCache = null; driveTokenClient = null; }
                appState.config.googleClientId = cid;
            }
            saveToLocalStorage();
            logAudit("Administration", "Config", "Saved system configuration (site " + appState.config.siteNumber +
                ", sponsor " + appState.config.sponsorName + ")", { entity: "Configuration" });
            showToast("Configuration saved.", "emerald");
        }

        function reseedFromExcelData(showMsg = false) {
            appState.lookups = JSON.parse(JSON.stringify(INITIAL_SEED.lookups));
            appState.sourcing = JSON.parse(JSON.stringify(INITIAL_SEED.sourcing));
            appState.recruitment = JSON.parse(JSON.stringify(INITIAL_SEED.recruitment));
            appState.scheduling = JSON.parse(JSON.stringify(INITIAL_SEED.scheduling));
            saveToLocalStorage();
            updateHomeSummaryCounts();
            if (appState.activeModule === "sourcing") {
                renderSourcingTabs();
                renderSourcingTable();
                renderSourcingStatsAndCharts();
            } else if (appState.activeModule === "recruitment") {
                renderRecruitmentTabs();
                renderRecruitmentTable();
                renderRecruitmentStatsAndCharts();
            } else if (appState.activeModule === "scheduling") {
                renderSchedulingTabs();
                renderSchedulingTable();
                renderSchedulingStatsAndCharts();
            } else if (appState.activeModule === "admin") {
                initLookupSelector();
                renderLookupTable();
            }
            if (showMsg) {
                logAudit("Administration", "Restore", "Restored Excel seed data", { entity: "Seed data" });
                showToast("Excel seed data restored.", "emerald");
            }
        }
