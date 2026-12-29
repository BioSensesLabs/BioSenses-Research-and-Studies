        // ==================== MODAL SAVE HANDLER ====================
        function closeRecordModal() {
            document.getElementById("record-modal").classList.add("hidden");
            modalContext = null;
        }

        function handleRecordModalSave(event) {
            event.preventDefault();
            if (!canWrite() || !modalContext) return;
            const form = event.target;
            const fd = new FormData(form);

            if (modalContext.type === "surveyTemplate") { saveSurveyTemplateFromModal(form); return; }
            if (modalContext.type === "resetRepository") { runRepositoryReset(form); return; }
            if (modalContext.type === "axiomPayment") { saveAxiomPaymentFromModal(fd); return; }
            if (modalContext.type === "deleteProfile") { runDeletePatientProfile(form); return; }

            if (modalContext.type === "sourcing") {
                const sheetName = modalContext.sheetName || appState.sourcingSheet;
                const spec = sourcingSpec(sheetName);
                const sheet = appState.sourcing[sheetName];
                const obj = {};
                spec.forEach(f => {
                    if (f.type === "multi") {
                        obj[f.key] = Array.from(form.querySelectorAll('input[name="' + f.key + '"]:checked')).map(el => el.value);
                    } else {
                        const raw = fd.get(f.key);
                        obj[f.key] = (raw === null || raw === undefined || String(raw).trim() === "") ? null : String(raw).trim();
                    }
                });
                if (findDuplicateSourcing(sheetName, obj, modalContext.rowIdx) >= 0) {
                    showToast("A " + sheetName + " record with the same name and contact number already exists.", "rose");
                    return;
                }
                if (modalContext.rowIdx !== null) sheet.rows[modalContext.rowIdx] = obj;
                else sheet.rows.push(obj);
                saveToLocalStorage();
                renderSourcingTabs();
                renderSourcingTable();
                renderSourcingStatsAndCharts();
                updateHomeSummaryCounts();
                logAudit("Sourcing Reference", modalContext.rowIdx !== null ? "Update" : "Create",
                    (modalContext.rowIdx !== null ? "Updated " : "Added ") + sheetName + " record: " + (obj.name || "(no name)"),
                    { entity: obj.name || "" });
                showToast("Sourcing reference saved.", "emerald");
            } else if (modalContext.type === "patient") {
                const code = String(fd.get("patientCode") || "").trim().toUpperCase();
                const disease = String(fd.get("disease") || "").trim() || null;
                const additionalDiseases = Array.from(form.querySelectorAll('#additional-disease-box input[name="additionalDiseases"]:checked'))
                    .map(el => el.value)
                    .concat(splitMulti(fd.get("additionalOther")))
                    .filter((v, i, arr) => v && arr.findIndex(x => normText(x) === normText(v)) === i)
                    .filter(v => normText(v) !== normText(disease));
                const dup = appState.patients.findIndex((p, i) =>
                    modalContext.idx === null || i !== modalContext.idx
                        ? String(p.patientCode || "").toUpperCase() === code
                        : false);
                if (code && dup >= 0) {
                    showToast("Patient code " + code + " is already used by another patient.", "rose");
                    return;
                }
                const ageRaw = String(fd.get("age") || "").trim();
                const obj = {
                    patientCode: code || nextPatientCode(disease),
                    patientName: String(fd.get("patientName") || "").trim() || null,
                    sourcingType: String(fd.get("sourcingType") || "").trim() || null,
                    disease,
                    additionalDiseases,
                    address: String(fd.get("address") || "").trim() || null,
                    contactNumber: String(fd.get("contactNumber") || "").trim() || null,
                    contactEmail: String(fd.get("contactEmail") || "").trim() || null,
                    nationalId: String(fd.get("nationalId") || "").trim() || null,
                    gender: String(fd.get("gender") || "").trim() || null,
                    age: ageRaw === "" ? null : Number(ageRaw),
                    recordDate: String(fd.get("recordDate") || "").trim() || null
                };
                const dupRecord = findDuplicatePatient(obj, modalContext.idx);
                if (dupRecord >= 0) {
                    const other = appState.patients[dupRecord];
                    showToast("A patient with the same name, disease, National ID and contact number already exists (" + (other.patientCode || "existing record") + ").", "rose");
                    return;
                }
                if (modalContext.idx !== null) appState.patients[modalContext.idx] = obj;
                else appState.patients.push(obj);
                saveToLocalStorage();
                renderPipelineTable();
                renderPipelineStats();
                updateHomeSummaryCounts();
                logAudit("Patients Pipeline", modalContext.idx !== null ? "Update" : "Create",
                    (modalContext.idx !== null ? "Updated patient " : "Added patient ") + obj.patientCode +
                    (obj.patientName ? " \u2013 " + obj.patientName : "") +
                    (obj.disease ? " (" + obj.disease + ")" : ""), { entity: obj.patientCode });
                showToast("Patient " + obj.patientCode + " saved.", "emerald");
            } else if (modalContext.type === "recruitment") {
                const originSheet = modalContext.sheetName || appState.recruitmentSheet;
                const sheet = appState.recruitment.sheets[originSheet];
                if (!String(fd.get("disease") || "").trim()) {
                    showToast("Select a Disease first.", "amber");
                    return;
                }
                const existing = modalContext.idx !== null ? sheet.cases[modalContext.idx] : {};
                const testNames = Array.from(form.querySelectorAll('input[name="coreTestName"]')).map(el => el.value);
                const testResults = Array.from(form.querySelectorAll('input[name="coreTestResult"]')).map(el => el.value);
                const collectedTestRows = testNames.map((test, i) => ({
                    test,
                    result: String(testResults[i] || "").trim()
                }));
                const formattedCoreTests = formatCoreTestRowsAsText(collectedTestRows);
                const selectedInclusions = Array.from(form.querySelectorAll('input[name="modalIncItem"]:checked')).map(el => el.value);
                const selectedExclusions = Array.from(form.querySelectorAll('input[name="modalExcItem"]:checked')).map(el => el.value);
                const incNote = String(fd.get("incText") || "").trim();
                const excNote = String(fd.get("excText") || "").trim();

                const disease = fd.get("disease") || existing.disease || resolveDiseaseFromSheetName(originSheet);
                let bsStatus = normalizeReviewStatus(fd.get("bsStatus"), existing.bsAccepted);
                let axiomStatus = normalizeReviewStatus(fd.get("axiomStatus"), existing.axiomAccepted);
                // BioSenses Accepted lifts a still-Pending AXIOM to In-Progress. An explicit
                // AXIOM status (Accepted / Rejected / In-Progress) is always kept — the old
                // code overwrote it on every save, which is why the choice never stuck.
                if (bsStatus === "Accepted" && axiomStatus === "Pending") {
                    axiomStatus = "In-Progress";
                }

                const autoRules = recruitmentAutoRules({ bs: bsStatus, ax: axiomStatus, rs: normalizeRecordStatus(fd.get("recordStatus")),
                    processing: form.querySelector('[name="processingDone"]').checked, shipment: form.querySelector('[name="shipmentDone"]').checked });
                bsStatus = autoRules.bs;
                const recordStatus = autoRules.rs;
                if (recordStatus === "Scheduled" && !String(fd.get("appointment") || "").trim()) {
                    const appt = form.querySelector('[name="appointment"]');
                    if (appt) { appt.classList.add("border-rose-500", "ring-2", "ring-rose-200"); appt.focus(); }
                    showToast("Enter the Appointment \u2014 it is required when the Record Status is Scheduled.", "amber");
                    return;
                }

                // The patient code must be one of the pipeline's codes.
                const patientCode = String(fd.get("patientCode") || "").trim().toUpperCase();
                const linkedPatient = findPatient(patientCode);
                if (!patientCode) {
                    showToast("Select a Patient Code from the Patients Pipeline.", "amber");
                    return;
                }
                if (!linkedPatient) {
                    showToast("Patient code " + patientCode + " is not in the Patients Pipeline.", "rose");
                    return;
                }
                if (findRecruitmentCodeUse(patientCode, originSheet, modalContext.idx)) {
                    showToast("Patient code " + patientCode + " already has a recruitment case.", "rose");
                    return;
                }

                const updatedCase = Object.assign({}, existing, {
                    patientCode,
                    disease,
                    profileUrl: (findPatientProfile(patientCode) || {}).url || String(fd.get("profileUrl") || "").trim() || null,
                    // Demographics resolved the same way the form shows them, so what is
                    // displayed is what gets saved (a blank pipeline field no longer
                    // overwrites a value the case or the form already holds).
                    gender: (function () {
                        const d = patientDemographics(patientCode);
                        if (d && d.gender !== null) return d.gender;
                        const f = String(fd.get("gender") || "").trim();
                        if (f) return f;
                        return existing.gender || null;
                    })(),
                    age: (function () {
                        const d = patientDemographics(patientCode);
                        if (d && d.age !== null && d.age !== "") return Number(d.age);
                        const f = String(fd.get("age") || "").trim();
                        if (f !== "" && isFinite(Number(f))) return Number(f);
                        return (existing.age === null || existing.age === undefined || existing.age === "") ? null : Number(existing.age);
                    })(),
                    sampleType: fd.get("sampleType") || null,
                    appointment: fd.get("appointment") || null,
                    coreTests: formattedCoreTests || null,
                    sampleReq: fd.get("sampleReq") || null,
                    bsStatus,
                    bsAccepted: bsStatus === "Accepted",
                    bsNotes: cleanMultiline(fd.get("bsNotes")),
                    axiomStatus,
                    axiomAccepted: axiomStatus === "Accepted",
                    axiomNotes: cleanMultiline(fd.get("axiomNotes")),
                    recordStatus,
                    selectedInclusions,
                    incChecked: selectedInclusions.length > 0 || Boolean(incNote),
                    incText: selectedInclusions.length ? selectedInclusions.join("; ") : (incNote || null),
                    selectedExclusions,
                    excChecked: selectedExclusions.length > 0 || Boolean(excNote),
                    excText: selectedExclusions.length ? selectedExclusions.join("; ") : (excNote || null),
                    surveyDone: form.querySelector('[name="surveyDone"]').checked,
                    icfDone: form.querySelector('[name="icfDone"]').checked,
                    sampleCollected: form.querySelector('[name="sampleCollected"]').checked,
                    processingDone: form.querySelector('[name="processingDone"]').checked,
                    shipmentDone: form.querySelector('[name="shipmentDone"]').checked,
                    notes: cleanMultiline(fd.get("notes"))
                });
                // A case lives in its disease's sheet; changing the disease moves it.
                const destName = recruitmentSheetForDisease(disease, true) || originSheet;
                const dest = appState.recruitment.sheets[destName];
                if (modalContext.idx !== null) {
                    if (destName === originSheet) sheet.cases[modalContext.idx] = updatedCase;
                    else { sheet.cases.splice(modalContext.idx, 1); dest.cases.push(updatedCase); }
                } else {
                    dest.cases.push(updatedCase);
                }
                if (!appState.recruitmentShowAll) appState.recruitmentSheet = destName;
                saveToLocalStorage();
                renderRecruitmentTabs();
                renderRecruitmentTable();
                renderRecruitmentStatsAndCharts();
                updateHomeSummaryCounts();
                logAudit("Patient Recruitment", modalContext.idx !== null ? "Update" : "Create",
                    (modalContext.idx !== null ? "Updated recruitment case " : "Added recruitment case ") +
                    patientCode + " (" + disease + ")", { entity: patientCode });
                showToast("Recruitment case saved.", "emerald");
            } else if (modalContext.type === "repository") {
                const entry = {
                    id: modalContext.idx !== null ? appState.repository[modalContext.idx].id : ("repo-" + Date.now()),
                    disease: String(fd.get("disease") || "").trim(),
                    driveUrl: String(fd.get("driveUrl") || "").trim(),
                    updatedAt: String(fd.get("updatedAt") || "").trim() || joToday()
                };
                if (!entry.disease) { showToast("Select a disease.", "amber"); return; }
                if (appState.repository.some((r, i) => i !== modalContext.idx && sameDisease(r.disease, entry.disease))) {
                    showToast(entry.disease + " already has a disease profile. Edit that one instead.", "rose");
                    return;
                }
                if (!driveFolderIdFromUrl(entry.driveUrl)) {
                    showToast("That is not a Google Drive folder link. Copy the address of the disease's folder in Drive.", "rose");
                    return;
                }
                if (modalContext.idx !== null) appState.repository[modalContext.idx] = entry;
                else appState.repository.push(entry);
                saveToLocalStorage();
                renderRepositoryModule();
                logAudit("Patient Repository", modalContext.idx !== null ? "Update" : "Create",
                    (modalContext.idx !== null ? "Updated disease profile for " : "Added disease profile for ") + entry.disease,
                    { entity: entry.disease });
            showToast("Disease profile saved.", "emerald");
            } else if (modalContext.type === "newSchedulingMonth") {
                const mi = parseInt(fd.get("monthPart"), 10);
                const yr = parseInt(fd.get("yearPart"), 10);
                if (!(mi >= 0 && mi <= 11) || !(yr > 1900)) { showToast("Choose a month and a year.", "amber"); return; }
                const label = schedulingMonthLabel(mi, yr);
                const renameFrom = modalContext.renameFrom;
                if (renameFrom) {
                    if (renameFrom === label) { closeRecordModal(); return; }
                    if (appState.scheduling[label]) { showToast(label + " already exists. Pick a different month or year.", "rose"); return; }
                    // Rebuild the object so the renamed tab keeps its rows.
                    const rebuilt = {};
                    Object.keys(appState.scheduling).forEach(k => { rebuilt[k === renameFrom ? label : k] = appState.scheduling[k]; });
                    appState.scheduling = rebuilt;
                    appState.schedulingMonth = label;
                    saveToLocalStorage();
                    closeRecordModal();
                    renderSchedulingTabs();
                    renderSchedulingTable();
                    renderSchedulingStatsAndCharts();
                    logAudit("Patient Scheduling", "Update", "Renamed month tab " + renameFrom + " to " + label, { entity: label });
                    showToast("Month tab renamed to " + label + ".", "emerald");
                    return;
                }
                if (appState.scheduling[label]) {
                    appState.schedulingMonth = label;
                    closeRecordModal();
                    renderSchedulingTabs(); renderSchedulingTable(); renderSchedulingStatsAndCharts();
                    showToast(label + " already exists — opened it.", "amber");
                    return;
                }
                if (!appState.scheduling[label]) {
                    appState.scheduling[label] = {
                        headers: ["Batch ID", "Patient Name", "Patient Code", "Patient Mobile Number", "Disease", "Appointment Status", "Visit Model", "Visit Date", "Visit Time", "Visit Location (incase of home)", "Comments"],
                        rows: []
                    };
                }
                appState.schedulingMonth = label;
                saveToLocalStorage();
                renderSchedulingTabs();
                renderSchedulingTable();
                renderSchedulingStatsAndCharts();
                logAudit("Patient Scheduling", "Create", "Added month tab " + label, { entity: label });
                showToast("Added month tab " + label, "emerald");
            } else if (modalContext.type === "scheduling") {
                const sheet = appState.scheduling[appState.schedulingMonth];
                const obj = {};
                sheet.headers.forEach(h => {
                    const val = fd.get(h);
                    obj[h] = (val === null || val === undefined || String(val).trim() === "") ? null : String(val).trim();
                });
                // Patient Name / Mobile are derived, never hand-typed.
                if (findSchedulingCodeUse(obj["Patient Code"], modalContext.idx)) {
                    showToast("Patient code " + obj["Patient Code"] + " is already scheduled in " + appState.schedulingMonth + ".", "rose");
                    return;
                }
                const schedPatient = findPatient(obj["Patient Code"]);
                if (schedPatient) {
                    obj["Patient Name"] = schedPatient.patientName || null;
                    obj["Patient Mobile Number"] = schedPatient.contactNumber || null;
                    if (!obj["Patient Code"]) obj["Patient Code"] = schedPatient.patientCode;
                }
                if (modalContext.idx !== null) sheet.rows[modalContext.idx] = obj;
                else sheet.rows.push(obj);
                saveToLocalStorage();
                renderSchedulingTabs();
                renderSchedulingTable();
                renderSchedulingStatsAndCharts();
                updateHomeSummaryCounts();
                logAudit("Patient Scheduling", modalContext.idx !== null ? "Update" : "Create",
                    (modalContext.idx !== null ? "Updated appointment " : "Added appointment ") +
                    (fd.get("Patient Code") || "") + " in " + appState.schedulingMonth,
                    { entity: String(fd.get("Patient Code") || "") });
                showToast("Appointment saved.", "emerald");
            } else if (modalContext.type === "lookupItem") {
                const cat = modalContext.category;
                const list = appState.lookups[cat] || (appState.lookups[cat] = []);
                const item = buildLookupItemFromForm(cat, fd, modalContext.idx !== null ? list[modalContext.idx] : null);
                const prevItem = modalContext.idx !== null ? list[modalContext.idx] : null;
                if (prevItem && typeof FIN_LOCKED_TX_TYPES !== "undefined" && (FIN_LOCKED_TX_TYPES[cat] || []).includes(prevItem.value) && String(item.value || "").trim() !== prevItem.value) {
                    showToast("\u201c" + prevItem.value + "\u201d is used by the Financial calculations and cannot be renamed.", "rose"); return;
                }
                if (item.value !== undefined) item.value = String(item.value || "").trim();
                const dupIdx = findDuplicateLookupValue(cat, item, modalContext.idx);
                if (dupIdx >= 0) {
                    const what = (cat === "diseases") ? String(item.name || "").trim()
                        : String(item.value || item.valueAr || "").trim();
                    showToast("\u201c" + what + "\u201d already exists in this lookup. Duplicate values are not allowed.", "rose");
                    return;
                }
                if (modalContext.idx !== null) list[modalContext.idx] = item;
                else list.push(item);
                saveToLocalStorage();
                renderLookupTable();
                logAudit("Administration", "Create", "Saved lookup entry in " + cat + ": " + (item.name || item.value || ""),
                    { entity: String(item.name || item.value || "") });
                showToast("Lookup entry saved.", "emerald");
            } else if (modalContext.type === "criteriaBatch") {
                const cat = modalContext.category;
                const disease = fd.get("batchDisease");
                const rawLines = String(fd.get("batchCriteriaRows") || "");
                const parsedEntries = rawLines
                    .split("\n")
                    .map(line => line.trim())
                    .filter(Boolean);

                const otherEntries = (appState.lookups[cat] || []).filter(entry => entry.disease !== disease);
                const prefix = cat === "inclusionCriteria" ? "inc" : "exc";
                const newEntries = parsedEntries.map((val, i) => ({
                    id: `${prefix}-${Date.now()}-${i}`,
                    disease,
                    value: val
                }));

                appState.lookups[cat] = [...otherEntries, ...newEntries];
                saveToLocalStorage();
                renderLookupTable();
                logAudit("Administration", "Update", "Saved " + newEntries.length + " criteria rows for " + disease + " in " + cat,
                    { entity: disease, count: newEntries.length });
                showToast(`Saved ${newEntries.length} criteria rows for ${disease}.`, "emerald");
            }

            closeRecordModal();
        }
