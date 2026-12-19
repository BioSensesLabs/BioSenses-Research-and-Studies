        // ==================== OPTION B: PATIENT RECRUITMENT ====================
        // Disease tabs this role may see (hidden ones are left out of the All tab too).
        function recruitmentVisibleSheets() { return Object.keys(appState.recruitment.sheets || {}).filter(k => tabVisible("recruitment", k)); }

        // Tab name without a trailing " - 5", and T = the Target Cases set for the disease in
        // Administration > Lookups > Diseases (falls back to the number in the tab name when the lookup has none).
        function recTabName(sheetName) {
            const m = String(sheetName || "").match(/^(.*?)\s*-\s*(\d+)\s*$/);
            const name = m ? m[1] : String(sheetName || "");
            const d = recTabDisease(sheetName);
            const lookupTarget = d && Number(d.targetCases) > 0 ? Number(d.targetCases) : null;
            return { name: name, target: lookupTarget !== null ? lookupTarget : (m ? parseInt(m[2], 10) : null) };
        }
        // The lookup disease a recruitment tab belongs to: the disease its cases are mapped to, else the tab name.
        function recTabDisease(sheetName) {
            const ds = (appState.lookups && appState.lookups.diseases) || [];
            const norm = v => String(v || "").toLowerCase().replace(/[\u2019'`]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
            const counts = {};
            (((appState.recruitment.sheets || {})[sheetName] || {}).cases || []).forEach(c => { const k = norm(c && c.disease); if (k) counts[k] = (counts[k] || 0) + 1; });
            const top = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
            let d = top ? ds.find(x => norm(x.name) === top) : null;
            if (d) return d;
            const base = norm(String(sheetName || "").replace(/\s*-\s*\d+\s*$/, ""));
            if (!base) return null;
            return ds.find(x => norm(x.name) === base)
                || ds.find(x => { const n = norm(x.name); return n.startsWith(base) || base.startsWith(n); })
                || ds.find(x => x.acronym && base.split(" ").includes(norm(x.acronym)))
                || null;
        }
        // Name - T[total required] - R[recruited] - C[completed SOP cases], each number in its own colour.
        function recTabLabel(name, target, recruited, completed) {
            const pill = (letter, v, color) => `<span class="inline-block bg-white rounded px-1 ${color}">${letter}[${v === null ? "\u2013" : v}]</span>`;
            return `${escapeHtml(name)} - ${pill("T", target, "text-slate-900")} - ${pill("R", recruited, "text-orange-600")} - ${pill("C", completed, "text-emerald-600")}`;
        }

        function renderRecruitmentTabs() {
            const container = document.getElementById("recruitment-sheet-tabs");
            const sheetNames = recruitmentVisibleSheets();
            if (!sheetNames.includes(appState.recruitmentSheet) && sheetNames.length) {
                appState.recruitmentSheet = sheetNames[0];
            }
            const allAllowed = tabVisible("recruitment", "__all");
            if (!allAllowed) appState.recruitmentShowAll = false;
            if (!sheetNames.length && allAllowed) appState.recruitmentShowAll = true;
            const showAll = !!appState.recruitmentShowAll;
            const allCount = sheetNames.reduce((n, k) => n + ((appState.recruitment.sheets[k].cases || []).length), 0);
            // [n] = cases that reached SOP execution: Record Status Completed or Pending Shipment.
            const sopDone = k => (appState.recruitment.sheets[k].cases || []).filter(c => c && ["Completed", "Pending Shipment"].includes(normalizeRecordStatus(c.recordStatus))).length;
            const trcTitle = "T = total cases required (Target Cases in the Diseases lookup), R = recruited cases, C = completed SOP cases (Record Status Completed or Pending Shipment)";
            const allSop = sheetNames.reduce((n, k) => n + sopDone(k), 0);
            const targets = sheetNames.map(k => recTabName(k).target);
            const allTarget = targets.some(t => t !== null) ? targets.reduce((n, t) => n + (t || 0), 0) : null;
            const allBtn = `<button onclick="selectRecruitmentAll()" title="${trcTitle}" class="px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all ${showAll ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}">${recTabLabel("All", allTarget, allCount, allSop)}</button>`;
            container.innerHTML = (allAllowed ? allBtn : "") + sheetNames.map(sheetName => {
                const active = !showAll && sheetName === appState.recruitmentSheet;
                const count = (appState.recruitment.sheets[sheetName].cases || []).length;
                const done = sopDone(sheetName);
                return `<button onclick="selectRecruitmentSheet('${sheetName.replace(/'/g, "\\'")}')" class="px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all ${active ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}" title="${trcTitle}">${recTabLabel(recTabName(sheetName).name, recTabName(sheetName).target, count, done)}</button>`;
            }).join("");
        }

        function selectRecruitmentAll() {
            appState.recruitmentShowAll = true;
            renderRecruitmentTabs();
            renderRecruitmentTable();
            renderRecruitmentStatsAndCharts();
        }

        // Sheet that holds cases for a disease. Matches by sheet name first, then by
        // the disease the sheet resolves to; optionally creates a sheet when none fits.
        function recruitmentSheetForDisease(disease, create) {
            const sheets = appState.recruitment.sheets || (appState.recruitment.sheets = {});
            const names = Object.keys(sheets);
            const wanted = normText(disease);
            if (!wanted) return null;
            let hit = names.find(n => normText(n) === wanted)
                || names.find(n => normText(resolveDiseaseFromSheetName(n)) === wanted);
            if (!hit && create) {
                sheets[disease] = { headers: RECRUITMENT_HEADERS.slice(), cases: [] };
                hit = disease;
            }
            return hit || null;
        }

        // Patient Code choices for the case form: only patients tagged with the chosen
        // disease. Codes that already have a case elsewhere are shown but disabled.
        function recruitmentPatientOptionsHtml(disease, current, ownSheet, ownIdx) {
            const wanted = normText(disease);
            const cur = String(current || "").trim();
            const opts = !wanted ? [] : (appState.patients || [])
                .filter(p => p && p.patientCode && patientDiseases(p).some(d => normText(d) === wanted))
                .sort((a, b) => String(a.patientCode).localeCompare(String(b.patientCode), undefined, { numeric: true, sensitivity: "base" }))
                .map(p => ({ code: p.patientCode, label: p.patientCode + (p.patientName ? " \u2014 " + p.patientName : "") }));
            if (cur && !opts.some(o => o.code.toUpperCase() === cur.toUpperCase())) {
                opts.unshift({ code: cur, label: cur + (wanted ? " (not tagged with this disease)" : "") });
            }
            const placeholder = !wanted ? "-- Select a disease first --"
                : (opts.length ? "-- Select Patient Code --" : "-- No patients with this disease in the Pipeline --");
            return `<option value="">${placeholder}</option>` + opts.map(o => {
                const taken = o.code.toUpperCase() !== cur.toUpperCase() && findRecruitmentCodeUse(o.code, ownSheet, ownIdx);
                const sel = o.code.toUpperCase() === cur.toUpperCase() ? "selected" : "";
                return `<option value="${escapeAttr(o.code)}" ${sel} ${taken ? "disabled" : ""}>${escapeHtml(o.label)}${taken ? " (already has a case)" : ""}</option>`;
            }).join("");
        }

        function selectRecruitmentSheet(name) {
            appState.recruitmentShowAll = false;
            appState.recruitmentSheet = name;
            renderRecruitmentTabs();
            renderRecruitmentTable();
            renderRecruitmentStatsAndCharts();
        }

        // Resolve criteria list for a patient case from disease lookups + any saved criteria on the case
        function getCaseCriteriaList(caseObj, diseaseName, lookupList, selectedArr, fallbackText) {
            const diseaseCriteria = (lookupList || [])
                .filter(item => item && item.disease === diseaseName)
                .map(item => String(item.value || "").trim())
                .filter(Boolean);

            const savedSelected = Array.isArray(selectedArr) ? selectedArr.map(s => String(s).trim()).filter(Boolean) : [];
            const fallbackParts = fallbackText
                ? String(fallbackText).split(/[;\n]/).map(s => s.trim()).filter(Boolean)
                : [];

            const combined = [...diseaseCriteria];
            [...savedSelected, ...fallbackParts].forEach(val => {
                if (!combined.includes(val)) combined.push(val);
            });

            return combined.map(text => ({
                text,
                checked: savedSelected.includes(text) || (!savedSelected.length && fallbackParts.includes(text))
            }));
        }

        // Resolve disease core tests and parse/map saved coreTests text into structured { test, result } rows
        function getCaseCoreTestRows(caseObj, diseaseName, coreTestsLookup) {
            const lookupTests = (coreTestsLookup || [])
                .filter(item => item && item.disease === diseaseName)
                .map(item => String(item.value || "").trim())
                .filter(Boolean);

            const parsedMap = new Map();
            const rawText = String((caseObj && caseObj.coreTests) || "").trim();
            if (rawText) {
                rawText.split(/\r?\n/).forEach(line => {
                    const trimmed = line.trim();
                    if (!trimmed) return;
                    const eqIdx = trimmed.indexOf("=");
                    const colIdx = trimmed.indexOf(":");
                    let testLabel = "";
                    let testResult = "";
                    if (eqIdx !== -1 && (colIdx === -1 || eqIdx < colIdx)) {
                        testLabel = trimmed.slice(0, eqIdx).trim();
                        testResult = trimmed.slice(eqIdx + 1).trim();
                    } else if (colIdx !== -1) {
                        testLabel = trimmed.slice(0, colIdx).trim();
                        testResult = trimmed.slice(colIdx + 1).trim();
                    } else {
                        testLabel = trimmed.replace(/^-\s*/, "").trim();
                    }
                    if (testLabel) {
                        parsedMap.set(testLabel.toLowerCase(), testResult);
                    }
                });
            }

            return lookupTests.map(testName => ({
                test: testName,
                result: parsedMap.get(testName.toLowerCase()) || ""
            }));
        }

        function formatCoreTestRowsAsText(rows) {
            return (rows || [])
                .map(r => `${String(r.test || "").trim()}: ${String(r.result || "").trim()}`)
                .filter(line => line !== ":")
                .join("\n");
        }

        function renderCoreTestsDisplayTable(rows) {
            if (!rows || !rows.length) {
                return `<span class="text-slate-400 italic">No core tests defined</span>`;
            }
            const bodyHtml = rows.map((r, i) => `
                <tr class="border-b border-slate-100 last:border-b-0">
                    <td class="px-2 py-1 font-mono text-[10px] text-slate-400 w-6 align-top">${i + 1}</td>
                    <td class="px-2 py-1 text-[11px] font-semibold text-slate-800 align-top">${escapeHtml(r.test)}</td>
                    <td class="px-2 py-1 text-[11px] text-slate-700 whitespace-pre-line break-words align-top">${escapeHtml(r.result || "—")}</td>
                </tr>
            `).join("");

            return `
                <div class="min-w-[260px] max-w-[380px] border border-slate-200 rounded-lg bg-slate-50/70 overflow-hidden">
                    <table class="w-full text-left border-collapse">
                        <thead class="bg-slate-100 text-[10px] font-bold uppercase text-slate-600 border-b border-slate-200">
                            <tr>
                                <th class="px-2 py-1 w-6">#</th>
                                <th class="px-2 py-1">Core Test</th>
                                <th class="px-2 py-1">Test Results</th>
                            </tr>
                        </thead>
                        <tbody>${bodyHtml}</tbody>
                    </table>
                </div>
            `;
        }

        // Toggle a single inclusion or exclusion criterion directly from the patient recruitment table
        function toggleRecruitmentCriterionInTable(caseIdx, kind, criterionText, isChecked) {
            if (!(canDo("recruitment", "edit"))) {
                renderRecruitmentTable();
                return;
            }
            const sheet = appState.recruitment.sheets[appState.recruitmentSheet];
            const c = sheet && sheet.cases ? sheet.cases[caseIdx] : null;
            if (!c) return;

            const diseaseName = c.disease || resolveDiseaseFromSheetName(appState.recruitmentSheet);

            if (kind === "inclusion") {
                const currentList = getCaseCriteriaList(c, diseaseName, appState.lookups.inclusionCriteria, c.selectedInclusions, c.incText);
                const checkedSet = new Set(
                    currentList.filter(item => item.checked).map(item => item.text)
                );
                if (isChecked) checkedSet.add(criterionText);
                else checkedSet.delete(criterionText);

                c.selectedInclusions = Array.from(checkedSet);
                c.incChecked = c.selectedInclusions.length > 0;
                c.incText = c.selectedInclusions.join("; ");
            } else {
                const currentList = getCaseCriteriaList(c, diseaseName, appState.lookups.exclusionCriteria, c.selectedExclusions, c.excText);
                const checkedSet = new Set(
                    currentList.filter(item => item.checked).map(item => item.text)
                );
                if (isChecked) checkedSet.add(criterionText);
                else checkedSet.delete(criterionText);

                c.selectedExclusions = Array.from(checkedSet);
                c.excChecked = c.selectedExclusions.length > 0;
                c.excText = c.selectedExclusions.join("; ");
            }

            saveToLocalStorage();
            renderRecruitmentTable();
            showToast((kind === "inclusion" ? "Inclusion" : "Exclusion") + " criterion updated.", "emerald");
        }

        // Build inner table with a checkbox before each criterion for a patient row
        function renderCriteriaSubTable(caseIdx, kind, items, accentClass) {
            if (!items || !items.length) {
                return `<span class="text-slate-400 italic">No criteria defined</span>`;
            }
            const rowsHtml = items.map((item, i) => `
                <tr class="border-b border-slate-100 last:border-b-0">
                    <td class="px-2 py-1 text-center w-7 align-top">
                        <input
                            type="checkbox"
                            class="w-3.5 h-3.5 ${accentClass} ${canDo("recruitment", "edit") ? "cursor-pointer" : "cursor-not-allowed opacity-60"} rounded" ${canDo("recruitment", "edit") ? "" : "disabled"}
                            ${item.checked ? "checked" : ""}
                            onchange="toggleRecruitmentCriterionInTable(${caseIdx}, '${kind}', decodeURIComponent('${encodeURIComponent(item.text)}'), this.checked)"
                        >
                    </td>
                    <td class="px-1.5 py-1 font-mono text-[10px] text-slate-400 w-5 align-top">${i + 1}</td>
                    <td class="px-1.5 py-1 text-[11px] leading-snug ${item.checked ? "font-semibold text-slate-900" : "text-slate-600"}">${escapeHtml(item.text)}</td>
                </tr>
            `).join("");

            return `
                <div class="min-w-[240px] max-w-[340px] border border-slate-200 rounded-lg bg-slate-50/70 overflow-hidden">
                    <table class="w-full text-left border-collapse">
                        <tbody>${rowsHtml}</tbody>
                    </table>
                </div>
            `;
        }
