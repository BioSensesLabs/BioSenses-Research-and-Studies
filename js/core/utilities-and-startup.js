        // ==================== UTILITIES ====================
        function getDynamicHeaderStyle(label) {
            const text = String(label || "").toLowerCase();
            if (text.includes("comments") || text.includes("notes") || text.includes("requirements") || text.includes("criteria")) {
                return "min-width: 240px; max-width: 520px;";
            }
            if (text.includes("disease") || text.includes("address") || text.includes("location") || text.includes("tests")) {
                return "min-width: 190px; max-width: 420px;";
            }
            return "min-width: 130px; max-width: 280px;";
        }

        // Multi-line notes: keep the line breaks, drop trailing spaces and blank lines at the ends.
        function cleanMultiline(v) {
            const t = String(v ?? "").replace(/\r\n?/g, "\n").split("\n").map(l => l.replace(/\s+$/, "")).join("\n").replace(/^\n+|\n+$/g, "");
            return t || null;
        }

        // Enter on a bullet line ("- ", "\u2022 ", "* " or "1. ") starts the next bullet; Enter on an empty bullet ends the list.
        function notesBulletKeydown(e) {
            if (e.key !== "Enter" || e.shiftKey || e.isComposing) return;
            const ta = e.target, pos = ta.selectionStart;
            if (pos !== ta.selectionEnd) return;
            const lineStart = ta.value.lastIndexOf("\n", pos - 1) + 1;
            const line = ta.value.slice(lineStart, pos);
            const m = line.match(/^(\s*)([-\u2022*]|(\d+)[.)])\s+/);
            if (!m) return;
            e.preventDefault();
            if (line.trim() === m[0].trim()) {
                ta.setRangeText("", lineStart, pos, "end");
                return;
            }
            const next = m[3] ? m[1] + (Number(m[3]) + 1) + m[2].slice(-1) + " " : m[1] + m[2] + " ";
            ta.setRangeText("\n" + next, pos, pos, "end");
        }

        function getDynamicCellStyle(columnLabel, contentText) {
            const col = String(columnLabel || "").toLowerCase();
            const len = String(contentText || "").length;
            const isNarrativeCol = col.includes("comments") || col.includes("notes") || col.includes("requirements") || col.includes("criteria") || col.includes("tests") || col.includes("address") || col.includes("location");

            let minW = isNarrativeCol ? 220 : 125;
            let maxW = isNarrativeCol ? 540 : 320;

            if (len > 140) {
                minW = Math.max(minW, 300);
                maxW = 580;
            } else if (len > 60) {
                minW = Math.max(minW, 210);
                maxW = Math.max(maxW, 440);
            }

            return `min-width: ${minW}px; max-width: ${maxW}px;`;
        }

        function handleRowDoubleClick(event, editCallback) {
            if (!canWrite()) return;
            const target = event && event.target ? event.target : null;
            if (target && target.closest("button, a, input, select, textarea, label")) {
                return;
            }
            if (typeof editCallback === "function") {
                editCallback();
            }
        }

        function destroyChart(key) {
            if (charts[key]) {
                charts[key].destroy();
                charts[key] = null;
            }
        }

        function buildSelectOptions(options, selectedVal, placeholder) {
            const opts = Array.isArray(options) ? options : [];
            const hasSelected = selectedVal !== null && selectedVal !== undefined && String(selectedVal) !== "";
            const html = [`<option value="">${escapeHtml(placeholder || "-- Select --")}</option>`];
            const normalized = [...opts];
            if (hasSelected && !normalized.includes(String(selectedVal))) {
                normalized.unshift(String(selectedVal));
            }
            normalized.forEach(opt => {
                const isSel = String(opt) === String(selectedVal);
                html.push(`<option value="${escapeAttr(opt)}" ${isSel ? "selected" : ""}>${escapeHtml(opt)}</option>`);
            });
            return html.join("");
        }

        function escapeHtml(str) {
            return String(str)
                .replace(/&/g, "&amp;")
                .replace(/</g, "&lt;")
                .replace(/>/g, "&gt;")
                .replace(/"/g, "&quot;");
        }

        function escapeAttr(str) {
            return escapeHtml(str).replace(/'/g, "&#39;");
        }

        function showToast(msg, color = "emerald") {
            const toast = document.getElementById("toast");
            const label = document.getElementById("toast-message");
            const toastPalette = { emerald: "bg-emerald-600", amber: "bg-amber-600", rose: "bg-rose-600", blue: "bg-blue-600", slate: "bg-slate-800" };
            toast.className = `fixed bottom-5 right-5 z-50 text-white px-5 py-3 rounded-xl shadow-2xl flex items-center space-x-3 text-xs font-bold ${toastPalette[color] || toastPalette.emerald}`;
            label.innerText = msg;
            toast.classList.remove("hidden");
            clearTimeout(window.__toastTimer);
            window.__toastTimer = setTimeout(() => toast.classList.add("hidden"), 2800);
        }

        window.addEventListener("DOMContentLoaded", () => {
            loadFromLocalStorage();
            // SOP keeps a second copy under db.ref("records"); hydrate the table from
            // the hub copy too so history is never blank when that node is empty.
            if (!sopRecordsList.length && Array.isArray(appState.sopRecords) && appState.sopRecords.length) {
                sopRecordsList = appState.sopRecords.slice();
                try { renderLogsTable(sopRecordsList); updateKPICards(sopRecordsList); } catch (e) {}
            }
            updateHomeSummaryCounts();
            setSyncStatus(db ? "idle" : "local", db ? "Connecting to Firebase..." : "Firebase is not available in this browser.");

            if (!db) return;
            // The database only answers signed-in staff: onFirebaseSignedIn() starts the listeners.
            if (fbAuth && !fbAuth.currentUser) return;
            attachCoreListeners();
        });


        // ---------- Fresh views ----------
        // Every page, tab and pop-up opens from its beginning: top of the page, tables scrolled back to the start.
        function resetScrollIn(root) {
            if (!root) return;
            [root].concat(Array.from(root.querySelectorAll("*"))).forEach(el => {
                if (el.scrollTop) el.scrollTop = 0;
                if (el.scrollLeft) el.scrollLeft = 0;
            });
        }
        function resetViewScroll(panelId) {
            try { window.scrollTo({ top: 0, left: 0, behavior: "instant" }); } catch (e) { window.scrollTo(0, 0); }
            resetScrollIn(document.getElementById(panelId));
        }

        // Filters are cleared whenever a module is opened from Home or another module.
        const MODULE_FILTER_IDS = {
            sourcing: ["sourcing-search", "sourcing-status-filter"],
            pipeline: ["pipeline-search", "pipeline-source-filter", "pipeline-disease-filter"],
            recruitment: ["recruitment-search"],
            repository: ["repo-search", "repo-patient-search", "repo-patient-disease-filter"],
            scheduling: ["scheduling-search", "scheduling-status-filter"],
            sop: ["log-search-input", "log-status-filter"],
            inventory: ["inventory-search"],
            financial: ["financial-search", "financial-status-filter"],
            contracting: ["contracting-search"],
            risks: ["risks-search", "risks-type-filter", "risks-status-filter"],
            patientBenefits: ["pb-cat-search", "pb-cat-usage", "pb-as-search", "pb-as-category", "pb-as-status", "pb-as-msl", "pb-as-disease", "pb-as-from", "pb-as-to"],
            feasibility: ["fz-search", "fz-f-status", "fz-f-year"],
            fieldServices: ["fs-prov-search", "fs-prov-status", "fs-prov-rating", "fs-sur-search", "fs-sur-provider", "fs-sur-staff", "fs-sur-from", "fs-sur-to", "fs-tx-search", "fs-tx-provider", "fs-tx-status"],
            admin: ["audit-filter-module", "audit-filter-action", "audit-filter-user", "audit-filter-from", "audit-filter-to", "audit-search"],
            help: ["help-search"]
        };
        function clearFilterControl(el) {
            if (!el) return;
            if (el.tagName === "SELECT") el.selectedIndex = el.options.length ? 0 : -1;
            else el.value = "";
        }
        function resetModuleFilters(modKey) {
            try {
                (MODULE_FILTER_IDS[modKey] || []).forEach(id => clearFilterControl(document.getElementById(id)));
                if (modKey === "recruitment") {
                    document.querySelectorAll("#recruitment-filter-bar .rec-filter").forEach(clearFilterControl);
                    appState.recruitmentQuick = "";
                }
                if (modKey === "sop" && typeof filterLogsTable === "function") filterLogsTable();
                if (modKey === "help" && typeof filterHelp === "function" && helpBuilt) filterHelp();
            } catch (e) { console.warn("Could not reset filters:", e); }
        }

        // Sub-tabs, sheets and months also open from the top.
        ["switchFinancialTab", "switchContractingTab", "switchInventoryTab", "switchRepoTab", "switchSopTab",
         "selectSourcingSheet", "selectRecruitmentSheet", "selectSchedulingMonth"].forEach(name => {
            const orig = window[name];
            if (typeof orig !== "function") return;
            window[name] = function () {
                const result = orig.apply(this, arguments);
                const panel = document.querySelector(".module-panel:not(.hidden)");
                if (panel && !document.getElementById("module-view").classList.contains("hidden")) resetViewScroll(panel.id);
                return result;
            };
        });

        // Pop-ups (every full-screen overlay) open scrolled to the top.
        (function watchPopups() {
            const shown = new WeakMap();
            const isPopup = el => el && el.nodeType === 1 && el.classList.contains("fixed") && el.classList.contains("inset-0");
            const check = el => {
                const visible = getComputedStyle(el).display !== "none";
                if (visible && !shown.get(el)) {
                    resetScrollIn(el);
                    requestAnimationFrame(() => resetScrollIn(el));
                }
                shown.set(el, visible);
            };
            const start = () => {
                document.querySelectorAll(".fixed.inset-0").forEach(el => shown.set(el, getComputedStyle(el).display !== "none"));
                new MutationObserver(muts => {
                    muts.forEach(m => {
                        if (m.type === "attributes" && isPopup(m.target)) check(m.target);
                        else if (m.type === "childList") m.addedNodes.forEach(n => { if (isPopup(n)) check(n); });
                    });
                }).observe(document.body, { attributes: true, attributeFilter: ["class", "style"], subtree: true, childList: true });
            };
            if (document.body) start(); else window.addEventListener("DOMContentLoaded", start);
        })();

        // Once the database is locked these reads only succeed after sign-in, so a failed listener is
        // re-attached by onFirebaseSignedIn(). While the database is open they start straight away.
        function onFirebaseSignedIn() {
            attachCoreListeners();
            try { fetchRecordsFromFirebase(); } catch (e) {}
            attachRolesListener();
        }

        function attachCoreListeners() {
            if (!db) return;
            if (!window.__docsListenerAttached) {
            window.__docsListenerAttached = true;
            // Attachment bytes live in their own node; merge them onto whatever the
            // hub document carries so downloads work after a reload on another machine.
            db.ref("axiomDocs").on("value", (snap) => {
                const val = snap.val();
                if (!val || typeof val !== "object") return;
                const byId = {};
                Object.keys(val).forEach(id => { if (val[id] && val[id].dataUrl) { byId[id] = val[id].dataUrl; if (!docBytesCache[id]) docBytesCache[id] = val[id].dataUrl; } });
                const rehydrate = (list) => {
                    let touched = false;
                    (Array.isArray(list) ? list : []).forEach(f => {
                        if (f && f.id && !f.dataUrl && byId[f.id]) { f.dataUrl = byId[f.id]; docsSynced[f.id] = true; touched = true; }
                        if (f && f.id && f.dataUrl) docsSynced[f.id] = true;
                    });
                    return touched;
                };
                rehydrate(appState.surveyTemplates);
                rehydrate(appState.icfTemplates);
                if (appState.contracting) {
                    (appState.contracting.contracts || []).forEach(c => rehydrate(c.attachments));
                    (appState.contracting.pricing || []).forEach(p => rehydrate(p.attachments));
                }
            }, () => { window.__docsListenerAttached = false; });
            }

            if (window.__hubListenerAttached) return;
            window.__hubListenerAttached = true;
            db.ref("axiomHub").on("value", (snap) => {
                const rawVal = snap.val();
                if (!rawVal) {
                    // Fresh database: publish whatever this browser already holds so the
                    // modules populated before now are not stranded locally.
                    hubReady = true;
                    setSyncStatus("local", "No cloud data yet — uploading this device's data.");
                    if (appState.currentUser) scheduleFirebasePush();
                    return;
                }
                const sig = JSON.stringify(rawVal);
                if (sig && sig === lastSyncedSignature) return;

                let needsPushBack = false;
                isApplyingRemoteSync = true;
                try {
                    const hadMissing = applyRemoteHub(rawVal);
                    lastSyncedSignature = sig;
                    hubReady = true;
                    saveToLocalStorage();
                    rerenderActiveModule();
                    needsPushBack = hadMissing && !!appState.currentUser;
                    if (!needsPushBack) setSyncStatus("saved");
                } catch (err) {
                    console.warn("Applying cloud data failed:", err);
                    setSyncStatus("error", "Could not apply cloud data.");
                } finally {
                    isApplyingRemoteSync = false;
                }
                // Push AFTER the guard is released — scheduling it inside would be
                // swallowed by the isApplyingRemoteSync check and the merged data
                // would never reach Firebase.
                if (needsPushBack) {
                    setSyncStatus("syncing", "Filling in missing collections.");
                    scheduleFirebasePush();
                }
            }, (err) => {
                window.__hubListenerAttached = false;
                console.warn("Firebase read failed:", err);
                if (err && /permission/i.test(String(err.code || err.message))) setSyncStatus("idle", "Sign in to load the data.");
                else setSyncStatus("error", "Could not read from Firebase.");
            });
        }
