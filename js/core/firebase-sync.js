        // ==================== FIREBASE SYNC ENGINE ====================
        // Every module persists through saveToLocalStorage(), which writes the
        // browser cache and then schedules a full push here. Firebase holds the
        // authoritative copy; localStorage only keeps the last known state so the
        // app still opens offline.
        let syncStatus = "idle";
        let syncRetries = 0;
        let syncPendingPush = false;
        let syncLastSavedAt = null;
        // Nothing is pushed until the cloud copy has been read once, otherwise a
        // sign-in save would overwrite the authoritative database with cache.
        let hubReady = false;
        const FIREBASE_MAX_RETRIES = 5;

        // Collections that live in the hub document. Anything added here is both
        // pushed and pulled — no module is left browser-only.
        function hubSnapshot() {
            return {
                lookups: appState.lookups,
                patients: appState.patients,
                sourcing: appState.sourcing,
                recruitment: appState.recruitment,
                scheduling: appState.scheduling,
                repository: appState.repository,
                patientProfiles: appState.patientProfiles,
                patientDocuments: appState.patientDocuments,
                surveyTemplates: appState.surveyTemplates,
                icfTemplates: appState.icfTemplates,
                sopRecords: appState.sopRecords,
                inventory: appState.inventory,
                financial: appState.financial,
                contracting: appState.contracting,
                risks: appState.risks,
                fieldServices: appState.fieldServices,
                patientBenefits: appState.patientBenefits,
                config: appState.config,
                auditLog: appState.auditLog
            };
        }

        // Attachments and template documents are stored as base64 data URLs. Putting
        // them inside the single hub document would exceed Firebase's 16 MB write cap
        // after a handful of files, and every save would re-send every byte. They go
        // to their own node, written once, and are merged back on read.
        function stripBytesDeep(value, depth) {
            if (depth > 8 || value === null || typeof value !== "object") return value;
            if (Array.isArray(value)) return value.map(v => stripBytesDeep(v, depth + 1));
            const out = {};
            Object.keys(value).forEach(k => {
                if (k === "dataUrl" || k === "bytes") return;
                out[k] = stripBytesDeep(value[k], depth + 1);
            });
            return out;
        }

        function collectByteFiles() {
            const files = [];
            const push = (list) => (Array.isArray(list) ? list : []).forEach(f => {
                if (f && f.id && f.dataUrl) files.push({ id: f.id, dataUrl: f.dataUrl, mime: f.mime || "" });
            });
            push(appState.contracting && appState.contracting.contracts ? [].concat.apply([], appState.contracting.contracts.map(c => c.attachments || [])) : []);
            push(appState.contracting && appState.contracting.pricing ? [].concat.apply([], appState.contracting.pricing.map(p => p.attachments || [])) : []);
            push(appState.surveyTemplates);
            push(appState.icfTemplates);
            return files;
        }

        let docsSynced = {};
        // File bytes by attachment id: filled from Firebase "axiomDocs" and from local
        // uploads, and put back onto the lists whenever a cloud sync replaces them.
        const docBytesCache = {};

        function docByteLists() {
            const lists = [appState.surveyTemplates, appState.icfTemplates];
            if (appState.contracting) {
                (appState.contracting.contracts || []).forEach(c => lists.push(c && c.attachments));
                (appState.contracting.pricing || []).forEach(p => lists.push(p && p.attachments));
            }
            return lists;
        }

        function rehydrateDocBytes() {
            let touched = false;
            docByteLists().forEach(list => (Array.isArray(list) ? list : []).forEach(f => {
                if (!f || !f.id) return;
                if (f.dataUrl) docBytesCache[f.id] = f.dataUrl;
                else if (docBytesCache[f.id]) { f.dataUrl = docBytesCache[f.id]; docsSynced[f.id] = true; touched = true; }
            }));
            return touched;
        }

        function pushByteFiles() {
            if (!db || !hubReady || isApplyingRemoteSync) return;
            const files = collectByteFiles().filter(f => !docsSynced[f.id]);
            if (!files.length) return;
            files.forEach(f => {
                docsSynced[f.id] = true;
                db.ref("axiomDocs/" + f.id).set({ dataUrl: f.dataUrl, mime: f.mime })
                    .catch(err => {
                        delete docsSynced[f.id];
                        console.warn("Attachment upload failed:", f.id, err && err.message);
                        setSyncStatus("error", "An attachment did not upload.");
                    });
            });
        }

        function setSyncStatus(state, detail) {
            syncStatus = state;
            const pill = document.getElementById("sync-status-pill");
            const icon = document.getElementById("sync-status-icon");
            const label = document.getElementById("sync-status-label");
            if (!pill) return;
            pill.classList.remove("hidden");
            const palette = {
                idle: ["bg-slate-800 border-slate-700 text-slate-300", "fa-solid fa-cloud", "Cloud"],
                syncing: ["bg-blue-900/60 border-blue-700 text-blue-200", "fa-solid fa-cloud-arrow-up", "Saving..."],
                saved: ["bg-emerald-900/50 border-emerald-700 text-emerald-200", "fa-solid fa-cloud-arrow-up", "Saved to cloud"],
                local: ["bg-amber-900/50 border-amber-700 text-amber-200", "fa-solid fa-hard-drive", "Local only"],
                error: ["bg-rose-900/50 border-rose-700 text-rose-200", "fa-solid fa-triangle-exclamation", "Cloud save failed"]
            };
            const p = palette[state] || palette.idle;
            pill.className = "hidden sm:flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg text-[10px] font-bold border " + p[0];
            if (icon) icon.className = p[1];
            if (label) label.textContent = p[2];
            pill.title = (state === "saved" && syncLastSavedAt)
                ? "Saved to Firebase at " + joTime(syncLastSavedAt)
                : (detail || "Firebase sync status");
        }

        function scheduleFirebasePush() {
            if (!db) {
                // No database handle at all — say so instead of pretending.
                setSyncStatus("local", "Firebase is not initialised — data is browser-only.");
                return;
            }
            if (!appState.currentUser) {
                setSyncStatus("local", "Sign in to sync with Firebase.");
                return;
            }
            if (isApplyingRemoteSync) return;
            if (!hubReady) {
                // Queue it; the first cloud read will flush this.
                syncPendingPush = true;
                setSyncStatus("local", "Waiting for the first cloud read before saving.");
                return;
            }
            clearTimeout(firebaseSyncTimer);
            firebaseSyncTimer = setTimeout(function () { pushStateToFirebase(0); }, 200);
        }

        function pushStateToFirebase(attempt) {
            if (!db || !appState.currentUser || isApplyingRemoteSync) return;
            let payload, sig;
            try {
                payload = sanitizeForFirebase(stripBytesDeep(hubSnapshot(), 0));
                sig = JSON.stringify(payload);
            } catch (err) {
                console.warn("Firebase payload serialization failed:", err);
                setSyncStatus("error", "Could not serialize the data.");
                return;
            }
            // Nothing changed since the last confirmed write.
            if (sig && sig === lastSyncedSignature) { setSyncStatus("saved"); return; }

            setSyncStatus("syncing");
            pushByteFiles();
            db.ref("axiomHub").set(payload).then(function () {
                // Only now is it safe to record the signature: the old code set it
                // before the write, so a failed write was never retried.
                lastSyncedSignature = sig;
                syncLastSavedAt = Date.now();
                syncRetries = 0;
                setSyncStatus("saved");
                if (syncPendingPush) { syncPendingPush = false; scheduleFirebasePush(); }
            }).catch(function (err) {
                const msg = (err && (err.message || err.code)) || "unknown error";
                console.warn("Firebase save failed:", msg);
                setSyncStatus("error", msg);
                if (attempt < FIREBASE_MAX_RETRIES) {
                    syncRetries = attempt + 1;
                    const backoff = 800 * Math.pow(2, attempt);
                    setTimeout(function () { pushStateToFirebase(attempt + 1); }, backoff);
                } else {
                    syncPendingPush = true;
                    showToast("Cloud save failed (" + msg + "). Data is kept in this browser and will retry on the next change.", "amber");
                }
            });
        }

        // Apply a remote hub document. Keys absent from the remote are KEPT from
        // local state and pushed back, so an older database can never erase a
        // module that exists only on this device.
        function applyRemoteHub(rawVal) {
            const remote = normalizeFirebaseState(unsanitizeFromFirebase(rawVal));
            if (!remote || typeof remote !== "object") return false;
            // The hub copy carries no file bytes; remember the ones held now so they can
            // be put back after the lists are replaced.
            rehydrateDocBytes();

            const assignments = [
                ["lookups", "lookups"],
                ["patients", "patients"],
                ["sourcing", "sourcing"],
                ["recruitment", "recruitment"],
                ["scheduling", "scheduling"],
                ["repository", "repository"],
                ["patientProfiles", "patientProfiles"],
                ["patientDocuments", "patientDocuments"],
                ["surveyTemplates", "surveyTemplates"],
                ["icfTemplates", "icfTemplates"],
                ["sopRecords", "sopRecords"],
                ["inventory", "inventory"],
                ["financial", "financial"],
                ["contracting", "contracting"],
                ["risks", "risks"],
                ["fieldServices", "fieldServices"],
                ["patientBenefits", "patientBenefits"],
                ["config", "config"],
                ["auditLog", "auditLog"]
            ];
            let missing = false;
            const hasContent = (v) => {
                if (v === null || v === undefined) return false;
                if (Array.isArray(v)) return v.length > 0;
                if (typeof v === "object") return Object.keys(v).length > 0;
                return true;
            };
            assignments.forEach(function (pair) {
                const key = pair[0];
                const local = appState[pair[1]];
                if (Object.prototype.hasOwnProperty.call(remote, key) && remote[key] !== null && remote[key] !== undefined) {
                    appState[pair[1]] = remote[key];
                } else if (hasContent(local)) {
                    // Cloud has nothing here but this device does — push it up rather
                    // than losing it. An empty collection is not worth a push.
                    missing = true;
                }
            });
            rehydrateDocBytes();
            return missing;
        }

        // Rebuild whatever the user is currently looking at.
        function rerenderActiveModule() {
            const m = appState.activeModule;
            try {
                if (m === "sourcing") { renderSourcingTabs(); renderSourcingTable(); renderSourcingStatsAndCharts(); }
                else if (m === "pipeline") { normalizePatients(); renderPipelineTable(); renderPipelineStats(); }
                else if (m === "recruitment") { renderRecruitmentTabs(); renderRecruitmentBulkPicker(); renderRecruitmentTable(); renderRecruitmentStatsAndCharts(); }
                else if (m === "repository") { renderRepositoryModule(); }
                else if (m === "surveys") { renderTemplateGrid("surveys"); }
                else if (m === "icf") { renderTemplateGrid("icf"); }
                else if (m === "scheduling") { renderSchedulingTabs(); renderSchedulingTable(); renderSchedulingStatsAndCharts(); }
                else if (m === "sop") { renderLogsTable(sopRecordsList); updateKPICards(sopRecordsList); }
                else if (m === "inventory") { renderInventoryCurrentTab(); }
                else if (m === "financial") { renderFinancialCurrentTab(); }
                else if (m === "contracting") { renderContractingCurrentTab(); }
                else if (m === "risks") { renderRisksModule(); }
                else if (m === "patientBenefits") { if (typeof normalizePatientBenefits === "function") normalizePatientBenefits(); renderPbCurrentTab(); }
                else if (m === "fieldServices") { if (typeof normalizeFieldServices === "function") normalizeFieldServices(); renderFsCurrentTab(); }
                else if (m === "feasibility") { if (typeof fzRerenderSafe === "function") fzRerenderSafe(); }
                else if (m === "admin") { renderAdminUsers(); renderLookupTable(); renderAuditTrail(); }
            } catch (err) {
                console.warn("Re-render after sync failed:", err);
            }
            updateHomeSummaryCounts();
            if (typeof hubNotifyRefresh === "function") hubNotifyRefresh();
        }

        // Encode keys containing Firebase-disallowed characters (., #, $, /, [, ])
        function encodeFirebaseKey(key) {
            return String(key).replace(/[.#$\/\[\]]/g, (ch) => {
                const codeMap = {
                    ".": "_DOT_",
                    "#": "_HASH_",
                    "$": "_DOLLAR_",
                    "/": "_SLASH_",
                    "[": "_LBRACK_",
                    "]": "_RBRACK_"
                };
                return codeMap[ch] || "_";
            });
        }

        function decodeFirebaseKey(key) {
            return String(key)
                .replace(/_DOT_/g, ".")
                .replace(/_HASH_/g, "#")
                .replace(/_DOLLAR_/g, "$")
                .replace(/_SLASH_/g, "/")
                .replace(/_LBRACK_/g, "[")
                .replace(/_RBRACK_/g, "]");
        }

        function sanitizeForFirebase(value, seen = new WeakSet(), depth = 0) {
            if (value === null || value === undefined) return null;
            if (depth > 25) return null;
            if (typeof value === "function" || typeof value === "symbol") return null;
            if (typeof value !== "object") return value;
            if (seen.has(value)) return null;
            seen.add(value);

            // Firebase deletes empty arrays/objects. A module emptied by deleting its
            // last record would then look "missing" to other open clients, which
            // re-upload their stale copy and resurrect the record. Store explicit
            // markers so an empty list stays an empty list in the cloud.
            if (Array.isArray(value)) {
                const arr = value
                    .filter(item => item !== undefined)
                    .map(item => sanitizeForFirebase(item, seen, depth + 1));
                return arr.length ? arr : FIREBASE_EMPTY_ARRAY;
            }
            const cleaned = {};
            Object.entries(value).forEach(([k, v]) => {
                if (v === undefined) return;
                const safeKey = encodeFirebaseKey(k || "_EMPTY_KEY_");
                cleaned[safeKey] = sanitizeForFirebase(v, seen, depth + 1);
            });
            return Object.keys(cleaned).length ? cleaned : FIREBASE_EMPTY_OBJECT;
        }
        const FIREBASE_EMPTY_ARRAY = "__AXIOM_EMPTY_ARRAY__";
        const FIREBASE_EMPTY_OBJECT = "__AXIOM_EMPTY_OBJECT__";

        function unsanitizeFromFirebase(value, depth = 0) {
            if (value === null || value === undefined) return null;
            if (value === FIREBASE_EMPTY_ARRAY) return [];
            if (value === FIREBASE_EMPTY_OBJECT) return {};
            if (depth > 25) return null;
            if (Array.isArray(value)) {
                return value
                    .filter(item => item !== null && item !== undefined)
                    .map(item => unsanitizeFromFirebase(item, depth + 1));
            }
            if (typeof value === "object") {
                const restored = {};
                Object.entries(value).forEach(([k, v]) => {
                    const origKey = decodeFirebaseKey(k);
                    restored[origKey] = unsanitizeFromFirebase(v, depth + 1);
                });
                return restored;
            }
            return value;
        }

        // Firebase hands back an object with numeric keys (or nothing at all) for a
        // list it considers empty or sparse. Rebuild real arrays so list modules are
        // never silently reset to [].
        function coerceFirebaseArrays(value, depth) {
            if (depth > 8 || value === null || typeof value !== "object") return value;
            if (Array.isArray(value)) {
                return value.map(v => coerceFirebaseArrays(v, depth + 1));
            }
            const keys = Object.keys(value);
            const isIndexedList = keys.length > 0 && keys.every(k => /^\d+$/.test(k))
                && Math.max.apply(null, keys.map(Number)) === keys.length - 1;
            if (isIndexedList) {
                return keys.sort((a, b) => Number(a) - Number(b))
                    .map(k => coerceFirebaseArrays(value[k], depth + 1));
            }
            const out = {};
            keys.forEach(k => { out[k] = coerceFirebaseArrays(value[k], depth + 1); });
            return out;
        }

        function normalizeFirebaseState(remote) {
            if (!remote || typeof remote !== "object") return null;

            const normalized = coerceFirebaseArrays(Object.assign({}, remote), 0);

            if (normalized.sourcing && typeof normalized.sourcing === "object") {
                const srcCopy = {};
                Object.entries(normalized.sourcing).forEach(([sheetName, sheetVal]) => {
                    if (sheetVal && typeof sheetVal === "object") {
                        const headers = Array.isArray(sheetVal.headers)
                            ? sheetVal.headers.filter(h => h !== null && h !== undefined)
                            : [];
                        const rawRows = Array.isArray(sheetVal.rows)
                            ? sheetVal.rows
                            : (sheetVal.rows && typeof sheetVal.rows === "object" ? Object.values(sheetVal.rows) : []);
                        srcCopy[sheetName] = Object.assign({}, sheetVal, {
                            headers,
                            rows: rawRows.filter(r => r && typeof r === "object")
                        });
                    }
                });
                normalized.sourcing = srcCopy;
            }

            if (normalized.recruitment && typeof normalized.recruitment === "object") {
                const recCopy = Object.assign({}, normalized.recruitment);
                if (recCopy.sheets && typeof recCopy.sheets === "object") {
                    const sheetsCopy = {};
                    Object.entries(recCopy.sheets).forEach(([sheetName, sheetVal]) => {
                        if (sheetVal && typeof sheetVal === "object") {
                            const headers = Array.isArray(sheetVal.headers)
                                ? sheetVal.headers.filter(h => h !== null && h !== undefined)
                                : [];
                            const rawCases = Array.isArray(sheetVal.cases)
                                ? sheetVal.cases
                                : (sheetVal.cases && typeof sheetVal.cases === "object" ? Object.values(sheetVal.cases) : []);
                            sheetsCopy[sheetName] = Object.assign({}, sheetVal, {
                                headers,
                                cases: rawCases.filter(c => c && typeof c === "object")
                            });
                        }
                    });
                    recCopy.sheets = sheetsCopy;
                }
                normalized.recruitment = recCopy;
            }

            if (normalized.scheduling && typeof normalized.scheduling === "object") {
                const schCopy = {};
                Object.entries(normalized.scheduling).forEach(([monthName, monthVal]) => {
                    if (monthVal && typeof monthVal === "object") {
                        const headers = Array.isArray(monthVal.headers)
                            ? monthVal.headers.filter(h => h !== null && h !== undefined)
                            : [];
                        const rawRows = Array.isArray(monthVal.rows)
                            ? monthVal.rows
                            : (monthVal.rows && typeof monthVal.rows === "object" ? Object.values(monthVal.rows) : []);
                        schCopy[monthName] = Object.assign({}, monthVal, {
                            headers,
                            rows: rawRows.filter(r => r && typeof r === "object")
                        });
                    }
                });
                normalized.scheduling = schCopy;
            }

            if (normalized.lookups && typeof normalized.lookups === "object") {
                const lkpCopy = Object.assign({}, normalized.lookups);
                Object.keys(lkpCopy).forEach(catKey => {
                    const val = lkpCopy[catKey];
                    if (Array.isArray(val)) {
                        lkpCopy[catKey] = val.filter(item => item !== null && item !== undefined);
                    } else if (val && typeof val === "object") {
                        lkpCopy[catKey] = Object.values(val).filter(item => item !== null && item !== undefined);
                    } else {
                        lkpCopy[catKey] = [];
                    }
                });
                normalized.lookups = lkpCopy;
            }

            if (normalized.repository) {
                normalized.repository = Array.isArray(normalized.repository)
                    ? normalized.repository.filter(item => item && typeof item === "object")
                    : Object.values(normalized.repository).filter(item => item && typeof item === "object");
            }

            if (normalized.sopRecords) {
                normalized.sopRecords = Array.isArray(normalized.sopRecords)
                    ? normalized.sopRecords.filter(item => item && typeof item === "object")
                    : Object.values(normalized.sopRecords).filter(item => item && typeof item === "object");
            }

            return normalized;
        }
