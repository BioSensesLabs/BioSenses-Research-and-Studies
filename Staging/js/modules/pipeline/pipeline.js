        // ==================== PATIENTS PIPELINE ====================
        const PATIENT_FIELDS = [
            { key: "patientCode", label: "Patient Code" },
            { key: "patientName", label: "Patient Name" },
            { key: "sourcingType", label: "Sourcing Type" },
            { key: "disease", label: "Disease" },
            { key: "additionalDiseases", label: "Additional Diseases" },
            { key: "address", label: "Address/ Location" },
            { key: "contactNumber", label: "Contact Number" },
            { key: "contactEmail", label: "Contact E-mail" },
            { key: "nationalId", label: "National ID" },
            { key: "gender", label: "Gender" },
            { key: "age", label: "Age" },
            { key: "recordDate", label: "Record Date" }
        ];

        function normalizePatients() {
            if (!Array.isArray(appState.patients)) appState.patients = [];
            appState.patients = appState.patients.filter(p => p && typeof p === "object").map(p => {
                const out = Object.assign({}, p);
                // Migrate the old multi-value "diseases" array onto
                // disease (primary, drives the code) + additionalDiseases.
                const legacy = Array.isArray(out.diseases) ? out.diseases : splitMulti(out.diseases);
                if (!out.disease) out.disease = legacy.length ? legacy[0] : null;
                // Older rows predate Sourcing Type; normalise to a clean string.
                out.sourcingType = (out.sourcingType === null || out.sourcingType === undefined)
                    ? "" : String(out.sourcingType).trim();
                if (!Array.isArray(out.additionalDiseases)) {
                    out.additionalDiseases = splitMulti(out.additionalDiseases);
                }
                legacy.forEach((d, i) => {
                    if (i === 0) return;
                    if (!out.additionalDiseases.some(x => normText(x) === normText(d))) {
                        out.additionalDiseases.push(d);
                    }
                });
                // The primary disease is never repeated in the additional list.
                out.additionalDiseases = out.additionalDiseases
                    .filter(d => d && normText(d) !== normText(out.disease));
                delete out.diseases;
                PATIENT_FIELDS.forEach(f => {
                    if (out[f.key] === undefined) out[f.key] = (f.key === "additionalDiseases") ? [] : null;
                });
                if (out.patientCode) out.patientCode = String(out.patientCode).trim().toUpperCase();
                return out;
            }).filter(p => p.patientCode);
        }

        // Auto code: the primary disease's acronym + 3-digit sequence, per acronym.
        function nextPatientCode(disease, excludeCode) {
            const primary = Array.isArray(disease) ? (disease[0] || "") : (disease || "");
            const acronym = String(primary).trim() ? diseaseAcronym(primary) : "PAT";
            const all = Array.isArray(appState.patients) ? appState.patients : [];
            let max = 0;
            all.forEach(p => {
                if (!p || !p.patientCode) return;
                if (excludeCode && p.patientCode === excludeCode) return;
                const m = String(p.patientCode).match(/^([A-Za-z][A-Za-z0-9]*)-(\d+)$/);
                if (!m) return;
                if (m[1].toUpperCase() !== acronym) return;
                const n = parseInt(m[2], 10);
                if (!isNaN(n) && n > max) max = n;
            });
            return acronym + "-" + padPatientNumber(max + 1);
        }

        function findPatient(code) {
            const wanted = String(code || "").trim().toUpperCase();
            if (!wanted) return null;
            return (appState.patients || []).find(p => String(p.patientCode || "").toUpperCase() === wanted) || null;
        }

        function patientCodeList() {
            return (appState.patients || []).map(p => p.patientCode).filter(Boolean).sort((a, b) =>
                String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" }));
        }

        // Text input + datalist: the user can pick from the list or type to filter it.
        function patientCodeCombobox(name, currentValue, onChangeHandler, elementId, codeList) {
            const codes = Array.isArray(codeList) ? codeList : patientCodeList();
            const listId = (elementId || "patient-code") + "-options";
            return `<input type="text" name="${escapeAttr(name)}" ${elementId ? `id="${escapeAttr(elementId)}"` : ""} value="${escapeAttr(currentValue || "")}" list="${escapeAttr(listId)}" autocomplete="off" ${onChangeHandler ? `oninput="${onChangeHandler}" onchange="${onChangeHandler}"` : ""} class="table-input font-mono" placeholder="Type or pick a patient code (e.g. APS-001)">
                <datalist id="${escapeAttr(listId)}">${codes.map(c => `<option value="${escapeAttr(c)}"></option>`).join("")}</datalist>`;
        }

        // Rebuild a combobox's datalist in place, keeping whatever was typed.
        function refreshPatientCodeOptions(elementId, codeList) {
            const list = document.getElementById(elementId + "-options");
            if (!list) return;
            list.innerHTML = codeList.map(c => `<option value="${escapeAttr(c)}"></option>`).join("");
        }

        // Codes whose patient is tagged with this disease (primary or additional).
        function patientCodesForDisease(disease) {
            const wanted = normText(disease);
            if (!wanted) return patientCodeList();
            const matching = (appState.patients || [])
                .filter(p => patientDiseases(p).some(d => normText(d) === wanted))
                .map(p => p.patientCode)
                .filter(Boolean);
            // Never leave the picker empty because a disease has no patients yet.
            return matching.length ? matching.sort((a, b) =>
                String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" })) : patientCodeList();
        }

        function renderPipelineTable() {
            normalizePatients();
            const search = (document.getElementById("pipeline-search").value || "").toLowerCase().trim();
            const sourceFilter = fillPipelineFilter("pipeline-source-filter", "All Source Types",
                sourcingTypeOptions().concat(appState.patients.map(p => p.sourcingType)));
            const diseaseFilter = fillPipelineFilter("pipeline-disease-filter", "All Diseases",
                (appState.lookups.diseases || []).map(d => d.name).concat([].concat.apply([], appState.patients.map(patientDiseases))));
            document.getElementById("pipeline-thead").innerHTML = `<tr>${PATIENT_FIELDS.map(f => `<th style="${getDynamicHeaderStyle(f.label)}" class="px-4 py-3 text-left">${escapeHtml(f.label)}</th>`).join("")}<th class="px-4 py-3 text-right whitespace-nowrap">Actions</th></tr>`;

            const filtered = appState.patients
                .map((p, idx) => ({ p, idx }))
                .filter(({ p }) => {
                    if (sourceFilter && normText(p.sourcingType) !== normText(sourceFilter)) return false;
                    if (diseaseFilter && !patientDiseases(p).some(d => normText(d) === normText(diseaseFilter))) return false;
                    if (!search) return true;
                    return PATIENT_FIELDS.map(f => f.key === "additionalDiseases" ? (p.additionalDiseases || []).join(", ") : p[f.key])
                        .some(v => v !== null && v !== undefined && String(v).toLowerCase().includes(search));
                });

            const tbody = document.getElementById("pipeline-tbody");
            if (!filtered.length) {
                tbody.innerHTML = `<tr><td colspan="${PATIENT_FIELDS.length + 1}" class="px-4 py-8 text-center text-slate-400">No patients in the pipeline yet.</td></tr>`;
                return;
            }

            tbody.innerHTML = filtered.map(({ p, idx }) => {
                const cells = PATIENT_FIELDS.map(f => {
                    const display = f.key === "additionalDiseases" ? (p.additionalDiseases || []).join(", ") : (p[f.key] ?? "");
                    const mono = f.key === "patientCode" ? "font-mono font-bold text-slate-900" : "";
                    return `<td style="${getDynamicCellStyle(f.label, String(display))}" class="px-4 py-3 whitespace-pre-line break-words align-top ${mono}">${escapeHtml(display)}</td>`;
                }).join("");
                return `<tr ondblclick="handleRowDoubleClick(event, () => openPatientModal(${idx}))" class="hover:bg-slate-50/90 transition-colors cursor-pointer" title="Double-click to edit">${cells}<td class="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                    <button onclick="openPatientModal(${idx})" class="btn-write${pv("pipeline", "edit")} px-2.5 py-1.5 rounded-lg bg-amber-100 text-amber-800 hover:bg-amber-200 font-bold" title="Edit"><i class="fa-solid fa-pen"></i></button>
                    <button onclick="deletePatient(${idx})" class="btn-write${pv("pipeline", "delete")} px-2.5 py-1.5 rounded-lg bg-rose-100 text-rose-800 hover:bg-rose-200 font-bold" title="Delete"><i class="fa-solid fa-trash"></i></button>
                </td></tr>`;
            }).join("");
            applyRolePermissions();
        }

        // Rebuild a filter dropdown from the current values, keeping the selection.
        function fillPipelineFilter(id, allLabel, values) {
            const el = document.getElementById(id);
            if (!el) return "";
            const current = el.value;
            const uniq = [];
            values.forEach(v => {
                const t = String(v ?? "").trim();
                if (t && !uniq.some(u => normText(u) === normText(t))) uniq.push(t);
            });
            uniq.sort((a, b) => a.localeCompare(b));
            el.innerHTML = `<option value="">${escapeHtml(allLabel)}</option>` +
                uniq.map(v => `<option value="${escapeAttr(v)}" ${v === current ? "selected" : ""}>${escapeHtml(v)}</option>`).join("");
            if (current && !uniq.includes(current)) el.value = "";
            return el.value;
        }

        function renderPipelineStats() {
            normalizePatients();
            const all = appState.patients;
            const byDisease = new Set();
            all.forEach(p => patientDiseases(p).forEach(d => byDisease.add(d)));
            const withId = all.filter(p => p.nationalId).length;
            const target = document.getElementById("pipeline-stats-cards");
            if (!target) return;
            target.innerHTML = `
                <div class="bg-white rounded-xl border border-slate-200 p-4"><div class="text-xs text-slate-500">Total Patients</div><div class="text-2xl font-extrabold text-slate-900 mt-1">${all.length}</div></div>
                <div class="bg-white rounded-xl border border-slate-200 p-4"><div class="text-xs text-slate-500">Diseases Covered</div><div class="text-2xl font-extrabold text-fuchsia-600 mt-1">${byDisease.size}</div></div>
                <div class="bg-white rounded-xl border border-slate-200 p-4"><div class="text-xs text-slate-500">With National ID</div><div class="text-2xl font-extrabold text-emerald-600 mt-1">${withId}</div></div>
                <div class="bg-white rounded-xl border border-slate-200 p-4"><div class="text-xs text-slate-500">Missing Contact</div><div class="text-2xl font-extrabold text-amber-600 mt-1">${all.filter(p => !p.contactNumber).length}</div></div>
            `;
        }

        function openPatientModal(idx = null) {
            if (!(canDo("pipeline", idx === null || idx === undefined ? "add" : "edit"))) return;
            normalizePatients();
            const isNew = idx === null;
            const existing = isNew ? {
                patientCode: "", patientName: "", disease: null, additionalDiseases: [], address: "",
                contactNumber: "", contactEmail: "", nationalId: "", gender: "", age: "",
                recordDate: joToday()
            } : appState.patients[idx];
            modalContext = { type: "patient", idx };
            document.getElementById("record-modal-title").innerText = (isNew ? "Add Patient" : "Edit Patient") + (isNew ? "" : " — " + (existing.patientCode || ""));

            const diseaseOptions = (appState.lookups.diseases || []).map(d => d.name).filter(Boolean);
            const autoCode = isNew ? nextPatientCode(existing.disease) : existing.patientCode;
            patientModalDiseaseOptions = diseaseOptions;

            document.getElementById("record-modal-fields").innerHTML = `
                <div>
                    <label class="block font-bold text-slate-700 mb-1">Patient Code <span class="text-[10px] font-semibold text-emerald-700">auto-generated</span></label>
                    <input type="text" name="patientCode" id="patient-code-field" value="${escapeAttr(autoCode)}" class="table-input bg-slate-50 font-mono font-bold" readonly>
                    <p class="text-[11px] text-slate-500 mt-1">Format: disease acronym + 3-digit sequence.</p>
                </div>
                <div><label class="block font-bold text-slate-700 mb-1">Patient Name</label><input type="text" name="patientName" value="${escapeAttr(existing.patientName ?? "")}" class="table-input"></div>
                <div>
                    <label class="block font-bold text-slate-700 mb-1">Sourcing Type <span class="text-[10px] font-semibold text-slate-500">from Administration</span></label>
                    <select name="sourcingType" class="table-input">
                        ${buildSelectOptions(sourcingTypeOptions(), existing.sourcingType || "", "-- Select Sourcing Type --")}
                    </select>
                </div>
                <div>
                    <label class="block font-bold text-slate-700 mb-1">Disease <span class="text-[10px] font-semibold text-slate-500">one only — sets the code</span></label>
                    <select name="disease" id="patient-disease" onchange="onPatientDiseaseChange()" class="table-input">
                        ${buildSelectOptions(diseaseOptions, existing.disease || "", "-- Select Disease --")}
                    </select>
                </div>
                <div>
                    <label class="block font-bold text-slate-700 mb-1">Age</label><input type="number" name="age" value="${escapeAttr(existing.age ?? "")}" class="table-input">
                </div>
                <div class="sm:col-span-2">
                    <label class="block font-bold text-slate-700 mb-1">Additional Diseases <span class="text-[10px] font-semibold text-slate-500">multiple allowed</span></label>
                    <div id="additional-disease-box"></div>
                    <label class="block font-bold text-slate-700 mb-1 mt-2">Other disease <span class="text-[10px] font-semibold text-slate-500">not in the list</span></label>
                    <input type="text" name="additionalOther" id="additional-other" value="${escapeAttr((existing.additionalDiseases || []).filter(d => !diseaseOptions.includes(d)).join(", "))}" class="table-input" placeholder="Type any other disease, comma separated">
                </div>
                <div class="sm:col-span-2"><label class="block font-bold text-slate-700 mb-1">Address/ Location</label><input type="text" name="address" value="${escapeAttr(existing.address ?? "")}" class="table-input"></div>
                <div><label class="block font-bold text-slate-700 mb-1">Contact Number</label><input type="text" name="contactNumber" value="${escapeAttr(existing.contactNumber ?? "")}" class="table-input"></div>
                <div><label class="block font-bold text-slate-700 mb-1">Contact E-mail</label><input type="text" name="contactEmail" value="${escapeAttr(existing.contactEmail ?? "")}" class="table-input"></div>
                <div><label class="block font-bold text-slate-700 mb-1">National ID</label><input type="text" name="nationalId" value="${escapeAttr(existing.nationalId ?? "")}" class="table-input"></div>
                <div><label class="block font-bold text-slate-700 mb-1">Gender</label><select name="gender" class="table-input"><option value="" ${!existing.gender ? "selected" : ""}>-- Select --</option><option value="M" ${existing.gender === "M" ? "selected" : ""}>M</option><option value="F" ${existing.gender === "F" ? "selected" : ""}>F</option></select></div>
                <div><label class="block font-bold text-slate-700 mb-1">Record Date</label><input type="date" name="recordDate" value="${escapeAttr(existing.recordDate ?? "")}" class="table-input"></div>
            `;
            renderAdditionalDiseaseBox(existing.additionalDiseases || []);
            document.getElementById("record-modal").classList.remove("hidden");
        }

        let patientModalDiseaseOptions = [];

        // Sourcing Type options come straight from Administration > Sourcing Types,
        // so adding a value there makes it selectable here immediately.
        function sourcingTypeOptions() {
            const list = (appState.lookups && appState.lookups.sourcingTypes) || [];
            return list.map(s => (s && (s.value || s.name)) ? String(s.value || s.name).trim() : "")
                .filter(Boolean);
        }

        // The additional-disease list never offers the primary disease.
        function renderAdditionalDiseaseBox(selected) {
            const box = document.getElementById("additional-disease-box");
            if (!box) return;
            const primaryEl = document.getElementById("patient-disease");
            const primary = primaryEl ? primaryEl.value : "";
            const options = patientModalDiseaseOptions.filter(d => d !== primary);
            const chosen = (selected || []).filter(d => d !== primary);
            box.innerHTML = multiSelectBox("additionalDiseases", options, chosen, "accent-amber-600");
        }

        // Only the primary disease feeds the code, so this is the one place it changes.
        function onPatientDiseaseChange() {
            const primaryEl = document.getElementById("patient-disease");
            if (!primaryEl) return;
            const current = Array.from(document.querySelectorAll('#additional-disease-box input[name="additionalDiseases"]:checked')).map(el => el.value);
            renderAdditionalDiseaseBox(current);
            if (modalContext && modalContext.type === "patient" && modalContext.idx === null) {
                const codeField = document.getElementById("patient-code-field");
                if (codeField) codeField.value = nextPatientCode(primaryEl.value);
            }
        }

        function deletePatient(idx) {
            if (!(canDo("pipeline", "delete"))) return;
            const p = appState.patients[idx];
            const code = (p && p.patientCode) ? p.patientCode : "this patient";
            askConfirm("Delete patient " + code + " from the pipeline? This cannot be undone.", function () {
                appState.patients.splice(idx, 1);
                saveToLocalStorage();
                renderPipelineTable();
                renderPipelineStats();
                updateHomeSummaryCounts();
                logAudit("Patients Pipeline", "Delete", "Deleted patient " + code + " from the pipeline", { entity: code });
                showToast("Patient " + code + " removed from the pipeline.", "amber");
            });
        }

        function exportPipelineExcel() {
            const rows = (appState.patients || []).map(p => {
                const flat = {};
                PATIENT_FIELDS.forEach(f => { flat[f.label] = f.key === "additionalDiseases" ? (p.additionalDiseases || []).join(", ") : (p[f.key] ?? ""); });
                return flat;
            });
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), "Patients Pipeline");
            XLSX.writeFile(wb, "Patients_Pipeline_Export.xlsx");
        }

        // Open the pipeline and highlight one patient — used by "Show Patient Data".
        function showPatientData(code) {
            if (!(canDo("patientDashboard", "view"))) { showToast("Your role cannot open the patient record.", "amber"); return; }
            openModule("pipeline");
            const idx = (appState.patients || []).findIndex(p => String(p.patientCode || "").toUpperCase() === String(code || "").toUpperCase());
            if (idx < 0) { showToast("Patient " + code + " is not in the pipeline.", "amber"); return; }
            const rows = document.querySelectorAll("#pipeline-tbody > tr");
            if (rows[idx]) {
                rows[idx].scrollIntoView({ block: "center" });
                rows[idx].classList.add("ring-2", "ring-fuchsia-500", "bg-fuchsia-50");
            }
            showToast("Showing patient " + code + ".", "emerald");
        }
