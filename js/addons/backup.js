    (function () {
        try {
            var FORMAT = "biosenses-sop-backup";
            var CFG_KEY = "biosenses_sop_backup_cfg", HIST_KEY = "biosenses_sop_backup_hist";
            // Known parts of the SOP database, with plain names and how a restore treats them.
            var PARTS = {
                axiomHub: { label: "Main data (all modules, lookups, audit trail)", mode: "replace", def: true },
                records: { label: "SOP Execution records", mode: "replace", def: true },
                axiomDocs: { label: "Uploaded documents (files)", mode: "replace", def: true },
                feasibility: { label: "Feasibility studies (comments, decisions, notes)", mode: "replace", def: true },
                feasibilityDocs: { label: "Feasibility documents (Word files and edits)", mode: "replace", def: true },
                axiomReports: { label: "Saved executive reports", mode: "replace", def: true },
                axiomHistory: { label: "Report history", mode: "replace", def: true },
                axiomSnapshots: { label: "Daily snapshots", mode: "replace", def: true },
                roles: { label: "Roles & permissions", mode: "replace", def: false },
                users: { label: "User accounts", mode: "users", def: false },
                authIndex: { label: "Sign-in links", mode: "hidden" },
                backups: { label: "Backup settings", mode: "skip" }
            };
            var KNOWN = ["axiomHub", "records", "axiomDocs", "feasibility", "feasibilityDocs", "axiomReports", "axiomHistory", "axiomSnapshots", "roles", "users", "authIndex"];
            function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
            function fmtSize(b) { return b > 1048576 ? (b / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(b / 1024)) + " KB"; }
            function pad(n) { return String(n).padStart(2, "0"); }
            function stamp(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + "_" + pad(d.getHours()) + "-" + pad(d.getMinutes()); }
            function fmtTime(ms) { var d = new Date(ms); return isNaN(d) ? "" : d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + " " + pad(d.getHours()) + ":" + pad(d.getMinutes()); }
            function countRecords(v) {
                if (!v || typeof v !== "object") return 0;
                var vals = Object.keys(v).map(function (k) { return v[k]; });
                if (vals.some(function (x) { return x === null || typeof x !== "object"; })) return 1;
                return vals.reduce(function (n, x) { return n + countRecords(x); }, 0);
            }
            function me() { try { return appState.currentUser || null; } catch (e) { return null; } }
            function isSuper() { try { return typeof isSuperAdmin === "function" && isSuperAdmin(); } catch (e) { return false; } }
            function toast(msg, color) { try { showToast(msg, color || "emerald"); } catch (e) { /* toast not available */ } }
            function audit(action, detail) { try { logAudit("Administration", action, detail, { entity: "Database backup" }); } catch (e) { /* audit not available */ } }
            function dbOk() { try { return !!db; } catch (e) { return false; } }
            function download(blob, name) {
                var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
                document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 800);
            }

            // Settings and history: kept in the database ("backups" node) when the rules allow it, otherwise in this browser.
            var store = { cfg: {}, hist: {}, where: "browser" };
            function loadLocal() {
                try { store.cfg = JSON.parse(localStorage.getItem(CFG_KEY) || "{}") || {}; } catch (e) { store.cfg = {}; }
                try { store.hist = JSON.parse(localStorage.getItem(HIST_KEY) || "{}") || {}; } catch (e) { store.hist = {}; }
            }
            function loadStore() {
                loadLocal();
                if (!dbOk()) return Promise.resolve();
                return db.ref("backups").once("value").then(function (s) {
                    var v = s.val() || {};
                    store.where = "database";
                    store.cfg = Object.assign({}, store.cfg, v.config || {});
                    store.hist = Object.assign({}, store.hist, v.history || {});
                }).catch(function () { store.where = "browser"; });
            }
            function saveCfg(patch) {
                Object.keys(patch).forEach(function (k) { if (patch[k] === null) delete store.cfg[k]; else store.cfg[k] = patch[k]; });
                try { localStorage.setItem(CFG_KEY, JSON.stringify(store.cfg)); } catch (e) { }
                if (store.where === "database") return db.ref("backups/config").set(store.cfg).catch(function () { store.where = "browser"; });
                return Promise.resolve();
            }
            function addHist(rec) {
                var id = "b" + Date.now();
                store.hist[id] = rec;
                var keys = Object.keys(store.hist).sort(); while (keys.length > 100) delete store.hist[keys.shift()];
                try { localStorage.setItem(HIST_KEY, JSON.stringify(store.hist)); } catch (e) { }
                if (store.where === "database") return db.ref("backups/history/" + id).set(rec).catch(function () { store.where = "browser"; });
                return Promise.resolve();
            }

            // ---------- Google Drive (optional); the app can only see the files it creates (drive.file) ----------
            var gis = null, driveToken = null;
            function loadGis() {
                if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
                if (gis) return gis;
                gis = new Promise(function (res, rej) {
                    var s = document.createElement("script"); s.src = "https://accounts.google.com/gsi/client"; s.async = true;
                    s.onload = function () { res(); }; s.onerror = function () { gis = null; rej(new Error("Could not load Google sign-in.")); };
                    document.head.appendChild(s);
                });
                return gis;
            }
            function getToken(clientId) {
                if (driveToken && driveToken.exp > Date.now() + 60000) return Promise.resolve(driveToken.token);
                return loadGis().then(function () {
                    return new Promise(function (res, rej) {
                        var c = google.accounts.oauth2.initTokenClient({
                            client_id: clientId, scope: "https://www.googleapis.com/auth/drive.file",
                            callback: function (r) { if (r && r.access_token) { driveToken = { token: r.access_token, exp: Date.now() + (Number(r.expires_in) || 3000) * 1000 }; res(r.access_token); } else rej(new Error((r && (r.error_description || r.error)) || "Google sign-in was cancelled.")); },
                            error_callback: function (e) { rej(new Error(e && e.type === "popup_closed" ? "Google sign-in window was closed." : "Google sign-in failed.")); }
                        });
                        c.requestAccessToken({ prompt: driveToken ? "" : "consent" });
                    });
                });
            }
            function gfetch(token, url, opts) {
                opts = opts || {}; opts.headers = Object.assign({ Authorization: "Bearer " + token }, opts.headers || {});
                return fetch(url, opts).then(function (r) {
                    if (r.ok) return r;
                    return r.json().catch(function () { return {}; }).then(function (j) { throw new Error("Google Drive: " + ((j.error && j.error.message) || r.status)); });
                });
            }
            function ensureFolder(token) {
                var name = (store.cfg.driveFolderName || "BioSenses SOP Backups").trim();
                var check = store.cfg.driveFolderId
                    ? gfetch(token, "https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(store.cfg.driveFolderId) + "?fields=id,trashed").then(function (r) { return r.json(); }).then(function (f) { return f && f.id && !f.trashed ? f.id : null; }).catch(function () { return null; })
                    : Promise.resolve(null);
                return check.then(function (id) {
                    if (id) return id;
                    return gfetch(token, "https://www.googleapis.com/drive/v3/files?fields=id", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: name, mimeType: "application/vnd.google-apps.folder" }) })
                        .then(function (r) { return r.json(); }).then(function (f) { return saveCfg({ driveFolderId: f.id, driveFolderName: name }).then(function () { return f.id; }); });
                });
            }
            function upload(token, folderId, name, blob) {
                return gfetch(token, "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,webViewLink", {
                    method: "POST", headers: { "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": "application/json", "X-Upload-Content-Length": String(blob.size) },
                    body: JSON.stringify({ name: name, parents: [folderId], mimeType: "application/json" })
                }).then(function (r) {
                    var loc = r.headers.get("Location"); if (!loc) throw new Error("Google Drive did not accept the upload.");
                    return fetch(loc, { method: "PUT", headers: { "Content-Type": "application/json" }, body: blob });
                }).then(function (r) { if (!r.ok) throw new Error("Google Drive upload failed (" + r.status + ")."); return r.json(); });
            }

            // ---------- Reading the database ----------
            function readAll(onStep) {
                onStep("Reading the database…");
                return db.ref().once("value").then(function (s) {
                    var all = s.val() || {}; delete all.backups;
                    return { data: all, missing: [] };
                }).catch(function () {
                    // The rules do not allow reading everything at once: read each known part.
                    var data = {}, missing = [];
                    return KNOWN.reduce(function (p, k) {
                        return p.then(function () {
                            onStep("Reading " + PARTS[k].label + "…");
                            return db.ref(k).once("value").then(function (s) { data[k] = s.val(); }).catch(function () { missing.push(k); });
                        });
                    }, Promise.resolve()).then(function () { return { data: data, missing: missing }; });
                });
            }
            function buildBackup(onStep, kind) {
                return readAll(onStep).then(function (res) {
                    var created = new Date(), counts = {};
                    Object.keys(res.data).forEach(function (k) { counts[k] = countRecords(res.data[k]); });
                    var u = me() || {};
                    var payload = { format: FORMAT, version: 1, project: "biosenses-studies", createdAt: created.getTime(), createdAtText: created.toString(),
                        createdBy: u.username || "", counts: counts, notRead: res.missing, data: res.data };
                    var blob = new Blob([JSON.stringify(payload)], { type: "application/json" });
                    return { payload: payload, blob: blob, counts: counts, missing: res.missing,
                        fileName: "BioSenses_SOP_backup_" + stamp(created) + (kind === "safety" ? "_before_restore" : "") + ".json" };
                });
            }

            // ---------- Section in Administration ----------
            var busy = false, status = "";
            function partLabel(k) { return (PARTS[k] && PARTS[k].label) || k; }
            function html() {
                var driveOn = !!store.cfg.googleClientId;
                var list = Object.keys(store.hist).map(function (k) { return store.hist[k]; }).sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
                return '<div class="flex flex-wrap items-start justify-between gap-2"><div>' +
                    '<h3 class="text-base font-bold text-slate-900"><i class="fa-solid fa-database mr-1.5 text-teal-600"></i>Backup &amp; Restore</h3>' +
                    '<p class="text-xs text-slate-500">Save a complete copy of the database in one .json file, and put it back when needed. Super Admin only.</p></div></div>' +
                    '<div class="bsb-note">Backups contain patient data: keep them private. Passwords are not stored in the database, so they are never in a backup.</div>' +
                    '<div class="bsb-row"><label class="bsb-check"><input type="checkbox" id="bsb-pc" checked> Download to this computer</label>' +
                    '<label class="bsb-check"' + (driveOn ? "" : ' title="Set up Google Drive first"') + '><input type="checkbox" id="bsb-drive" ' + (driveOn ? "checked" : "disabled") + '> Save to Google Drive' + (driveOn && store.cfg.driveFolderName ? ' (folder “' + esc(store.cfg.driveFolderName) + '”)' : "") + '</label>' +
                    '<button type="button" class="bsb-btn bsb-primary" id="bsb-go"' + (busy ? " disabled" : "") + '><i class="fa-solid fa-floppy-disk"></i> Back up now</button>' +
                    '<label class="bsb-btn" style="cursor:pointer"><i class="fa-solid fa-folder-open"></i> Restore from a backup file…<input type="file" id="bsb-file" accept=".json,application/json" hidden></label>' +
                    '<button type="button" class="bsb-btn" id="bsb-drive-setup"><i class="fa-brands fa-google-drive"></i> Google Drive: ' + (driveOn ? "set up (change)" : "set up") + '</button></div>' +
                    '<div class="bsb-status" id="bsb-status">' + esc(status) + '</div>' +
                    (list.length ? '<div class="overflow-x-auto"><table class="bsb-table"><thead><tr><th>Date</th><th>By</th><th>Size</th><th>Saved to</th><th>Records</th></tr></thead><tbody>' +
                        list.slice(0, 30).map(function (h) {
                            return "<tr><td>" + esc(fmtTime(h.at)) + "</td><td>" + esc(h.by || "") + "</td><td>" + esc(fmtSize(h.size || 0)) + "</td><td>" +
                                (h.pc ? '<span class="bsb-pill s">This computer</span>' : "") + (h.driveLink ? '<a href="' + esc(h.driveLink) + '" target="_blank" rel="noopener"><span class="bsb-pill g">Google Drive</span></a>' : "") +
                                (h.driveError ? '<span class="bsb-pill r" title="' + esc(h.driveError) + '">Drive failed</span>' : "") + (h.kind === "safety" ? '<span class="bsb-pill a">Before restore</span>' : "") +
                                '</td><td style="color:#5b7480">' + esc(Object.keys(h.counts || {}).filter(function (k) { return h.counts[k] && (!PARTS[k] || PARTS[k].mode !== "hidden"); }).map(function (k) { return partLabel(k) + " " + h.counts[k]; }).join(" · ")) + "</td></tr>";
                        }).join("") + "</tbody></table></div>" : '<p class="text-xs text-slate-500">No backups yet.</p>') +
                    (store.where === "browser" ? '<p class="text-xs text-slate-500">Backup history and Google Drive settings are kept in this browser (the database rules do not allow a "backups" node).</p>' : "");
            }
            function draw() { var el = document.getElementById("admin-sec-backup"); if (el) el.innerHTML = html(); }
            function setStatus(s) { status = s; var el = document.getElementById("bsb-status"); if (el) el.textContent = s; }

            function takeBackup(toPc, toDrive, kind) {
                return buildBackup(setStatus, kind).then(function (b) {
                    var u = me() || {};
                    var rec = { at: b.payload.createdAt, by: u.username || "", size: b.blob.size, counts: b.counts, fileName: b.fileName, kind: kind, pc: !!toPc };
                    if (toPc) download(b.blob, b.fileName);
                    var drive = toDrive ? (setStatus("Saving to Google Drive…"), getToken(store.cfg.googleClientId).then(function (t) {
                        return ensureFolder(t).then(function (fid) { return upload(t, fid, b.fileName, b.blob); });
                    }).then(function (f) { rec.driveFileId = f.id; rec.driveLink = f.webViewLink || ("https://drive.google.com/file/d/" + f.id + "/view"); })
                        .catch(function (e) { rec.driveError = String((e && e.message) || e).slice(0, 300); })) : Promise.resolve();
                    return drive.then(function () { return addHist(rec); }).then(function () { rec.missing = b.missing; return rec; });
                });
            }
            function backupNow() {
                if (busy) return;
                var pc = document.getElementById("bsb-pc").checked, dr = document.getElementById("bsb-drive").checked && !!store.cfg.googleClientId;
                if (!pc && !dr) { toast("Choose where to save the backup.", "amber"); return; }
                busy = true; status = "Starting…"; draw();
                takeBackup(pc, dr, "manual").then(function (rec) {
                    status = "Backup finished: " + rec.fileName + " (" + fmtSize(rec.size) + ")." + (rec.driveLink ? " Saved to Google Drive too." : "") + (rec.driveError ? " Google Drive failed: " + rec.driveError : "") +
                        (rec.missing && rec.missing.length ? " Not readable with your access: " + rec.missing.map(partLabel).join(", ") + "." : "");
                    audit("Backup", rec.fileName + " · " + fmtSize(rec.size) + (rec.driveLink ? " · Google Drive" : ""));
                    toast(rec.driveError ? "Backup saved, but Google Drive failed." : "Backup finished.", rec.driveError ? "amber" : "emerald");
                }).catch(function (e) { status = "Backup failed: " + ((e && e.message) || e); toast("Backup failed.", "rose"); })
                    .then(function () { busy = false; draw(); });
            }

            function modal(title, body, foot) {
                var bg = document.createElement("div"); bg.className = "bsb-modal-bg";
                bg.innerHTML = '<div class="bsb-modal" role="dialog" aria-modal="true"><div class="bsb-modal-h"><span>' + esc(title) + '</span><button type="button" class="bsb-btn" data-x="cancel">✕</button></div><div class="bsb-modal-b">' + body + '</div><div class="bsb-modal-f">' + foot + "</div></div>";
                document.body.appendChild(bg);
                return { el: bg, close: function () { bg.remove(); } };
            }
            function driveSetup() {
                var m = modal("Google Drive for backups",
                    '<div class="bsb-field"><label>Google OAuth client ID</label><input id="bsb-gid" type="text" placeholder="1234567890-abc….apps.googleusercontent.com" value="' + esc(store.cfg.googleClientId || "") + '"></div>' +
                    '<div class="bsb-field"><label>Folder name in Google Drive</label><input id="bsb-gfolder" type="text" value="' + esc(store.cfg.driveFolderName || "BioSenses SOP Backups") + '"></div>' +
                    '<p class="text-xs text-slate-500">Create the client ID in Google Cloud Console for the project <b>biosenses-studies</b> (see the steps you were given). The folder is created in the Drive of the Google account you sign in with the first time.</p>' +
                    '<p class="bsb-err" id="bsb-gerr"></p>',
                    (store.cfg.googleClientId ? '<button type="button" class="bsb-btn" data-x="off">Turn off</button>' : "") + '<button type="button" class="bsb-btn" data-x="cancel">Cancel</button><button type="button" class="bsb-btn bsb-primary" data-x="save">Save</button>');
                m.el.addEventListener("click", function (e) {
                    var x = e.target.closest("[data-x]"); if (!x) return;
                    if (x.dataset.x === "cancel") return m.close();
                    if (x.dataset.x === "off") { saveCfg({ googleClientId: null, driveFolderId: null }).then(function () { driveToken = null; audit("Update", "Google Drive backups turned off"); m.close(); draw(); }); return; }
                    var id = m.el.querySelector("#bsb-gid").value.trim(), folder = m.el.querySelector("#bsb-gfolder").value.trim() || "BioSenses SOP Backups";
                    if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(id)) { m.el.querySelector("#bsb-gerr").textContent = "This does not look like a Google OAuth client ID (it ends with .apps.googleusercontent.com)."; return; }
                    var patch = { googleClientId: id, driveFolderName: folder }; if (folder !== store.cfg.driveFolderName) patch.driveFolderId = null;
                    saveCfg(patch).then(function () { driveToken = null; audit("Update", "Google Drive backups set up: " + folder); m.close(); draw(); toast("Google Drive is set up."); });
                });
            }

            function restoreFromFile(file) {
                file.text().then(function (text) {
                    var bk;
                    try { bk = JSON.parse(text); } catch (e) { toast("This file is not a valid backup.", "rose"); return; }
                    if (!bk || bk.format !== FORMAT || !bk.data) { toast("This file is not a BioSenses SOP backup.", "rose"); return; }
                    var keys = Object.keys(bk.data).filter(function (k) { var p = PARTS[k]; return !p || (p.mode !== "hidden" && p.mode !== "skip"); });
                    var rows = keys.map(function (k) {
                        var p = PARTS[k] || { label: k, mode: "replace", def: false };
                        var what = p.mode === "users" ? "Accounts in the backup are put back (with their sign-in links); accounts created since are kept" : "Replaced with the backup";
                        return '<tr><td><input type="checkbox" data-part="' + esc(k) + '"' + (p.def ? " checked" : "") + '></td><td><b>' + esc(p.label) + '</b></td><td>' + ((bk.counts && bk.counts[k]) || countRecords(bk.data[k])) + '</td><td style="color:#5b7480">' + what + "</td></tr>";
                    }).join("");
                    var m = modal("Restore from backup",
                        '<div class="bsb-row"><div><div class="text-xs text-slate-500">Backup taken</div><b>' + esc(fmtTime(bk.createdAt)) + '</b></div><div><div class="text-xs text-slate-500">Taken by</div><b>' + esc(bk.createdBy || "—") + "</b></div></div>" +
                        '<p class="text-xs">Choose what to restore. <b>Each ticked part replaces what is in the database now</b> (changes made since the backup are removed).</p>' +
                        '<div class="overflow-x-auto"><table class="bsb-table"><thead><tr><th></th><th>Part</th><th>In backup</th><th>What restore does</th></tr></thead><tbody>' + rows + "</tbody></table></div>" +
                        '<div class="bsb-warn">Before restoring, a <b>safety backup</b> of the current data is downloaded to this computer, so you can undo. Ask other users to close the SOP while you restore. When it finishes, the page reloads and you sign in again.</div>' +
                        '<div class="bsb-field"><label>Type <b>RESTORE</b> to confirm</label><input id="bsb-confirm" type="text" autocomplete="off"></div><p class="bsb-err" id="bsb-rs"></p>',
                        '<button type="button" class="bsb-btn" data-x="cancel">Cancel</button><button type="button" class="bsb-btn bsb-danger" data-x="go">Restore</button>');
                    m.el.addEventListener("click", function (e) {
                        var x = e.target.closest("[data-x]"); if (!x) return;
                        if (x.dataset.x === "cancel") return m.close();
                        var st = m.el.querySelector("#bsb-rs");
                        var chosen = [].slice.call(m.el.querySelectorAll("[data-part]:checked")).map(function (c) { return c.getAttribute("data-part"); });
                        if (!chosen.length) { st.textContent = "Tick at least one part to restore."; return; }
                        if (m.el.querySelector("#bsb-confirm").value.trim() !== "RESTORE") { st.textContent = "Type RESTORE in the box to confirm."; return; }
                        x.disabled = true; st.style.color = "#33505d";
                        st.textContent = "Taking a safety backup of the current data…";
                        takeBackup(true, false, "safety").then(function () {
                            return chosen.reduce(function (p, k) {
                                return p.then(function () { st.textContent = "Restoring " + partLabel(k) + "…"; return restorePart(k, bk); });
                            }, Promise.resolve());
                        }).then(function () {
                            // Let the app take in the restored data before writing the audit entry, then reload.
                            return new Promise(function (r) { setTimeout(r, 1500); });
                        }).then(function () {
                            audit("Restore", "Restored from the backup of " + fmtTime(bk.createdAt) + ": " + chosen.map(partLabel).join(", "));
                            st.textContent = "Restore finished. Reloading…";
                            setTimeout(function () { try { window.location.reload(); } catch (e) { } }, 2500);
                        }).catch(function (err) {
                            st.style.color = "#be123c";
                            st.textContent = "Restore stopped: " + ((err && err.message) || err) + " The safety backup that was just downloaded holds the data as it was before.";
                            x.disabled = false;
                        });
                    });
                });
            }
            function restorePart(k, bk) {
                var val = bk.data[k];
                var p = PARTS[k] || { mode: "replace" };
                if (p.mode !== "users") return db.ref(k).set(val === undefined ? null : val);
                // Accounts: put back each account in the backup with its sign-in link; never touch the signed-in user.
                var mine = (me() || {}).key, upd = {};
                Object.keys(val || {}).forEach(function (key) { if (key !== mine) upd["users/" + key] = val[key]; });
                var idx = bk.data.authIndex || {};
                Object.keys(idx).forEach(function (uid) { if (idx[uid] !== mine) upd["authIndex/" + uid] = idx[uid]; });
                return Object.keys(upd).length ? db.ref().update(upd) : Promise.resolve();
            }

            // ---------- Place the section and keep it visible for the Super Admin only ----------
            function mount() {
                var roles = document.getElementById("admin-sec-roles");
                if (!roles || document.getElementById("admin-sec-backup")) return;
                var sec = document.createElement("div");
                sec.id = "admin-sec-backup";
                sec.className = "perm-hidden bg-white rounded-2xl shadow-sm border border-slate-200 p-6 space-y-4";
                roles.parentNode.insertBefore(sec, roles.nextSibling);
                var loaded = false;
                function sync() {
                    var show = isSuper() && dbOk();
                    sec.classList.toggle("perm-hidden", !show);
                    if (show && !loaded) { loaded = true; loadStore().then(draw); }
                    if (!show) loaded = false;
                }
                new MutationObserver(sync).observe(roles, { attributes: true, attributeFilter: ["class"] });
                sec.addEventListener("click", function (e) {
                    if (!isSuper()) return;
                    if (e.target.closest("#bsb-go")) backupNow();
                    if (e.target.closest("#bsb-drive-setup")) driveSetup();
                });
                sec.addEventListener("change", function (e) {
                    if (e.target.id === "bsb-file" && e.target.files[0] && isSuper()) { var f = e.target.files[0]; e.target.value = ""; restoreFromFile(f); }
                });
                draw(); sync();
            }
            if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
        } catch (e) { /* If anything goes wrong, the rest of the app is not affected. */ }
    })();
