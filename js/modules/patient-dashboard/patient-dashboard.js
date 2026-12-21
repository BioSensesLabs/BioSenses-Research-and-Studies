        // ==================== PATIENTS DASHBOARD (Admin) ====================
        // Reads one Patient Code and assembles everything recorded for it in
        // every module, so an Admin can see the whole journey in one screen.

        function dashAllPatientCodes() {
            normalizePatients();
            return (appState.patients || []).map(p => p.patientCode).filter(Boolean);
        }

        function initDashPatientSelect() {
            const sel = document.getElementById("dash-patient-select");
            if (!sel) return;
            const current = sel.value;
            const codes = dashAllPatientCodes();
            const q = String((document.getElementById("dash-patient-search") || {}).value || "").toLowerCase().trim();
            const matches = codes.filter(code => {
                if (!q) return true;
                const p = findPatient(code);
                return code.toLowerCase().includes(q) ||
                    (p && String(p.patientName || "").toLowerCase().includes(q));
            });
            sel.innerHTML = '<option value="">-- Select Patient Code --</option>' +
                matches.map(c => {
                    const p = findPatient(c);
                    const label = c + (p && p.patientName ? " \u2014 " + p.patientName : "");
                    return `<option value="${escapeAttr(c)}">${escapeHtml(label)}</option>`;
                }).join("");
            if (current && codes.includes(current)) sel.value = current;
            if (sel.value) renderPatientDashboard(sel.value);
        }

        function filterDashPatientOptions() {
            initDashPatientSelect();
        }

        function dashRecruitmentCases(patientCode) {
            normalizeRecruitmentSheets();
            const out = [];
            Object.entries(appState.recruitment.sheets || {}).forEach(([sheetName, sheet]) => {
                (sheet.cases || []).forEach(c => {
                    if (String(c.patientCode || "").toUpperCase() === String(patientCode).toUpperCase()) {
                        out.push({ sheetName, case: c });
                    }
                });
            });
            return out;
        }

        function dashSchedulingRows(patientCode) {
            const out = [];
            Object.entries(appState.scheduling || {}).forEach(([month, sheet]) => {
                (sheet.rows || []).forEach(r => {
                    const code = String(r["Patient Code"] || "").toUpperCase();
                    if (code && code === String(patientCode).toUpperCase()) {
                        out.push({ month, row: r });
                    }
                });
            });
            return out.sort((a, b) => String(a.month).localeCompare(String(b.month)));
        }

        function dashSopRecords(patientCode, disease) {
            const code = String(patientCode).toUpperCase();
            // SOP records live in two places: the local list and the Firebase-loaded one.
            const seen = new Map();
            (appState.sopRecords || []).forEach(r => { if (r) seen.set(r.id || r.specimenId || Math.random(), r); });
            (typeof sopRecordsList !== "undefined" && Array.isArray(sopRecordsList) ? sopRecordsList : []).forEach(r => {
                if (r) seen.set(r.id || r.specimenId || Math.random(), r);
            });
            return Array.from(seen.values()).filter(r => {
                // Preferred match: the patient code recorded with the SOP record.
                if (String(r.patientCode || "").toUpperCase() === code) return true;
                const ids = [r.sampleID, r.specimenId, r.finalRelease && r.finalRelease.sampleID]
                    .filter(Boolean).map(v => String(v).toUpperCase());
                if (ids.some(v => v.includes(code))) return true;
                // A specimen with no patient reference is only shown when it names the same disease.
                return !ids.length && disease && normText(r.disease) === normText(disease);
            });
        }

        function dashActivity(patientCode) {
            normalizeAuditLog();
            const code = String(patientCode).toUpperCase();
            return appState.auditLog
                .filter(e => {
                    if (e && (e.module === "Field Services" || e.module === "Patients Benefits")) return false;  // kept to their own modules
                    const hay = (String(e.entity || "") + " " + String(e.detail || "")).toUpperCase();
                    return hay.includes(code);
                })
                .sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp)))
                .slice(0, 80);
        }

        function dashField(label, value) {
            const shown = (value === null || value === undefined || String(value).trim() === "")
                ? '<span class="text-slate-400">\u2014</span>' : escapeHtml(String(value));
            return `<div><div class="text-[11px] font-bold text-slate-500 uppercase tracking-wide">${escapeHtml(label)}</div>
                    <div class="text-slate-900 font-semibold mt-0.5 break-words whitespace-pre-line">${shown}</div></div>`;
        }

        function dashProgressRow(label, done, detail) {
            const icon = done
                ? '<i class="fa-solid fa-circle-check text-emerald-500"></i>'
                : '<i class="fa-regular fa-circle text-slate-300"></i>';
            return `<div class="flex items-start justify-between gap-2">
                        <span class="flex items-center gap-2 font-semibold ${done ? "text-slate-800" : "text-slate-400"}">${icon}${escapeHtml(label)}</span>
                        <span class="text-[11px] text-slate-500 text-right">${escapeHtml(detail || "")}</span>
                    </div>`;
        }

        function renderPatientDashboard(patientCode) {
            const content = document.getElementById("dash-content");
            const empty = document.getElementById("dash-empty");
            if (!content || !empty) return;
            if (!patientCode) {
                content.classList.add("hidden");
                empty.classList.remove("hidden");
                return;
            }
            normalizePatients();
            const patient = findPatient(patientCode);
            if (!patient) {
                content.classList.add("hidden");
                empty.classList.remove("hidden");
                empty.textContent = "Patient " + patientCode + " was not found in the pipeline.";
                return;
            }
            empty.classList.add("hidden");
            content.classList.remove("hidden");

            // ---- identity ----
            document.getElementById("dash-patient-code").textContent = patient.patientCode;
            document.getElementById("dash-patient-name").textContent = patient.patientName || "(no name)";
            const disPill = document.getElementById("dash-patient-disease");
            disPill.textContent = patient.disease || "No disease";
            const extra = (patient.additionalDiseases || []).filter(Boolean);
            document.getElementById("dash-identity-grid").innerHTML = [
                dashField("Disease", patient.disease),
                dashField("Additional Diseases", extra.length ? extra.join(", ") : ""),
                dashField("National ID", patient.nationalId),
                dashField("Contact Number", patient.contactNumber),
                dashField("Contact E-mail", patient.contactEmail),
                dashField("Gender", patient.gender),
                dashField("Age", patient.age),
                dashField("Address / Location", patient.address),
                dashField("Record Date", patient.recordDate)
            ].join("");

            // ---- the rest ----
            const cases = dashRecruitmentCases(patient.patientCode);
            const sched = dashSchedulingRows(patient.patientCode);
            const sop = dashSopRecords(patient.patientCode, patient.disease);
            const activity = dashActivity(patient.patientCode);

            // progress
            const recDone = cases.length > 0;
            const anySample = sop.some(r => String(r.status || "").toLowerCase() === "passed") || sop.length > 0;
            const bsAccepted = cases.some(c => normalizeReviewStatus(c.case.bsStatus, c.case.bsAccepted) === "Accepted");
            const axAccepted = cases.some(c => normalizeReviewStatus(c.case.axiomStatus, c.case.axiomAccepted) === "Accepted");
            const stepsDone = [true, recDone, sched.length > 0, cases.some(c => c.case.icfDone), cases.some(c => c.case.surveyDone),
                cases.some(c => c.case.sampleCollected), cases.some(c => c.case.processingDone), sop.length > 0];
            document.getElementById("dash-progress-list").innerHTML = [
                dashProgressRow("In Pipeline", true, patient.recordDate || ""),
                dashProgressRow("Recruitment case", recDone, cases.length ? cases.length + " sheet(s)" : "not started"),
                dashProgressRow("Scheduled", sched.length > 0, sched.length ? sched.length + " appointment(s)" : ""),
                dashProgressRow("ICF completed", cases.some(c => c.case.icfDone), ""),
                dashProgressRow("Survey completed", cases.some(c => c.case.surveyDone), ""),
                dashProgressRow("Sample collected", cases.some(c => c.case.sampleCollected), ""),
                dashProgressRow("Processing completed", cases.some(c => c.case.processingDone), ""),
                dashProgressRow("Shipment completed", cases.some(c => c.case.shipmentDone), ""),
                dashProgressRow("BioSenses accepted", bsAccepted, ""),
                dashProgressRow("AXIOM accepted", axAccepted, ""),
                dashProgressRow("SOP specimen logged", sop.length > 0, sop.length ? sop.length + " record(s)" : "")
            ].join("");
            void stepsDone;

            // recruitment
            const recBadge = document.getElementById("dash-rec-badge");
            const recBody = document.getElementById("dash-rec-body");
            recBadge.textContent = cases.length ? cases.length + " case(s)" : "none";
            if (!cases.length) {
                recBody.innerHTML = '<span class="text-slate-500">No recruitment case for this patient.</span>';
            } else {
                recBody.innerHTML = cases.map(({ sheetName, case: c }) => {
                    const bs = normalizeReviewStatus(c.bsStatus, c.bsAccepted);
                    const ax = normalizeReviewStatus(c.axiomStatus, c.axiomAccepted);
                    const inc = (c.selectedInclusions && c.selectedInclusions.length) ? c.selectedInclusions.join("; ")
                        : (c.incText || (c.incChecked ? "(checked)" : ""));
                    const exc = (c.selectedExclusions && c.selectedExclusions.length) ? c.selectedExclusions.join("; ")
                        : (c.excText || (c.excChecked ? "(checked)" : ""));
                    const flags = [
                        c.surveyDone ? "Survey" : null, c.icfDone ? "ICF" : null,
                        c.sampleCollected ? "Sample" : null, c.processingDone ? "Processing" : null,
                        c.shipmentDone ? "Shipment" : null
                    ].filter(Boolean);
                    return `<div class="border border-slate-200 rounded-xl p-4 space-y-3">
                        <div class="flex items-center justify-between">
                            <span class="font-bold text-slate-900">${escapeHtml(sheetName)}</span>
                            <span class="text-[11px] font-bold text-slate-500">${flags.length ? flags.join(" \u00b7 ") : "no milestones"}</span>
                        </div>
                        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                            ${dashField("Sample Type", c.sampleType)}
                            ${dashField("Gender / Age", [c.gender, c.age].filter(v => v !== null && v !== undefined && v !== "").join(" / "))}
                            ${dashField("Appointment", c.appointment)}
                            ${dashField("Profile Link", c.profileUrl)}
                            ${dashField("Sample Requirements", c.sampleReq)}
                            ${dashField("BioSenses Review", bs)}
                            ${dashField("AXIOM Review", ax)}
                            ${dashField("Notes", c.notes)}
                        </div>
                        <div class="grid grid-cols-1 lg:grid-cols-2 gap-3">
                            ${dashField("Core Tests Results", c.coreTests)}
                            ${dashField("BioSenses Notes", c.bsNotes)}
                            ${dashField("Inclusion Criteria", inc)}
                            ${dashField("AXIOM Notes", c.axiomNotes)}
                            ${dashField("Exclusion Criteria", exc)}
                        </div>
                    </div>`;
                }).join("");
            }

            // scheduling
            const schedBadge = document.getElementById("dash-sched-badge");
            const schedBody = document.getElementById("dash-sched-body");
            schedBadge.textContent = sched.length ? sched.length + " appointment(s)" : "none";
            if (!sched.length) {
                schedBody.innerHTML = '<span class="text-slate-500">No appointments booked.</span>';
            } else {
                schedBody.innerHTML = `<div class="space-y-2">${sched.map(({ month, row }) => `
                    <div class="border border-slate-200 rounded-xl p-3 space-y-1">
                        <div class="flex items-center justify-between">
                            <span class="font-bold text-slate-900">${escapeHtml(month)}</span>
                            <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-violet-100 text-violet-800">${escapeHtml(row["Appointment Status"] || "\u2014")}</span>
                        </div>
                        <div class="text-[11px] text-slate-600">
                            ${escapeHtml([row["Visit Date"], row["Visit Time"], row["Visit Model"], row["Batch ID"]].filter(Boolean).join(" \u00b7 "))}
                        </div>
                        ${row["Comments"] ? `<div class="text-[11px] text-slate-500">${escapeHtml(row["Comments"])}</div>` : ""}
                    </div>`).join("")}</div>`;
            }

            // repository
            const repoBadge = document.getElementById("dash-repo-badge");
            const repoBody = document.getElementById("dash-repo-body");
            const repoEntry = (appState.repository || []).find(r => normText(r.disease) === normText(patient.disease));
            repoBadge.textContent = repoEntry ? "linked" : "none";
            repoBody.innerHTML = repoEntry
                ? `<div class="space-y-2">
                       <div class="font-bold text-slate-900">${escapeHtml(repoEntry.disease || "\u2014")}</div>
                       <a href="${escapeAttr(repoEntry.driveUrl || '#')}" target="_blank" rel="noopener" class="text-emerald-700 hover:underline break-all text-[11px]">${escapeHtml(repoEntry.driveUrl || "")}</a>
                       <div class="text-[11px] text-slate-500">Updated ${escapeHtml(repoEntry.updatedAt || "")}</div>
                   </div>`
                : '<span class="text-slate-500">No Drive link recorded for this disease.</span>';
            const dashProfile = findPatientProfile(patient.patientCode);
            if (dashProfile) {
                repoBadge.textContent = "profile";
                repoBody.innerHTML += `<div class="mt-3 pt-3 border-t border-slate-100 space-y-1">
                    <div class="text-[11px] font-bold text-slate-700">Patient Profile folder</div>
                    <a href="${escapeAttr(dashProfile.url)}" target="_blank" rel="noopener" class="text-emerald-700 hover:underline break-all text-[11px]"><i class="fa-brands fa-google-drive mr-1"></i>${escapeHtml(dashProfile.url)}</a>
                    ${dashProfile.surveyUrl ? `<div class="text-[11px] font-bold text-slate-700 pt-1">Survey document</div>
                    <a href="${escapeAttr(dashProfile.surveyUrl)}" target="_blank" rel="noopener" class="text-blue-700 hover:underline break-all text-[11px]"><i class="fa-regular fa-file-word mr-1"></i>${escapeHtml(dashProfile.surveyName || "Open survey")}</a>` : ""}
                </div>`;
            }

            // SOP
            const sopBadge = document.getElementById("dash-sop-badge");
            const sopBody = document.getElementById("dash-sop-body");
            sopBadge.textContent = sop.length ? sop.length + " record(s)" : "none";
            sopBody.innerHTML = sop.length
                ? `<div class="overflow-x-auto border border-slate-200 rounded-xl">
                     <table class="min-w-full text-xs divide-y divide-slate-200">
                       <thead class="bg-slate-100 text-slate-700 font-bold"><tr>
                         <th class="px-3 py-2 text-left">Specimen</th><th class="px-3 py-2 text-left">Disease</th>
                         <th class="px-3 py-2 text-left">Sample</th><th class="px-3 py-2 text-left">Viability</th>
                         <th class="px-3 py-2 text-left">Vials</th><th class="px-3 py-2 text-left">Status</th>
                       </tr></thead>
                       <tbody class="divide-y divide-slate-100 bg-white">${sop.map(r => `<tr>
                         <td class="px-3 py-2 font-mono">${escapeHtml(r.specimenId || "")}</td>
                         <td class="px-3 py-2">${escapeHtml(r.disease || "")}</td>
                         <td class="px-3 py-2">${escapeHtml(r.sampleType || "")}</td>
                         <td class="px-3 py-2">${r.viability !== undefined && r.viability !== null ? escapeHtml(String(r.viability) + "%") : "\u2014"}</td>
                         <td class="px-3 py-2">${escapeHtml(String(r.vials === undefined || r.vials === null ? "" : r.vials))}</td>
                         <td class="px-3 py-2">${escapeHtml(r.status || "")}</td>
                       </tr>`).join("")}</tbody>
                     </table></div>`
                : '<span class="text-slate-500">No SOP record references this Patient Code.</span>';

            // activity
            const actBadge = document.getElementById("dash-activity-badge");
            const actBody = document.getElementById("dash-activity-tbody");
            actBadge.textContent = activity.length ? activity.length + " entr" + (activity.length === 1 ? "y" : "ies") : "none";
            actBody.innerHTML = activity.length
                ? activity.map(e => `<tr class="align-top">
                     <td class="px-3 py-2 font-mono text-[11px] text-slate-600 whitespace-nowrap">${escapeHtml(auditTimeLabel(e.timestamp))}</td>
                     <td class="px-3 py-2 font-semibold">${escapeHtml(e.user)}</td>
                     <td class="px-3 py-2 text-slate-700">${escapeHtml(e.module)}</td>
                     <td class="px-3 py-2">${escapeHtml(e.action)}</td>
                     <td class="px-3 py-2 text-slate-600">${escapeHtml(e.detail)}</td>
                   </tr>`).join("")
                : `<tr><td colspan="5" class="px-4 py-6 text-center text-slate-400">No logged activity mentions this Patient Code yet.</td></tr>`;
        }
