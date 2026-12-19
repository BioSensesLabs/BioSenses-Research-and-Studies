// ==================== RECRUITMENT: canonical schema helpers ====================
        const RECRUITMENT_HEADERS = [
            "Patient Code",
            "Patient Profile (Drive Link)",
            "Gender",
            "Age",
            "Core Tests Results",
            "Sample Type",
            "Sample Requirements",
            "Inclusion Criteria",
            "Inclusion Criteria Details",
            "Exclusion Criteria",
            "Exclusion Criteria Details",
            "BioSenses Review",
            "BioSenses Review Notes",
            "AXIOM Review",
            "AXIOM Review Notes",
            "Record Status",
            "Appointment",
            "Survey Completed",
            "ICF Completed",
            "Sample Collected",
            "Processing Completed",
            "Shipment Completed",
            "Notes"
        ];

        const REVIEW_STATUSES = ["Pending", "In-Progress", "Accepted", "Rejected"];

        // The overall status of a recruitment record, separate from the two
        // review gates. "Cancelled" was listed twice in the brief — it is one value.
        // Order is the dropdown order. "Accepted" is no longer a record status: older cases holding it read as Pending Scheduling.
        const RECORD_STATUSES = ["In-Progress", "Pending Review", "Pending Scheduling", "Scheduled", "Pending Sample Collection", "Completed", "Pending Shipment", "Cancelled", "Failed"];
        const RECORD_STATUS_ALIASES = { "accepted": "Pending Scheduling" };

        // Shown on the sign-in screen and in Help, to confirm which copy of the app a browser is running.
        const APP_VERSION = "2026-12-12.6";
        document.addEventListener("DOMContentLoaded", () => document.querySelectorAll(".app-version").forEach(el => { el.innerText = APP_VERSION; }));

        // Automatic statuses, applied in the form, on save and to existing cases:
        //   Record Status Pending Review + BioSenses Pending          -> BioSenses In-Progress
        //   both reviews Rejected                                     -> Record Status Failed
        //   both reviews Accepted + Processing Completed (not shipped) -> Record Status Pending Shipment
        //   both reviews Accepted + Record Status Pending Review       -> Record Status Pending Scheduling
        // A case already Cancelled or Failed by hand keeps that status.
        function recruitmentAutoRules(x) {
            let bs = x.bs, rs = x.rs;
            const ax = x.ax, why = [];
            if (rs === "Pending Review" && bs === "Pending") { bs = "In-Progress"; why.push("bs"); }
            const closed = rs === "Cancelled" || rs === "Failed";
            if (bs === "Rejected" && ax === "Rejected") {
                if (rs !== "Failed") { rs = "Failed"; why.push("failed"); }
            } else if (bs === "Accepted" && ax === "Accepted" && x.processing && !x.shipment && !closed) {
                if (rs !== "Pending Shipment") { rs = "Pending Shipment"; why.push("shipment"); }
            } else if (bs === "Accepted" && ax === "Accepted" && rs === "Pending Review") {
                rs = "Pending Scheduling"; why.push("scheduling");
            }
            return { bs: bs, rs: rs, why: why };
        }

        const RECRUITMENT_RULE_NOTE = {
            bs: "BioSenses Review set to In-Progress because the Record Status is Pending Review.",
            failed: "Set to Failed because both reviews are Rejected.",
            shipment: "Set to Pending Shipment because both reviews are Accepted and Processing is completed.",
            scheduling: "Set to Pending Scheduling because both reviews are Accepted."
        };

        // Applies the rule to cases saved before it existed (once per session, by a role that can edit).
        function applyRecruitmentAutoStatuses() {
            if (window.__recAutoStatusDone || !canDo("recruitment", "edit") || !hubReady) return;
            window.__recAutoStatusDone = true;
            const counts = { "Pending Scheduling": 0, "Failed": 0, "Pending Shipment": 0, bs: 0 };
            Object.values(appState.recruitment.sheets || {}).forEach(sh => (sh.cases || []).forEach(c => {
                if (!c) return;
                const raw = String(c.recordStatus || "").trim();
                const bs0 = normalizeReviewStatus(c.bsStatus, c.bsAccepted);
                const r = recruitmentAutoRules({ bs: bs0, ax: normalizeReviewStatus(c.axiomStatus, c.axiomAccepted), rs: normalizeRecordStatus(c.recordStatus),
                    processing: !!c.processingDone, shipment: !!c.shipmentDone });
                if (r.bs !== bs0) { c.bsStatus = r.bs; c.bsAccepted = r.bs === "Accepted"; counts.bs++; }
                // Also stores the retired "Accepted" record status under its new name.
                if (r.rs !== raw) {
                    if (counts[r.rs] !== undefined && (raw || r.why.length)) counts[r.rs]++;
                    if (raw || r.why.length) c.recordStatus = r.rs;
                }
            }));
            const parts = [];
            if (counts["Pending Scheduling"]) parts.push(counts["Pending Scheduling"] + " moved to Pending Scheduling");
            if (counts["Pending Shipment"]) parts.push(counts["Pending Shipment"] + " moved to Pending Shipment (both reviews Accepted, processing completed)");
            if (counts["Failed"]) parts.push(counts["Failed"] + " set to Failed (both reviews Rejected)");
            if (counts.bs) parts.push(counts.bs + " with BioSenses Review set to In-Progress (Record Status Pending Review)");
            if (parts.length) {
                saveToLocalStorage();
                const total = counts["Pending Scheduling"] + counts["Pending Shipment"] + counts["Failed"] + counts.bs;
                logAudit("Patient Recruitment", "Update", "Automatic statuses applied to existing cases: " + parts.join("; "), { count: total });
                showToast("Recruitment cases updated automatically: " + parts.join("; ") + ".", "blue");
            }
        }

        function normalizeRecordStatus(raw, fallback) {
            const value = String(raw === null || raw === undefined ? "" : raw).trim();
            if (!value) return fallback || "Pending Review";
            if (RECORD_STATUS_ALIASES[value.toLowerCase()]) return RECORD_STATUS_ALIASES[value.toLowerCase()];
            const match = RECORD_STATUSES.find(s => s.toLowerCase() === value.toLowerCase());
            return match || (fallback || "Pending Review");
        }

        function normalizeReviewStatus(value, legacyBool) {
            const raw = String(value || "").trim();
            const match = REVIEW_STATUSES.find(s => s.toLowerCase() === raw.toLowerCase());
            if (match) return match;
            if (legacyBool === true || legacyBool === "true") return "Accepted";
            return "Pending";
        }

        function diseaseLookupEntry(diseaseName) {
            const list = (appState.lookups && appState.lookups.diseases) || [];
            const wanted = String(diseaseName || "").trim().toLowerCase();
            return list.find(d => String(d.name || "").trim().toLowerCase() === wanted) || null;
        }

        function diseaseAcronym(diseaseName) {
            const entry = diseaseLookupEntry(diseaseName);
            if (entry && String(entry.acronym || "").trim()) return String(entry.acronym).trim().toUpperCase();
            // fall back to initials of the disease name, e.g. "Pompe Disease" -> "PD"
            const words = String(diseaseName || "").replace(/\(.*?\)/g, " ").trim().split(/\s+/).filter(Boolean);
            if (!words.length) return "PAT";
            if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
            return words.map(w => w[0]).join("").slice(0, 4).toUpperCase();
        }

        function padPatientNumber(n) {
            return String(n).padStart(3, "0");
        }

        // Highest existing sequence for this acronym across every recruitment sheet.
        function nextRecruitmentPatientCode(diseaseName, excludeIdx) {
            const acronym = diseaseAcronym(diseaseName);
            const sheets = (appState.recruitment && appState.recruitment.sheets) || {};
            const currentSheetName = appState.recruitmentSheet;
            let max = 0;
            Object.keys(sheets).forEach(sheetName => {
                const cases = (sheets[sheetName] && sheets[sheetName].cases) || [];
                cases.forEach((c, i) => {
                    if (excludeIdx !== null && excludeIdx !== undefined && sheetName === currentSheetName && i === excludeIdx) return;
                    const code = String((c && c.patientCode) || "").trim();
                    const m = code.match(/^([A-Za-z][A-Za-z0-9]*)-(\d+)$/);
                    if (!m) return;
                    if (m[1].toUpperCase() !== acronym) return;
                    const num = parseInt(m[2], 10);
                    if (!isNaN(num) && num > max) max = num;
                });
            });
            return acronym + "-" + padPatientNumber(max + 1);
        }

        function reviewStatusBadge(status) {
            const s = normalizeReviewStatus(status);
            const tone = {
                "Accepted": "bg-emerald-100 text-emerald-800 border-emerald-200",
                "Rejected": "bg-rose-100 text-rose-800 border-rose-200",
                "In-Progress": "bg-blue-100 text-blue-800 border-blue-200",
                "Pending": "bg-slate-100 text-slate-600 border-slate-200"
            }[s] || "bg-slate-100 text-slate-600 border-slate-200";
            return '<span class="inline-block px-2 py-0.5 rounded border text-[11px] font-bold ' + tone + '">' + escapeHtml(s) + "</span>";
        }

        function driveLinkCell(url) {
            const value = String(url || "").trim();
            if (!value) {
                return '<span class="text-[11px] font-semibold text-slate-400">No link</span>';
            }
            return '<a href="' + escapeAttr(value) + '" target="_blank" rel="noopener noreferrer" class="text-emerald-700 underline font-semibold">Open Profile</a>';
        }

        // Bring every sheet onto the canonical header set and migrate legacy fields.
        // Idempotent: safe to call on every render.
        function normalizeRecruitmentSheets() {
            const sheets = (appState.recruitment && appState.recruitment.sheets) || {};
            Object.keys(sheets).forEach(sheetName => {
                const sheet = sheets[sheetName];
                if (!sheet) return;
                sheet.headers = RECRUITMENT_HEADERS.slice();
                if (!Array.isArray(sheet.cases)) sheet.cases = [];

                sheet.cases.forEach(c => {
                    if (!c || typeof c !== "object") return;
                    if (!c.disease) c.disease = resolveDiseaseFromSheetName(sheetName);

                    // Review statuses replace the old Accepted checkboxes
                    c.bsStatus = normalizeReviewStatus(c.bsStatus, c.bsAccepted);
                    c.axiomStatus = normalizeReviewStatus(c.axiomStatus, c.axiomAccepted);
                    c.bsAccepted = c.bsStatus === "Accepted";
                    c.axiomAccepted = c.axiomStatus === "Accepted";
                    if (c.bsNotes === undefined) c.bsNotes = null;
                    if (c.axiomNotes === undefined) c.axiomNotes = null;
                    c.recordStatus = normalizeRecordStatus(c.recordStatus);
                    c.shipmentDone = c.shipmentDone === true;
                    const linkedProfile = c.patientCode ? findPatientProfile(c.patientCode) : null;
                    if (linkedProfile && linkedProfile.url && c.profileUrl !== linkedProfile.url) c.profileUrl = linkedProfile.url;

                    // Patient profile becomes a Drive link
                    if (c.profileUrl === undefined || c.profileUrl === null) {
                        const ref = String(c.profileRef || "").trim();
                        c.profileUrl = /^https?:\/\//i.test(ref) ? ref : null;
                    }
                    delete c.profileRef;

                    // Retired from this module: Case # (Patient Code is the key now),
                    // Mobile Number and National ID (both live in Patient Sourcing).
                    delete c.caseNum;
                    delete c.mobile;
                    delete c.nationalId;

                    // Patient code -> ACRONYM-NNN
                    const acronym = diseaseAcronym(c.disease);
                    const code = String(c.patientCode || "").trim();
                    const m = code.match(/^([A-Za-z][A-Za-z0-9]*)-(\d+)$/);
                    if (m && m[1].toUpperCase() === acronym) {
                        c.patientCode = acronym + "-" + padPatientNumber(parseInt(m[2], 10));
                    } else if (!code) {
                        c.patientCode = null;
                    }
                });
            });
        }

        function getRecruitmentCellValue(c, header, idx) {
            switch (header) {
                case "Patient Code": return c.patientCode ?? "";
                case "Patient Profile (Drive Link)": return driveLinkCell(c.profileUrl);
                case "Gender": return c.gender ?? "";
                case "Age": return c.age ?? "";
                case "Core Tests Results": return renderCoreTestsDisplayTable(getCaseCoreTestRows(c, c.disease || resolveDiseaseFromSheetName(appState.recruitmentSheet), appState.lookups.coreTests));
                case "Sample Type": return c.sampleType ?? "";
                case "Sample Requirements": return c.sampleReq ?? "";
                case "BioSenses Review": return reviewStatusBadge(c.bsStatus);
                case "BioSenses Review Notes": return c.bsNotes ?? "";
                case "AXIOM Review": return reviewStatusBadge(c.axiomStatus);
                case "AXIOM Review Notes": return c.axiomNotes ?? "";
                case "Record Status": return recordStatusBadge(c.recordStatus);
                case "Inclusion Criteria": {
                    const items = getCaseCriteriaList(c, c.disease || resolveDiseaseFromSheetName(appState.recruitmentSheet), appState.lookups.inclusionCriteria, c.selectedInclusions, c.incText);
                    return `${items.filter(x => x.checked).length}/${items.length} Checked`;
                }
                case "Inclusion Criteria Details": {
                    const items = getCaseCriteriaList(c, c.disease || resolveDiseaseFromSheetName(appState.recruitmentSheet), appState.lookups.inclusionCriteria, c.selectedInclusions, c.incText);
                    return renderCriteriaSubTable(idx, "inclusion", items, "accent-indigo-600");
                }
                case "Exclusion Criteria": {
                    const items = getCaseCriteriaList(c, c.disease || resolveDiseaseFromSheetName(appState.recruitmentSheet), appState.lookups.exclusionCriteria, c.selectedExclusions, c.excText);
                    return `${items.filter(x => x.checked).length}/${items.length} Flagged`;
                }
                case "Exclusion Criteria Details": {
                    const items = getCaseCriteriaList(c, c.disease || resolveDiseaseFromSheetName(appState.recruitmentSheet), appState.lookups.exclusionCriteria, c.selectedExclusions, c.excText);
                    return renderCriteriaSubTable(idx, "exclusion", items, "accent-rose-600");
                }
                case "Appointment": return c.appointment ?? "";
                case "Survey Completed": return c.surveyDone ? "True" : "False";
                case "ICF Completed": return c.icfDone ? "True" : "False";
                case "Sample Collected": return c.sampleCollected ? "True" : "False";
                case "Processing Completed": return c.processingDone ? "True" : "False";
                case "Shipment Completed": return c.shipmentDone ? "True" : "False";
                case "Notes": return c.notes ?? "";
                default: return "";
            }
        }

        function recordStatusBadge(status) {
            const value = normalizeRecordStatus(status);
            const tone = {
                "Pending Review": "bg-slate-100 text-slate-700 border-slate-200",
                "In-Progress": "bg-blue-100 text-blue-800 border-blue-200",
                "Pending Scheduling": "bg-cyan-100 text-cyan-800 border-cyan-200",
                "Scheduled": "bg-indigo-100 text-indigo-800 border-indigo-200",
                "Pending Sample Collection": "bg-orange-100 text-orange-800 border-orange-200",
                "Pending Shipment": "bg-violet-100 text-violet-800 border-violet-200",
                "Completed": "bg-teal-100 text-teal-800 border-teal-200",
                "Cancelled": "bg-amber-100 text-amber-800 border-amber-200",
                "Failed": "bg-rose-100 text-rose-800 border-rose-200"
            };
            return `<span class="inline-block px-2 py-0.5 rounded-full border text-[11px] font-bold whitespace-nowrap ${tone[value] || tone["Pending Review"]}">${escapeHtml(value)}</span>`;
        }

        function renderRecruitmentTable() {
            normalizeRecruitmentSheets();
            const showAll = !!appState.recruitmentShowAll;
            const sheet = appState.recruitment.sheets[appState.recruitmentSheet] || { headers: RECRUITMENT_HEADERS.slice(), cases: [] };
            const search = (document.getElementById("recruitment-search").value || "").toLowerCase().trim();
            ensureRecordStatusFilter();

            document.getElementById("recruitment-thead").innerHTML = `<tr>${showAll ? `<th class="px-4 py-3 text-left whitespace-nowrap">Disease</th>` : ""}${sheet.headers.map(h => `<th style="${getDynamicHeaderStyle(h)}" class="px-4 py-3 text-left">${escapeHtml(h)}</th>`).join("")}<th class="px-4 py-3 text-right whitespace-nowrap">Actions</th></tr>`;

            const rowSource = [];
            (showAll ? recruitmentVisibleSheets() : (tabVisible("recruitment", appState.recruitmentSheet) ? [appState.recruitmentSheet] : [])).forEach(sh => {
                ((appState.recruitment.sheets[sh] || {}).cases || []).forEach((c, idx) => rowSource.push({ c, idx, sh }));
            });
            ensureRecruitmentFilterOptions(rowSource);
            renderRecruitmentQuickCards(rowSource);
            highlightRecordStatusCards();
            const f = recruitmentFilterValues();
            const filtered = rowSource
                .filter(({ c }) => {
                    if (!recruitmentCaseMatches(c, f)) return false;
                    if (!search) return true;
                    return [c.patientCode, c.mobile, c.nationalId, c.coreTests, c.sampleType, c.sampleReq,
                            c.bsNotes, c.axiomNotes, c.bsStatus, c.axiomStatus, c.recordStatus, c.incText, c.excText, c.notes]
                        .some(v => v !== null && v !== undefined && String(v).toLowerCase().includes(search));
                });

            recruitmentLastFiltered = filtered;
            const active = Object.values(f).filter(Boolean).length + (search ? 1 : 0);
            const badge = document.getElementById("recruitment-filter-active");
            if (badge) { badge.classList.toggle("hidden", !active); badge.innerText = active + " active"; }
            const countEl = document.getElementById("recruitment-filter-count");
            if (countEl) countEl.innerHTML = `Showing <strong>${filtered.length}</strong> of ${rowSource.length} case${rowSource.length === 1 ? "" : "s"}`;
            document.querySelectorAll("#recruitment-filter-bar .rec-filter").forEach(el => {
                el.classList.toggle("border-indigo-500", !!el.value);
                el.classList.toggle("bg-indigo-50", !!el.value);
            });

            const tbody = document.getElementById("recruitment-tbody");
            if (!filtered.length) {
                tbody.innerHTML = `<tr><td colspan="${sheet.headers.length + 1 + (showAll ? 1 : 0)}" class="px-4 py-8 text-center text-slate-400">${rowSource.length ? "No cases match the current filters. <button onclick=\"clearRecruitmentFilters()\" class=\"text-indigo-700 font-bold hover:underline\">Clear filters</button>" : "No recruitment cases found."}</td></tr>`;
                return;
            }

            // Cells rendered by our own escaping helpers / sub-tables must not be escaped again.
            const wideColumns = new Set(["Core Tests Results", "Inclusion Criteria Details", "Exclusion Criteria Details"]);
            const htmlColumns = new Set(["Patient Profile (Drive Link)", "BioSenses Review", "AXIOM Review", "Record Status",
                                         "Core Tests Results", "Inclusion Criteria Details", "Exclusion Criteria Details"]);

            bindRecruitmentRowSheetContext(tbody);
            setTimeout(freezeRecruitmentCodeColumn, 0);
            setTimeout(markRecruitmentRowOverflow, 0);
            tbody.innerHTML = filtered.map(({ c, idx, sh }) => {
                const diseaseTd = showAll ? `<td class="px-4 py-3 whitespace-nowrap align-top"><span class="inline-block px-2 py-0.5 rounded-full border text-[11px] font-bold bg-indigo-50 text-indigo-800 border-indigo-200">${escapeHtml(c.disease || sh)}</span></td>` : "";
                const tds = diseaseTd + sheet.headers.map(h => {
                    const cellContent = getRecruitmentCellValue(c, h, idx);
                    if (wideColumns.has(h)) {
                        return `<td style="min-width: 280px; max-width: 420px;" class="px-4 py-3 align-top"><div class="rec-clip">${cellContent}</div></td>`;
                    }
                    if (htmlColumns.has(h)) {
                        return `<td style="${getDynamicCellStyle(h, "")}" class="px-4 py-3 whitespace-nowrap align-top"><div class="rec-clip">${cellContent}</div></td>`;
                    }
                    if (h === "Patient Code") {
                        return `<td style="${getDynamicCellStyle(h, String(cellContent))}" class="px-4 py-3 whitespace-pre-line break-words align-top"><div class="flex items-start gap-1.5"><button type="button" onclick="toggleRecruitmentRow(this)" class="rec-row-toggle shrink-0 w-5 h-5 rounded bg-slate-100 hover:bg-indigo-100 text-slate-600 hover:text-indigo-700" title="Show the full row"><i class="fa-solid fa-chevron-down text-[9px]"></i></button><div class="rec-clip">${escapeHtml(cellContent)}</div></div></td>`;
                    }
                    return `<td style="${getDynamicCellStyle(h, String(cellContent))}" class="px-4 py-3 whitespace-pre-line break-words align-top"><div class="rec-clip">${escapeHtml(cellContent)}</div></td>`;
                }).join("");
                const rowKey = sh + "|" + (c.patientCode || idx);
                return `<tr data-rec-sheet="${escapeAttr(sh)}" data-rec-key="${escapeAttr(rowKey)}" ondblclick="handleRowDoubleClick(event, () => openRecruitmentModal(${idx}))" class="hover:bg-slate-50/90 transition-colors cursor-pointer" title="Double-click to edit">${tds}<td class="px-4 py-3 text-right whitespace-nowrap space-x-1.5 align-top">
                    <button onclick="openRecruitmentModal(${idx})" class="btn-write${pv("recruitment", "edit")} px-2.5 py-1.5 rounded-lg bg-amber-100 text-amber-800 hover:bg-amber-200 font-bold" title="Edit"><i class="fa-solid fa-pen"></i></button>
                    <button onclick="deleteRecruitmentCase(${idx})" class="btn-write${pv("recruitment", "delete")} px-2.5 py-1.5 rounded-lg bg-rose-100 text-rose-800 hover:bg-rose-200 font-bold" title="Delete"><i class="fa-solid fa-trash"></i></button>
                </td></tr>`;
            }).join("");
            applyRolePermissions();
        }

        // ---------- Compact rows ----------
        // Long cells (core tests, inclusion / exclusion criteria, notes) are folded to a few lines.
        // The chevron next to the Patient Code opens one row in full; "Expand all rows" opens every row.
        const recExpandedRows = new Set();
        let recAllRowsExpanded = false;
        function markRecruitmentRowOverflow() {
            const tbody = document.getElementById("recruitment-tbody");
            if (!tbody) return;
            Array.from(tbody.rows).forEach(tr => {
                const key = tr.getAttribute("data-rec-key");
                if (!key) return;
                const open = recAllRowsExpanded || recExpandedRows.has(key);
                tr.classList.toggle("rec-open", open);
                let more = false;
                tr.querySelectorAll(".rec-clip").forEach(el => {
                    el.classList.remove("rec-clipped");
                    if (!open && el.scrollHeight > el.clientHeight + 2) { el.classList.add("rec-clipped"); more = true; }
                });
                tr.classList.toggle("rec-has-more", more || (open && !recAllRowsExpanded && recExpandedRows.has(key)));
                const btn = tr.querySelector(".rec-row-toggle");
                if (btn) {
                    btn.title = open ? "Fold this row" : "Show the full row";
                    btn.innerHTML = `<i class="fa-solid ${open ? "fa-chevron-up" : "fa-chevron-down"} text-[9px]"></i>`;
                }
            });
            const g = document.getElementById("rec-rows-toggle");
            if (g) g.innerHTML = recAllRowsExpanded ? '<i class="fa-solid fa-angles-up mr-1"></i>Collapse all rows' : '<i class="fa-solid fa-angles-down mr-1"></i>Expand all rows';
            freezeRecruitmentCodeColumn();
        }
        function toggleRecruitmentRow(btn) {
            const tr = btn && btn.closest ? btn.closest("tr[data-rec-key]") : null;
            if (!tr) return;
            const key = tr.getAttribute("data-rec-key");
            if (recAllRowsExpanded) {
                // Everything was open: fold just this row and keep the others open.
                recAllRowsExpanded = false;
                recExpandedRows.clear();
                Array.from(document.querySelectorAll("#recruitment-tbody tr[data-rec-key]")).forEach(r => { if (r !== tr) recExpandedRows.add(r.getAttribute("data-rec-key")); });
            } else if (recExpandedRows.has(key)) recExpandedRows.delete(key);
            else recExpandedRows.add(key);
            markRecruitmentRowOverflow();
        }
        function toggleAllRecruitmentRows() {
            recAllRowsExpanded = !recAllRowsExpanded;
            recExpandedRows.clear();
            markRecruitmentRowOverflow();
        }

        // Keeps Patient Code (and the Disease column on the All tab) in view while scrolling sideways.
        function freezeRecruitmentCodeColumn() {
            const thead = document.getElementById("recruitment-thead");
            const tbody = document.getElementById("recruitment-tbody");
            if (!thead || !tbody || !thead.rows[0]) return;
            const ths = Array.from(thead.rows[0].cells);
            const codeIdx = ths.findIndex(th => th.textContent.trim() === "Patient Code");
            const clear = el => { el.classList.remove("rec-frozen", "rec-frozen-last"); el.style.left = ""; };
            thead.querySelectorAll(".rec-frozen").forEach(clear);
            tbody.querySelectorAll(".rec-frozen").forEach(clear);
            if (codeIdx < 0 || !ths[codeIdx].offsetWidth) return;
            let left = 0;
            for (let i = 0; i <= codeIdx; i++) {
                const cls = i === codeIdx ? ["rec-frozen", "rec-frozen-last"] : ["rec-frozen"];
                const cells = [ths[i]].concat(Array.from(tbody.rows).filter(r => r.cells.length === ths.length).map(r => r.cells[i]));
                cells.forEach(cell => { if (cell) { cell.classList.add(...cls); cell.style.left = left + "px"; } });
                left += ths[i].getBoundingClientRect().width;
            }
        }
        window.addEventListener("resize", () => {
            clearTimeout(window.__recFreezeTimer);
            window.__recFreezeTimer = setTimeout(() => { if (appState.activeModule === "recruitment") freezeRecruitmentCodeColumn(); }, 150);
        });

        // Row actions (edit, delete, criteria ticks) address a case by sheet + index.
        // On the All tab each row carries its own sheet; this capture-phase listener
        // points the working sheet at it before the row's own handler runs.
        function bindRecruitmentRowSheetContext(tbody) {
            if (!tbody || tbody.__sheetCtxBound) return;
            tbody.__sheetCtxBound = true;
            ["click", "change", "dblclick", "input"].forEach(evt => tbody.addEventListener(evt, function (e) {
                const tr = e.target && e.target.closest ? e.target.closest("tr[data-rec-sheet]") : null;
                if (tr && appState.recruitment.sheets[tr.getAttribute("data-rec-sheet")]) {
                    appState.recruitmentSheet = tr.getAttribute("data-rec-sheet");
                }
            }, true));
        }

        function resolveDiseaseFromSheetName(sheetName) {
            const lower = String(sheetName || "").toLowerCase();
            const match = (appState.lookups.diseases || []).find(d => {
                const dName = String(d.name || "").toLowerCase();
                const dAcr = String(d.acronym || "").toLowerCase();
                return lower.includes(dName) || (dAcr && lower.startsWith(dAcr.toLowerCase()));
            });
            if (match) return match.name;
            if (lower.includes("aps")) return "Antiphospholipid Syndrome (APS)";
            if (lower.includes("rheumatoid") || lower.includes("ra")) return "Rheumatoid Arthritis";
            if (lower.includes("fsgs") || lower.includes("glomerulosclero")) return "Focal Segmental Glomerulosclerosis (FSGS)";
            if (lower.includes("membranous") || lower.includes("mn")) return "Membranous Nephropathy";
            if (lower.includes("alport")) return "Alport Syndrome / Disease";
            if (lower.includes("crohn")) return "Crohn’s Disease";
            if (lower.includes("celiac")) return "Celiac Disease";
            if (lower.includes("diabetes") || lower.includes("t1d")) return "Type I Diabetes";
            if (lower.includes("pompe")) return "Pompe Disease";
            return appState.lookups.diseases[0] ? appState.lookups.diseases[0].name : "";
        }

        // Lookup-driven auto-fill, used when the disease changes inside the modal.
        function sampleRequirementForDisease(diseaseName) {
            const wanted = String(diseaseName || "").trim().toLowerCase();
            const rows = (appState.lookups && appState.lookups.sampleRequirements) || [];
            const match = rows.find(r => String(r.disease || "").trim().toLowerCase() === wanted);
            return match ? String(match.value || "") : "";
        }

        // Rows for the core-tests editor. Passing the current rows keeps any results
        // already typed when the disease is switched mid-edit.
        function recruitmentCoreTestRowsHtml(disease, rows) {
            const list = (rows && rows.length) ? rows : getCaseCoreTestRows({}, disease, appState.lookups.coreTests);
            if (!list.length) {
                return `<tr><td colspan="3" class="px-3 py-2 text-xs text-slate-400">No core tests configured for this disease.</td></tr>`;
            }
            return list.map((row, i) => `
                <tr class="border-b border-slate-100 last:border-b-0">
                    <td class="px-2.5 py-1.5 font-mono text-[11px] text-slate-400 w-8 align-middle">${i + 1}</td>
                    <td class="px-2.5 py-1.5 text-xs font-semibold text-slate-800 w-1/2 align-middle">
                        <input type="hidden" name="coreTestName" value="${escapeAttr(row.test)}">
                        <span>${escapeHtml(row.test)}</span>
                    </td>
                    <td class="px-2.5 py-1.5 w-1/2 align-middle">
                        <input type="text" name="coreTestResult" value="${escapeAttr(row.result || "")}" class="table-input" placeholder="Enter result for ${escapeAttr(row.test)}">
                    </td>
                </tr>
            `).join("");
        }

        // Checkbox rows for the inclusion / exclusion checklists of one disease.
        function recruitmentCriteriaRowsHtml(disease, category, inputName, accent, selectedArr) {
            const isInc = category === "inclusionCriteria";
            const list = getCaseCriteriaList({}, disease, appState.lookups[category], selectedArr, "");
            if (!list.length) {
                return `<tr><td class="px-3 py-2 text-xs text-slate-400">No ${isInc ? "inclusion" : "exclusion"} criteria configured for this disease.</td></tr>`;
            }
            return list.map((item, i) => `
                <tr class="border-b border-slate-100 last:border-b-0">
                    <td class="px-2 py-1.5 w-8 text-center">
                        <input type="checkbox" name="${inputName}" value="${escapeAttr(item.text)}" ${item.checked ? "checked" : ""} class="w-4 h-4 ${accent} cursor-pointer">
                    </td>
                    <td class="px-2 py-1.5 font-mono text-[11px] text-slate-400 w-7">${i + 1}</td>
                    <td class="px-2 py-1.5 text-xs text-slate-800">${escapeHtml(item.text)}</td>
                </tr>
            `).join("");
        }

        function recruitmentSampleTypeOptions(disease) {
            const list = (appState.lookups.sampleTypes || [])
                .filter(s => !disease || s.disease === disease)
                .map(s => s.value)
                .filter(Boolean);
            return list.length ? list : ["Blood", "Blood & Urine", "Urine", "Serum"];
        }

        // Switching the disease in the Add/Edit Case form re-reads every lookup-backed
        // field for that disease: core tests, sample requirements, the inclusion and
        // exclusion checklists, and the sample-type choices. Anything already typed or
        // ticked for a test/criterion that still exists is carried over.
        function onRecruitmentDiseaseChange() {
            const form = document.getElementById("record-modal-form");
            if (!form) return;
            const diseaseSel = form.querySelector('[name="disease"]');
            if (!diseaseSel) return;
            const disease = diseaseSel.value || "";

            // ---- carry over current input ----
            const testNames = Array.from(form.querySelectorAll('input[name="coreTestName"]'));
            const testResults = Array.from(form.querySelectorAll('input[name="coreTestResult"]'));
            testNames.forEach((el, i) => {
                if (testResults[i] && String(testResults[i].value).trim() !== "") {
                    recruitmentResultCache.set(normText(el.value), testResults[i].value);
                }
            });
            const keptResults = recruitmentResultCache;
            const keptInc = Array.from(form.querySelectorAll('input[name="modalIncItem"]:checked')).map(el => el.value);
            const keptExc = Array.from(form.querySelectorAll('input[name="modalExcItem"]:checked')).map(el => el.value);
            const keptIncNote = (form.querySelector('[name="incText"]') || {}).value || "";
            const keptExcNote = (form.querySelector('[name="excText"]') || {}).value || "";

            // ---- core tests ----
            const coreRows = (appState.lookups.coreTests || [])
                .filter(t => t && t.disease === disease)
                .map(t => ({ test: String(t.value || "").trim(), result: keptResults.get(normText(t.value)) || "" }))
                .filter(r => r.test);
            const coreBody = document.getElementById("rec-core-tests-tbody");
            if (coreBody) coreBody.innerHTML = recruitmentCoreTestRowsHtml(disease, coreRows);
            const coreLabel = document.getElementById("rec-core-tests-disease");
            if (coreLabel) coreLabel.textContent = disease;

            // ---- inclusion / exclusion criteria ----
            const incBody = document.getElementById("rec-inc-tbody");
            if (incBody) incBody.innerHTML = recruitmentCriteriaRowsHtml(disease, "inclusionCriteria", "modalIncItem", "accent-indigo-600", keptInc);
            const excBody = document.getElementById("rec-exc-tbody");
            if (excBody) excBody.innerHTML = recruitmentCriteriaRowsHtml(disease, "exclusionCriteria", "modalExcItem", "accent-rose-600", keptExc);
            const incLabel = document.getElementById("rec-inc-disease");
            if (incLabel) incLabel.textContent = disease;
            const excLabel = document.getElementById("rec-exc-disease");
            if (excLabel) excLabel.textContent = disease;
            const incNoteField = form.querySelector('[name="incText"]');
            if (incNoteField) incNoteField.value = keptIncNote;
            const excNoteField = form.querySelector('[name="excText"]');
            if (excNoteField) excNoteField.value = keptExcNote;

            // ---- sample requirements ----
            const reqField = form.querySelector('[name="sampleReq"]');
            if (reqField) {
                const fromLookup = sampleRequirementForDisease(disease);
                reqField.value = fromLookup;
                const hint = document.getElementById("sample-req-hint");
                if (hint) {
                    hint.innerText = fromLookup
                        ? "Auto-filled from the Sample Requirements lookup for this disease."
                        : "No Sample Requirements lookup entry for this disease \u2014 enter manually.";
                }
            }

            // ---- sample type choices ----
            const typeSel = form.querySelector('[name="sampleType"]');
            if (typeSel) {
                const options = recruitmentSampleTypeOptions(disease);
                const current = typeSel.value;
                typeSel.innerHTML = buildSelectOptions(options, options.includes(current) ? current : "", "-- Select Sample Type --");
            }

            // ---- patient codes for this disease ----
            const codeSel = form.querySelector('select[name="patientCode"]');
            if (codeSel) {
                const ctx = modalContext || {};
                const before = codeSel.value;
                codeSel.innerHTML = recruitmentPatientOptionsHtml(disease, "", ctx.sheetName, ctx.idx);
                const stillListed = Array.from(codeSel.options).some(o => o.value && o.value === before && !o.disabled);
                codeSel.value = stillListed ? before : "";
                if (!stillListed && before) {
                    // The previous patient is not tagged with this disease: clear what it filled in.
                    const g = document.getElementById("rec-gender");
                    const a = document.getElementById("rec-age");
                    if (g) g.value = "";
                    if (a) a.value = "";
                    codeSel.__syncedCode = "";
                }
                onRecruitmentPatientCodeChange();
                if (typeof syncRecruitmentProfileLink === "function") syncRecruitmentProfileLink();
            }
        }

        // Where a patient's demographics can legitimately come from, best first.
        // The pipeline is the source of truth; the case and sourcing record only
        // fill gaps left by older pipeline rows that were seeded without them.
        function patientDemographics(code) {
            const wanted = String(code || "").trim().toUpperCase();
            if (!wanted) return null;
            const usable = v => v !== null && v !== undefined && String(v).trim() !== "";
            const sources = [];

            const patient = findPatient(wanted);
            if (patient) sources.push({ gender: patient.gender, age: patient.age, from: "Patients Pipeline" });

            normalizeRecruitmentSheets();
            const sheets = (appState.recruitment && appState.recruitment.sheets) || {};
            Object.keys(sheets).forEach(name => {
                ((sheets[name] || {}).cases || []).forEach(c => {
                    if (c && String(c.patientCode || "").trim().toUpperCase() === wanted) {
                        sources.push({ gender: c.gender, age: c.age, from: "recruitment case" });
                    }
                });
            });

            ["Doctors", "Medical Centers", "Groups & Communities", "Group / Community", "Social Media", "Others"].forEach(sheetName => {
                const sheet = (appState.sourcing || {})[sheetName];
                if (!sheet || !Array.isArray(sheet.rows)) return;
                sheet.rows.forEach(r => {
                    if (!r) return;
                    const code = String(r.patientCode || r["Patient Code"] || "").trim().toUpperCase();
                    if (code === wanted) {
                        sources.push({ gender: r.gender || r.Gender, age: r.age || r.Age, from: "sourcing record" });
                    }
                });
            });

            const gender = sources.map(s => s.gender).find(usable);
            const age = sources.map(s => s.age).find(usable);
            if (!usable(gender) && !usable(age)) return patient ? { gender: null, age: null, from: "Patients Pipeline" } : null;
            const from = (sources.find(s => usable(s.gender) || usable(s.age) || false) || {}).from || "Patients Pipeline";
            return { gender: usable(gender) ? gender : null, age: usable(age) ? age : null, from: from };
        }

        // Fill the read-only demographics from the picked patient code.
        function onRecruitmentPatientCodeChange() {
            const form = document.getElementById("record-modal-form");
            if (!form) return;
            const codeEl = form.querySelector('[name="patientCode"]');
            if (!codeEl) return;
            const typed = String(codeEl.value || "").trim();
            const patient = findPatient(typed);
            const demo = patientDemographics(typed);
            const g = document.getElementById("rec-gender");
            const a = document.getElementById("rec-age");
            const link = document.getElementById("rec-show-patient-link");
            const note = document.getElementById("rec-patient-note");

            // A *different* patient code always re-syncs the pair, clearing anything the
            // previous code contributed. Re-reading the same code only fills blanks, so an
            // empty pipeline field never erases what the case already holds.
            const previousCode = codeEl.__syncedCode || "";
            const codeChanged = String(previousCode).toUpperCase() !== typed.toUpperCase();
            // An unresolved code is almost certainly mid-typing — leave the fields alone.
            if (g) {
                if (demo && demo.gender !== null) g.value = demo.gender;
                else if (codeChanged && demo) g.value = "";
            }
            if (a) {
                if (demo && demo.age !== null) a.value = String(demo.age);
                else if (codeChanged && demo) a.value = "";
            }
            if (demo) codeEl.__syncedCode = typed;

            if (patient || demo) {
                if (link) {
                    if ((canDo("patientDashboard", "view")) && typed) link.classList.remove("hidden");
                    else link.classList.add("hidden");
                }
                if (note) {
                    const gotGender = g && String(g.value).trim();
                    const gotAge = a && String(a.value).trim();
                    const missing = [];
                    if (!gotGender) missing.push("gender");
                    if (!gotAge) missing.push("age");
                    note.className = "text-[11px] font-semibold mt-1 " + (missing.length ? "text-amber-700" : "text-emerald-700");
                    let text = "Linked to " + (patient ? patient.patientCode : typed);
                    if (patient && patient.patientName) text += " — " + patient.patientName;
                    text += ".";
                    text += missing.length
                        ? " No " + missing.join(" or ") + " on record in the " + (demo ? demo.from : "Patients Pipeline") + " — please complete it in Patients Pipeline."
                        : " Gender and Age filled from the " + (demo ? demo.from : "Patients Pipeline") + ".";
                    note.innerText = text;
                }
                // A patient's own disease list is authoritative when the case has none.
                const diseaseSel = form.querySelector('[name="disease"]');
                if (diseaseSel && !diseaseSel.value && patient && patientDiseases(patient).length) {
                    const match = diseaseOptionsForPatient(patient);
                    if (match) {
                        diseaseSel.value = match;
                        diseaseSel.dispatchEvent(new Event("change", { bubbles: true }));
                    }
                }
            } else {
                if (link) link.classList.add("hidden");
                if (note) {
                    note.className = "text-[11px] font-semibold mt-1 " + (typed ? "text-rose-600" : "text-slate-500");
                    note.innerText = typed
                        ? "No patient with this code is in the Patients Pipeline."
                        : "";
                }
            }
        }

        // Wire the extra events a datalist pick does not always fire on every browser.
        function bindRecruitmentPatientCodeWatch() {
            const form = document.getElementById("record-modal-form");
            if (!form) return;
            const codeEl = form.querySelector('[name="patientCode"]');
            if (!codeEl || codeEl.__demoBound) return;
            codeEl.__demoBound = true;
            ["input", "change", "blur"].forEach(evt => {
                codeEl.addEventListener(evt, function () { onRecruitmentPatientCodeChange(); });
            });
        }

        // Only a disease the dropdown actually offers can be auto-selected.
        function diseaseOptionsForPatient(patient) {
            const offered = (appState.lookups.diseases || []).map(d => d.name);
            return patientDiseases(patient).find(d => offered.includes(d)) || null;
        }

        // BioSenses Accepted -> AXIOM moves to In-Progress automatically.
        function onRecruitmentBsStatusChange() {
            const form = document.getElementById("record-modal-form");
            if (!form) return;
            const bsSel = form.querySelector('[name="bsStatus"]');
            const axSel = form.querySelector('[name="axiomStatus"]');
            if (!bsSel || !axSel) return;
            const note = document.getElementById("axiom-cascade-note");
            if (bsSel.value === "Accepted") {
                axSel.value = "In-Progress";
                if (note) note.classList.remove("hidden");
            } else if (note) {
                note.classList.add("hidden");
            }
            onRecruitmentReviewChange();
        }

        // Runs the automatic rules on the open form whenever a review, the record status or a progress box changes.
        function onRecruitmentReviewChange() {
            const form = document.getElementById("record-modal-form");
            if (!form) return;
            const bs = form.querySelector('[name="bsStatus"]'), ax = form.querySelector('[name="axiomStatus"]'), rs = form.querySelector('[name="recordStatus"]');
            const pr = form.querySelector('[name="processingDone"]'), sh = form.querySelector('[name="shipmentDone"]');
            if (!bs || !ax || !rs) return;
            const r = recruitmentAutoRules({ bs: bs.value, ax: ax.value, rs: rs.value, processing: !!(pr && pr.checked), shipment: !!(sh && sh.checked) });
            const bsNote = document.getElementById("rec-bs-auto-note");
            if (r.bs !== bs.value) {
                bs.value = r.bs;
                if (bsNote) { bsNote.innerText = RECRUITMENT_RULE_NOTE.bs; bsNote.classList.remove("hidden"); }
            }
            const note = document.getElementById("rec-status-auto-note");
            const rsWhy = r.why.filter(w => w !== "bs")[0];
            if (r.rs !== rs.value) {
                rs.value = r.rs;
                if (note && rsWhy) {
                    note.innerText = RECRUITMENT_RULE_NOTE[rsWhy];
                    note.className = "text-[11px] font-semibold mt-1 " + (rsWhy === "failed" ? "text-rose-700" : rsWhy === "shipment" ? "text-violet-700" : "text-cyan-700");
                }
            }
            updateRecruitmentAppointmentRequirement();
        }

        // A record status picked by hand: hide the old auto note, then let the rules check the new combination.
        function onRecruitmentRecordStatusChange() {
            const note = document.getElementById("rec-status-auto-note");
            if (note) note.classList.add("hidden");
            onRecruitmentReviewChange();
            const form = document.getElementById("record-modal-form");
            const rs = form && form.querySelector('[name="recordStatus"]');
            const appt = form && form.querySelector('[name="appointment"]');
            if (rs && rs.value === "Scheduled" && appt && !appt.value.trim()) appt.focus();
        }

        // Scheduled needs an appointment.
        function updateRecruitmentAppointmentRequirement() {
            const form = document.getElementById("record-modal-form");
            if (!form) return;
            const rs = form.querySelector('[name="recordStatus"]');
            const req = document.getElementById("rec-appointment-req");
            if (req) req.classList.toggle("hidden", !(rs && rs.value === "Scheduled"));
        }

        function openRecruitmentModal(idx = null) {
            if (!(canDo("recruitment", idx === null || idx === undefined ? "add" : "edit"))) return;
            normalizeRecruitmentSheets();
            const sheet = appState.recruitment.sheets[appState.recruitmentSheet];
            const isNew = idx === null;
            const existing = isNew ? {
                patientCode: "",
                profileUrl: "",
                gender: "",
                age: "",
                coreTests: "",
                sampleType: "Blood",
                sampleReq: "",
                bsNotes: "",
                bsStatus: "Pending",
                axiomNotes: "",
                axiomStatus: "Pending",
                incChecked: false,
                incText: "",
                selectedInclusions: [],
                excChecked: false,
                excText: "",
                selectedExclusions: [],
                appointment: "",
                surveyDone: false,
                icfDone: false,
                sampleCollected: false,
                processingDone: false,
                shipmentDone: false,
                recordStatus: "In-Progress",
                notes: ""
            } : sheet.cases[idx];

            modalContext = { type: "recruitment", idx, sheetName: appState.recruitmentSheet };
            const addingFromAll = isNew && appState.recruitmentShowAll;
            document.getElementById("record-modal-title").innerText = (isNew ? "Add Case" : "Edit Case") + (addingFromAll ? "" : " — " + appState.recruitmentSheet);
            recruitmentResultCache = new Map();

            const diseaseOptions = (appState.lookups.diseases || []).map(d => d.name);
            // From the All tab the disease is picked first, so start blank.
            const selectedDisease = existing.disease || (addingFromAll ? "" : resolveDiseaseFromSheetName(appState.recruitmentSheet));

            const sampleTypeOptions = recruitmentSampleTypeOptions(selectedDisease);

            const incLookup = (appState.lookups.inclusionCriteria || [])
                .filter(c => c.disease === selectedDisease)
                .map(c => c.value);
            const excLookup = (appState.lookups.exclusionCriteria || [])
                .filter(c => c.disease === selectedDisease)
                .map(c => c.value);

            const currentIncList = getCaseCriteriaList(existing, selectedDisease, appState.lookups.inclusionCriteria, existing.selectedInclusions, existing.incText);
            const currentExcList = getCaseCriteriaList(existing, selectedDisease, appState.lookups.exclusionCriteria, existing.selectedExclusions, existing.excText);
            const coreTestRows = getCaseCoreTestRows(existing, selectedDisease, appState.lookups.coreTests);
            // Seed the cross-switch cache with whatever this case already has saved.
            coreTestRows.forEach(r => { if (r.result) recruitmentResultCache.set(normText(r.test), r.result); });

            const coreTestsTableRows = recruitmentCoreTestRowsHtml(selectedDisease, coreTestRows);
            const incTableRows = recruitmentCriteriaRowsHtml(selectedDisease, "inclusionCriteria", "modalIncItem", "accent-indigo-600", existing.selectedInclusions);
            const excTableRows = recruitmentCriteriaRowsHtml(selectedDisease, "exclusionCriteria", "modalExcItem", "accent-rose-600", existing.selectedExclusions);

            const reqFromLookup = sampleRequirementForDisease(selectedDisease);
            const reqValue = isNew ? (reqFromLookup || "") : (existing.sampleReq ?? "");
            const bsStatus = normalizeReviewStatus(existing.bsStatus, existing.bsAccepted);
            const axiomStatus = normalizeReviewStatus(existing.axiomStatus, existing.axiomAccepted);
            const statusOptions = (selected) => REVIEW_STATUSES.map(s => `<option value="${s}" ${s === selected ? "selected" : ""}>${s}</option>`).join("");

            document.getElementById("record-modal-fields").innerHTML = `
                <div class="sm:col-span-2"><label class="block font-bold text-slate-700 mb-1">Disease <span class="text-[10px] font-semibold text-slate-500">choose first — the patient list and form follow it</span></label><select name="disease" id="rec-disease" onchange="onRecruitmentDiseaseChange()" class="table-input" required>${buildSelectOptions(diseaseOptions, selectedDisease, "-- Select Disease --")}</select></div>
                <div class="sm:col-span-2">
                    <label class="block font-bold text-slate-700 mb-1">Patient Code <span class="text-[10px] font-semibold text-emerald-700">patients in the Pipeline with this disease</span></label>
                    <select name="patientCode" id="rec-patient-code" class="table-input font-mono" required>${recruitmentPatientOptionsHtml(selectedDisease, existing.patientCode || "", appState.recruitmentSheet, idx)}</select>
                    <div class="flex flex-wrap items-center justify-between gap-2 mt-1">
                        <p class="text-[11px] text-slate-500">Only patients tagged with the selected disease are listed.</p>
                        <button type="button" id="rec-show-patient-link" onclick="showPatientData(document.getElementById('rec-patient-code').value)" class="${(canDo("patientDashboard", "view")) && existing.patientCode ? "" : "hidden"} inline-flex items-center gap-1.5 text-[11px] font-bold text-fuchsia-700 underline hover:text-fuchsia-900">
                            <i class="fa-solid fa-arrow-up-right-from-square"></i><span>Show Patient Data</span>
                        </button>
                    </div>
                    <p id="rec-patient-note" class="text-[11px] font-semibold text-slate-500 mt-1"></p>
                </div>
                <div>
                    <label class="block font-bold text-slate-700 mb-1">Record Status <span class="text-[10px] font-semibold text-slate-400">overall</span></label>
                    <select name="recordStatus" onchange="onRecruitmentRecordStatusChange()" class="table-input">${RECORD_STATUSES.map(s => `<option value="${s}" ${s === normalizeRecordStatus(existing.recordStatus) ? "selected" : ""}>${s}</option>`).join("")}</select>
                
                    <p id="rec-status-auto-note" class="hidden text-[11px] font-semibold text-cyan-700 mt-1"></p>
                </div>
                <div><label class="block font-bold text-slate-700 mb-1">Gender <span class="text-[10px] font-semibold text-slate-400">read-only</span></label><input type="text" name="gender" id="rec-gender" value="${escapeAttr(existing.gender ?? "")}" class="table-input bg-slate-100 text-slate-600" readonly></div>
                <div><label class="block font-bold text-slate-700 mb-1">Age <span class="text-[10px] font-semibold text-slate-400">read-only</span></label><input type="text" name="age" id="rec-age" value="${escapeAttr(existing.age ?? "")}" class="table-input bg-slate-100 text-slate-600" readonly></div>
                <div><label class="block font-bold text-slate-700 mb-1">Sample Type</label><select name="sampleType" class="table-input">${buildSelectOptions(sampleTypeOptions, existing.sampleType ?? "", "-- Select Sample Type --")}</select></div>
                <div><label class="block font-bold text-slate-700 mb-1">Appointment <span id="rec-appointment-req" class="${normalizeRecordStatus(existing.recordStatus) === "Scheduled" ? "" : "hidden"} text-rose-600">* required when Scheduled</span></label><input type="text" name="appointment" oninput="this.classList.remove('border-rose-500','ring-2','ring-rose-200')" value="${escapeAttr(existing.appointment ?? "")}" class="table-input" placeholder="e.g. 15 Dec 2026, 10:00"></div>
                <div class="sm:col-span-2"><label class="block font-bold text-slate-700 mb-1">Patient Profile — Google Drive Link</label><input type="url" name="profileUrl" id="rec-profile-url" value="${escapeAttr(existing.profileUrl ?? "")}" class="table-input" placeholder="https://drive.google.com/drive/folders/..."><p id="rec-profile-hint" class="text-[11px] text-slate-500 mt-1"></p></div>

                <div class="sm:col-span-2 border border-blue-200 rounded-xl p-3 bg-blue-50/40 space-y-2">
                    <div class="text-xs font-bold text-blue-900">Core Tests &amp; Results (<span id="rec-core-tests-disease">${escapeHtml(selectedDisease)}</span>)</div>
                    <div class="border border-blue-100 rounded-lg bg-white overflow-hidden">
                        <table class="w-full text-left border-collapse">
                            <thead class="bg-slate-100 text-[11px] font-bold text-slate-700 border-b border-slate-200">
                                <tr>
                                    <th class="px-2.5 py-1.5 w-8">#</th>
                                    <th class="px-2.5 py-1.5 w-1/2">Core Test</th>
                                    <th class="px-2.5 py-1.5 w-1/2">Test Results</th>
                                </tr>
                            </thead>
                            <tbody id="rec-core-tests-tbody">${coreTestsTableRows}</tbody>
                        </table>
                    </div>
                </div>

                <div class="sm:col-span-2 space-y-1">
                    <label class="block font-bold text-slate-700 mb-1">Sample Requirements</label>
                    <textarea name="sampleReq" rows="3" class="table-input">${escapeHtml(reqValue)}</textarea>
                    <p id="sample-req-hint" class="text-[11px] text-slate-500">${reqFromLookup ? "Auto-filled from the Sample Requirements lookup for this disease." : "No Sample Requirements lookup entry for this disease — enter manually."}</p>
                </div>

                <div class="sm:col-span-2 border border-emerald-200 rounded-xl p-3 bg-emerald-50/40 space-y-2">
                    <div class="text-xs font-bold text-emerald-900"><i class="fa-solid fa-microscope mr-1.5"></i>BioSenses Review</div>
                    <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <div>
                            <label class="block font-bold text-slate-700 mb-1">Status</label>
                            <select name="bsStatus" onchange="onRecruitmentBsStatusChange()" class="table-input">${statusOptions(bsStatus)}</select>
                            <p id="rec-bs-auto-note" class="hidden text-[11px] font-semibold text-amber-700 mt-1"></p>
                        </div>
                        <div class="sm:col-span-2">
                            <label class="block font-bold text-slate-700 mb-1">Review Notes</label>
                            <textarea name="bsNotes" class="table-input notes-textarea" rows="4" onkeydown="notesBulletKeydown(event)" placeholder="BioSenses reviewer notes — start a line with - or • for bullet points">${escapeHtml(existing.bsNotes ?? "")}</textarea>
                        </div>
                    </div>
                </div>

                <div class="sm:col-span-2 border border-sky-200 rounded-xl p-3 bg-sky-50/40 space-y-2">
                    <div class="text-xs font-bold text-sky-900"><i class="fa-solid fa-building-circle-check mr-1.5"></i>AXIOM Review</div>
                    <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <div>
                            <label class="block font-bold text-slate-700 mb-1">Status</label>
                            <select name="axiomStatus" onchange="onRecruitmentReviewChange()" class="table-input">${statusOptions(axiomStatus)}</select>
                        </div>
                        <div class="sm:col-span-2">
                            <label class="block font-bold text-slate-700 mb-1">Review Notes</label>
                            <textarea name="axiomNotes" class="table-input notes-textarea" rows="4" onkeydown="notesBulletKeydown(event)" placeholder="AXIOM reviewer notes — start a line with - or • for bullet points">${escapeHtml(existing.axiomNotes ?? "")}</textarea>
                        </div>
                    </div>
                    <p id="axiom-cascade-note" class="text-[11px] font-semibold text-sky-700 ${bsStatus === "Accepted" ? "" : "hidden"}">AXIOM status set to In-Progress because BioSenses Review is Accepted.</p>
                </div>

                <div class="sm:col-span-2 border border-indigo-200 rounded-xl p-3 bg-indigo-50/40 space-y-2">
                    <div class="text-xs font-bold text-indigo-900">Inclusion Criteria Checklist (<span id="rec-inc-disease">${escapeHtml(selectedDisease)}</span>)</div>
                    <div class="border border-indigo-100 rounded-lg bg-white overflow-hidden">
                        <table class="w-full text-left border-collapse">
                            <tbody id="rec-inc-tbody">${incTableRows}</tbody>
                        </table>
                    </div>
                    <label class="block font-bold text-slate-700 pt-1">Additional Inclusion Criteria Notes</label>
                    <input type="text" name="incText" value="${escapeAttr(existing.incText ?? "")}" class="table-input" placeholder="Optional custom inclusion note">
                </div>

                <div class="sm:col-span-2 border border-rose-200 rounded-xl p-3 bg-rose-50/40 space-y-2">
                    <div class="text-xs font-bold text-rose-900">Exclusion Criteria Checklist (<span id="rec-exc-disease">${escapeHtml(selectedDisease)}</span>)</div>
                    <div class="border border-rose-100 rounded-lg bg-white overflow-hidden">
                        <table class="w-full text-left border-collapse">
                            <tbody id="rec-exc-tbody">${excTableRows}</tbody>
                        </table>
                    </div>
                    <label class="block font-bold text-slate-700 pt-1">Additional Exclusion Criteria Notes</label>
                    <input type="text" name="excText" value="${escapeAttr(existing.excText ?? "")}" class="table-input" placeholder="Optional custom exclusion note">
                </div>

                <div class="sm:col-span-2 flex flex-wrap gap-4 pt-1">
                    <label class="flex items-center space-x-1.5"><input type="checkbox" name="surveyDone" ${existing.surveyDone ? "checked" : ""}><span>Survey Completed</span></label><a id="rec-survey-link" href="#" target="_blank" rel="noopener" class="hidden text-[11px] font-bold text-blue-700 hover:underline -ml-1" title="Open this patient's survey document in Google Drive"><i class="fa-regular fa-file-word mr-0.5"></i>Open survey</a>
                    <label class="flex items-center space-x-1.5"><input type="checkbox" name="icfDone" ${existing.icfDone ? "checked" : ""}><span>ICF Completed</span></label>
                    <label class="flex items-center space-x-1.5"><input type="checkbox" name="sampleCollected" ${existing.sampleCollected ? "checked" : ""}><span>Sample Collected</span></label>
                    <label class="flex items-center space-x-1.5"><input type="checkbox" name="processingDone" onchange="onRecruitmentReviewChange()" ${existing.processingDone ? "checked" : ""}><span>Processing Completed</span></label>
                    <label class="flex items-center space-x-1.5"><input type="checkbox" name="shipmentDone" onchange="onRecruitmentReviewChange()" ${existing.shipmentDone ? "checked" : ""}><span>Shipment Completed</span></label>
                </div>
                <div class="sm:col-span-2"><label class="block font-bold text-slate-700 mb-1">Notes</label><textarea name="notes" class="table-input notes-textarea" rows="4" onkeydown="notesBulletKeydown(event)" placeholder="Notes — start a line with - or • for bullet points">${escapeHtml(existing.notes ?? "")}</textarea></div>
            `;
            document.getElementById("record-modal").classList.remove("hidden");
            // Demographics follow the patient code on every keystroke, pick and blur.
            bindRecruitmentPatientCodeWatch();
            // Patient Profile link follows the selected Patient Code.
            const recCodeSel = document.getElementById("rec-patient-code");
            if (recCodeSel) recCodeSel.addEventListener("change", syncRecruitmentProfileLink);
            const recProfileInput = document.getElementById("rec-profile-url");
            if (recProfileInput) recProfileInput.__autoProfile = "";
            syncRecruitmentProfileLink();
            if (existing.patientCode) onRecruitmentPatientCodeChange();
        }

        function deleteRecruitmentCase(idx) {
            if (!(canDo("recruitment", "delete"))) return;
            const target = appState.recruitment.sheets[appState.recruitmentSheet].cases[idx];
            const label = (target && target.patientCode) ? target.patientCode : "this case";
            askConfirm("Delete recruitment case " + label + "? This cannot be undone.", function () {
                appState.recruitment.sheets[appState.recruitmentSheet].cases.splice(idx, 1);
                saveToLocalStorage();
                renderRecruitmentTabs();
                renderRecruitmentTable();
                renderRecruitmentStatsAndCharts();
                updateHomeSummaryCounts();
                logAudit("Patient Recruitment", "Delete", "Deleted recruitment case " + label + " from " + appState.recruitmentSheet, { entity: label });
                showToast("Recruitment case deleted.", "amber");
            });
        }

        // ---- Recruitment status dashboards ----
        function reviewStatusDashboardHtml(counts, total, toneMap) {
            if (!total) {
                return '<div class="text-xs text-slate-400 py-3">No cases in this scope yet.</div>';
            }
            return REVIEW_STATUSES.map(status => {
                const n = counts[status] || 0;
                const pct = total ? Math.round((n / total) * 100) : 0;
                return `<div class="space-y-1">
                    <div class="flex items-center justify-between text-xs">
                        <span class="font-bold text-slate-700">${escapeHtml(status)}</span>
                        <span class="font-semibold text-slate-500">${n} <span class="text-[10px] text-slate-400">(${pct}%)</span></span>
                    </div>
                    <div class="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div class="h-2 rounded-full ${toneMap[status] || "bg-slate-400"}" style="width:${pct}%"></div>
                    </div>
                </div>`;
            }).join("");
        }

        function renderRecruitmentStatusDashboards(casesAll, casesCurrent) {
            const bsTone = { "Pending": "bg-slate-400", "In-Progress": "bg-blue-500", "Accepted": "bg-emerald-500", "Rejected": "bg-rose-500" };
            const axTone = { "Pending": "bg-slate-400", "In-Progress": "bg-sky-500", "Accepted": "bg-teal-500", "Rejected": "bg-orange-500" };

            const bsCounts = { Pending: 0, "In-Progress": 0, Accepted: 0, Rejected: 0 };
            const axCounts = { Pending: 0, "In-Progress": 0, Accepted: 0, Rejected: 0 };
            casesCurrent.forEach(c => {
                bsCounts[normalizeReviewStatus(c.bsStatus, c.bsAccepted)]++;
                axCounts[normalizeReviewStatus(c.axiomStatus, c.axiomAccepted)]++;
            });

            const bsBox = document.getElementById("rec-bs-dashboard");
            const axBox = document.getElementById("rec-ax-dashboard");
            if (bsBox) bsBox.innerHTML = reviewStatusDashboardHtml(bsCounts, casesCurrent.length, bsTone);
            if (axBox) axBox.innerHTML = reviewStatusDashboardHtml(axCounts, casesCurrent.length, axTone);
            const bsTotal = document.getElementById("rec-bs-total");
            const axTotal = document.getElementById("rec-ax-total");
            if (bsTotal) bsTotal.innerText = casesCurrent.length + " case" + (casesCurrent.length === 1 ? "" : "s");
            if (axTotal) axTotal.innerText = casesCurrent.length + " case" + (casesCurrent.length === 1 ? "" : "s");

            // ---- records per Record Status ----
            const scopeSel = document.getElementById("rec-record-dashboard-scope");
            const scope = scopeSel ? scopeSel.value : "sheet";
            const scopeCases = scope === "all" ? casesAll : casesCurrent;
            const rsCounts = {};
            RECORD_STATUSES.forEach(s => { rsCounts[s] = 0; });
            scopeCases.forEach(c => { rsCounts[normalizeRecordStatus(c.recordStatus)]++; });

            const rsTone = {
                "Pending Review": { bg: "bg-slate-50", border: "border-slate-200", text: "text-slate-800", bar: "bg-slate-400" },
                "In-Progress": { bg: "bg-blue-50", border: "border-blue-200", text: "text-blue-800", bar: "bg-blue-500" },
                "Pending Scheduling": { bg: "bg-cyan-50", border: "border-cyan-200", text: "text-cyan-800", bar: "bg-cyan-500" },
                "Scheduled": { bg: "bg-indigo-50", border: "border-indigo-200", text: "text-indigo-800", bar: "bg-indigo-500" },
                "Pending Sample Collection": { bg: "bg-orange-50", border: "border-orange-200", text: "text-orange-800", bar: "bg-orange-500" },
                "Pending Shipment": { bg: "bg-violet-50", border: "border-violet-200", text: "text-violet-800", bar: "bg-violet-500" },
                "Completed": { bg: "bg-teal-50", border: "border-teal-200", text: "text-teal-800", bar: "bg-teal-500" },
                "Cancelled": { bg: "bg-amber-50", border: "border-amber-200", text: "text-amber-800", bar: "bg-amber-500" },
                "Failed": { bg: "bg-rose-50", border: "border-rose-200", text: "text-rose-800", bar: "bg-rose-500" }
            };
            const total = scopeCases.length;
            const box = document.getElementById("rec-record-dashboard");
            if (box) {
                box.innerHTML = RECORD_STATUSES.map(status => {
                    const n = rsCounts[status] || 0;
                    const pct = total ? Math.round((n / total) * 100) : 0;
                    const tone = rsTone[status] || rsTone["Pending Review"];
                    return `<button type="button" data-rs-card="${escapeAttr(status)}" onclick="setRecruitmentRecordStatusQuick(this.getAttribute('data-rs-card'))"
                        title="Click to show only ${escapeAttr(status)} cases (click again to clear)"
                        class="rec-rs-card text-left ${tone.bg} border ${tone.border} rounded-xl p-3 space-y-1.5 hover:shadow-md transition-all">
                        <div class="text-[11px] font-bold ${tone.text} leading-tight flex items-center justify-between gap-1"><span>${escapeHtml(status)}</span><i class="rec-rs-card-icon fa-solid fa-filter text-[9px] opacity-0"></i></div>
                        <div class="text-2xl font-extrabold ${tone.text}">${n}</div>
                        <div class="h-1.5 rounded-full bg-white/70 overflow-hidden">
                            <div class="h-1.5 rounded-full ${tone.bar}" style="width:${pct}%"></div>
                        </div>
                        <div class="text-[10px] font-semibold ${tone.text} opacity-70">${pct}% of ${total}</div>
                    </button>`;
                }).join("");
                highlightRecordStatusCards();
            }
            const totalEl = document.getElementById("rec-record-total");
            if (totalEl) {
                totalEl.innerText = total + " record" + (total === 1 ? "" : "s") +
                    (scope === "all" ? " (all sheets)" : " (current sheet)");
            }
        }

        // Record Status cards work as quick filters through the Record Status filter, so the two always agree.
        function setRecruitmentRecordStatusQuick(status) {
            const sel = document.getElementById("recruitment-record-status-filter");
            if (!sel) return;
            ensureRecordStatusFilter();
            sel.value = sel.value === status ? "" : status;
            // Counting all sheets: show all sheets in the table too, so the list matches the card.
            const scopeSel = document.getElementById("rec-record-dashboard-scope");
            if (sel.value && scopeSel && scopeSel.value === "all" && !appState.recruitmentShowAll && tabVisible("recruitment", "__all")) {
                selectRecruitmentAll();
            } else {
                renderRecruitmentTable();
            }
            highlightRecordStatusCards();
            const bar = document.getElementById("recruitment-filter-bar");
            if (sel.value && bar && bar.scrollIntoView) bar.scrollIntoView({ behavior: "smooth", block: "start" });
        }

        function highlightRecordStatusCards() {
            const sel = document.getElementById("recruitment-record-status-filter");
            const active = sel ? sel.value : "";
            document.querySelectorAll("#rec-record-dashboard .rec-rs-card").forEach(card => {
                const on = card.getAttribute("data-rs-card") === active;
                card.classList.toggle("ring-2", on);
                card.classList.toggle("ring-indigo-500", on);
                card.classList.toggle("shadow-md", on);
                card.setAttribute("aria-pressed", on ? "true" : "false");
                const icon = card.querySelector(".rec-rs-card-icon");
                if (icon) icon.classList.toggle("opacity-0", !on);
            });
        }

        const RECRUITMENT_PROGRESS_FLAGS = [
            ["surveyDone", "Survey Completed"], ["icfDone", "ICF Completed"], ["sampleCollected", "Sample Collected"],
            ["processingDone", "Processing Completed"], ["shipmentDone", "Shipment Completed"]
        ];
        let recruitmentLastFiltered = [];

        function recGender(v) {
            const g = String(v || "").trim().toLowerCase();
            if (!g) return "none";
            if (g === "m" || g.startsWith("male") || g === "ذكر") return "Male";
            if (g === "f" || g.startsWith("female") || g === "أنثى") return "Female";
            return "other";
        }

        // Fill the dropdowns that depend on the statuses and on the data, keeping selections.
        function ensureRecruitmentFilterOptions(rowSource) {
            const fill = (id, allLabel, values) => {
                const sel = document.getElementById(id);
                if (!sel) return;
                const cur = sel.value;
                sel.innerHTML = `<option value="">${allLabel}</option>` + values.map(v => `<option value="${escapeAttr(v[0])}">${escapeHtml(v[1])}</option>`).join("");
                sel.value = values.some(v => v[0] === cur) ? cur : "";
            };
            fill("recruitment-bs-filter", "BioSenses Review: All", REVIEW_STATUSES.map(s => [s, "BioSenses: " + s]));
            fill("recruitment-axiom-filter", "AXIOM Review: All", REVIEW_STATUSES.map(s => [s, "AXIOM: " + s]));
            fill("recruitment-progress-filter", "Progress: All", [].concat(
                RECRUITMENT_PROGRESS_FLAGS.map(([k, l]) => [k + ":1", "✓ " + l]),
                RECRUITMENT_PROGRESS_FLAGS.map(([k, l]) => [k + ":0", "✗ Not " + l.replace(" Completed", " completed").replace(" Collected", " collected")])
            ));
            const types = Array.from(new Set(rowSource.map(r => String(r.c.sampleType || "").trim()).filter(Boolean))).sort();
            fill("recruitment-sample-filter", "Sample Type: All", types.map(t => [t, t]).concat([["__none", "Not set"]]));
        }

        // Work queues shown as clickable cards above the table.
        const RECRUITMENT_QUICK_FILTERS = [
            { key: "entries", label: "Pending Entries", icon: "fa-pen-to-square", tone: "blue",
              hint: "Record Status is In-Progress",
              test: (bs, ax, rs) => rs === "In-Progress" },
            { key: "scheduling", label: "Pending Scheduling", icon: "fa-calendar-check", tone: "emerald",
              hint: "Record Status Pending Scheduling (set automatically when both reviews are Accepted)",
              test: (bs, ax, rs) => rs === "Pending Scheduling" || (bs === "Accepted" && ax === "Accepted" && rs === "Pending Review") },
            { key: "bs", label: "Pending BioSenses Review", icon: "fa-microscope", tone: "amber",
              hint: "BioSenses Pending or In-Progress, Record Status Pending Review",
              test: (bs, ax, rs) => (bs === "Pending" || bs === "In-Progress") && rs === "Pending Review" },
            { key: "axiom", label: "Pending AXIOM Review", icon: "fa-building-circle-check", tone: "sky",
              hint: "BioSenses Accepted, AXIOM Pending or In-Progress, Record Status Pending Review",
              test: (bs, ax, rs) => bs === "Accepted" && (ax === "Pending" || ax === "In-Progress") && rs === "Pending Review" }
        ];

        function recruitmentQuickMatch(c, key) {
            const q = RECRUITMENT_QUICK_FILTERS.find(x => x.key === key);
            if (!q) return true;
            return q.test(normalizeReviewStatus(c.bsStatus, c.bsAccepted), normalizeReviewStatus(c.axiomStatus, c.axiomAccepted), normalizeRecordStatus(c.recordStatus));
        }

        function setRecruitmentQuickFilter(key) {
            appState.recruitmentQuick = appState.recruitmentQuick === key ? "" : key;
            renderRecruitmentTable();
            const bar = document.getElementById("recruitment-filter-bar");
            if (appState.recruitmentQuick && bar && bar.scrollIntoView) bar.scrollIntoView({ behavior: "smooth", block: "start" });
        }

        // Counts follow the open tab (a disease tab, or All).
        function renderRecruitmentQuickCards(rowSource) {
            const box = document.getElementById("recruitment-quick-cards");
            if (!box) return;
            const tones = {
                blue: ["border-blue-200", "text-blue-700", "bg-blue-600", "ring-blue-500", "bg-blue-50"],
                emerald: ["border-emerald-200", "text-emerald-700", "bg-emerald-600", "ring-emerald-500", "bg-emerald-50"],
                amber: ["border-amber-200", "text-amber-700", "bg-amber-500", "ring-amber-500", "bg-amber-50"],
                sky: ["border-sky-200", "text-sky-700", "bg-sky-600", "ring-sky-500", "bg-sky-50"]
            };
            const active = appState.recruitmentQuick || "";
            box.innerHTML = RECRUITMENT_QUICK_FILTERS.map(q => {
                const n = rowSource.filter(({ c }) => recruitmentQuickMatch(c, q.key)).length;
                const t = tones[q.tone];
                const on = active === q.key;
                return `<button type="button" onclick="setRecruitmentQuickFilter('${q.key}')" aria-pressed="${on}" title="${escapeAttr(q.hint)} \u2014 click to ${on ? "show all cases again" : "show only these cases"}"
                    class="text-left rounded-2xl border p-4 transition-all ${on ? t[4] + " ring-2 " + t[3] + " border-transparent shadow-sm" : "bg-white " + t[0] + " hover:shadow-md"}">
                    <div class="flex items-center justify-between gap-2">
                        <span class="text-xs font-bold ${t[1]}">${escapeHtml(q.label)}</span>
                        <span class="w-7 h-7 rounded-lg flex items-center justify-center text-white ${t[2]}"><i class="fa-solid ${q.icon} text-xs"></i></span>
                    </div>
                    <div class="text-3xl font-extrabold text-slate-900 mt-1">${n}</div>
                    <div class="text-[10px] text-slate-500 mt-0.5 leading-snug">${escapeHtml(q.hint)}</div>
                    <div class="text-[10px] font-bold mt-1.5 ${on ? t[1] : "text-slate-400"}">${on ? '<i class="fa-solid fa-filter mr-1"></i>Filtering \u2014 click to clear' : "Click to filter"}</div>
                </button>`;
            }).join("");
        }

        function recruitmentFilterValues() {
            const v = id => ((document.getElementById(id) || {}).value || "").trim();
            return {
                bs: v("recruitment-bs-filter"), axiom: v("recruitment-axiom-filter"), record: v("recruitment-record-status-filter"),
                acc: v("recruitment-acceptance-filter"), progress: v("recruitment-progress-filter"), profile: v("recruitment-profile-filter"),
                gender: v("recruitment-gender-filter"), sample: v("recruitment-sample-filter"),
                ageMin: v("recruitment-age-min"), ageMax: v("recruitment-age-max"),
                quick: appState.recruitmentQuick || ""
            };
        }

        function recruitmentCaseMatches(c, f) {
            const bs = normalizeReviewStatus(c.bsStatus, c.bsAccepted);
            const ax = normalizeReviewStatus(c.axiomStatus, c.axiomAccepted);
            if (f.bs && bs !== f.bs) return false;
            if (f.axiom && ax !== f.axiom) return false;
            if (f.acc === "BS_ACCEPTED" && bs !== "Accepted") return false;
            if (f.acc === "AXIOM_ACCEPTED" && ax !== "Accepted") return false;
            if (f.acc === "BOTH_ACCEPTED" && !(bs === "Accepted" && ax === "Accepted")) return false;
            if (f.acc === "PENDING" && (bs === "Accepted" || ax === "Accepted")) return false;
            if (f.record && normalizeRecordStatus(c.recordStatus) !== f.record) return false;
            if (f.quick && !recruitmentQuickMatch(c, f.quick)) return false;
            if (f.progress) {
                const [key, want] = f.progress.split(":");
                if (!!c[key] !== (want === "1")) return false;
            }
            if (f.profile === "linked" && !String(c.profileUrl || "").trim()) return false;
            if (f.profile === "missing" && String(c.profileUrl || "").trim()) return false;
            if (f.gender && recGender(c.gender) !== f.gender) return false;
            if (f.sample === "__none" && String(c.sampleType || "").trim()) return false;
            if (f.sample && f.sample !== "__none" && String(c.sampleType || "").trim() !== f.sample) return false;
            if (f.ageMin !== "" || f.ageMax !== "") {
                const age = Number(c.age);
                if (c.age === null || c.age === undefined || c.age === "" || !isFinite(age)) return false;
                if (f.ageMin !== "" && age < Number(f.ageMin)) return false;
                if (f.ageMax !== "" && age > Number(f.ageMax)) return false;
            }
            return true;
        }

        function clearRecruitmentFilters() {
            document.querySelectorAll("#recruitment-filter-bar .rec-filter").forEach(el => { el.value = ""; });
            appState.recruitmentQuick = "";
            const search = document.getElementById("recruitment-search");
            if (search) search.value = "";
            renderRecruitmentTable();
        }

        function exportRecruitmentFiltered() {
            if (typeof XLSX === "undefined") { showToast("Excel library unavailable.", "amber"); return; }
            if (!recruitmentLastFiltered.length) { showToast("No cases match the current filters.", "amber"); return; }
            const rows = recruitmentLastFiltered.map(({ c, sh }) => ({
                "Disease": c.disease || sh, "Patient Code": c.patientCode || "",
                "Gender": c.gender || "", "Age": c.age ?? "", "Sample Type": c.sampleType || "",
                "Sample Requirements": c.sampleReq || "", "Core Tests Results": c.coreTests || "",
                "BioSenses Review": normalizeReviewStatus(c.bsStatus, c.bsAccepted), "BioSenses Notes": c.bsNotes || "",
                "AXIOM Review": normalizeReviewStatus(c.axiomStatus, c.axiomAccepted), "AXIOM Notes": c.axiomNotes || "",
                "Record Status": normalizeRecordStatus(c.recordStatus),
                "Survey Completed": c.surveyDone ? "Yes" : "No", "ICF Completed": c.icfDone ? "Yes" : "No",
                "Sample Collected": c.sampleCollected ? "Yes" : "No", "Processing Completed": c.processingDone ? "Yes" : "No",
                "Shipment Completed": c.shipmentDone ? "Yes" : "No",
                "Patient Profile (Drive Link)": c.profileUrl || "", "Notes": c.notes || ""
            }));
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), "Filtered Cases");
            XLSX.writeFile(wb, "Recruitment_Filtered_" + joToday() + ".xlsx");
            showToast(rows.length + " case" + (rows.length === 1 ? "" : "s") + " exported.", "emerald");
        }

        function ensureRecordStatusFilter() {
            const sel = document.getElementById("recruitment-record-status-filter");
            if (!sel) return;
            const current = sel.value;
            sel.innerHTML = '<option value="">All Record Statuses</option>' +
                RECORD_STATUSES.map(s => `<option value="${escapeAttr(s)}">${escapeHtml(s)}</option>`).join("");
            sel.value = RECORD_STATUSES.includes(current) ? current : "";
        }

        function renderRecruitmentStatsAndCharts() {
            ensureRecordStatusFilter();
            const sheetNames = recruitmentVisibleSheets();
            const totalSheetCases = sheetNames.reduce((sum, k) => sum + appState.recruitment.sheets[k].cases.length, 0);
            const allCases = sheetNames.reduce((acc, k) => acc.concat(appState.recruitment.sheets[k].cases), []);
            const currentCases = appState.recruitmentShowAll ? allCases : ((appState.recruitment.sheets[appState.recruitmentSheet] || {}).cases || []);
            renderRecruitmentStatusDashboards(allCases, currentCases);
            const bsAcc = currentCases.filter(c => normalizeReviewStatus(c.bsStatus, c.bsAccepted) === "Accepted").length;
            const axAcc = currentCases.filter(c => normalizeReviewStatus(c.axiomStatus, c.axiomAccepted) === "Accepted").length;

            document.getElementById("recruitment-stats-cards").innerHTML = `
                <div class="bg-white rounded-xl border border-slate-200 p-4"><div class="text-xs text-slate-500">Seed Dashboard Total</div><div class="text-2xl font-extrabold text-slate-900 mt-1">${appState.recruitment.dashboardSummary.totalPatients}</div></div>
                <div class="bg-white rounded-xl border border-slate-200 p-4"><div class="text-xs text-slate-500">Sheet Cases Logged</div><div class="text-2xl font-extrabold text-indigo-600 mt-1">${totalSheetCases}</div></div>
                <div class="bg-white rounded-xl border border-slate-200 p-4"><div class="text-xs text-slate-500">BS Accepted (Current Sheet)</div><div class="text-2xl font-extrabold text-emerald-600 mt-1">${bsAcc}</div></div>
                <div class="bg-white rounded-xl border border-slate-200 p-4"><div class="text-xs text-slate-500">AXIOM Accepted (Current Sheet)</div><div class="text-2xl font-extrabold text-blue-600 mt-1">${axAcc}</div></div>
            `;

            destroyChart("recSheets");
            destroyChart("recFunnel");

            charts.recSheets = new Chart(document.getElementById("chart-recruitment-sheets").getContext("2d"), {
                type: "bar",
                data: {
                    labels: sheetNames.map(s => s.length > 18 ? s.slice(0, 18) + "…" : s),
                    datasets: [{ label: "Cases", data: sheetNames.map(s => appState.recruitment.sheets[s].cases.length), backgroundColor: "#4f46e5" }]
                },
                options: { responsive: true, maintainAspectRatio: false }
            });

            const surveyCnt = currentCases.filter(c => c.surveyDone).length;
            const icfCnt = currentCases.filter(c => c.icfDone).length;
            const colCnt = currentCases.filter(c => c.sampleCollected).length;
            const procCnt = currentCases.filter(c => c.processingDone).length;
            const shipCnt = currentCases.filter(c => c.shipmentDone).length;

            charts.recFunnel = new Chart(document.getElementById("chart-recruitment-funnel").getContext("2d"), {
                type: "bar",
                data: {
                    labels: ["BS Accepted", "AXIOM Accepted", "Survey Done", "ICF Done", "Collected", "Processed", "Shipped"],
                    datasets: [{ label: "Count", data: [bsAcc, axAcc, surveyCnt, icfCnt, colCnt, procCnt, shipCnt], backgroundColor: "#0ea5e9" }]
                },
                options: { responsive: true, maintainAspectRatio: false }
            });
        }

        function exportRecruitmentExcel() {
            const wb = XLSX.utils.book_new();
            Object.entries(appState.recruitment.sheets).forEach(([name, s]) => {
                const ws = XLSX.utils.json_to_sheet(s.cases);
                XLSX.utils.book_append_sheet(wb, ws, name.slice(0, 31));
            });
            XLSX.writeFile(wb, "Patients_Recruitment_Export.xlsx");
        }
