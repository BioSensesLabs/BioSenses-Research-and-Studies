        // ==================== SOP PATIENT SELECTION ====================
        // A record starts by choosing the disease, then an eligible Patient Code.
        // Eligible means: the patient belongs to that disease, their recruitment case
        // has BioSenses or AXIOM accepted, and no SOP record exists for them yet.

        let sopSelectedPatientCode = null;

        function sopAllRecords() {
            const seen = new Map();
            (appState.sopRecords || []).forEach(r => { if (r) seen.set(r.id || (r.specimenId || Math.random()), r); });
            (typeof sopRecordsList !== "undefined" && Array.isArray(sopRecordsList) ? sopRecordsList : []).forEach(r => {
                if (r) seen.set(r.id || (r.specimenId || Math.random()), r);
            });
            return Array.from(seen.values());
        }

        // A patient is "already processed" when any SOP record carries its code — either
        // in the explicit patientCode field, or inside the generated sample ID
        // (BS-APS-120-PBMC contains "APS-120").
        function sopPatientAlreadyProcessed(patientCode) {
            const code = String(patientCode || "").toUpperCase();
            if (!code) return false;
            return sopAllRecords().some(r => {
                if (String(r.patientCode || "").toUpperCase() === code) return true;
                const ids = [r.sampleID, r.specimenId, r.finalRelease && r.finalRelease.sampleID]
                    .filter(Boolean).map(v => String(v).toUpperCase());
                return ids.some(v => v.includes(code));
            });
        }

        function sopPatientReviewAccepted(patientCode) {
            const code = String(patientCode || "").toUpperCase();
            if (!code) return false;
            normalizeRecruitmentSheets();
            return Object.values((appState.recruitment && appState.recruitment.sheets) || {}).some(sheet =>
                (sheet.cases || []).some(c => String(c.patientCode || "").toUpperCase() === code &&
                    (normalizeReviewStatus(c.bsStatus, c.bsAccepted) === "Accepted" ||
                     normalizeReviewStatus(c.axiomStatus, c.axiomAccepted) === "Accepted"))
            );
        }

        function sopEligiblePatients(disease) {
            normalizePatients();
            const wanted = String(disease || "").trim();
            if (!wanted) return [];
            return (appState.patients || []).filter(p => {
                const code = String(p.patientCode || "").toUpperCase().trim();
                if (!code) return false;
                const belongs = patientDiseases(p).some(d => normText(d) === normText(wanted));
                if (!belongs) return false;
                if (sopPatientAlreadyProcessed(code)) return false;
                if (!sopPatientReviewAccepted(code)) return false;
                return true;
            }).sort((a, b) => String(a.patientCode).localeCompare(String(b.patientCode)));
        }

        function resetSopPatientSelection() {
            sopSelectedPatientCode = null;
            const input = document.getElementById("sop-patient-code");
            if (input) input.value = "";
            const summary = document.getElementById("sop-autofill-summary");
            if (summary) summary.classList.add("hidden");
            const box = document.getElementById("sop-patient-matches");
            if (box) box.classList.add("hidden");
            // Eligibility may have changed, so rebuild the list for the current disease.
            const sel = document.getElementById("sop-disease-select");
            if (sel) onSopDiseaseChange(true);
        }

        function initSopPatientPicker() {
            const sel = document.getElementById("sop-disease-select");
            if (!sel) return;
            const current = sel.value || (sopSelectedPatientCode ? (findPatient(sopSelectedPatientCode) || {}).disease : "");
            const diseases = (appState.lookups.diseases || []).map(d => d.name).filter(Boolean);
            sel.innerHTML = '<option value="">-- Select Disease --</option>' +
                diseases.map(d => `<option value="${escapeAttr(d)}">${escapeHtml(d)}</option>`).join("");
            if (current && diseases.includes(current)) sel.value = current;
            onSopDiseaseChange(true);
        }

        function onSopDiseaseChange(keepSelection) {
            const sel = document.getElementById("sop-disease-select");
            const input = document.getElementById("sop-patient-code");
            const list = document.getElementById("sop-patient-code-options");
            const note = document.getElementById("sop-patient-note");
            if (!sel || !input) return;
            const disease = sel.value || "";

            if (!keepSelection) {
                // A new disease invalidates any code picked for the previous one.
                input.value = "";
                sopSelectedPatientCode = null;
                document.getElementById("sop-autofill-summary").classList.add("hidden");
            }

            if (!disease) {
                input.value = "";
                input.disabled = true;
                input.placeholder = "Select a disease first";
                if (list) list.innerHTML = "";
                if (note) { note.className = "text-xs font-semibold text-slate-500"; note.innerText = ""; }
                document.getElementById("sop-patient-matches").classList.add("hidden");
                return;
            }

            input.disabled = false;
            input.placeholder = "Type or pick a patient code";
            const eligible = sopEligiblePatients(disease);
            if (list) {
                list.innerHTML = eligible.map(p => `<option value="${escapeAttr(p.patientCode)}">${escapeHtml(p.patientName || "")}</option>`).join("");
            }
            if (note) {
                note.className = eligible.length ? "text-xs font-semibold text-emerald-700" : "text-xs font-semibold text-amber-700";
                note.innerText = eligible.length
                    ? eligible.length + " eligible patient code" + (eligible.length === 1 ? "" : "s") +
                      " for " + disease + " (BioSenses or AXIOM accepted, not yet processed)."
                    : "No eligible patient codes for " + disease + ". A code must belong to this disease, have BioSenses or AXIOM Accepted, and not already have an SOP record.";
            }
            onSopPatientCodeInput();
        }

        function onSopPatientCodeInput() {
            const sel = document.getElementById("sop-disease-select");
            const input = document.getElementById("sop-patient-code");
            const box = document.getElementById("sop-patient-matches");
            const listEl = document.getElementById("sop-patient-match-list");
            const note = document.getElementById("sop-patient-note");
            if (!sel || !input || !box || !listEl) return;
            const disease = sel.value || "";
            if (!disease) {
                // Nothing can be typed or picked before a disease is chosen.
                input.value = "";
                box.classList.add("hidden");
                return;
            }

            const typed = String(input.value || "").trim().toUpperCase();
            const eligible = sopEligiblePatients(disease);
            const matches = typed
                ? eligible.filter(p => String(p.patientCode).toUpperCase().includes(typed))
                : eligible;

            if (matches.length) {
                box.classList.remove("hidden");
                listEl.innerHTML = matches.slice(0, 40).map(p => `
                    <button type="button" onclick="selectSopPatient('${escapeAttr(p.patientCode)}')"
                            class="w-full text-left px-3 py-2 hover:bg-blue-50 flex items-center justify-between gap-3">
                        <span class="font-mono font-bold text-blue-800 text-xs">${escapeHtml(p.patientCode)}</span>
                        <span class="text-[11px] text-slate-500 truncate">${escapeHtml(p.patientName || "")}</span>
                    </button>`).join("");
            } else {
                box.classList.add("hidden");
                listEl.innerHTML = "";
                if (typed && note) {
                    note.className = "text-xs font-semibold text-amber-700";
                    note.innerText = "No eligible patient code matches \u201c" + typed + "\u201d for " + disease + ".";
                }
            }

            // Exact code typed in full -> apply the autofill straight away.
            const exact = eligible.find(p => String(p.patientCode).toUpperCase() === typed);
            if (exact) selectSopPatient(exact.patientCode);
            else if (!typed) {
                sopSelectedPatientCode = null;
                document.getElementById("sop-autofill-summary").classList.add("hidden");
            }
        }

        function selectSopPatient(patientCode) {
            const role = appState.currentUser ? appState.currentUser.role : null;
            if (!canDo("sop", "add") && !canDo("sop", "edit")) return;
            const input = document.getElementById("sop-patient-code");
            const patient = findPatient(patientCode);
            if (!patient) return;
            if (input) input.value = patient.patientCode;
            sopSelectedPatientCode = patient.patientCode;

            // Code is ACRONYM-NNN: condition is the part before the dash, identifier after it.
            const parts = String(patient.patientCode).split("-");
            const conditionCode = parts.length > 1 ? parts[0] : String(patient.patientCode);
            const patientIdentifier = parts.length > 1 ? parts.slice(1).join("-") : "";

            // Side/Site Code is always BS for this bioregistry.
            const siteEl = document.getElementById("custody-site-code");
            const condEl = document.getElementById("custody-condition");
            const pidEl = document.getElementById("custody-patient-id");

            if (siteEl) { siteEl.value = "BS"; siteEl.dispatchEvent(new Event("input", { bubbles: true })); }
            if (condEl) { condEl.value = conditionCode; condEl.dispatchEvent(new Event("input", { bubbles: true })); }
            if (pidEl) { pidEl.value = patientIdentifier; pidEl.dispatchEvent(new Event("input", { bubbles: true })); }

            const summary = document.getElementById("sop-autofill-summary");
            const siteOut = document.getElementById("sop-autofill-site");
            const condOut = document.getElementById("sop-autofill-condition");
            const pidOut = document.getElementById("sop-autofill-patient");
            if (summary) summary.classList.remove("hidden");
            if (siteOut) siteOut.textContent = "BS";
            if (condOut) condOut.textContent = conditionCode;
            if (pidOut) pidOut.textContent = patientIdentifier || "\u2014";

            const note = document.getElementById("sop-patient-note");
            if (note) {
                note.className = "text-xs font-semibold text-emerald-700";
                note.innerText = "Selected " + patient.patientCode +
                    (patient.disease ? " \u2014 " + patient.disease : "") +
                    ". Site Code, Condition Code and Patient Identifier were filled in.";
            }
        }

        function initSopModule() {
            if (!sopModuleInitialised) {
                initMaterialsTable();
                initCryovialRows();
                setupCustodyAutoPopulate();
                initSopPatientPicker();
                sopModuleInitialised = true;
            }
            if (db && !window.__sopRecordsListenerAttached && !(fbAuth && !fbAuth.currentUser)) {
                window.__sopRecordsListenerAttached = true;
                fetchRecordsFromFirebase();
            }
            switchSopTab("entry");
        }

        window.addEventListener("DOMContentLoaded", function () {
            initSopModule();
        });
