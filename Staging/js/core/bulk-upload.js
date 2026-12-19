// ==================== BULK XLSX TEMPLATES & UPLOAD ====================
        // Each module offers a downloadable template shaped like its own fields,
        // and reads a filled copy back in with the same validation the modal uses.

        function readWorkbookFromFile(file, onRows) {
            const reader = new FileReader();
            reader.onload = function (e) {
                try {
                    const data = new Uint8Array(e.target.result);
                    const wb = XLSX.read(data, { type: "array" });
                    const firstSheet = wb.SheetNames[0];
                    if (!firstSheet) {
                        showToast("The workbook has no sheets.", "rose");
                        return;
                    }
                    const rows = XLSX.utils.sheet_to_json(wb.Sheets[firstSheet], { defval: "", raw: false });
                    if (!rows.length) {
                        showToast("No data rows found in " + firstSheet + ".", "amber");
                        return;
                    }
                    onRows(rows);
                } catch (err) {
                    showToast("Could not read that file as a spreadsheet.", "rose");
                }
            };
            reader.onerror = function () { showToast("Could not read that file.", "rose"); };
            reader.readAsArrayBuffer(file);
        }

        function pickColumn(row, label) {
            if (Object.prototype.hasOwnProperty.call(row, label)) return row[label];
            // tolerate case/whitespace differences in a hand-edited header
            const want = normText(label);
            const key = Object.keys(row).find(k => normText(k) === want);
            return key ? row[key] : "";
        }

        function cellText(v) {
            return String(v === null || v === undefined ? "" : v).trim();
        }

        // ---------- Sourcing Reference ----------
        function downloadSourcingTemplate() {
            if (!(canDo("sourcing", "add"))) return;
            const sheetName = appState.sourcingSheet;
            if (!SOURCING_REF_SPECS[sheetName]) { showToast("Open the Doctors, Groups & Communities or Medical Centers tab to download its template.", "amber"); return; }
            const spec = sourcingSpec(sheetName);
            const headers = spec.map(f => f.label);

            const example = {};
            spec.forEach(f => {
                if (f.type === "multi") {
                    const opts = sourcingLookupOptions(f);
                    example[f.label] = opts.length ? opts[0] : "";
                } else if (f.type === "select") {
                    const opts = sourcingLookupOptions(f);
                    example[f.label] = opts.length ? opts[0] : "";
                } else if (f.key === "recordDate") {
                    example[f.label] = joToday();
                } else {
                    example[f.label] = "";
                }
            });

            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([example], { header: headers }), sheetName.slice(0, 31));

            // Allowed values, so the person filling it in knows what is accepted.
            const allowed = [];
            spec.forEach(f => {
                if (f.type !== "multi" && f.type !== "select") return;
                sourcingLookupOptions(f).forEach(v => allowed.push({ Field: f.label, "Allowed value": v }));
            });
            if (allowed.length) {
                XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(allowed), "Allowed Values");
            }
            const guide = [{
                Field: "Disease / Speciality",
                Instructions: "Separate several values with a semicolon or a comma."
            }, {
                Field: "Name + Contact Number",
                Instructions: "Must be unique. A row repeating both is skipped as a duplicate."
            }, {
                Field: "Visit Status",
                Instructions: "Use one of: " + sourcingLookupOptions({ lookup: "visitStatuses" }).join(", ")
            }];
            XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(guide), "How to fill");

            XLSX.writeFile(wb, "Sourcing_Reference_Template_" + sheetName.replace(/[^A-Za-z0-9]+/g, "_") + ".xlsx");
            showToast("Template downloaded for " + sheetName + ".", "emerald");
        }

        function handleSourcingBulkUpload(event) {
            const input = event.target;
            const file = input.files && input.files[0];
            if (!file) return;
            if (!(canDo("sourcing", "add"))) { input.value = ""; return; }
            normalizeSourcingSheets();
            if (!SOURCING_REF_SPECS[appState.sourcingSheet]) { input.value = ""; showToast("Open the Doctors, Groups & Communities or Medical Centers tab to bulk upload into it.", "amber"); return; }
            readWorkbookFromFile(file, function (rows) {
                const sheetName = appState.sourcingSheet;
                const spec = sourcingSpec(sheetName);
                const sheet = appState.sourcing[sheetName];
                let added = 0, duplicates = 0, invalid = 0;
                rows.forEach(raw => {
                    const obj = {};
                    spec.forEach(f => {
                        const value = cellText(pickColumn(raw, f.label));
                        obj[f.key] = f.type === "multi" ? splitMulti(value) : (value || null);
                    });
                    if (!obj.name) { invalid++; return; }
                    if (findDuplicateSourcing(sheetName, obj, null) >= 0) { duplicates++; return; }
                    sheet.rows.push(obj);
                    added++;
                });
                saveToLocalStorage();
                renderSourcingTabs();
                renderSourcingTable();
                renderSourcingStatsAndCharts();
                updateHomeSummaryCounts();
                input.value = "";
                const parts = [added + " added"];
                if (duplicates) parts.push(duplicates + " duplicate" + (duplicates === 1 ? "" : "s") + " skipped");
                if (invalid) parts.push(invalid + " without a name skipped");
                logAudit("Sourcing Reference", "Bulk Upload",
                    "Bulk uploaded " + added + " rows into " + sheetName + " (" + parts.join(", ") + ")",
                    { entity: sheetName, count: added });
                showToast("Bulk upload: " + parts.join(", ") + ".", added ? "emerald" : "amber");
            });
        }

        // ---------- Patients Pipeline ----------
        function downloadPipelineTemplate() {
            if (!(canDo("pipeline", "add"))) return;
            const headers = ["Patient Name", "Sourcing Type", "Disease", "Additional Diseases", "Address/ Location",
                             "Contact Number", "Contact E-mail", "National ID", "Gender", "Age", "Record Date"];
            const diseaseOptions = (appState.lookups.diseases || []).map(d => d.name).filter(Boolean);
            const example = {
                "Patient Name": "",
                "Sourcing Type": sourcingTypeOptions()[0] || "",
                "Disease": diseaseOptions[0] || "",
                "Additional Diseases": "",
                "Address/ Location": "",
                "Contact Number": "",
                "Contact E-mail": "",
                "National ID": "",
                "Gender": "F",
                "Age": "",
                "Record Date": joToday()
            };
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([example], { header: headers }), "Patients");

            const allowed = [];
            diseaseOptions.forEach(d => allowed.push({ Field: "Disease", "Allowed value": d }));
            sourcingTypeOptions().forEach(s => allowed.push({ Field: "Sourcing Type", "Allowed value": s }));
            ["M", "F"].forEach(g => allowed.push({ Field: "Gender", "Allowed value": g }));
            XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(allowed), "Allowed Values");
            XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([{
                Field: "Patient Code",
                Instructions: "Do NOT include it — it is generated automatically from the Disease (acronym + 3 digits)."
            }, {
                Field: "Disease",
                Instructions: "One value only. It decides the Patient Code prefix and must exist in the Diseases lookup."
            }, {
                Field: "Additional Diseases",
                Instructions: "Optional. Separate several with a semicolon. Free text is accepted for 'Other'."
            }, {
                Field: "Duplicates",
                Instructions: "A row repeating the same Name + Disease + National ID + Contact Number is skipped."
            }]), "How to fill");

            XLSX.writeFile(wb, "Patients_Pipeline_Template.xlsx");
            showToast("Patient template downloaded.", "emerald");
        }

        function handlePipelineBulkUpload(event) {
            const input = event.target;
            const file = input.files && input.files[0];
            if (!file) return;
            if (!(canDo("pipeline", "add"))) { input.value = ""; return; }
            normalizePatients();
            const diseaseOptions = (appState.lookups.diseases || []).map(d => d.name);
            readWorkbookFromFile(file, function (rows) {
                let added = 0, duplicates = 0, invalid = 0, badDisease = 0;
                rows.forEach(raw => {
                    const name = cellText(pickColumn(raw, "Patient Name"));
                    // Sourcing Type is matched case-insensitively against the lookup;
                    // an unknown value is kept out rather than written blind.
                    const stRaw = cellText(pickColumn(raw, "Sourcing Type"));
                    const stOptions = sourcingTypeOptions();
                    const stMatch = stRaw
                        ? stOptions.find(s => normText(s) === normText(stRaw)) || null
                        : null;
                    let disease = cellText(pickColumn(raw, "Disease"));
                    if (!name) { invalid++; return; }
                    if (disease && !diseaseOptions.includes(disease)) {
                        const match = diseaseOptions.find(d => normText(d) === normText(disease));
                        if (match) disease = match; else { badDisease++; return; }
                    }
                    const additional = splitMulti(cellText(pickColumn(raw, "Additional Diseases")))
                        .filter(d => normText(d) !== normText(disease));
                    const ageRaw = cellText(pickColumn(raw, "Age"));
                    const genderRaw = cellText(pickColumn(raw, "Gender")).toUpperCase();
                    const obj = {
                        patientCode: nextPatientCode(disease),
                        patientName: name,
                        sourcingType: stMatch,
                        disease: disease || null,
                        additionalDiseases: additional,
                        address: cellText(pickColumn(raw, "Address/ Location")) || null,
                        contactNumber: cellText(pickColumn(raw, "Contact Number")) || null,
                        contactEmail: cellText(pickColumn(raw, "Contact E-mail")) || null,
                        nationalId: cellText(pickColumn(raw, "National ID")) || null,
                        gender: ["M", "F"].includes(genderRaw) ? genderRaw : null,
                        age: ageRaw === "" ? null : Number(ageRaw),
                        recordDate: cellText(pickColumn(raw, "Record Date")) || null
                    };
                    if (findDuplicatePatient(obj, null) >= 0) { duplicates++; return; }
                    appState.patients.push(obj);
                    added++;
                });
                saveToLocalStorage();
                renderPipelineTable();
                renderPipelineStats();
                updateHomeSummaryCounts();
                input.value = "";
                const parts = [added + " added"];
                if (duplicates) parts.push(duplicates + " duplicate" + (duplicates === 1 ? "" : "s") + " skipped");
                if (invalid) parts.push(invalid + " without a name skipped");
                if (badDisease) parts.push(badDisease + " with an unknown disease skipped");
                logAudit("Patients Pipeline", "Bulk Upload",
                    "Bulk uploaded " + added + " patients (" + parts.join(", ") + ")",
                    { entity: "Pipeline", count: added });
                showToast("Bulk upload: " + parts.join(", ") + ".", added ? "emerald" : "amber");
            });
        }

        // ---------- Patient Recruitment ----------
        // The template is built for one disease, with every lookup-backed column
        // pre-filled from that disease so the person only fills in results.
        function recruitmentBulkDisease() {
            const picker = document.getElementById("recruitment-bulk-disease");
            if (picker && picker.value) return picker.value;
            return resolveDiseaseFromSheetName(appState.recruitmentSheet);
        }

        function renderRecruitmentBulkPicker() {
            const picker = document.getElementById("recruitment-bulk-disease");
            if (!picker) return;
            const current = picker.value || resolveDiseaseFromSheetName(appState.recruitmentSheet);
            const options = (appState.lookups.diseases || []).map(d => d.name).filter(Boolean);
            picker.innerHTML = buildSelectOptions(options, current, "-- Select Disease --");
        }

        function recruitmentCoreTestsFor(disease) {
            return (appState.lookups.coreTests || []).filter(c => c.disease === disease).map(c => c.value);
        }
        function recruitmentSampleTypesFor(disease) {
            const list = (appState.lookups.sampleTypes || []).filter(s => s.disease === disease).map(s => s.value);
            return list.length ? list : ["Blood", "Blood & Urine", "Urine", "Serum"];
        }
        function recruitmentCriteriaFor(disease, cat) {
            return (appState.lookups[cat] || []).filter(c => c.disease === disease).map(c => c.value);
        }

        // The template only asks for Patient Code and Patient Profile. Everything else
        // comes from the Patients Pipeline (gender, age, disease) and from the lookups
        // of the patient's disease, so uploaded cases match what "Add Case" would build.
        const RECRUITMENT_UPLOAD_DEFAULTS = { bsStatus: "Pending", axiomStatus: "Pending", recordStatus: "In-Progress" };

        function downloadRecruitmentTemplate() {
            if (!(canDo("recruitment", "add"))) return;
            if (typeof XLSX === "undefined") { showToast("Excel library unavailable.", "amber"); return; }
            const headers = ["Patient Code", "Patient Profile (Drive Link)"];
            const wb = XLSX.utils.book_new();
            const cases = XLSX.utils.json_to_sheet([{ "Patient Code": "", "Patient Profile (Drive Link)": "" }], { header: headers });
            cases["!cols"] = [{ wch: 18 }, { wch: 60 }];
            XLSX.utils.book_append_sheet(wb, cases, "Cases");

            // Codes that can be uploaded right now: in the pipeline, with a disease, no case yet.
            const ready = (appState.patients || [])
                .filter(pt => pt && pt.patientCode && String(pt.disease || "").trim() && !findRecruitmentCodeUse(pt.patientCode, null, null))
                .sort((a, b) => String(a.patientCode).localeCompare(String(b.patientCode), undefined, { numeric: true, sensitivity: "base" }))
                .map(pt => ({
                    "Patient Code": pt.patientCode,
                    "Patient Name": pt.patientName || "",
                    "Disease": pt.disease,
                    "Patient Profile (Drive Link)": (findPatientProfile(pt.patientCode) || {}).url || ""
                }));
            XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(ready.length ? ready : [{ "Patient Code": "", "Patient Name": "", "Disease": "", "Patient Profile (Drive Link)": "" }]), "Available Patients");

            XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
                { Field: "Patient Code", Instructions: "REQUIRED. Must exist in the Patients Pipeline with a disease. Codes that already have a recruitment case are skipped. See the 'Available Patients' sheet." },
                { Field: "Patient Profile (Drive Link)", Instructions: "Optional. Leave blank to use the folder made by Patient Repository \u2192 Create Patient Profile, if there is one." },
                { Field: "Filled automatically", Instructions: "Gender and Age from the Patients Pipeline. Disease from the patient's pipeline disease; the case is saved under that disease. Core Tests (results blank), Sample Type, Sample Requirements, Inclusion and Exclusion Criteria from that disease's lookups (criteria are listed for the reviewer to tick)." },
                { Field: "Defaults", Instructions: "BioSenses Review = " + RECRUITMENT_UPLOAD_DEFAULTS.bsStatus + ", AXIOM Review = " + RECRUITMENT_UPLOAD_DEFAULTS.axiomStatus + ", Record Status = " + RECRUITMENT_UPLOAD_DEFAULTS.recordStatus + "." }
            ]), "How to fill");

            XLSX.writeFile(wb, "Recruitment_Template.xlsx");
            showToast("Template downloaded.", "emerald");
        }

        // A new case for this patient, built from the pipeline and its disease lookups.
        function buildRecruitmentCaseFromPipeline(patient, profileUrl) {
            const disease = String(patient.disease || "").trim();
            const coreRows = (appState.lookups.coreTests || [])
                .filter(t => t && t.disease === disease)
                .map(t => ({ test: String(t.value || "").trim(), result: "" }))
                .filter(r => r.test);
            const sampleTypes = (appState.lookups.sampleTypes || []).filter(x => x && x.disease === disease).map(x => x.value).filter(Boolean);
            const age = patient.age;
            return {
                patientCode: patient.patientCode,
                disease,
                profileUrl: (findPatientProfile(patient.patientCode) || {}).url || profileUrl || null,
                gender: patient.gender || null,
                age: (age === null || age === undefined || age === "" || !isFinite(Number(age))) ? null : Number(age),
                sampleType: sampleTypes[0] || null,
                appointment: null,
                coreTests: coreRows.length ? formatCoreTestRowsAsText(coreRows) : null,
                sampleReq: sampleRequirementForDisease(disease) || null,
                bsStatus: RECRUITMENT_UPLOAD_DEFAULTS.bsStatus,
                bsAccepted: false,
                bsNotes: null,
                axiomStatus: RECRUITMENT_UPLOAD_DEFAULTS.axiomStatus,
                axiomAccepted: false,
                axiomNotes: null,
                recordStatus: RECRUITMENT_UPLOAD_DEFAULTS.recordStatus,
                // The disease's criteria are shown on the case from the lookups (unticked);
                // the reviewer ticks the ones met. Saved criteria text would count as ticked.
                selectedInclusions: [],
                incChecked: false,
                incText: null,
                selectedExclusions: [],
                excChecked: false,
                excText: null,
                surveyDone: false,
                icfDone: false,
                sampleCollected: false,
                processingDone: false,
                shipmentDone: false,
                notes: null
            };
        }

        function handleRecruitmentBulkUpload(event) {
            const input = event.target;
            const file = input.files && input.files[0];
            if (!file) return;
            if (!(canDo("recruitment", "add"))) { input.value = ""; return; }
            normalizeRecruitmentSheets();

            readWorkbookFromFile(file, function (rows) {
                let added = 0, duplicates = 0, unknown = 0, invalid = 0, noDisease = 0;
                const seenInFile = new Set();
                const sheetsTouched = new Set();
                rows.forEach(raw => {
                    const code = cellText(pickColumn(raw, "Patient Code")).toUpperCase();
                    if (!code) { invalid++; return; }
                    const patient = findPatient(code);
                    if (!patient) { unknown++; return; }
                    if (!String(patient.disease || "").trim()) { noDisease++; return; }
                    if (seenInFile.has(code) || findRecruitmentCodeUse(patient.patientCode, null, null)) { duplicates++; return; }
                    seenInFile.add(code);
                    const sheetName = recruitmentSheetForDisease(patient.disease, true);
                    const profile = cellText(pickColumn(raw, "Patient Profile (Drive Link)")) || cellText(pickColumn(raw, "Patient Profile"));
                    appState.recruitment.sheets[sheetName].cases.push(buildRecruitmentCaseFromPipeline(patient, profile));
                    sheetsTouched.add(sheetName);
                    added++;
                });
                saveToLocalStorage();
                renderRecruitmentTabs();
                renderRecruitmentTable();
                renderRecruitmentStatsAndCharts();
                updateHomeSummaryCounts();
                input.value = "";
                const parts = [added + " added"];
                if (duplicates) parts.push(duplicates + " already in recruitment skipped");
                if (unknown) parts.push(unknown + " code" + (unknown === 1 ? "" : "s") + " not in the pipeline skipped");
                if (noDisease) parts.push(noDisease + " without a disease in the pipeline skipped");
                if (invalid) parts.push(invalid + " without a patient code skipped");
                const where = Array.from(sheetsTouched).join(", ") || "recruitment";
                logAudit("Patient Recruitment", "Bulk Upload",
                    "Bulk uploaded " + added + " cases into " + where + " (" + parts.join(", ") + ")",
                    { entity: where, count: added });
                showToast("Bulk upload: " + parts.join(", ") + ".", added ? "emerald" : "amber");
            });
        }
