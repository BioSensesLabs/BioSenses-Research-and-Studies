        // ==================== PATIENT REPOSITORY: TABS, PATIENTS, UPLOADS, DASHBOARD ====================
        let repoTab = "diseases";

        function switchRepoTab(tab) {
            repoTab = firstVisibleTab("repository", ["diseases", "patients", "dashboard"].includes(tab) ? tab : "diseases", ["diseases", "patients", "dashboard"]);
            ["diseases", "patients", "dashboard"].forEach(t => {
                const panel = document.getElementById("repo-panel-" + t);
                if (panel) panel.classList.toggle("hidden", t !== repoTab);
                const btn = document.getElementById("repo-tab-" + t);
                if (btn) btn.className = "px-4 py-2 rounded-lg text-xs font-bold " +
                    (t === repoTab ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200");
            });
            renderRepositoryModule();
            applyRolePermissions();
        }

        function renderRepositoryModule() {
            if (repoTab === "patients") renderPatientProfilesTable();
            else if (repoTab === "dashboard") renderRepositoryDashboard();
            else renderRepositoryTable();
        }

        const DOC_CATEGORY_ICONS = {
            "BioSenses Lab Report": "fa-flask", "Doctor Diagnosis Report": "fa-user-doctor", "ICF": "fa-file-signature",
            "Imaging Report": "fa-x-ray", "Lab History Report": "fa-file-medical", "Survey": "fa-clipboard-list"
        };

        function docsForPatient(code) {
            const c = String(code || "").toUpperCase();
            return (appState.patientDocuments || []).filter(d => String(d.patientCode || "").toUpperCase() === c);
        }

        // yyyy-mm-dd in the viewer's own time zone (plain dates are shown as they are).
        function fmtDateShort(iso) {
            const t = String(iso || "");
            if (!t) return "";
            if (/^\d{4}-\d{2}-\d{2}$/.test(t) || !t.includes("T")) return t.slice(0, 10);
            const d = new Date(t);
            if (isNaN(d)) return t.slice(0, 10);
            return dayKey(d);
        }

        function renderPatientProfilesTable() {
            const tbody = document.getElementById("repo-patient-tbody");
            if (!tbody) return;
            const fSel = document.getElementById("repo-patient-disease-filter");
            const current = fSel.value;
            const diseases = Array.from(new Set((appState.patientProfiles || []).map(p => p.disease).filter(Boolean))).sort();
            fSel.innerHTML = `<option value="">All Diseases</option>` + diseases.map(d => `<option value="${escapeAttr(d)}" ${d === current ? "selected" : ""}>${escapeHtml(d)}</option>`).join("");
            if (current && !diseases.includes(current)) fSel.value = "";
            const filt = fSel.value;
            const q = (document.getElementById("repo-patient-search").value || "").toLowerCase().trim();
            const rows = (appState.patientProfiles || []).filter(p => {
                if (filt && p.disease !== filt) return false;
                if (!q) return true;
                const pt = findPatient(p.patientCode) || {};
                return [p.patientCode, pt.patientName, p.disease].some(v => String(v || "").toLowerCase().includes(q));
            }).sort((a, b) => String(a.patientCode).localeCompare(String(b.patientCode), undefined, { numeric: true, sensitivity: "base" }));
            document.getElementById("repo-patient-count").innerText = rows.length;
            if (!rows.length) {
                tbody.innerHTML = `<tr><td colspan="8" class="px-4 py-8 text-center text-slate-400">${(appState.patientProfiles || []).length ? "No patient profiles match your filter." : "No patient profiles yet. Use “Create Patient Profile”."}</td></tr>`;
                return;
            }
            tbody.innerHTML = rows.map(p => {
                const pt = findPatient(p.patientCode) || {};
                const docs = docsForPatient(p.patientCode);
                const byCat = {};
                docs.forEach(d => { byCat[d.category] = (byCat[d.category] || 0) + 1; });
                // One badge per document type: Uploaded (count) or Missing.
                const doneTypes = PROFILE_SUBFOLDERS.filter(c => byCat[c]).length;
                const chips = `<div class="flex flex-wrap gap-1 max-w-[340px]">${PROFILE_SUBFOLDERS.map(c => byCat[c]
                        ? `<span class="inline-flex items-center bg-emerald-50 text-emerald-800 border border-emerald-200 rounded px-1.5 py-0.5 text-[10px] font-semibold" title="${escapeAttr(c)}: Uploaded (${byCat[c]} file${byCat[c] === 1 ? "" : "s"})"><i class="fa-solid fa-check mr-1"></i>${escapeHtml(c)}${byCat[c] > 1 ? " · " + byCat[c] : ""}</span>`
                        : `<span class="inline-flex items-center bg-slate-50 text-slate-400 border border-slate-200 rounded px-1.5 py-0.5 text-[10px] font-semibold" title="${escapeAttr(c)}: Missing"><i class="fa-regular fa-circle mr-1"></i>${escapeHtml(c)}</span>`
                    ).join("")}</div>
                    <div class="text-[10px] text-slate-500 mt-1">${doneTypes} of ${PROFILE_SUBFOLDERS.length} uploaded${p.lastScanAt ? " · scanned " + escapeHtml(fmtDateShort(p.lastScanAt)) : ""}</div>`;
                const codeArg = escapeAttr(JSON.stringify(p.patientCode));
                const diseaseArg = escapeAttr(JSON.stringify(p.disease || ""));
                return `<tr class="hover:bg-slate-50/90">
                    <td class="px-4 py-2.5 font-mono font-bold text-slate-900">${escapeHtml(p.patientCode)}</td>
                    <td class="px-4 py-2.5 text-slate-700">${escapeHtml(pt.patientName || "")}</td>
                    <td class="px-4 py-2.5 text-slate-700">${escapeHtml(p.disease || "")}</td>
                    <td class="px-4 py-2.5"><a href="${escapeAttr(p.url)}" target="_blank" rel="noopener" class="text-emerald-700 hover:underline font-semibold"><i class="fa-brands fa-google-drive mr-1"></i>Open folder</a></td>
                    <td class="px-4 py-2.5">${p.surveyUrl ? `<a href="${escapeAttr(p.surveyUrl)}" target="_blank" rel="noopener" class="text-blue-700 hover:underline font-semibold" title="${escapeAttr(p.surveyName || "")}"><i class="fa-regular fa-file-word mr-1"></i>Open survey</a>` : `<span class="text-amber-700 text-[11px] font-semibold">Not created</span>`}</td>
                    <td class="px-4 py-2.5 max-w-xs">${chips}</td>
                    <td class="px-4 py-2.5 text-slate-500">${escapeHtml(fmtDateShort(p.createdAt))}</td>
                    <td class="px-4 py-2.5 text-right whitespace-nowrap space-x-1">
                        <button onclick="openDocUploadModal(${diseaseArg}, ${codeArg})" class="btn-write${pv("repository", "add")} px-2 py-1 rounded bg-blue-100 text-blue-800 font-bold" title="Upload documents for this patient"><i class="fa-solid fa-cloud-arrow-up"></i></button>
                        <button onclick="openCreateProfileModal(repoIdxForDisease(${diseaseArg}), ${codeArg})" class="btn-write${pv("repository", "add")} px-2 py-1 rounded bg-emerald-100 text-emerald-800 font-bold" title="Check the folders again and add anything missing (sub-folders, survey)"><i class="fa-solid fa-rotate"></i></button>
                        <button onclick="openDeletePatientProfile(${codeArg})" class="btn-write${pv("repository", "delete")} px-2 py-1 rounded bg-rose-100 text-rose-800 font-bold" title="Delete this patient profile"><i class="fa-solid fa-trash"></i></button>
                    </td>
                </tr>`;
            }).join("");
        }

        // ---- Upload Patient Documents ----
        let docUploadRepoIdx = null;
        let docUploadCategory = "";

        function openDocUploadModal(presetDisease = "", presetCode = "") {
            if (!(canDo("repository", "add"))) return;
            const idx = presetDisease ? repoIdxForDisease(presetDisease) : null;
            docUploadRepoIdx = idx;
            document.getElementById("doc-disease").innerHTML = repoDiseaseOptionsHtml(idx);
            docUploadCategory = "";
            renderDocCategoryOptions();
            document.getElementById("doc-files").value = "";
            onDocFilesChange();
            const prog = document.getElementById("doc-progress");
            prog.classList.add("hidden");
            prog.innerHTML = "";
            const btn = document.getElementById("doc-upload-btn");
            btn.disabled = false;
            btn.innerHTML = '<i class="fa-solid fa-cloud-arrow-up mr-1"></i>Upload';
            onDocDiseaseChange(presetCode);
            document.getElementById("doc-upload-modal").classList.remove("hidden");
            prepareDriveTokenClient().catch(() => {});
        }

        function closeDocUploadModal() {
            document.getElementById("doc-upload-modal").classList.add("hidden");
        }

        function onDocDiseaseChange(presetCode) {
            const dSel = document.getElementById("doc-disease");
            docUploadRepoIdx = dSel.value === "" ? null : Number(dSel.value);
            const repo = appState.repository[docUploadRepoIdx];
            const sel = document.getElementById("doc-patient-code");
            if (!repo) {
                sel.innerHTML = `<option value="">-- Select a disease first --</option>`;
                sel.disabled = true;
            } else {
                const patients = patientsForDisease(repo.disease);
                sel.disabled = false;
                sel.innerHTML = `<option value="">${patients.length ? "-- Select Patient Code --" : "-- No patients with this disease in the Pipeline --"}</option>` +
                    patients.map(p => {
                        const has = findPatientProfile(p.patientCode);
                        const pick = typeof presetCode === "string" && presetCode && presetCode.toUpperCase() === String(p.patientCode).toUpperCase();
                        return `<option value="${escapeAttr(p.patientCode)}" ${pick && has ? "selected" : ""} ${has ? "" : "disabled"}>${escapeHtml(p.patientCode)}${p.patientName ? " — " + escapeHtml(p.patientName) : ""}${has ? "" : " (create profile first)"}</option>`;
                    }).join("");
            }
            onDocPatientChange();
        }

        function onDocPatientChange() {
            const code = document.getElementById("doc-patient-code").value;
            const note = document.getElementById("doc-patient-note");
            const profile = findPatientProfile(code);
            if (!code) { note.innerHTML = "Only patients tagged with this disease are listed; patients need a profile before uploading."; return; }
            const n = docsForPatient(code).length;
            note.innerHTML = profile
                ? `Profile folder: <a href="${escapeAttr(profile.url)}" target="_blank" rel="noopener" class="text-emerald-700 underline font-semibold">open</a> · ${n} document${n === 1 ? "" : "s"} uploaded so far.`
                : "";
        }

        function renderDocCategoryOptions() {
            const box = document.getElementById("doc-category-options");
            box.innerHTML = PROFILE_SUBFOLDERS.map(c => {
                const on = c === docUploadCategory;
                return `<button type="button" onclick="selectDocCategory(${escapeAttr(JSON.stringify(c))})" class="text-left px-3 py-2 rounded-lg border text-xs font-bold transition-colors ${on ? "bg-blue-600 border-blue-600 text-white" : "bg-white border-slate-200 text-slate-700 hover:border-blue-300 hover:bg-blue-50"}"><i class="fa-solid ${DOC_CATEGORY_ICONS[c] || "fa-file"} mr-1.5"></i>${escapeHtml(c)}</button>`;
            }).join("");
        }

        function selectDocCategory(c) {
            docUploadCategory = c;
            renderDocCategoryOptions();
        }

        function onDocFilesChange() {
            const files = Array.from(document.getElementById("doc-files").files || []);
            const note = document.getElementById("doc-files-note");
            if (!files.length) { note.innerText = "You can select several files of the same type at once."; return; }
            const total = files.reduce((a, f) => a + f.size, 0);
            note.innerText = files.length + " file" + (files.length === 1 ? "" : "s") + " selected (" + fmtBytes(total) + ").";
        }

        function fmtBytes(n) {
            if (n < 1024) return n + " B";
            if (n < 1024 * 1024) return (n / 1024).toFixed(1) + " KB";
            return (n / 1024 / 1024).toFixed(1) + " MB";
        }

        function docProgress(msg, tone) {
            const box = document.getElementById("doc-progress");
            box.classList.remove("hidden");
            const color = tone === "error" ? "text-rose-700 font-semibold" : tone === "ok" ? "text-emerald-700 font-semibold" : "";
            box.insertAdjacentHTML("beforeend", `<div class="${color}">${msg}</div>`);
        }

        // Up to 5 MB in one request; larger files (e.g. imaging) use a resumable upload.
        function driveUploadFile(token, parentId, file) {
            const mime = file.type || "application/octet-stream";
            const meta = { name: file.name, parents: [parentId] };
            const fail = (r, j) => {
                if (r.status === 401) driveTokenCache = null;
                throw new Error((j && j.error && j.error.message) || ("HTTP " + r.status));
            };
            const done = (j) => ({ id: j.id, url: j.webViewLink || ("https://drive.google.com/file/d/" + j.id + "/view") });
            if (file.size <= 5 * 1024 * 1024) {
                const boundary = "axiom" + Date.now() + Math.random().toString(36).slice(2);
                const body = new Blob([
                    "--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + JSON.stringify(meta) + "\r\n",
                    "--" + boundary + "\r\nContent-Type: " + mime + "\r\n\r\n",
                    file,
                    "\r\n--" + boundary + "--"
                ]);
                return fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,webViewLink", {
                    method: "POST",
                    headers: { Authorization: "Bearer " + token, "Content-Type": "multipart/related; boundary=" + boundary },
                    body
                }).then(r => r.json().catch(() => ({})).then(j => r.ok ? done(j) : fail(r, j)));
            }
            return fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true&fields=id,webViewLink", {
                method: "POST",
                headers: {
                    Authorization: "Bearer " + token,
                    "Content-Type": "application/json; charset=UTF-8",
                    "X-Upload-Content-Type": mime,
                    "X-Upload-Content-Length": String(file.size)
                },
                body: JSON.stringify(meta)
            }).then(r => {
                if (!r.ok) return r.json().catch(() => ({})).then(j => fail(r, j));
                const loc = r.headers.get("Location");
                if (!loc) throw new Error("Google Drive did not return an upload address.");
                return fetch(loc, { method: "PUT", headers: { "Content-Type": mime }, body: file })
                    .then(r2 => r2.json().catch(() => ({})).then(j => r2.ok ? done(j) : fail(r2, j)));
            });
        }

        function uploadPatientDocuments() {
            if (!(canDo("repository", "add"))) return;
            const repo = appState.repository[docUploadRepoIdx];
            const code = document.getElementById("doc-patient-code").value;
            const profile = findPatientProfile(code);
            const files = Array.from(document.getElementById("doc-files").files || []);
            if (!repo) { showToast("Select a disease.", "amber"); return; }
            if (!code || !profile) { showToast("Select a patient that has a profile.", "amber"); return; }
            if (!docUploadCategory) { showToast("Choose the document type.", "amber"); return; }
            if (!files.length) { showToast("Choose the file(s) to upload.", "amber"); return; }
            if (!profile.folderId) { showToast("This profile has no Drive folder recorded. Run Create Patient Profile again for it.", "rose"); return; }

            const category = docUploadCategory;
            const btn = document.getElementById("doc-upload-btn");
            btn.disabled = true;
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i>Uploading...';
            document.getElementById("doc-progress").innerHTML = "";
            docProgress("Connecting to Google Drive...");

            let token, folderId;
            let ok = 0, failed = 0;
            getDriveToken()
                .then(t => { token = t; return ensureProfileSubfolder(token, profile.folderId, category); })
                .then(f => {
                    folderId = f.id;
                    docProgress("Uploading to <strong>" + escapeHtml(code) + " / " + escapeHtml(category) + "</strong>" + (f.created ? " (folder created)" : f.renamedFrom ? " (renamed from " + escapeHtml(f.renamedFrom) + ")" : "") + "...");
                    return files.reduce((chain, file) => chain.then(() =>
                        driveUploadFile(token, folderId, file).then(res => {
                            ok++;
                            appState.patientDocuments.push({
                                id: "pdoc-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7),
                                patientCode: profile.patientCode, disease: profile.disease, category,
                                fileName: file.name, size: file.size, mimeType: file.type || "",
                                driveFileId: res.id, url: res.url,
                                uploadedAt: new Date().toISOString(),
                                uploadedBy: appState.currentUser ? appState.currentUser.username : ""
                            });
                            docProgress("&nbsp;&nbsp;+ " + escapeHtml(file.name) + " <span class=\"text-slate-500\">(" + fmtBytes(file.size) + ")</span>");
                        }).catch(err => {
                            failed++;
                            docProgress("&nbsp;&nbsp;✗ " + escapeHtml(file.name) + ": " + escapeHtml(err.message || String(err)), "error");
                        })
                    ), Promise.resolve());
                })
                .then(() => {
                    if (ok) {
                        saveToLocalStorage();
                        logAudit("Patient Repository", "Upload", "Uploaded " + ok + " " + category + " file(s) for " + profile.patientCode, { entity: profile.patientCode, count: ok });
                    }
                    docProgress(failed ? (ok + " uploaded, " + failed + " failed.") : ("Done. " + ok + " file" + (ok === 1 ? "" : "s") + " uploaded."), failed ? "error" : "ok");
                    btn.disabled = false;
                    btn.innerHTML = '<i class="fa-solid fa-cloud-arrow-up mr-1"></i>Upload more';
                    document.getElementById("doc-files").value = "";
                    onDocFilesChange();
                    onDocPatientChange();
                    renderRepositoryModule();
                    if (ok) showToast(ok + " document" + (ok === 1 ? "" : "s") + " uploaded for " + profile.patientCode + ".", failed ? "amber" : "emerald");
                })
                .catch(err => {
                    docProgress("Failed: " + escapeHtml(err && err.message ? err.message : String(err)), "error");
                    btn.disabled = false;
                    btn.innerHTML = '<i class="fa-solid fa-rotate-right mr-1"></i>Try Again';
                });
        }


        // ---- Drive scan: document status from what is actually in Drive ----
        let scanRunning = false;

        function openDriveScanModal() {
            if (!(canDo("repository", "edit"))) return;
            document.getElementById("scan-modal").classList.remove("hidden");
            if (scanRunning) return;
            const rows = appState.repository.slice().sort((a, b) => String(a.disease).localeCompare(String(b.disease)));
            document.getElementById("scan-disease").innerHTML = `<option value="all">All diseases</option>` + rows.map(r => {
                const i = appState.repository.indexOf(r);
                const ok = !!driveFolderIdFromUrl(r.driveUrl);
                return `<option value="${i}" ${ok ? "" : "disabled"}>${escapeHtml(r.disease)}${ok ? "" : " (no Drive folder link)"}</option>`;
            }).join("");
            const prog = document.getElementById("scan-progress");
            prog.classList.add("hidden");
            prog.innerHTML = "";
            const btn = document.getElementById("scan-run-btn");
            btn.disabled = false;
            btn.innerHTML = '<i class="fa-solid fa-magnifying-glass-chart mr-1"></i>Start Scan';
            updateDriveScanInfo();
            prepareDriveTokenClient().catch(() => {});
        }

        function closeDriveScanModal() {
            document.getElementById("scan-modal").classList.add("hidden");
        }

        function scanTargetRepos() {
            const v = document.getElementById("scan-disease").value;
            const list = v === "all" ? appState.repository.slice() : [appState.repository[Number(v)]];
            return list.filter(r => r && driveFolderIdFromUrl(r.driveUrl));
        }

        function updateDriveScanInfo() {
            const repos = scanTargetRepos();
            const profiles = (appState.patientProfiles || []).filter(p => repos.some(r => sameDisease(r.disease, p.disease)));
            const candidates = new Set();
            repos.forEach(r => patientsForDisease(r.disease).forEach(p => { if (!findPatientProfile(p.patientCode)) candidates.add(String(p.patientCode).toUpperCase()); }));
            const adopt = document.getElementById("scan-adopt").checked;
            document.getElementById("scan-info").innerHTML = profiles.length + " patient profile" + (profiles.length === 1 ? "" : "s") + " will be scanned" +
                (adopt && candidates.size ? ", plus up to " + candidates.size + " Pipeline patient" + (candidates.size === 1 ? "" : "s") + " without a profile if their folder exists" : "") + ".";
        }

        // Every child of a folder (all pages).
        function driveListChildren(token, folderId) {
            const out = [];
            const page = (pageToken) => {
                const q = "'" + folderId + "' in parents and trashed = false";
                return driveApi(token, "GET", "files?q=" + encodeURIComponent(q) +
                    "&fields=" + encodeURIComponent("nextPageToken,files(id,name,mimeType,size,createdTime,modifiedTime,webViewLink)") +
                    "&pageSize=1000&supportsAllDrives=true&includeItemsFromAllDrives=true" + (pageToken ? "&pageToken=" + encodeURIComponent(pageToken) : ""))
                    .then(res => {
                        (res.files || []).forEach(f => out.push(f));
                        return res.nextPageToken ? page(res.nextPageToken) : out;
                    });
            };
            return page(null);
        }

        // Files in a folder and the folders inside it (a few levels deep).
        function driveListFilesDeep(token, folderId, depth) {
            return driveListChildren(token, folderId).then(items => {
                const files = items.filter(f => f.mimeType !== DRIVE_FOLDER_MIME);
                const subs = depth > 0 ? items.filter(f => f.mimeType === DRIVE_FOLDER_MIME) : [];
                return subs.reduce((chain, sub) => chain.then(acc =>
                    driveListFilesDeep(token, sub.id, depth - 1).then(more => acc.concat(more))
                ), Promise.resolve(files));
            });
        }

        // Reads one profile's sub-folders and brings its document records in line with Drive.
        function scanPatientProfile(token, profile) {
            const res = { code: profile.patientCode, byCat: {}, added: 0, removed: 0, moved: 0, loose: 0, missingFolders: [] };
            return driveListChildren(token, profile.folderId).then(children => {
                const folders = children.filter(f => f.mimeType === DRIVE_FOLDER_MIME);
                res.loose = children.filter(f => f.mimeType !== DRIVE_FOLDER_MIME).length;
                const found = [];
                return PROFILE_SUBFOLDERS.reduce((chain, cat) => chain.then(() => {
                    const names = [cat].concat(PROFILE_SUBFOLDER_OLD_NAMES[cat] || []).map(n => n.toLowerCase());
                    const dirs = folders.filter(f => names.includes(String(f.name).trim().toLowerCase()));
                    if (!dirs.length) { res.missingFolders.push(cat); return; }
                    return dirs.reduce((c2, d) => c2.then(() => driveListFilesDeep(token, d.id, 3).then(files => {
                        files.forEach(f => {
                            // The blank survey copied from the template is not an uploaded survey.
                            if (f.id === profile.surveyDocId) return;
                            found.push({ cat, f });
                        });
                    })), Promise.resolve());
                }), Promise.resolve()).then(() => {
                    const code = String(profile.patientCode).toUpperCase();
                    const foundIds = new Set(found.map(x => x.f.id));
                    // Records whose file is gone from Drive.
                    const before = appState.patientDocuments.length;
                    appState.patientDocuments = appState.patientDocuments.filter(d =>
                        String(d.patientCode || "").toUpperCase() !== code || !d.driveFileId || foundIds.has(d.driveFileId));
                    res.removed = before - appState.patientDocuments.length;
                    found.forEach(({ cat, f }) => {
                        res.byCat[cat] = (res.byCat[cat] || 0) + 1;
                        const rec = appState.patientDocuments.find(d => d.driveFileId === f.id);
                        const url = f.webViewLink || ("https://drive.google.com/file/d/" + f.id + "/view");
                        if (rec) {
                            if (rec.category !== cat) { rec.category = cat; res.moved++; }
                            Object.assign(rec, { fileName: f.name, url, size: Number(f.size) || rec.size || 0, patientCode: profile.patientCode, disease: profile.disease });
                        } else {
                            appState.patientDocuments.push({
                                id: "pdoc-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7),
                                patientCode: profile.patientCode, disease: profile.disease, category: cat,
                                fileName: f.name, size: Number(f.size) || 0, mimeType: f.mimeType || "",
                                driveFileId: f.id, url,
                                uploadedAt: f.createdTime || f.modifiedTime || new Date().toISOString(),
                                uploadedBy: "Drive scan", source: "scan"
                            });
                            res.added++;
                        }
                    });
                    profile.lastScanAt = new Date().toISOString();
                    return res;
                });
            });
        }

        // A Pipeline patient's folder made earlier (or by hand) becomes their profile.
        function adoptExistingFolder(token, repo, folder) {
            const code = folder.name.trim();
            const patient = findPatient(code);
            if (!patient) return Promise.resolve(null);
            return driveListChildren(token, folder.id).then(children => {
                const survey = children.find(f => f.mimeType === DRIVE_FOLDER_MIME && String(f.name).trim().toLowerCase() === "survey");
                if (!survey) return null;
                return driveListChildren(token, survey.id).then(files => {
                    const prefix = String(patient.patientCode).toLowerCase() + " - ";
                    const tpl = surveyTemplateForDisease(patient.disease || repo.disease) || surveyTemplateForDisease(repo.disease);
                    const want = tpl ? (patient.patientCode + " - " + (tpl.title || "Survey")).toLowerCase() : null;
                    const copy = files.find(f => f.mimeType !== DRIVE_FOLDER_MIME && want && String(f.name).toLowerCase().startsWith(want)) ||
                        files.find(f => f.mimeType !== DRIVE_FOLDER_MIME && String(f.name).toLowerCase().startsWith(prefix) && /crf|survey/i.test(f.name));
                    return copy ? { id: copy.id, name: copy.name, url: copy.webViewLink || ("https://drive.google.com/file/d/" + copy.id + "/view"), template: tpl ? (tpl.title || tpl.fileName) : "" } : null;
                });
            }).then(surveyDoc => recordPatientProfile(patient.patientCode, repo.disease, folder.id, surveyDoc));
        }

        function runDriveScan() {
            if (!(canDo("repository", "edit")) || scanRunning) return;
            const repos = scanTargetRepos();
            if (!repos.length) { showToast("No disease with a Drive folder link to scan.", "amber"); return; }
            const adopt = document.getElementById("scan-adopt").checked;
            const btn = document.getElementById("scan-run-btn");
            const box = document.getElementById("scan-progress");
            const say = (msg, tone) => {
                box.classList.remove("hidden");
                box.insertAdjacentHTML("beforeend", `<div class="${tone === "error" ? "text-rose-700 font-semibold" : tone === "ok" ? "text-emerald-700 font-semibold" : tone === "warn" ? "text-amber-700" : ""}">${msg}</div>`);
                box.scrollTop = box.scrollHeight;
            };
            scanRunning = true;
            btn.disabled = true;
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i>Scanning...';
            box.innerHTML = "";
            say("Connecting to Google Drive...");
            const totals = { patients: 0, adopted: 0, files: 0, added: 0, removed: 0, moved: 0, failed: [] };

            getDriveToken().then(token => repos.reduce((chain, repo) => chain.then(() => {
                say("<strong>" + escapeHtml(repo.disease) + "</strong>");
                const parentId = driveFolderIdFromUrl(repo.driveUrl);
                // 1) link folders of Pipeline patients that have no profile yet
                const adoptStep = !adopt ? Promise.resolve() : driveListChildren(token, parentId).then(items => {
                    const folders = items.filter(f => f.mimeType === DRIVE_FOLDER_MIME);
                    const wanted = patientsForDisease(repo.disease).filter(p => !findPatientProfile(p.patientCode));
                    return wanted.reduce((c, p) => c.then(() => {
                        const folder = folders.find(f => String(f.name).trim().toUpperCase() === String(p.patientCode).toUpperCase());
                        if (!folder) return;
                        return adoptExistingFolder(token, repo, folder).then(prof => {
                            if (prof) { totals.adopted++; say("&nbsp;&nbsp;➕ linked existing folder " + escapeHtml(p.patientCode)); }
                        });
                    }), Promise.resolve());
                });
                // 2) scan every profile of this disease
                return adoptStep.then(() => {
                    const profiles = (appState.patientProfiles || []).filter(p => sameDisease(p.disease, repo.disease) && p.folderId)
                        .sort((a, b) => String(a.patientCode).localeCompare(String(b.patientCode), undefined, { numeric: true, sensitivity: "base" }));
                    if (!profiles.length) { say("&nbsp;&nbsp;No patient profiles.", "warn"); return; }
                    return profiles.reduce((c, prof, i) => c.then(() => {
                        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i>Scanning ' + escapeHtml(prof.patientCode) + "...";
                        return scanPatientProfile(token, prof).then(r => {
                            totals.patients++;
                            const n = Object.values(r.byCat).reduce((a, b) => a + b, 0);
                            totals.files += n; totals.added += r.added; totals.removed += r.removed; totals.moved += r.moved;
                            const types = PROFILE_SUBFOLDERS.filter(c => r.byCat[c]);
                            say("&nbsp;&nbsp;<span class=\"text-emerald-700\">✓</span> <strong>" + escapeHtml(r.code) + "</strong> — " +
                                (n ? n + " file" + (n === 1 ? "" : "s") + " (" + types.length + "/" + PROFILE_SUBFOLDERS.length + " types)" : "no documents") +
                                (r.added ? ", " + r.added + " new" : "") + (r.removed ? ", " + r.removed + " removed" : "") + (r.moved ? ", " + r.moved + " moved" : "") +
                                (r.loose ? ' <span class="text-amber-700">· ' + r.loose + " file(s) outside the sub-folders not counted</span>" : "") +
                                (r.missingFolders.length ? ' <span class="text-amber-700">· missing folder(s): ' + r.missingFolders.map(escapeHtml).join(", ") + "</span>" : ""));
                            // Save as we go, so a long scan keeps its progress.
                            if ((i + 1) % 10 === 0) saveToLocalStorage();
                        }).catch(err => {
                            totals.failed.push(prof.patientCode);
                            say("&nbsp;&nbsp;✗ <strong>" + escapeHtml(prof.patientCode) + "</strong> — " + escapeHtml(err && err.message ? err.message : String(err)), "error");
                        });
                    }), Promise.resolve());
                });
            }), Promise.resolve())).then(() => {
                saveToLocalStorage();
                const summary = "Scan finished: " + totals.patients + " patient" + (totals.patients === 1 ? "" : "s") + " scanned, " +
                    totals.files + " document" + (totals.files === 1 ? "" : "s") + " found (" + totals.added + " newly recorded" +
                    (totals.removed ? ", " + totals.removed + " removed" : "") + (totals.moved ? ", " + totals.moved + " moved" : "") + ")" +
                    (totals.adopted ? ", " + totals.adopted + " existing folder" + (totals.adopted === 1 ? "" : "s") + " linked" : "") +
                    (totals.failed.length ? ". Failed: " + totals.failed.join(", ") : ".");
                say(summary, totals.failed.length ? "error" : "ok");
                logAudit("Patient Repository", "Scan", summary, { entity: repos.length === 1 ? repos[0].disease : "All diseases", count: totals.patients });
                showToast("Drive scan finished: " + totals.files + " documents found.", totals.failed.length ? "amber" : "emerald");
            }).catch(err => {
                saveToLocalStorage();
                say("Failed: " + escapeHtml(err && err.message ? err.message : String(err)), "error");
            }).then(() => {
                scanRunning = false;
                btn.disabled = false;
                btn.innerHTML = '<i class="fa-solid fa-rotate-right mr-1"></i>Scan Again';
                renderRepositoryModule();
                updateDriveScanInfo();
            });
        }

        // ---- Delete one patient profile (Patients Repository row) ----
        function openDeletePatientProfile(code) {
            if (!(canDo("repository", "delete"))) return;
            const p = findPatientProfile(code);
            if (!p) return;
            const docs = docsForPatient(code).length;
            let linked = 0;
            Object.values((appState.recruitment && appState.recruitment.sheets) || {}).forEach(sh => (sh.cases || []).forEach(c => { if (c && c.profileUrl === p.url) linked++; }));
            modalContext = { type: "deleteProfile", code: p.patientCode };
            document.getElementById("record-modal-title").innerText = "Delete Patient Profile \u2014 " + p.patientCode;
            document.getElementById("record-modal-fields").innerHTML = `
                <div class="sm:col-span-2 border border-rose-200 bg-rose-50 rounded-xl p-3 text-xs text-rose-900 space-y-1">
                    <div>This removes <strong>${escapeHtml(p.patientCode)}</strong>'s profile from the Patients Repository: its folder and survey links${docs ? " and " + docs + " document record" + (docs === 1 ? "" : "s") : ""}.</div>
                    <div>The patient stays in the Patients Pipeline and keeps any recruitment case. You can create the profile again at any time.</div>
                </div>
                <label class="sm:col-span-2 flex items-start gap-2 text-xs">
                    <input type="checkbox" name="clearLink" ${linked ? "checked" : "disabled"} class="mt-0.5">
                    <span><strong>Clear the Patient Profile link</strong> on ${linked} recruitment case${linked === 1 ? "" : "s"} of this patient.</span>
                </label>
                <label class="sm:col-span-2 flex items-start gap-2 text-xs">
                    <input type="checkbox" name="trashFolder" class="mt-0.5" ${p.folderId ? "" : "disabled"}>
                    <span><strong>Also move the folder to the Google Drive trash</strong> (with its sub-folders, survey and files; restorable for 30 days).
                    <span class="block text-slate-500 mt-0.5">Leave it off to keep the folder in Drive; creating the profile again will re-use it.</span></span>
                </label>
                <div id="delete-profile-progress" class="sm:col-span-2 hidden border border-blue-200 bg-blue-50 rounded-xl p-3 text-[11px] text-blue-900"></div>`;
            document.getElementById("record-modal").classList.remove("hidden");
            prepareDriveTokenClient().catch(() => {});
        }

        function runDeletePatientProfile(form) {
            const code = modalContext.code;
            const p = findPatientProfile(code);
            if (!p) { closeRecordModal(); return; }
            const clearLink = !!(form.querySelector('[name="clearLink"]') || {}).checked;
            const trash = !!(form.querySelector('[name="trashFolder"]') || {}).checked;
            const box = document.getElementById("delete-profile-progress");
            const finish = () => {
                let cleared = 0;
                if (clearLink) {
                    Object.values((appState.recruitment && appState.recruitment.sheets) || {}).forEach(sh => (sh.cases || []).forEach(c => {
                        if (c && c.profileUrl === p.url) { c.profileUrl = null; cleared++; }
                    }));
                }
                const up = String(p.patientCode).toUpperCase();
                const docCount = appState.patientDocuments.filter(d => String(d.patientCode || "").toUpperCase() === up).length;
                appState.patientDocuments = appState.patientDocuments.filter(d => String(d.patientCode || "").toUpperCase() !== up);
                appState.patientProfiles = appState.patientProfiles.filter(x => String(x.patientCode || "").toUpperCase() !== up);
                saveToLocalStorage();
                logAudit("Patient Repository", "Delete", "Deleted patient profile " + p.patientCode + " (" + (p.disease || "") + ")" +
                    (docCount ? ", " + docCount + " document record(s)" : "") + (cleared ? ", " + cleared + " recruitment link(s) cleared" : "") +
                    (trash ? ", folder moved to Drive trash" : ""), { entity: p.patientCode });
                closeRecordModal();
                renderRepositoryModule();
                showToast("Patient profile " + p.patientCode + " deleted.", "emerald");
            };
            if (!trash || !p.folderId) { finish(); return; }
            box.classList.remove("hidden");
            box.innerHTML = "Moving the folder to the Google Drive trash...";
            getDriveToken()
                .then(token => driveApi(token, "PATCH", "files/" + p.folderId + "?supportsAllDrives=true&fields=id", { trashed: true }))
                .then(finish)
                .catch(err => {
                    box.className = "sm:col-span-2 border border-rose-200 bg-rose-50 rounded-xl p-3 text-[11px] text-rose-800 font-semibold";
                    box.innerHTML = "Could not move the folder to the trash: " + escapeHtml(err && err.message ? err.message : String(err)) + ". Nothing was deleted \u2014 untick the Drive option or try again.";
                });
        }

        // ---- Reset (Administration, Admin only) ----
        function openRepositoryResetModal() {
            if (!(canDo("admin", "delete") && canDo("repository", "delete"))) { showToast("Your role cannot reset the Patient Repository.", "rose"); return; }
            const profiles = appState.patientProfiles || [];
            const docs = appState.patientDocuments || [];
            const urls = new Set(profiles.map(p => p.url).filter(Boolean));
            let linked = 0;
            Object.values((appState.recruitment && appState.recruitment.sheets) || {}).forEach(sh => (sh.cases || []).forEach(c => { if (c && urls.has(c.profileUrl)) linked++; }));
            modalContext = { type: "resetRepository" };
            document.getElementById("record-modal-title").innerText = "Reset Patient Repository";
            document.getElementById("record-modal-fields").innerHTML = `
                <div class="sm:col-span-2 border border-rose-200 bg-rose-50 rounded-xl p-3 text-xs text-rose-900 space-y-1">
                    <div class="font-bold">This will clear:</div>
                    <div>\u2022 ${profiles.length} patient profile${profiles.length === 1 ? "" : "s"} (folder and survey links)</div>
                    <div>\u2022 ${docs.length} uploaded-document record${docs.length === 1 ? "" : "s"}</div>
                    <div class="font-bold pt-1">Kept unchanged:</div>
                    <div>\u2022 ${appState.repository.length} disease profile${appState.repository.length === 1 ? "" : "s"} and the disease folders in Google Drive</div>
                    <div>\u2022 Patients Pipeline, Recruitment cases, Survey Templates</div>
                </div>
                <label class="sm:col-span-2 flex items-start gap-2 text-xs">
                    <input type="checkbox" name="clearRecruitmentLinks" checked class="mt-0.5">
                    <span><strong>Also clear the Patient Profile link</strong> on ${linked} recruitment case${linked === 1 ? "" : "s"} that point${linked === 1 ? "s" : ""} to these profiles. Links typed by hand to other folders are kept.</span>
                </label>
                <label class="sm:col-span-2 flex items-start gap-2 text-xs">
                    <input type="checkbox" name="trashDriveFolders" class="mt-0.5">
                    <span><strong>Also move the ${profiles.length} patient folder${profiles.length === 1 ? "" : "s"} to the Google Drive trash</strong> (with their sub-folders, surveys and uploaded files). The disease folders themselves are not touched. Items stay restorable from Drive's Trash for 30 days.
                    <span class="block text-slate-500 mt-0.5">If you leave this off, the patient folders stay in Drive, and creating a profile again for the same patient re-uses its existing folder.</span></span>
                </label>
                <div class="sm:col-span-2">
                    <label class="block font-bold text-slate-700 mb-1">Type <span class="font-mono text-rose-700">RESET</span> to confirm</label>
                    <input type="text" name="confirmText" class="table-input font-mono" autocomplete="off" placeholder="RESET">
                </div>
                <div id="reset-progress" class="sm:col-span-2 hidden border border-blue-200 bg-blue-50 rounded-xl p-3 text-[11px] text-blue-900 space-y-1"></div>
            `;
            document.getElementById("record-modal").classList.remove("hidden");
            prepareDriveTokenClient().catch(() => {});
        }

        function runRepositoryReset(form) {
            if (!(canDo("admin", "delete") && canDo("repository", "delete"))) return;
            if (String(form.querySelector('[name="confirmText"]').value || "").trim().toUpperCase() !== "RESET") {
                showToast("Type RESET to confirm.", "amber");
                return;
            }
            const clearLinks = form.querySelector('[name="clearRecruitmentLinks"]').checked;
            const trash = form.querySelector('[name="trashDriveFolders"]').checked;
            const profiles = (appState.patientProfiles || []).slice();
            const docCount = (appState.patientDocuments || []).length;
            const box = document.getElementById("reset-progress");
            const say = (msg, tone) => {
                box.classList.remove("hidden");
                box.insertAdjacentHTML("beforeend", `<div class="${tone === "error" ? "text-rose-700 font-semibold" : tone === "ok" ? "text-emerald-700 font-semibold" : ""}">${msg}</div>`);
            };
            const submitBtn = form.querySelector('[type="submit"]');
            if (submitBtn) submitBtn.disabled = true;

            const finish = (trashed, trashFailed) => {
                const urls = new Set(profiles.map(p => p.url).filter(Boolean));
                let cleared = 0;
                if (clearLinks) {
                    Object.values((appState.recruitment && appState.recruitment.sheets) || {}).forEach(sh => (sh.cases || []).forEach(c => {
                        if (c && urls.has(c.profileUrl)) { c.profileUrl = null; cleared++; }
                    }));
                }
                appState.patientProfiles = [];
                appState.patientDocuments = [];
                saveToLocalStorage();
                logAudit("Administration", "Reset", "Reset Patient Repository: " + profiles.length + " profiles and " + docCount + " document records cleared" +
                    (clearLinks ? ", " + cleared + " recruitment links cleared" : "") +
                    (trash ? ", " + trashed + " Drive folders moved to trash" + (trashFailed ? " (" + trashFailed + " failed)" : "") : ""), { entity: "Patient Repository" });
                say("Done. Patient profiles and document records cleared" + (clearLinks ? "; " + cleared + " recruitment link(s) cleared" : "") + ".", "ok");
                showToast("Patient Repository reset.", trashFailed ? "amber" : "emerald");
                if (submitBtn) submitBtn.disabled = false;
                updateHomeSummaryCounts();
                setTimeout(() => { closeRecordModal(); }, trashFailed ? 4000 : 1500);
            };

            if (!trash || !profiles.length) { finish(0, 0); return; }
            say("Connecting to Google Drive...");
            let token, trashed = 0, failed = 0;
            getDriveToken().then(t => {
                token = t;
                return profiles.reduce((chain, p) => chain.then(() => {
                    if (!p.folderId) return;
                    return driveApi(token, "PATCH", "files/" + p.folderId + "?supportsAllDrives=true&fields=id", { trashed: true })
                        .then(() => { trashed++; say("&nbsp;&nbsp;\u2713 " + escapeHtml(p.patientCode) + " moved to trash"); })
                        .catch(err => { failed++; say("&nbsp;&nbsp;\u2717 " + escapeHtml(p.patientCode) + ": " + escapeHtml(err.message || String(err)), "error"); });
                }), Promise.resolve());
            }).then(() => finish(trashed, failed)).catch(err => {
                say("Google Drive step failed: " + escapeHtml(err && err.message ? err.message : String(err)) + ". Nothing was cleared \u2014 fix this and try again, or untick the Drive option.", "error");
                if (submitBtn) submitBtn.disabled = false;
            });
        }

        // ---- Dashboard ----
        function renderRepositoryDashboard() {
            const repos = appState.repository.slice().sort((a, b) => String(a.disease).localeCompare(String(b.disease)));
            const profiles = appState.patientProfiles || [];
            const docs = appState.patientDocuments || [];
            const withLink = repos.filter(r => driveFolderIdFromUrl(r.driveUrl)).length;
            const rows = repos.map(r => {
                const pts = patientsForDisease(r.disease);
                const prof = profiles.filter(p => sameDisease(p.disease, r.disease));
                const codes = new Set(prof.map(p => String(p.patientCode).toUpperCase()));
                const covered = pts.filter(p => codes.has(String(p.patientCode).toUpperCase())).length;
                return {
                    disease: r.disease, link: !!driveFolderIdFromUrl(r.driveUrl), patients: pts.length,
                    profiles: prof.length, covered,
                    surveys: prof.filter(p => p.surveyUrl).length,
                    documents: docs.filter(d => sameDisease(d.disease, r.disease)).length
                };
            });
            const pipelineInScope = new Set();
            rows.forEach(r => patientsForDisease(r.disease).forEach(p => pipelineInScope.add(String(p.patientCode).toUpperCase())));
            const profiledCodes = new Set(profiles.map(p => String(p.patientCode).toUpperCase()));
            const withoutProfile = Array.from(pipelineInScope).filter(c => !profiledCodes.has(c)).length;
            const kpi = (label, value, sub, color) => `<div class="bg-white rounded-2xl shadow-sm border border-slate-200 p-4">
                <div class="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">${label}</div>
                <div class="text-2xl font-extrabold ${color} mt-1">${value}</div>
                <div class="text-[11px] text-slate-500 mt-0.5">${sub}</div></div>`;
            document.getElementById("repo-kpis").innerHTML =
                kpi("Disease Profiles", repos.length, withLink + " with a Drive folder link", "text-slate-900") +
                kpi("Patient Profiles", profiles.length, "folders created in Drive", "text-emerald-600") +
                kpi("Without Profile", withoutProfile, "pipeline patients still to create", withoutProfile ? "text-amber-600" : "text-slate-900") +
                kpi("Survey Documents", profiles.filter(p => p.surveyUrl).length, "copied into Survey folders", "text-blue-600") +
                kpi("Uploaded Documents", docs.length, fmtBytes(docs.reduce((a, d) => a + (Number(d.size) || 0), 0)) + " in total", "text-indigo-600");

            document.getElementById("repo-coverage-tbody").innerHTML = rows.length ? rows.map(r => {
                const pct = r.patients ? Math.round(r.covered / r.patients * 100) : 0;
                return `<tr>
                    <td class="px-4 py-2 font-semibold text-slate-800">${escapeHtml(r.disease)}</td>
                    <td class="px-4 py-2">${r.link ? '<span class="text-emerald-700 font-semibold">Set</span>' : '<span class="text-rose-600 font-semibold">Missing</span>'}</td>
                    <td class="px-4 py-2 text-right">${r.patients}</td>
                    <td class="px-4 py-2 text-right font-bold">${r.profiles}</td>
                    <td class="px-4 py-2"><div class="flex items-center gap-2"><div class="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden"><div class="h-2 bg-emerald-500" style="width:${pct}%"></div></div><span class="text-[11px] font-bold text-slate-600 w-9 text-right">${pct}%</span></div></td>
                    <td class="px-4 py-2 text-right">${r.surveys}</td>
                    <td class="px-4 py-2 text-right">${r.documents}</td>
                </tr>`;
            }).join("") : `<tr><td colspan="7" class="px-4 py-6 text-center text-slate-400">No disease profiles yet.</td></tr>`;

            const recent = docs.slice().sort((a, b) => String(b.uploadedAt).localeCompare(String(a.uploadedAt))).slice(0, 10);
            document.getElementById("repo-recent-tbody").innerHTML = recent.length ? recent.map(d => `<tr>
                    <td class="px-4 py-2 text-slate-500 whitespace-nowrap">${escapeHtml(fmtDateShort(d.uploadedAt))}</td>
                    <td class="px-4 py-2 font-mono font-bold">${escapeHtml(d.patientCode)}</td>
                    <td class="px-4 py-2">${escapeHtml(d.category)}</td>
                    <td class="px-4 py-2"><a href="${escapeAttr(d.url)}" target="_blank" rel="noopener" class="text-blue-700 hover:underline">${escapeHtml(d.fileName)}</a></td>
                    <td class="px-4 py-2 text-slate-500">${escapeHtml(d.uploadedBy || "")}</td>
                </tr>`).join("") : `<tr><td colspan="5" class="px-4 py-6 text-center text-slate-400">No documents uploaded yet.</td></tr>`;

            if (typeof Chart === "undefined") return;
            destroyChart("repoCoverage");
            const c1 = document.getElementById("chart-repo-coverage");
            if (c1) {
                charts.repoCoverage = new Chart(c1.getContext("2d"), {
                    type: "bar",
                    data: {
                        labels: rows.map(r => r.disease),
                        datasets: [
                            { label: "Pipeline patients", data: rows.map(r => r.patients), backgroundColor: "#cbd5e1", borderRadius: 4 },
                            { label: "With profile", data: rows.map(r => r.covered), backgroundColor: "#10b981", borderRadius: 4 }
                        ]
                    },
                    options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true, ticks: { precision: 0 } } }, plugins: { legend: { position: "bottom" } } }
                });
            }
            destroyChart("repoDocs");
            const c2 = document.getElementById("chart-repo-docs");
            if (c2) {
                charts.repoDocs = new Chart(c2.getContext("2d"), {
                    type: "bar",
                    data: {
                        labels: PROFILE_SUBFOLDERS,
                        datasets: [{ label: "Documents", data: PROFILE_SUBFOLDERS.map(c => docs.filter(d => d.category === c).length), backgroundColor: "#3b82f6", borderRadius: 4 }]
                    },
                    options: { indexAxis: "y", responsive: true, maintainAspectRatio: false, scales: { x: { beginAtZero: true, ticks: { precision: 0 } } }, plugins: { legend: { display: false } } }
                });
            }
        }

