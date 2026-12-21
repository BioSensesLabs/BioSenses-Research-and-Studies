        // ==================== OPTION F: PATIENT SCHEDULING ====================
        const SCHEDULING_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

        // Reads "Nov 2026", "November 2026", "Nov-2026", "11/2026" or "2026-11".
        function parseSchedulingMonth(label) {
            const t = String(label || "").trim();
            let m = t.match(/^([A-Za-z]+)[\s,\-\/]*(\d{4})$/);
            if (m) {
                const mi = SCHEDULING_MONTHS.findIndex(x => m[1].slice(0, 3).toLowerCase() === x.toLowerCase());
                if (mi >= 0) return { month: mi, year: Number(m[2]) };
            }
            m = t.match(/^(\d{1,2})[\s\-\/.](\d{4})$/);
            if (m && +m[1] >= 1 && +m[1] <= 12) return { month: +m[1] - 1, year: Number(m[2]) };
            m = t.match(/^(\d{4})[\s\-\/.](\d{1,2})$/);
            if (m && +m[2] >= 1 && +m[2] <= 12) return { month: +m[2] - 1, year: Number(m[1]) };
            return null;
        }

        function schedulingMonthLabel(monthIdx, year) {
            return SCHEDULING_MONTHS[monthIdx] + " " + year;
        }

        // Chronological: Nov 2026 before Jan 2027. Unrecognised names go last.
        function sortedSchedulingMonths() {
            return Object.keys(appState.scheduling || {}).sort((a, b) => {
                const pa = parseSchedulingMonth(a), pb = parseSchedulingMonth(b);
                if (pa && pb) return (pa.year * 12 + pa.month) - (pb.year * 12 + pb.month);
                if (pa) return -1;
                if (pb) return 1;
                return a.localeCompare(b);
            });
        }

        function renderSchedulingTabs() {
            const months = sortedSchedulingMonths();
            if (!months.includes(appState.schedulingMonth) && months.length) {
                appState.schedulingMonth = months[0];
            }
            document.getElementById("scheduling-month-tabs").innerHTML = months.map(m => {
                const active = m === appState.schedulingMonth;
                const cnt = appState.scheduling[m].rows.length;
                return `<button onclick="selectSchedulingMonth('${m.replace(/'/g, "\\'")}')" class="px-3 py-1.5 rounded-lg text-xs font-bold ${active ? "bg-violet-600 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}">${escapeHtml(m)} (${cnt})</button>`;
            }).join("");
        }

        function selectSchedulingMonth(m) {
            appState.schedulingMonth = m;
            renderSchedulingTabs();
            renderSchedulingTable();
            renderSchedulingStatsAndCharts();
        }

        function openNewMonthModal(editCurrent) {
            if (!(canDo("scheduling", editCurrent ? "edit" : "add"))) return;
            const editing = !!editCurrent;
            if (editing && !appState.scheduling[appState.schedulingMonth]) { showToast("Select a month tab to edit first.", "amber"); return; }
            const now = new Date();
            const parsed = editing ? parseSchedulingMonth(appState.schedulingMonth) : null;
            const jNow = joParts(now);
            const selMonth = parsed ? parsed.month : jNow.m - 1;
            const selYear = parsed ? parsed.year : jNow.y;
            const years = [];
            for (let y = Math.min(selYear, jNow.y) - 2; y <= Math.max(selYear, jNow.y) + 5; y++) years.push(y);
            modalContext = { type: "newSchedulingMonth", renameFrom: editing ? appState.schedulingMonth : null };
            document.getElementById("record-modal-title").innerText = editing
                ? "Edit Scheduling Month / Year — " + appState.schedulingMonth
                : "Create New Scheduling Month / Year";
            const fullNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
            document.getElementById("record-modal-fields").innerHTML = `
                <div>
                    <label class="block font-bold text-slate-700 mb-1">Month</label>
                    <select name="monthPart" required class="table-input">${fullNames.map((n, i) => `<option value="${i}" ${i === selMonth ? "selected" : ""}>${n}</option>`).join("")}</select>
                </div>
                <div>
                    <label class="block font-bold text-slate-700 mb-1">Year</label>
                    <select name="yearPart" required class="table-input">${years.map(y => `<option value="${y}" ${y === selYear ? "selected" : ""}>${y}</option>`).join("")}</select>
                </div>
                <p class="sm:col-span-2 text-[11px] text-slate-500">The tab is named automatically, e.g. <span class="font-mono">Nov 2026</span>, and tabs are ordered by date.</p>
            `;
            document.getElementById("record-modal").classList.remove("hidden");
        }

        // Visit Date + Visit Time as one number for sorting. Accepts 2026-12-15, 15/12/2026, Excel day numbers,
        // and times like 10:30, 10:30:00, 10:30 AM or Excel day fractions.
        function schedulingSortKey(r) {
            const d = String(r["Visit Date"] ?? "").trim();
            let day = NaN, m;
            if ((m = d.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) day = Date.UTC(+m[1], +m[2] - 1, +m[3]);
            else if ((m = d.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/))) day = Date.UTC(+m[3], +m[2] - 1, +m[1]);
            else if (/^\d{4,6}(\.\d+)?$/.test(d)) day = Date.UTC(1899, 11, 30) + Math.floor(Number(d)) * 864e5;
            else if (d) { const t = Date.parse(d); if (!isNaN(t)) { const x = new Date(t); day = Date.UTC(x.getFullYear(), x.getMonth(), x.getDate()); } }
            if (isNaN(day)) return Number.MAX_SAFE_INTEGER;
            const t = String(r["Visit Time"] ?? "").trim();
            let mins = 0;
            if ((m = t.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([AaPp][Mm])?/))) {
                let h = +m[1] % 24;
                if (m[4]) { const pm = /p/i.test(m[4]); if (h === 12) h = pm ? 12 : 0; else if (pm) h += 12; }
                mins = h * 60 + +m[2];
            } else if (/^0?\.\d+$/.test(t)) mins = Math.round(Number(t) * 1440);
            return day + mins * 60000;
        }

        // ---------- Appointment status display (colours + "Pending update") ----------
        // A Scheduled or Confirmed visit whose date and time have passed is shown as "Pending update".
        // Display only: the saved status is not changed until someone edits the appointment.
        // A visit with a date but no time becomes "Pending update" only after that day ends.
        const SCHEDULING_STATUS_COLORS = {
            "scheduled": ["#eff6ff", "#1d4ed8", "#bfdbfe", "fa-calendar"],
            "confirmed": ["#f5f3ff", "#6d28d9", "#ddd6fe", "fa-calendar-check"],
            "completed": ["#ecfdf5", "#047857", "#a7f3d0", "fa-circle-check"],
            "cancelled": ["#f1f5f9", "#64748b", "#cbd5e1", "fa-ban"],
            "pending update": ["#fef3c7", "#92400e", "#fcd34d", "fa-clock-rotate-left"]
        };
        function schedulingVisitPassed(r, now) {
            const key = schedulingSortKey(r);
            if (key === Number.MAX_SAFE_INTEGER) return false;
            const t = String(r["Visit Time"] ?? "").trim();
            const hasTime = /^(\d{1,2}):(\d{2})/.test(t) || /^0?\.\d+$/.test(t);
            const end = hasTime ? key : key + 864e5;
            const n = now || new Date();
            // schedulingSortKey stores local clock time in UTC fields, so compare the same way.
            const nowKey = Date.UTC(n.getFullYear(), n.getMonth(), n.getDate(), n.getHours(), n.getMinutes());
            return nowKey > end;
        }
        function schedulingDisplayStatus(r, now) {
            const s = String((r && r["Appointment Status"]) || "").trim();
            const l = s.toLowerCase();
            if ((l === "scheduled" || l === "confirmed") && schedulingVisitPassed(r, now)) return "Pending update";
            return s;
        }
        function schedulingStatusBadge(status) {
            if (!status) return "";
            const c = SCHEDULING_STATUS_COLORS[String(status).toLowerCase()] || ["#f8fafc", "#334155", "#e2e8f0", "fa-circle"];
            return `<span class="inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold border" style="background:${c[0]};color:${c[1]};border-color:${c[2]}"><i class="fa-solid ${c[3]}"></i>${escapeHtml(status)}</span>`;
        }
        function schedulingPendingUpdateCount(rows) {
            return (rows || []).filter(r => schedulingDisplayStatus(r) === "Pending update").length;
        }

        function renderSchedulingTable() {
            const sheet = appState.scheduling[appState.schedulingMonth];
            const search = (document.getElementById("scheduling-search").value || "").toLowerCase().trim();
            const stFilter = document.getElementById("scheduling-status-filter").value;

            document.getElementById("scheduling-thead").innerHTML = `<tr>${sheet.headers.map(h => `<th style="${getDynamicHeaderStyle(h)}" class="px-4 py-3 text-left">${escapeHtml(h)}</th>`).join("")}<th class="px-4 py-3 text-right whitespace-nowrap">Actions</th></tr>`;

            const filtered = sheet.rows
                .map((r, idx) => ({ r, idx }))
                .filter(({ r }) => {
                    if (stFilter && schedulingDisplayStatus(r) !== stFilter) return false;
                    if (!search) return true;
                    return Object.values(r).some(v => v !== null && v !== undefined && String(v).toLowerCase().includes(search));
                })
                // Always earliest visit first (date, then time); rows without a date go last.
                .sort((a, b) => schedulingSortKey(a.r) - schedulingSortKey(b.r) || a.idx - b.idx);

            const tbody = document.getElementById("scheduling-tbody");
            if (!filtered.length) {
                tbody.innerHTML = `<tr><td colspan="${sheet.headers.length + 1}" class="px-4 py-8 text-center text-slate-400">No appointments logged for ${appState.schedulingMonth}.</td></tr>`;
                return;
            }

            const now = new Date();
            tbody.innerHTML = filtered.map(({ r, idx }) => {
                const shown = schedulingDisplayStatus(r, now);
                const pending = shown === "Pending update";
                const tds = sheet.headers.map(h => {
                    const textVal = String(r[h] ?? "");
                    if (h === "Appointment Status" && textVal.trim()) {
                        const note = pending ? `<div class="text-[10px] text-amber-700 mt-1 whitespace-nowrap">${escapeHtml(textVal.trim())} \u00b7 visit time passed</div>` : "";
                        return `<td style="${getDynamicCellStyle(h, textVal)}" class="px-4 py-3">${schedulingStatusBadge(shown)}${note}</td>`;
                    }
                    return `<td style="${getDynamicCellStyle(h, textVal)}" class="px-4 py-3 whitespace-pre-line break-words">${escapeHtml(textVal)}</td>`;
                }).join("");
                const rowStyle = pending ? ' style="background:#fffbeb;box-shadow:inset 4px 0 0 #f59e0b"' : "";
                return `<tr ondblclick="handleRowDoubleClick(event, () => openSchedulingModal(${idx}))"${rowStyle} class="hover:bg-slate-50/90 transition-colors cursor-pointer" title="${pending ? "Visit time has passed: please update the status. " : ""}Double-click to edit">${tds}<td class="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                    <button onclick="openSchedulingModal(${idx})" class="btn-write${pv("scheduling", "edit")} px-2.5 py-1.5 rounded-lg bg-amber-100 text-amber-800 font-bold"><i class="fa-solid fa-pen"></i></button>
                    <button onclick="deleteSchedulingRow(${idx})" class="btn-write${pv("scheduling", "delete")} px-2.5 py-1.5 rounded-lg bg-rose-100 text-rose-800 font-bold"><i class="fa-solid fa-trash"></i></button>
                </td></tr>`;
            }).join("");
            applyRolePermissions();
        }

        function openSchedulingModal(idx = null) {
            if (!(canDo("scheduling", idx === null || idx === undefined ? "add" : "edit"))) return;
            const sheet = appState.scheduling[appState.schedulingMonth];
            const existing = idx !== null ? sheet.rows[idx] : {};
            modalContext = { type: "scheduling", idx };
            document.getElementById("record-modal-title").innerText = (idx !== null ? "Edit" : "Add") + " Appointment — " + appState.schedulingMonth;

            const batchValue = existing["Batch ID"] || "";
            const batchOptions = schedulingBatchIds();
            const diseaseOptions = schedulingDiseasesForBatch(batchValue);
            const apptStatusOptions = (appState.lookups.appointmentStatuses || []).map(s => s.value);
            const visitModelOptions = (appState.lookups.visitModels || []).map(m => m.value);
            const linkedPatient = findPatient(existing["Patient Code"]);
            const patientName = existing["Patient Name"] || (linkedPatient ? linkedPatient.patientName : "") || "";
            const patientMobile = existing["Patient Mobile Number"] || (linkedPatient ? linkedPatient.contactNumber : "") || "";

            document.getElementById("record-modal-fields").innerHTML = `
                <div>
                    <label class="block font-bold text-slate-700 mb-1">Batch ID <span class="text-[10px] font-semibold text-slate-500">from Disease &amp; Cohorts lookup</span></label>
                    <select name="Batch ID" id="sched-batch" onchange="onSchedulingBatchChange()" class="table-input">
                        ${buildSelectOptions(batchOptions, batchValue, "-- Select Batch ID --")}
                    </select>
                </div>
                <div>
                    <label class="block font-bold text-slate-700 mb-1">Disease <span class="text-[10px] font-semibold text-slate-500">mapped to the batch</span></label>
                    <select name="Disease" id="sched-disease" onchange="refreshSchedulingPatientCodes()" class="table-input">
                        ${buildSelectOptions(diseaseOptions, existing["Disease"] || "", "-- Select Batch ID first --")}
                    </select>
                </div>
                <div class="sm:col-span-2">
                    <label class="block font-bold text-slate-700 mb-1">Patient Code <span class="text-[10px] font-semibold text-emerald-700">from Patients Pipeline</span></label>
                    ${patientCodeCombobox("Patient Code", existing["Patient Code"] || "", "onSchedulingPatientCodeChange()", "sched-patient-code", patientCodesForDisease(existing["Disease"] || ""))}
                    <p id="sched-patient-note" class="text-[11px] text-slate-500 mt-1">Pick an existing patient — the list is filtered to the selected disease. Any other code can still be typed.</p>
                </div>
                <div><label class="block font-bold text-slate-700 mb-1">Patient Name <span class="text-[10px] font-semibold text-slate-400">read-only</span></label><input type="text" name="Patient Name" id="sched-patient-name" value="${escapeAttr(patientName)}" class="table-input bg-slate-100 text-slate-600" readonly></div>
                <div><label class="block font-bold text-slate-700 mb-1">Patient Mobile Number <span class="text-[10px] font-semibold text-slate-400">read-only</span></label><input type="text" name="Patient Mobile Number" id="sched-patient-mobile" value="${escapeAttr(patientMobile)}" class="table-input bg-slate-100 text-slate-600" readonly></div>
                <div><label class="block font-bold text-slate-700 mb-1">Appointment Status</label><select name="Appointment Status" class="table-input">${buildSelectOptions(apptStatusOptions, existing["Appointment Status"] || "", "-- Select Status --")}</select></div>
                <div><label class="block font-bold text-slate-700 mb-1">Visit Model</label><select name="Visit Model" class="table-input">${buildSelectOptions(visitModelOptions, existing["Visit Model"] || "", "-- Select Visit Model --")}</select></div>
                <div><label class="block font-bold text-slate-700 mb-1">Visit Date</label><input type="text" name="Visit Date" value="${escapeAttr(existing["Visit Date"] ?? "")}" class="table-input"></div>
                <div><label class="block font-bold text-slate-700 mb-1">Visit Time</label><input type="text" name="Visit Time" value="${escapeAttr(existing["Visit Time"] ?? "")}" class="table-input"></div>
                <div class="sm:col-span-2"><label class="block font-bold text-slate-700 mb-1">Visit Location (incase of home)</label><input type="text" name="Visit Location (incase of home)" value="${escapeAttr(existing["Visit Location (incase of home)"] ?? "")}" class="table-input"></div>
                <div class="sm:col-span-2"><label class="block font-bold text-slate-700 mb-1">Comments</label><input type="text" name="Comments" value="${escapeAttr(existing["Comments"] ?? "")}" class="table-input"></div>
            `;
            onSchedulingPatientCodeChange();
            document.getElementById("record-modal").classList.remove("hidden");
        }

        // Batch IDs come from the Disease & Cohorts lookup (each disease carries a batchId).
        function schedulingBatchIds() {
            const seen = [];
            (appState.lookups.diseases || []).forEach(d => {
                const batch = String(d.batchId || "").trim();
                if (batch && !seen.includes(batch)) seen.push(batch);
            });
            return seen.sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }));
        }

        function schedulingDiseasesForBatch(batchId) {
            const wanted = String(batchId || "").trim();
            if (!wanted) return [];
            return (appState.lookups.diseases || [])
                .filter(d => String(d.batchId || "").trim() === wanted)
                .map(d => d.name)
                .filter(Boolean);
        }

        // A batch narrows the Disease list; a single candidate is chosen automatically.
        function onSchedulingBatchChange() {
            const form = document.getElementById("record-modal-form");
            if (!form) return;
            const batchSel = form.querySelector('[name="Batch ID"]');
            const diseaseSel = form.querySelector('[name="Disease"]');
            if (!batchSel || !diseaseSel) return;
            const options = schedulingDiseasesForBatch(batchSel.value);
            diseaseSel.innerHTML = buildSelectOptions(options, "", options.length ? "-- Select Disease --" : "-- No disease mapped to this batch --");
            if (options.length === 1) diseaseSel.value = options[0];
            refreshSchedulingPatientCodes();
        }

        // Keep the patient-code list in step with the chosen disease.
        function refreshSchedulingPatientCodes() {
            const form = document.getElementById("record-modal-form");
            if (!form) return;
            const diseaseSel = form.querySelector('[name="Disease"]');
            if (!diseaseSel) return;
            const codes = patientCodesForDisease(diseaseSel.value);
            refreshPatientCodeOptions("sched-patient-code", codes);
            const note = document.getElementById("sched-patient-note");
            if (note && !String((form.querySelector('[name="Patient Code"]') || {}).value || "").trim()) {
                note.className = "text-[11px] text-slate-500 mt-1";
                note.innerText = codes.length
                    ? codes.length + " patient code" + (codes.length === 1 ? "" : "s") + " match this disease. Any other code can still be typed."
                    : "No patients match this disease yet.";
            }
        }

        // Patient Name and Mobile are read-only, taken from the selected patient.
        function onSchedulingPatientCodeChange() {
            const form = document.getElementById("record-modal-form");
            if (!form) return;
            const codeEl = form.querySelector('[name="Patient Code"]');
            if (!codeEl) return;
            const patient = findPatient(codeEl.value);
            const nameEl = document.getElementById("sched-patient-name");
            const mobEl = document.getElementById("sched-patient-mobile");
            const note = document.getElementById("sched-patient-note");
            if (patient) {
                if (nameEl) nameEl.value = patient.patientName || "";
                if (mobEl) mobEl.value = patient.contactNumber || "";
                if (note) {
                    note.className = "text-[11px] font-semibold text-emerald-700 mt-1";
                    note.innerText = "Linked to " + patient.patientCode + ".";
                }
                // Fill the batch/disease from the patient when the form is still empty.
                const batchSel = form.querySelector('[name="Batch ID"]');
                const diseaseSel = form.querySelector('[name="Disease"]');
                const offered = (appState.lookups.diseases || []).map(d => d.name);
                const disease = patientDiseases(patient).find(d => offered.includes(d));
                if (disease) {
                    const entry = (appState.lookups.diseases || []).find(d => d.name === disease);
                    const batch = entry ? String(entry.batchId || "").trim() : "";
                    if (batchSel && !batchSel.value && batch) {
                        batchSel.value = batch;
                        onSchedulingBatchChange();
                    }
                    if (diseaseSel && !diseaseSel.value && Array.from(diseaseSel.options).some(o => o.value === disease)) {
                        diseaseSel.value = disease;
                    }
                }
            } else {
                if (nameEl) nameEl.value = "";
                if (mobEl) mobEl.value = "";
                if (note) {
                    note.className = "text-[11px] font-semibold mt-1 " + (codeEl.value.trim() ? "text-rose-600" : "text-slate-500");
                    note.innerText = codeEl.value.trim() ? "No patient with this code is in the Patients Pipeline." : "Pick an existing patient — type to filter the list.";
                }
            }
        }

        function deleteSchedulingRow(idx) {
            if (!(canDo("scheduling", "delete"))) return;
            const row = appState.scheduling[appState.schedulingMonth].rows[idx];
            const label = (row && row["Patient Code"]) ? row["Patient Code"] : "this appointment";
            askConfirm("Delete appointment " + label + " from " + appState.schedulingMonth + "? This cannot be undone.", function () {
                appState.scheduling[appState.schedulingMonth].rows.splice(idx, 1);
                saveToLocalStorage();
                renderSchedulingTabs();
                renderSchedulingTable();
                renderSchedulingStatsAndCharts();
                updateHomeSummaryCounts();
                logAudit("Patient Scheduling", "Delete", "Deleted appointment " + label + " from " + appState.schedulingMonth, { entity: label });
                showToast("Appointment deleted.", "amber");
            });
        }

        function renderSchedulingStatsAndCharts() {
            const months = sortedSchedulingMonths();
            const totalAppts = months.reduce((sum, m) => sum + appState.scheduling[m].rows.length, 0);
            const curRows = appState.scheduling[appState.schedulingMonth].rows;
            const completed = curRows.filter(r => r["Appointment Status"] === "Completed").length;
            const homeVisits = curRows.filter(r => String(r["Visit Model"] || "").toLowerCase().includes("home")).length;

            document.getElementById("scheduling-stats-cards").innerHTML = `
                <div class="bg-white rounded-xl border border-slate-200 p-4"><div class="text-xs text-slate-500">Total Appointments</div><div class="text-2xl font-extrabold text-slate-900 mt-1">${totalAppts}</div></div>
                <div class="bg-white rounded-xl border border-slate-200 p-4"><div class="text-xs text-slate-500">Active Month (${escapeHtml(appState.schedulingMonth)})</div><div class="text-2xl font-extrabold text-violet-600 mt-1">${curRows.length}</div></div>
                <div class="bg-white rounded-xl border border-slate-200 p-4"><div class="text-xs text-slate-500">Completed Visits</div><div class="text-2xl font-extrabold text-emerald-600 mt-1">${completed}</div></div>
                <div class="bg-white rounded-xl border border-slate-200 p-4"><div class="text-xs text-slate-500">Home Visits</div><div class="text-2xl font-extrabold text-blue-600 mt-1">${homeVisits}</div></div>
                <div class="bg-white rounded-xl border border-amber-300 p-4"><div class="text-xs text-slate-500">Pending Update</div><div id="scheduling-pending-count" class="text-2xl font-extrabold text-amber-600 mt-1">${schedulingPendingUpdateCount(curRows)}</div><div class="text-[10px] text-slate-400">Scheduled or confirmed visits whose time has passed</div></div>
            `;

            destroyChart("schMonths");
            destroyChart("schModels");

            charts.schMonths = new Chart(document.getElementById("chart-scheduling-months").getContext("2d"), {
                type: "bar",
                data: {
                    labels: months,
                    datasets: [{ label: "Appointments", data: months.map(m => appState.scheduling[m].rows.length), backgroundColor: "#7c3aed" }]
                },
                options: { responsive: true, maintainAspectRatio: false }
            });

            const modelCounts = {};
            curRows.forEach(r => {
                const mod = r["Visit Model"] || "Unspecified";
                modelCounts[mod] = (modelCounts[mod] || 0) + 1;
            });

            charts.schModels = new Chart(document.getElementById("chart-scheduling-models").getContext("2d"), {
                type: "pie",
                data: {
                    labels: Object.keys(modelCounts),
                    datasets: [{ data: Object.values(modelCounts), backgroundColor: ["#2563eb", "#10b981", "#f59e0b", "#ec4899"] }]
                },
                options: { responsive: true, maintainAspectRatio: false }
            });
        }

        function exportSchedulingExcel() {
            const wb = XLSX.utils.book_new();
            Object.entries(appState.scheduling).forEach(([m, s]) => {
                const ws = XLSX.utils.json_to_sheet(s.rows, { header: s.headers });
                XLSX.utils.book_append_sheet(wb, ws, m.slice(0, 31));
            });
            XLSX.writeFile(wb, "Patient_Scheduling_Export.xlsx");
        }


        // Keep "Pending update" current while the Patient Scheduling screen is open (checked every minute).
        setInterval(function () {
            const mod = document.getElementById("mod-scheduling");
            const modal = document.getElementById("record-modal");
            if (!mod || mod.classList.contains("hidden")) return;
            if (modal && !modal.classList.contains("hidden")) return;
            if (!appState.scheduling || !appState.scheduling[appState.schedulingMonth]) return;
            renderSchedulingTable();
            const c = document.getElementById("scheduling-pending-count");
            if (c) c.textContent = schedulingPendingUpdateCount(appState.scheduling[appState.schedulingMonth].rows);
        }, 60000);
