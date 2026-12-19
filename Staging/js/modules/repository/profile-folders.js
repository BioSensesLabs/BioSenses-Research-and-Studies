        // ==================== PATIENT PROFILE FOLDERS (Google Drive) ====================
        // "Create Patient Profile" makes <Disease folder>/<Patient Code>/ with the standard
        // sub-folders, then stores the folder link (in Firebase, with everything else) so
        // Patient Recruitment fills "Patient Profile" for that code automatically.
        const PROFILE_SUBFOLDERS = ["BioSenses Lab Report", "Doctor Diagnosis Report", "ICF", "Imaging Report", "Lab History Report", "Survey"];
        // Sub-folders that had another name in earlier profiles; renamed in Drive when met.
        const PROFILE_SUBFOLDER_OLD_NAMES = { "ICF": ["ICT"] };
        const DRIVE_FOLDER_MIME = "application/vnd.google-apps.folder";
        let profileRepoIdx = null;
        let profileModalSession = 0;
        let driveTokenCache = null;

        function driveFolderIdFromUrl(url) {
            const t = String(url || "").trim();
            let m = t.match(/\/folders\/([A-Za-z0-9_-]{10,})/) || t.match(/[?&]id=([A-Za-z0-9_-]{10,})/);
            if (m) return m[1];
            return /^[A-Za-z0-9_-]{20,}$/.test(t) ? t : null;
        }

        function driveFolderUrl(id) {
            return "https://drive.google.com/drive/folders/" + id;
        }

        function findPatientProfile(code) {
            const c = String(code || "").trim().toUpperCase();
            if (!c) return null;
            return (appState.patientProfiles || []).find(p => String(p.patientCode || "").toUpperCase() === c) || null;
        }

        function patientsForDisease(disease) {
            const w = normText(disease);
            return (appState.patients || [])
                .filter(p => p && p.patientCode && patientDiseases(p).some(d => normText(d) === w))
                .sort((a, b) => String(a.patientCode).localeCompare(String(b.patientCode), undefined, { numeric: true, sensitivity: "base" }));
        }

        // Disease options for the Patients Repository forms: every disease profile, with
        // the ones lacking a usable Drive folder link shown but not selectable.
        function repoDiseaseOptionsHtml(selected) {
            const rows = appState.repository.slice().sort((a, b) => String(a.disease).localeCompare(String(b.disease)));
            return `<option value="">${rows.length ? "-- Select Disease --" : "-- Add a disease profile in Diseases Repository first --"}</option>` +
                rows.map(r => {
                    const idx = appState.repository.indexOf(r);
                    const ok = !!driveFolderIdFromUrl(r.driveUrl);
                    return `<option value="${idx}" ${String(idx) === String(selected) ? "selected" : ""} ${ok ? "" : "disabled"}>${escapeHtml(r.disease || "\u2014")}${ok ? "" : " (no Drive folder link)"}</option>`;
                }).join("");
        }

        function repoIdxForDisease(disease) {
            const i = appState.repository.findIndex(r => sameDisease(r.disease, disease) && driveFolderIdFromUrl(r.driveUrl));
            return i >= 0 ? i : null;
        }

        // presetIdx: repository row; presetCode: patient to pre-select.
        function openCreateProfileModal(presetIdx = null, presetCode = "") {
            if (!(canDo("repository", "add"))) return;
            // A bulk run still going (form was closed): show it instead of starting over.
            if (profileRunning) { document.getElementById("profile-modal").classList.remove("hidden"); return; }
            profileModalSession++;
            profileRepoIdx = presetIdx !== null && appState.repository[presetIdx] && driveFolderIdFromUrl(appState.repository[presetIdx].driveUrl) ? presetIdx : null;
            document.getElementById("profile-disease").innerHTML = repoDiseaseOptionsHtml(profileRepoIdx);
            document.getElementById("profile-subfolders").innerHTML = PROFILE_SUBFOLDERS.map(f => `<div><i class="fa-regular fa-folder text-slate-400 mr-1"></i>${escapeHtml(f)}</div>`).join("") +
                `<div id="profile-survey-preview" class="pl-5"></div>`;
            const prog = document.getElementById("profile-progress");
            prog.classList.add("hidden");
            prog.innerHTML = "";
            profileRunning = false;
            onProfileDiseaseChange(presetCode);
            document.getElementById("profile-modal").classList.remove("hidden");
            // Get Google sign-in ready now, so clicking Create can open its window at once.
            prepareDriveTokenClient().catch(() => {});
        }

        // Patients picked in the Create Patient Profile form (codes, upper-case).
        let profileSelected = new Set();
        let profileRunning = false;

        function onProfileDiseaseChange(presetCode) {
            const dSel = document.getElementById("profile-disease");
            profileRepoIdx = dSel.value === "" ? null : Number(dSel.value);
            const repo = appState.repository[profileRepoIdx];
            document.getElementById("profile-modal-sub").innerHTML = repo
                ? "Folders are created inside the <strong>" + escapeHtml(repo.disease) + "</strong> Drive folder."
                : "Choose the disease, then tick one or more patients.";
            profileSelected = new Set();
            if (repo && typeof presetCode === "string" && presetCode) profileSelected.add(presetCode.toUpperCase());
            const search = document.getElementById("profile-patient-search");
            if (search) search.value = "";
            renderProfilePatientList();
        }

        function profileCandidates() {
            const repo = appState.repository[profileRepoIdx];
            return repo ? patientsForDisease(repo.disease) : [];
        }

        function renderProfilePatientList() {
            const box = document.getElementById("profile-patient-list");
            const repo = appState.repository[profileRepoIdx];
            const search = document.getElementById("profile-patient-search");
            if (search) search.disabled = !repo;
            if (!repo) {
                box.innerHTML = `<div class="px-3 py-3 text-[11px] text-slate-400">Select a disease first.</div>`;
                updateProfileSelectionInfo();
                return;
            }
            const q = (search && search.value || "").toLowerCase().trim();
            const all = profileCandidates();
            const shown = all.filter(p => !q || [p.patientCode, p.patientName].some(v => String(v || "").toLowerCase().includes(q)));
            box.innerHTML = !all.length
                ? `<div class="px-3 py-3 text-[11px] text-slate-400">No patients with this disease in the Patients Pipeline.</div>`
                : !shown.length
                    ? `<div class="px-3 py-3 text-[11px] text-slate-400">No patients match \u201c${escapeHtml(q)}\u201d.</div>`
                    : shown.map(p => {
                        const code = String(p.patientCode);
                        const has = findPatientProfile(code);
                        const on = profileSelected.has(code.toUpperCase());
                        return `<label class="flex items-center gap-2.5 px-3 py-2 cursor-pointer hover:bg-slate-50 ${on ? "bg-emerald-50/60" : ""}">
                            <input type="checkbox" class="w-4 h-4 accent-emerald-600" ${on ? "checked" : ""} ${profileRunning ? "disabled" : ""} onchange="toggleProfilePatient(${escapeAttr(JSON.stringify(code))}, this.checked)">
                            <span class="font-mono text-xs font-bold text-slate-900">${escapeHtml(code)}</span>
                            <span class="text-xs text-slate-600 truncate flex-1">${escapeHtml(p.patientName || "")}</span>
                            ${has ? `<span class="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-1.5 py-0.5 whitespace-nowrap">profile exists</span>` : ""}
                        </label>`;
                    }).join("");
            updateProfileSelectionInfo();
        }

        function toggleProfilePatient(code, on) {
            const k = String(code).toUpperCase();
            if (on) profileSelected.add(k); else profileSelected.delete(k);
            renderProfilePatientList();
        }

        // "missing": every listed patient without a profile (respects the search box).
        function selectProfilePatients(mode) {
            if (profileRunning) return;
            if (mode === "none") profileSelected = new Set();
            else {
                const q = (document.getElementById("profile-patient-search").value || "").toLowerCase().trim();
                profileCandidates()
                    .filter(p => !q || [p.patientCode, p.patientName].some(v => String(v || "").toLowerCase().includes(q)))
                    .filter(p => !findPatientProfile(p.patientCode))
                    .forEach(p => profileSelected.add(String(p.patientCode).toUpperCase()));
            }
            renderProfilePatientList();
        }

        function selectedProfileCodes() {
            // In the listed order, original spelling.
            return profileCandidates().map(p => String(p.patientCode)).filter(c => profileSelected.has(c.toUpperCase()));
        }

        function closeCreateProfileModal() {
            document.getElementById("profile-modal").classList.add("hidden");
            profileRepoIdx = null;
        }

        function updateProfileSelectionInfo() {
            const repo = appState.repository[profileRepoIdx] || {};
            const codes = selectedProfileCodes();
            const n = codes.length;
            const existing = codes.filter(c => findPatientProfile(c)).length;
            document.getElementById("profile-selected-count").innerText = n ? n + " selected" : "";
            const shown = codes.slice(0, 3).join(", ") + (n > 3 ? " (+" + (n - 3) + " more)" : "");
            document.getElementById("profile-folder-preview").textContent = (repo.disease || "Disease") + " / " + (n ? shown : "<Patient Code>");
            const prev = document.getElementById("profile-survey-preview");
            if (prev) {
                const missing = codes.filter(c => {
                    const pt = findPatient(c) || {};
                    return !(surveyTemplateForDisease(pt.disease || repo.disease) || surveyTemplateForDisease(repo.disease));
                });
                const tpl = surveyTemplateForDisease(repo.disease);
                prev.innerHTML = !n ? (tpl ? `<i class="fa-regular fa-file-word text-blue-600 mr-1"></i>&lt;Patient Code&gt; - ${escapeHtml(tpl.title || "Survey")}` : "")
                    : !missing.length
                        ? `<i class="fa-regular fa-file-word text-blue-600 mr-1"></i>Survey document from the patient's disease template`
                        : `<span class="text-amber-700"><i class="fa-solid fa-triangle-exclamation mr-1"></i>No survey template for ${missing.length} of ${n} patient${n === 1 ? "" : "s"} \u2014 their survey is skipped</span>`;
            }
            const note = document.getElementById("profile-patient-note");
            note.innerHTML = existing
                ? `${existing} selected patient${existing === 1 ? " already has" : "s already have"} a profile: the folder is re-used and anything missing is added.`
                : "Only patients tagged with this disease in the Patients Pipeline are listed.";
            const btn = document.getElementById("profile-create-btn");
            if (btn && !profileRunning) {
                btn.disabled = !n;
                btn.innerHTML = '<i class="fa-solid fa-folder-plus mr-1"></i>' + (n > 1 ? "Create " + n + " Patient Profiles" : "Create Patient Profile");
            }
        }

        // Kept for callers from earlier versions.
        function onProfilePatientChange() { updateProfileSelectionInfo(); }

        function profileProgress(msg, tone) {
            const box = document.getElementById("profile-progress");
            box.classList.remove("hidden");
            const color = tone === "error" ? "text-rose-700 font-semibold" : tone === "ok" ? "text-emerald-700 font-semibold" : "";
            box.insertAdjacentHTML("beforeend", `<div class="${color}">${msg}</div>`);
        }

        function loadGoogleIdentity() {
            if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
            if (window.__gisLoading) return window.__gisLoading;
            window.__gisLoading = new Promise((resolve, reject) => {
                const sc = document.createElement("script");
                sc.src = "https://accounts.google.com/gsi/client";
                sc.async = true;
                sc.onload = () => resolve();
                sc.onerror = () => { window.__gisLoading = null; reject(new Error("Could not load Google sign-in.")); };
                document.head.appendChild(sc);
            });
            return window.__gisLoading;
        }

        // Google sign-in for Drive. The token client is prepared when the form opens, so
        // the sign-in popup can open directly inside the click: browsers block popups
        // opened after a delay (e.g. after downloading Google's script on first use).
        let driveTokenClient = null;
        let driveTokenClientId = "";
        let driveTokenPending = null;

        function driveSignInError(kind, detail) {
            const map = {
                popup_failed_to_open: "The browser blocked the Google sign-in window. Allow popups for this site (icon at the right of the address bar), then try again.",
                popup_closed: "The Google sign-in window was closed before sign-in finished. If it showed an error (for example \u201cError 400: origin_mismatch\u201d or \u201cAccess blocked\u201d), that setting must be fixed in Google Cloud; otherwise try again and complete the sign-in.",
                access_denied: "Drive access was not allowed. Click Try Again and press \u201cAllow\u201d / \u201cContinue\u201d on the Google screen.",
                no_client: "No Google OAuth Client ID is set. An Admin can add it in Administration \u2192 System Configuration."
            };
            return new Error((map[kind] || ("Google sign-in failed (" + kind + ").")) + (detail ? " [" + detail + "]" : ""));
        }

        function prepareDriveTokenClient() {
            const clientId = String(appState.config.googleClientId || "").trim();
            if (!clientId) return Promise.resolve(null);
            return loadGoogleIdentity().then(() => {
                if (driveTokenClient && driveTokenClientId === clientId) return driveTokenClient;
                driveTokenClientId = clientId;
                driveTokenClient = google.accounts.oauth2.initTokenClient({
                    client_id: clientId,
                    scope: "https://www.googleapis.com/auth/drive",
                    callback: (resp) => {
                        const pending = driveTokenPending;
                        driveTokenPending = null;
                        if (!pending) return;
                        if (!resp || resp.error || !resp.access_token) {
                            pending.reject(driveSignInError((resp && resp.error) || "unknown", resp && resp.error_description));
                            return;
                        }
                        driveTokenCache = { token: resp.access_token, expires: Date.now() + (Number(resp.expires_in) || 3600) * 1000 };
                        pending.resolve(resp.access_token);
                    },
                    error_callback: (err) => {
                        const pending = driveTokenPending;
                        driveTokenPending = null;
                        if (pending) pending.reject(driveSignInError((err && err.type) || "popup_closed"));
                    }
                });
                return driveTokenClient;
            });
        }

        // Must be called straight from the click so the popup is allowed.
        function getDriveToken() {
            const clientId = String(appState.config.googleClientId || "").trim();
            if (!clientId) return Promise.reject(driveSignInError("no_client"));
            if (driveTokenCache && driveTokenCache.expires > Date.now() + 60000) return Promise.resolve(driveTokenCache.token);
            const ask = (client) => new Promise((resolve, reject) => {
                if (driveTokenPending) driveTokenPending.reject(new Error("Sign-in restarted."));
                driveTokenPending = { resolve, reject };
                client.requestAccessToken({ prompt: "" });
            });
            if (driveTokenClient && driveTokenClientId === clientId) return ask(driveTokenClient);
            return prepareDriveTokenClient().then(client => client ? ask(client) : Promise.reject(driveSignInError("no_client")));
        }

        function dataUrlToBytes(dataUrl) {
            const raw = String(dataUrl || "");
            const comma = raw.indexOf(",");
            if (comma < 0) throw new Error("The stored template file is damaged. Re-upload it in Survey Templates.");
            const meta = raw.slice(0, comma);
            const payload = raw.slice(comma + 1);
            const mime = (meta.match(/^data:([^;,]+)/) || [])[1] || "application/octet-stream";
            if (/;base64/i.test(meta)) {
                const bin = atob(payload);
                const bytes = new Uint8Array(bin.length);
                for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
                return { bytes, mime };
            }
            return { bytes: new TextEncoder().encode(decodeURIComponent(payload)), mime };
        }

        // Puts this patient's survey (the disease's template, as is) in the Survey folder,
        // re-using a copy that is already there.
        function ensureSurveyDocument(token, surveyFolderId, code, tpl) {
            const ext = (String(tpl.fileName || "").match(/\.[A-Za-z0-9]+$/) || [".docx"])[0];
            const name = code + " - " + (tpl.title || "Survey") + ext;
            const q = "'" + surveyFolderId + "' in parents and name = '" + name.replace(/\\/g, "\\\\").replace(/'/g, "\\'") + "' and trashed = false";
            return driveApi(token, "GET", "files?q=" + encodeURIComponent(q) + "&fields=files(id,name,webViewLink)&supportsAllDrives=true&includeItemsFromAllDrives=true&pageSize=5").then(res => {
                const hit = res && Array.isArray(res.files) && res.files[0];
                if (hit) return { id: hit.id, name, url: hit.webViewLink || ("https://drive.google.com/file/d/" + hit.id + "/view"), created: false };
                const { bytes, mime } = dataUrlToBytes(tpl.dataUrl);
                const boundary = "axiom" + Date.now();
                const meta = { name, parents: [surveyFolderId], mimeType: tpl.mimeType || mime };
                const body = new Blob([
                    "--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + JSON.stringify(meta) + "\r\n",
                    "--" + boundary + "\r\nContent-Type: " + (tpl.mimeType || mime) + "\r\n\r\n",
                    bytes,
                    "\r\n--" + boundary + "--"
                ]);
                return fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,webViewLink", {
                    method: "POST",
                    headers: { Authorization: "Bearer " + token, "Content-Type": "multipart/related; boundary=" + boundary },
                    body
                }).then(r => r.json().catch(() => ({})).then(j => {
                    if (!r.ok) {
                        if (r.status === 401) driveTokenCache = null;
                        throw new Error("Survey upload failed: " + ((j && j.error && j.error.message) || ("HTTP " + r.status)));
                    }
                    return { id: j.id, name, url: j.webViewLink || ("https://drive.google.com/file/d/" + j.id + "/view"), created: true };
                }));
            });
        }

        function driveApi(token, method, path, body) {
            return fetch("https://www.googleapis.com/drive/v3/" + path, {
                method,
                headers: Object.assign({ Authorization: "Bearer " + token }, body ? { "Content-Type": "application/json" } : {}),
                body: body ? JSON.stringify(body) : undefined
            }).then(r => r.json().catch(() => ({})).then(j => {
                if (!r.ok) {
                    if (r.status === 401) driveTokenCache = null;
                    const msg = (j && j.error && j.error.message) || ("HTTP " + r.status);
                    throw new Error(r.status === 404 ? "Drive folder not found or no access to it (" + msg + ")." : msg);
                }
                return j;
            }));
        }

        // Re-uses a folder of that name under the parent instead of making a duplicate.
        function ensureDriveFolder(token, parentId, name) {
            const q = "'" + parentId + "' in parents and name = '" + String(name).replace(/\\/g, "\\\\").replace(/'/g, "\\'") +
                "' and mimeType = '" + DRIVE_FOLDER_MIME + "' and trashed = false";
            const params = "files?q=" + encodeURIComponent(q) + "&fields=files(id,name)&supportsAllDrives=true&includeItemsFromAllDrives=true&pageSize=10";
            return driveApi(token, "GET", params).then(res => {
                const hit = res && Array.isArray(res.files) && res.files[0];
                if (hit) return { id: hit.id, created: false };
                return driveApi(token, "POST", "files?supportsAllDrives=true&fields=id", {
                    name: name, mimeType: DRIVE_FOLDER_MIME, parents: [parentId]
                }).then(f => ({ id: f.id, created: true }));
            });
        }

        // Like ensureDriveFolder, but a folder still carrying an old name (e.g. "ICT")
        // is renamed to the current one instead of creating a second folder.
        function ensureProfileSubfolder(token, profileFolderId, name) {
            const findByName = (n) => {
                const q = "'" + profileFolderId + "' in parents and name = '" + n.replace(/'/g, "\\'") + "' and mimeType = '" + DRIVE_FOLDER_MIME + "' and trashed = false";
                return driveApi(token, "GET", "files?q=" + encodeURIComponent(q) + "&fields=files(id,name)&supportsAllDrives=true&includeItemsFromAllDrives=true&pageSize=5")
                    .then(res => (res && Array.isArray(res.files) && res.files[0]) || null);
            };
            const olds = PROFILE_SUBFOLDER_OLD_NAMES[name] || [];
            return findByName(name).then(hit => {
                if (hit) return { id: hit.id, created: false };
                return olds.reduce((chain, old) => chain.then(found => found || findByName(old)), Promise.resolve(null)).then(oldHit => {
                    if (oldHit) {
                        return driveApi(token, "PATCH", "files/" + oldHit.id + "?supportsAllDrives=true&fields=id", { name })
                            .then(() => ({ id: oldHit.id, created: false, renamedFrom: oldHit.name }));
                    }
                    return ensureDriveFolder(token, profileFolderId, name);
                });
            });
        }

        // Creates (or completes) one patient's folder, sub-folders and survey document.
        // log(msg) receives step details; resolves with a short summary.
        function createProfileForPatient(token, repo, parentId, code, log) {
            let folderId, surveyFolderId = null, surveyDoc = null;
            const sum = { code, created: false, added: 0, survey: "none" };
            const patient = findPatient(code) || {};
            const surveyDisease = patient.disease || repo.disease;
            return ensureDriveFolder(token, parentId, code)
                .then(res => {
                    folderId = res.id;
                    sum.created = res.created;
                    log((res.created ? "Created" : "Found existing") + " folder " + escapeHtml(code) + ".");
                    // Sequential, so a failure says exactly which sub-folder is missing.
                    return PROFILE_SUBFOLDERS.reduce((chain, name) => chain.then(() =>
                        ensureProfileSubfolder(token, folderId, name).then(r => {
                            if (name === "Survey") surveyFolderId = r.id;
                            if (r.created || r.renamedFrom) sum.added++;
                            log("&nbsp;&nbsp;" + (r.created ? "+ " : "\u2713 ") + escapeHtml(name) +
                                (r.renamedFrom ? " <span class=\"text-slate-500\">(renamed from " + escapeHtml(r.renamedFrom) + ")</span>" : ""));
                        })
                    ), Promise.resolve());
                })
                .then(() => {
                    const tpl = surveyTemplateForDisease(surveyDisease) || (surveyDisease !== repo.disease ? surveyTemplateForDisease(repo.disease) : null);
                    if (!surveyFolderId) return;
                    if (!tpl) {
                        log('<span class="text-amber-700 font-semibold">No survey template with a file for ' + escapeHtml(surveyDisease || "this disease") + ' \u2014 survey skipped. Upload one in Survey Templates, then run Create again.</span>');
                        return;
                    }
                    log("Adding survey <strong>" + escapeHtml(tpl.title || tpl.fileName) + "</strong> to Survey...");
                    return ensureSurveyDocument(token, surveyFolderId, code, tpl).then(doc => {
                        surveyDoc = Object.assign({ template: tpl.title || tpl.fileName }, doc);
                        sum.survey = doc.created ? "added" : "exists";
                        log("&nbsp;&nbsp;" + (doc.created ? "+ " : "\u2713 ") + escapeHtml(doc.name));
                    });
                })
                .then(() => {
                    recordPatientProfile(code, repo.disease, folderId, surveyDoc);
                    return sum;
                });
        }

        function createPatientProfile() {
            if (!(canDo("repository", "add")) || profileRunning) return;
            const repo = appState.repository[profileRepoIdx];
            const codes = selectedProfileCodes();
            if (!repo) { showToast("Select a disease.", "amber"); return; }
            if (!codes.length) { showToast("Tick at least one patient.", "amber"); return; }
            const parentId = driveFolderIdFromUrl(repo.driveUrl);
            if (!parentId) { showToast("The Drive link for " + (repo.disease || "this disease") + " is not a Google Drive folder link. Edit it in Diseases Repository first.", "rose"); return; }

            const single = codes.length === 1;
            const btn = document.getElementById("profile-create-btn");
            profileRunning = true;
            btn.disabled = true;
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i>Creating' + (single ? "..." : " 0 / " + codes.length + "...");
            renderProfilePatientList();
            document.getElementById("profile-progress").innerHTML = "";
            profileProgress("Connecting to Google Drive...");

            const done = [], failed = [];
            const finish = () => {
                profileRunning = false;
                renderRepositoryModule();
                const surveys = done.filter(x => x.survey === "added").length;
                const noSurvey = done.filter(x => x.survey === "none").length;
                if (single && done.length) {
                    profileProgress("Done. Folder link saved and mapped to Patient Recruitment.", "ok");
                } else if (!single) {
                    profileProgress("Finished: " + done.length + " of " + codes.length + " profile" + (codes.length === 1 ? "" : "s") + " ready" +
                        " (" + done.filter(x => x.created).length + " new, " + done.filter(x => !x.created).length + " existing re-checked)" +
                        (surveys ? ", " + surveys + " survey" + (surveys === 1 ? "" : "s") + " added" : "") +
                        (noSurvey ? ", " + noSurvey + " without a survey template" : "") +
                        (failed.length ? ". Failed: " + failed.map(escapeHtml).join(", ") + " \u2014 tick them and run again." : "."), failed.length ? "error" : "ok");
                }
                // Leave the failed ones ticked so "Try Again" retries only them.
                profileSelected = new Set(failed.map(c => c.toUpperCase()));
                renderProfilePatientList();
                if (failed.length) {
                    btn.disabled = false;
                    btn.innerHTML = '<i class="fa-solid fa-rotate-right mr-1"></i>Try Again' + (failed.length > 1 ? " (" + failed.length + ")" : "");
                } else {
                    btn.disabled = true;
                    btn.innerHTML = '<i class="fa-solid fa-check mr-1"></i>' + (single ? "Created" : "All " + done.length + " created");
                }
                if (done.length) {
                    logAudit("Patient Repository", "Create", (single ? "Created patient profile for " + done[0].code : "Bulk created " + done.length + " patient profiles") + " (" + repo.disease + ")" +
                        (failed.length ? "; failed: " + failed.join(", ") : ""), { entity: repo.disease, count: done.length });
                    showToast(single ? "Patient profile created for " + done[0].code + "." : done.length + " patient profiles created" + (failed.length ? ", " + failed.length + " failed" : "") + ".", failed.length ? "amber" : "emerald");
                }
                if (single && !failed.length) {
                    const session = profileModalSession;
                    setTimeout(() => {
                        // Only close the form this run belongs to, not one opened since.
                        if (session === profileModalSession && !document.getElementById("profile-modal").classList.contains("hidden")) closeCreateProfileModal();
                    }, 1800);
                }
            };

            getDriveToken()
                .then(token => codes.reduce((chain, code, i) => chain.then(() => {
                    if (!single) {
                        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i>Creating ' + (i + 1) + " / " + codes.length + "...";
                        profileProgress("<strong>" + escapeHtml(code) + "</strong>...");
                    } else {
                        profileProgress("Creating folder <strong>" + escapeHtml(code) + "</strong>...");
                    }
                    const lineId = "pp-line-" + i;
                    const box = document.getElementById("profile-progress");
                    if (!single && box.lastElementChild) box.lastElementChild.id = lineId;
                    // Bulk: one line per patient; single: every step.
                    const log = single ? (m) => profileProgress(m) : () => {};
                    return createProfileForPatient(token, repo, parentId, code, log).then(sum => {
                        done.push(sum);
                        if (!single) {
                            const el = document.getElementById(lineId);
                            if (el) el.innerHTML = '<span class="text-emerald-700">\u2713</span> <strong>' + escapeHtml(code) + "</strong> \u2014 " +
                                (sum.created ? "folder created" : "existing folder re-checked") +
                                (sum.added && !sum.created ? ", " + sum.added + " sub-folder(s) added" : "") +
                                (sum.survey === "added" ? ", survey added" : sum.survey === "exists" ? ", survey present" : ', <span class="text-amber-700">no survey template</span>');
                        }
                    }).catch(err => {
                        failed.push(code);
                        const msg = escapeHtml(err && err.message ? err.message : String(err));
                        if (single) profileProgress("Failed: " + msg, "error");
                        else {
                            const el = document.getElementById(lineId);
                            if (el) { el.className = "text-rose-700 font-semibold"; el.innerHTML = "\u2717 <strong>" + escapeHtml(code) + "</strong> \u2014 " + msg; }
                        }
                    });
                }), Promise.resolve()))
                .then(finish)
                .catch(err => {
                    // Sign-in failed: nothing was attempted.
                    codes.forEach(c => { if (!done.some(d => d.code === c) && !failed.includes(c)) failed.push(c); });
                    profileProgress("Failed: " + escapeHtml(err && err.message ? err.message : String(err)), "error");
                    profileRunning = false;
                    profileSelected = new Set(codes.map(c => c.toUpperCase()));
                    renderProfilePatientList();
                    btn.disabled = false;
                    btn.innerHTML = '<i class="fa-solid fa-rotate-right mr-1"></i>Try Again';
                });
        }

        // Stores the link and fills it into this patient's recruitment cases that have none.
        function recordPatientProfile(code, disease, folderId, surveyDoc) {
            if (!Array.isArray(appState.patientProfiles)) appState.patientProfiles = [];
            const url = driveFolderUrl(folderId);
            const who = appState.currentUser ? appState.currentUser.username : "";
            let profile = findPatientProfile(code);
            if (profile) Object.assign(profile, { disease, folderId, url, updatedAt: new Date().toISOString(), updatedBy: who });
            else {
                profile = { patientCode: code, disease, folderId, url, createdAt: new Date().toISOString(), createdBy: who };
                appState.patientProfiles.push(profile);
            }
            if (surveyDoc) Object.assign(profile, { surveyDocId: surveyDoc.id, surveyUrl: surveyDoc.url, surveyName: surveyDoc.name, surveyTemplate: surveyDoc.template });
            let mapped = 0;
            Object.values((appState.recruitment && appState.recruitment.sheets) || {}).forEach(sh => (sh.cases || []).forEach(c => {
                if (c && String(c.patientCode || "").toUpperCase() === String(code).toUpperCase() && c.profileUrl !== url) {
                    c.profileUrl = url;
                    mapped++;
                }
            }));
            saveToLocalStorage();
            return profile;
        }

        // Patient Recruitment form: fill "Patient Profile" from the stored folder link.
        function syncRecruitmentProfileLink() {
            const form = document.getElementById("record-modal-form");
            const input = form && form.querySelector('[name="profileUrl"]');
            const codeEl = document.getElementById("rec-patient-code");
            if (!input || !codeEl) return;
            const profile = findPatientProfile(codeEl.value);
            const cur = String(input.value || "").trim();
            if (profile) {
                // The patient's profile folder is the case's link: filled and locked.
                if (!input.readOnly) input.__manualValue = cur;
                input.value = profile.url;
                input.__autoProfile = profile.url;
                input.readOnly = true;
                input.classList.add("bg-emerald-50", "text-emerald-800", "font-semibold");
            } else {
                // No profile: the field is free to type in; drop a link this form filled itself.
                if (input.readOnly) input.value = input.__manualValue || "";
                else if (cur && cur === input.__autoProfile) input.value = "";
                input.__autoProfile = "";
                input.readOnly = false;
                input.classList.remove("bg-emerald-50", "text-emerald-800", "font-semibold");
            }
            const surveyLink = document.getElementById("rec-survey-link");
            if (surveyLink) {
                const has = !!(profile && profile.surveyUrl);
                surveyLink.classList.toggle("hidden", !has);
                if (has) { surveyLink.href = profile.surveyUrl; surveyLink.title = profile.surveyName || "Open survey"; }
            }
            const hint = document.getElementById("rec-profile-hint");
            if (hint) hint.innerHTML = profile
                ? '<i class="fa-solid fa-link mr-1"></i>Mapped to this patient\'s Patient Profile folder (managed in Patient Repository).'
                : 'No Patient Profile yet \u2014 create one in Patient Repository and this field fills in by itself. You can paste a link meanwhile.';
        }

