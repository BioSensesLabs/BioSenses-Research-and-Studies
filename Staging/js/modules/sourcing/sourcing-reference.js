        // ==================== SOURCING REFERENCE ====================
        // Three independent reference sheets. Each row stores arrays for the
        // multi-value lookups and plain strings for everything else.
        const SOURCING_REF_SPECS = {
            "Doctors": [
                { key: "name", label: "Name", type: "text" },
                { key: "specialties", label: "Speciality", type: "multi", lookup: "specialties" },
                { key: "diseases", label: "Disease", type: "multi", lookup: "diseases" },
                { key: "address", label: "Address/ Location", type: "text" },
                { key: "contactNumber", label: "Contact Number", type: "text" },
                { key: "contactEmail", label: "Contact E-mail", type: "text" },
                { key: "visitStatus", label: "Visit Status", type: "select", lookup: "visitStatuses" },
                { key: "visitDate", label: "Visit Date", type: "text" },
                { key: "visitTime", label: "Visit Time", type: "text" },
                { key: "recordDate", label: "Record Date", type: "text" },
                { key: "comments", label: "Comments", type: "textarea" }
            ],
            "Groups & Communities": [
                { key: "name", label: "Name", type: "text" },
                { key: "diseases", label: "Disease", type: "multi", lookup: "diseases" },
                { key: "address", label: "Address/ Location", type: "text" },
                { key: "contactNumber", label: "Contact Number", type: "text" },
                { key: "contactEmail", label: "Contact E-mail", type: "text" },
                { key: "visitStatus", label: "Visit Status", type: "select", lookup: "visitStatuses" },
                { key: "visitDate", label: "Visit Date", type: "text" },
                { key: "visitTime", label: "Visit Time", type: "text" },
                { key: "comments", label: "Comments", type: "textarea" },
                { key: "recordDate", label: "Record Date", type: "text" }
            ],
            "Medical Centers": [
                { key: "name", label: "Name", type: "text" },
                { key: "diseases", label: "Disease", type: "multi", lookup: "diseases" },
                { key: "address", label: "Address/ Location", type: "text" },
                { key: "contactNumber", label: "Contact Number", type: "text" },
                { key: "contactEmail", label: "Contact E-mail", type: "text" },
                { key: "visitStatus", label: "Visit Status", type: "select", lookup: "visitStatuses" },
                { key: "visitDate", label: "Visit Date", type: "text" },
                { key: "visitTime", label: "Visit Time", type: "text" },
                { key: "comments", label: "Comments", type: "textarea" },
                { key: "recordDate", label: "Record Date", type: "text" }
            ]
        };

        const SOURCING_SHEET_ALIASES = {
            "Doctors": "Doctors",
            "Groups & Communities": "Groups & Communities",
            "Groups  Communities": "Groups & Communities",
            "Groups and Communities": "Groups & Communities",
            "Medical Centers": "Medical Centers"
        };

        const SOURCING_LEGACY_KEYS = {
            "Name": "name",
            "Address/ Location": "address",
            "Contact Number": "contactNumber",
            "Contact E-mail": "contactEmail",
            "Visit Status": "visitStatus",
            "Visit Date": "visitDate",
            "Visit Time": "visitTime",
            "Comments": "comments",
            "Record Date": "recordDate",
            "Disease": "diseases",
            "Speciality": "specialties"
        };

        const SOURCING_ALL = "All";

        // Column set for the "All" tab: every field used by any reference type,
        // in first-seen order, so nothing is hidden when the types are merged.
        function sourcingAllSpec() {
            const seen = {};
            const out = [];
            Object.keys(SOURCING_REF_SPECS).forEach(k => SOURCING_REF_SPECS[k].forEach(f => {
                if (!seen[f.key]) { seen[f.key] = true; out.push(f); }
            }));
            return out;
        }

        function sourcingSpec(sheetName) {
            return SOURCING_REF_SPECS[sheetName] || SOURCING_REF_SPECS["Doctors"];
        }

        function splitMulti(value) {
            if (Array.isArray(value)) return value.map(x => String(x).trim()).filter(Boolean);
            if (value === null || value === undefined || value === "") return [];
            return String(value).split(/[;,]\s*/).map(x => x.trim()).filter(Boolean);
        }

        // Rebuilds appState.sourcing into the three canonical reference sheets,
        // migrating rows that were saved under the old seven-sheet shape.
        function normalizeSourcingSheets() {
            const raw = appState.sourcing || {};
            const next = {};
            Object.keys(SOURCING_REF_SPECS).forEach(k => { next[k] = { rows: [] }; });

            Object.keys(raw).forEach(sheetName => {
                const target = SOURCING_SHEET_ALIASES[sheetName];
                if (!target) return; // Social Media / Others are migrated to the pipeline
                const sheet = raw[sheetName];
                const rows = sheet && Array.isArray(sheet.rows) ? sheet.rows : [];
                rows.forEach(r => {
                    if (!r || typeof r !== "object") return;
                    const out = {};
                    sourcingSpec(target).forEach(f => {
                        let v = r[f.key];
                        if (v === undefined) {
                            Object.keys(SOURCING_LEGACY_KEYS).forEach(oldKey => {
                                if (SOURCING_LEGACY_KEYS[oldKey] === f.key && r[oldKey] !== undefined) v = r[oldKey];
                            });
                        }
                        out[f.key] = f.type === "multi" ? splitMulti(v) : (v === undefined || v === "" ? null : v);
                    });
                    next[target].rows.push(out);
                });
            });

            appState.sourcing = next;
            if (appState.sourcingSheet !== SOURCING_ALL && !SOURCING_REF_SPECS[appState.sourcingSheet]) appState.sourcingSheet = SOURCING_ALL;
        }

        function renderSourcingTabs() {
            normalizeSourcingSheets();
            const container = document.getElementById("sourcing-sheet-tabs");
            if (!container) return;
            const allCount = sourcingVisibleSheets().reduce((n, k) => n + ((appState.sourcing[k].rows || []).length), 0);
            const visibleTabs = [SOURCING_ALL].concat(Object.keys(SOURCING_REF_SPECS)).filter(k => tabVisible("sourcing", k));
            if (visibleTabs.length && visibleTabs.indexOf(appState.sourcingSheet) === -1) appState.sourcingSheet = visibleTabs[0];
            container.innerHTML = visibleTabs.map(sheetName => {
                const active = sheetName === appState.sourcingSheet;
                const count = sheetName === SOURCING_ALL ? allCount : (appState.sourcing[sheetName].rows || []).length;
                return `<button onclick="selectSourcingSheet('${sheetName.replace(/'/g, "\\'")}')" class="px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${active ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}">${escapeHtml(sheetName)} (${count})</button>`;
            }).join("");
        }

        // Sheets this role may see (hidden sub-tabs are left out of the All tab too).
        function sourcingVisibleSheets() { return Object.keys(SOURCING_REF_SPECS).filter(k => tabVisible("sourcing", k)); }

        function selectSourcingSheet(name) {
            appState.sourcingSheet = name;
            renderSourcingTabs();
            renderSourcingTable();
            renderSourcingStatsAndCharts();
        }

        function sourceDisplayValue(field, row) {
            const raw = row[field.key];
            if (field.type === "multi") return Array.isArray(raw) ? raw.join(", ") : (raw || "");
            return raw === null || raw === undefined ? "" : String(raw);
        }

        function renderSourcingTable() {
            normalizeSourcingSheets();
            const sheetName = appState.sourcingSheet;
            const isAll = sheetName === SOURCING_ALL;
            const spec = isAll ? sourcingAllSpec() : sourcingSpec(sheetName);
            const search = (document.getElementById("sourcing-search").value || "").toLowerCase().trim();
            const statusFilter = document.getElementById("sourcing-status-filter").value;

            const typeHeader = isAll ? `<th class="px-4 py-3 text-left whitespace-nowrap">Type</th>` : "";
            document.getElementById("sourcing-thead").innerHTML = `<tr>${typeHeader}${spec.map(f => `<th style="${getDynamicHeaderStyle(f.label)}" class="px-4 py-3 text-left">${escapeHtml(f.label)}</th>`).join("")}<th class="px-4 py-3 text-right whitespace-nowrap">Actions</th></tr>`;

            const sources = isAll ? sourcingVisibleSheets() : [sheetName];
            const filtered = [];
            sources.forEach(sh => (appState.sourcing[sh].rows || []).forEach((r, idx) => filtered.push({ r, idx, sh })));
            const visible = filtered.filter(({ r, sh }) => {
                if (statusFilter && (r.visitStatus || "") !== statusFilter) return false;
                if (!search) return true;
                return [sh].concat(spec.map(f => sourceDisplayValue(f, r))).some(v => String(v).toLowerCase().includes(search));
            });

            const colCount = spec.length + 1 + (isAll ? 1 : 0);
            const tbody = document.getElementById("sourcing-tbody");
            if (!visible.length) {
                tbody.innerHTML = `<tr><td colspan="${colCount}" class="px-4 py-8 text-center text-slate-400">No records in ${escapeHtml(sheetName)} matching filter.</td></tr>`;
                return;
            }

            tbody.innerHTML = visible.map(({ r, idx, sh }) => {
                const shArg = escapeAttr(JSON.stringify(sh));
                const typeCell = isAll ? `<td class="px-4 py-3 whitespace-nowrap align-top"><span class="inline-block px-2 py-0.5 rounded-full border text-[11px] font-bold bg-blue-50 text-blue-800 border-blue-200">${escapeHtml(sh)}</span></td>` : "";
                const cells = spec.map(f => {
                    const display = sourceDisplayValue(f, r);
                    return `<td style="${getDynamicCellStyle(f.label, display)}" class="px-4 py-3 whitespace-pre-line break-words align-top">${escapeHtml(display)}</td>`;
                }).join("");
                return `<tr ondblclick="handleRowDoubleClick(event, () => openSourcingModal(${idx}, ${shArg}))" class="hover:bg-slate-50/90 transition-colors cursor-pointer" title="Double-click to edit">${typeCell}${cells}<td class="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                    <button onclick="openSourcingModal(${idx}, ${shArg})" class="btn-write${pv("sourcing", "edit")} px-2.5 py-1.5 rounded-lg bg-amber-100 text-amber-800 hover:bg-amber-200 font-bold" title="Edit"><i class="fa-solid fa-pen"></i></button>
                    <button onclick="deleteSourcingRow(${idx}, ${shArg})" class="btn-write${pv("sourcing", "delete")} px-2.5 py-1.5 rounded-lg bg-rose-100 text-rose-800 hover:bg-rose-200 font-bold" title="Delete"><i class="fa-solid fa-trash"></i></button>
                </td></tr>`;
            }).join("");
            applyRolePermissions();
        }

        // Reusable multi-select: a scrollable checkbox list, so several values can be
        // ticked at once for Speciality and Disease.
        function multiSelectBox(name, options, selected, accent) {
            const chosen = Array.isArray(selected) ? selected : splitMulti(selected);
            if (!options.length) {
                return `<div class="text-xs text-slate-400 border border-dashed border-slate-300 rounded-lg px-3 py-2">No lookup values defined.</div>`;
            }
            return `<div class="border border-slate-300 rounded-lg bg-white max-h-36 overflow-y-auto divide-y divide-slate-100">
                ${options.map(opt => `<label class="flex items-center space-x-2 px-2.5 py-1.5 hover:bg-slate-50 cursor-pointer">
                    <input type="checkbox" name="${escapeAttr(name)}" value="${escapeAttr(opt)}" ${chosen.includes(opt) ? "checked" : ""} class="w-4 h-4 ${accent || "accent-blue-600"} cursor-pointer">
                    <span class="text-xs text-slate-800">${escapeHtml(opt)}</span>
                </label>`).join("")}
            </div>
            <p class="text-[11px] text-slate-500 mt-1">Tick every value that applies.</p>`;
        }

        function sourcingLookupOptions(field) {
            if (field.lookup === "diseases") {
                return (appState.lookups.diseases || []).map(d => d.name).filter(Boolean);
            }
            if (field.lookup === "specialties") {
                const out = [];
                (appState.lookups.specialties || []).forEach(x => {
                    const source = specialtyEnglish(x) || specialtyArabic(x);
                    String(source || "").split(/[;\n]/).map(s => s.trim()).filter(Boolean).forEach(part => {
                        if (!out.includes(part)) out.push(part);
                    });
                });
                return out;
            }
            if (field.lookup === "visitStatuses") {
                return (appState.lookups.visitStatuses || []).map(s => s.value).filter(Boolean);
            }
            return [];
        }

        function openSourcingModal(rowIdx = null, sheetOverride = null) {
            if (!(canDo("sourcing", rowIdx === null || rowIdx === undefined ? "add" : "edit"))) return;
            normalizeSourcingSheets();
            // On the All tab a new record needs a type; default to the first one and
            // let the user switch with the selector at the top of the form.
            const pickType = rowIdx === null && (appState.sourcingSheet === SOURCING_ALL || sheetOverride);
            let sheetName = sheetOverride || appState.sourcingSheet;
            if (!SOURCING_REF_SPECS[sheetName]) sheetName = Object.keys(SOURCING_REF_SPECS)[0];
            const spec = sourcingSpec(sheetName);
            const sheet = appState.sourcing[sheetName];
            const existing = rowIdx !== null ? sheet.rows[rowIdx] : {};
            modalContext = { type: "sourcing", rowIdx, sheetName };
            document.getElementById("record-modal-title").innerText = (rowIdx !== null ? "Edit" : "Add") + " — " + sheetName;

            const typePicker = pickType ? `<div class="sm:col-span-2"><label class="block font-bold text-slate-700 mb-1">Reference Type</label><select class="table-input" onchange="openSourcingModal(null, this.value)">${Object.keys(SOURCING_REF_SPECS).map(k => `<option value="${escapeAttr(k)}" ${k === sheetName ? "selected" : ""}>${escapeHtml(k)}</option>`).join("")}</select></div>` : "";
            document.getElementById("record-modal-fields").innerHTML = typePicker + spec.map(f => {
                const rawVal = existing[f.key];
                if (f.type === "multi") {
                    return `<div class="sm:col-span-2">
                        <label class="block font-bold text-slate-700 mb-1">${escapeHtml(f.label)} <span class="text-[10px] font-semibold text-slate-500">multiple allowed</span></label>
                        ${multiSelectBox(f.key, sourcingLookupOptions(f), rawVal, f.lookup === "diseases" ? "accent-indigo-600" : "accent-sky-600")}
                    </div>`;
                }
                if (f.type === "select") {
                    return `<div><label class="block font-bold text-slate-700 mb-1">${escapeHtml(f.label)}</label><select name="${escapeAttr(f.key)}" class="table-input">${buildSelectOptions(sourcingLookupOptions(f), rawVal ?? "", "-- Select " + escapeHtml(f.label) + " --")}</select></div>`;
                }
                if (f.type === "textarea") {
                    return `<div class="sm:col-span-2"><label class="block font-bold text-slate-700 mb-1">${escapeHtml(f.label)}</label><textarea name="${escapeAttr(f.key)}" rows="2" class="table-input">${escapeHtml(rawVal ?? "")}</textarea></div>`;
                }
                return `<div><label class="block font-bold text-slate-700 mb-1">${escapeHtml(f.label)}</label><input type="${f.type}" name="${escapeAttr(f.key)}" value="${escapeAttr(rawVal ?? "")}" class="table-input"></div>`;
            }).join("");
            document.getElementById("record-modal").classList.remove("hidden");
        }

        function deleteSourcingRow(idx, sheetOverride = null) {
            if (!(canDo("sourcing", "delete"))) return;
            const sheetName = sheetOverride || appState.sourcingSheet;
            if (!SOURCING_REF_SPECS[sheetName]) return;
            const row = appState.sourcing[sheetName].rows[idx];
            const label = (row && row.name) ? String(row.name) : "this reference record";
            askConfirm("Delete \u201c" + label + "\u201d from " + sheetName + "? This cannot be undone.", function () {
                appState.sourcing[sheetName].rows.splice(idx, 1);
                saveToLocalStorage();
                renderSourcingTabs();
                renderSourcingTable();
                renderSourcingStatsAndCharts();
                updateHomeSummaryCounts();
                logAudit("Sourcing Reference", "Delete", "Deleted " + sheetName + " record: " + label, { entity: label });
                showToast("Reference record deleted.", "amber");
            });
        }

        function renderSourcingStatsAndCharts() {
            normalizeSourcingSheets();
            const sheetNames = Object.keys(SOURCING_REF_SPECS);
            const totalRows = sheetNames.reduce((sum, k) => sum + ((appState.sourcing[k].rows) || []).length, 0);
            const currentRows = appState.sourcingSheet === SOURCING_ALL
                ? [].concat.apply([], sheetNames.map(k => appState.sourcing[k].rows || []))
                : (appState.sourcing[appState.sourcingSheet].rows || []);
            const completed = currentRows.filter(r => r.visitStatus === "Completed").length;
            const scheduled = currentRows.filter(r => r.visitStatus === "Scheduled").length;
            const target = document.getElementById("sourcing-stats-cards");
            if (!target) return;
            target.innerHTML = `
                <div class="bg-white rounded-xl border border-slate-200 p-4"><div class="text-xs text-slate-500">Total Reference Records</div><div class="text-2xl font-extrabold text-slate-900 mt-1">${totalRows}</div></div>
                <div class="bg-white rounded-xl border border-slate-200 p-4"><div class="text-xs text-slate-500">In This Sheet</div><div class="text-2xl font-extrabold text-blue-600 mt-1">${currentRows.length}</div></div>
                <div class="bg-white rounded-xl border border-slate-200 p-4"><div class="text-xs text-slate-500">Visits Completed</div><div class="text-2xl font-extrabold text-emerald-600 mt-1">${completed}</div></div>
                <div class="bg-white rounded-xl border border-slate-200 p-4"><div class="text-xs text-slate-500">Visits Scheduled</div><div class="text-2xl font-extrabold text-amber-600 mt-1">${scheduled}</div></div>
            `;
        }

        function exportSourcingExcel() {
            const wb = XLSX.utils.book_new();
            Object.keys(SOURCING_REF_SPECS).forEach(sheetName => {
                const spec = sourcingSpec(sheetName);
                const rows = ((appState.sourcing[sheetName] || {}).rows || []).map(r => {
                    const flat = {};
                    spec.forEach(f => { flat[f.label] = sourceDisplayValue(f, r); });
                    return flat;
                });
                const ws = XLSX.utils.json_to_sheet(rows);
                XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
            });
            XLSX.writeFile(wb, "Sourcing_Reference_Export.xlsx");
        }

        // Existing recruitment cases become the starting patient list, so every
        // Patient Code used in Recruitment already exists in the pipeline.
        function seedPipelineFromRecruitment() {
            if (!Array.isArray(appState.patients)) appState.patients = [];
            const existing = new Set(appState.patients.map(p => String(p.patientCode || "").toUpperCase()));
            const sheets = (appState.recruitment && appState.recruitment.sheets) || {};
            Object.keys(sheets).forEach(sheetName => {
                const cases = (sheets[sheetName] && sheets[sheetName].cases) || [];
                cases.forEach(c => {
                    if (!c) return;
                    const code = String(c.patientCode || "").trim().toUpperCase();
                    if (!code || existing.has(code)) return;
                    existing.add(code);
                    const disease = c.disease || resolveDiseaseFromSheetName(sheetName);
                    appState.patients.push({
                        patientCode: code,
                        patientName: c.patientName || null,
                        disease: disease || null,
                        additionalDiseases: [],
                        address: null,
                        contactNumber: c.mobile ? String(c.mobile) : null,
                        contactEmail: null,
                        nationalId: c.nationalId ? String(c.nationalId) : null,
                        gender: c.gender || null,
                        age: c.age === undefined ? null : c.age,
                        recordDate: null
                    });
                });
            });
        }

        // Older pipeline rows were seeded before demographics were carried over, and
        // seedPipelineFromRecruitment skips codes that already exist — so they stayed
        // blank forever. Backfill gender/age from the recruitment cases once per load.
        function backfillPipelineDemographics() {
            if (!Array.isArray(appState.patients)) return;
            const usable = v => v !== null && v !== undefined && String(v).trim() !== "";
            const sheets = (appState.recruitment && appState.recruitment.sheets) || {};
            const byCode = {};
            Object.keys(sheets).forEach(name => {
                ((sheets[name] || {}).cases || []).forEach(c => {
                    if (!c) return;
                    const code = String(c.patientCode || "").trim().toUpperCase();
                    if (!code) return;
                    const rec = byCode[code] || (byCode[code] = { gender: null, age: null });
                    if (!usable(rec.gender) && usable(c.gender)) rec.gender = c.gender;
                    if (!usable(rec.age) && usable(c.age)) rec.age = c.age;
                });
            });
            appState.patients.forEach(p => {
                const code = String(p.patientCode || "").trim().toUpperCase();
                const rec = byCode[code];
                if (!rec) return;
                if (!usable(p.gender) && usable(rec.gender)) p.gender = rec.gender;
                if (!usable(p.age) && usable(rec.age)) p.age = rec.age;
            });
        }

        // Old "Social Media" / "Others" sourcing sheets held patient leads rather
        // than reference records. Move them into the pipeline instead of dropping them.
        function migrateLegacySourcingToPipeline() {
            const raw = appState.sourcing || {};
            if (!Array.isArray(appState.patients)) appState.patients = [];
            const seen = new Set(appState.patients.map(p =>
                (String(p.patientName || "") + "|" + String(p.contactNumber || "")).toLowerCase()));
            ["Social Media", "Others"].forEach(sheetName => {
                const sheet = raw[sheetName];
                if (!sheet || !Array.isArray(sheet.rows)) return;
                sheet.rows.forEach(r => {
                    if (!r || typeof r !== "object") return;
                    const name = String(r["Name"] || "").trim();
                    const contact = String(r["Contact Number"] || "").trim();
                    if (!name && !contact) return;
                    const key = (name + "|" + contact).toLowerCase();
                    if (seen.has(key)) return;
                    seen.add(key);
                    const diseases = splitMulti(r["Disease"]);
                    appState.patients.push({
                        patientCode: nextPatientCode(diseases[0]),
                        patientName: name || null,
                        disease: diseases[0] || null,
                        additionalDiseases: diseases.slice(1),
                        address: r["Address/ Location"] || null,
                        contactNumber: contact || null,
                        contactEmail: r["Contact E-mail"] || null,
                        nationalId: r["National ID"] || null,
                        gender: null,
                        age: null,
                        recordDate: r["Record Date"] || null
                    });
                });
            });
        }
