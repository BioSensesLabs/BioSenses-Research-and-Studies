    (function () {
        try {
            var ACTIVE = ["scheduled", "confirmed", "completed"];
            var EARLY = ["In-Progress", "Pending Review", "Pending Scheduling"];
            var STATUS_COLORS = [["In-Progress", "#94a3b8"], ["Pending Review", "#f59e0b"], ["Pending Scheduling", "#a78bfa"], ["Scheduled", "#2f7fc4"],
                ["Pending Sample Collection", "#38bdf8"], ["Pending Shipment", "#14b8a6"], ["Completed", "#059669"], ["Cancelled", "#e11d48"], ["Failed", "#9f1239"]];
            function esc(s) { try { return escapeHtml(s == null ? "" : String(s)); } catch (e) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); } }
            function up(s) { return String(s == null ? "" : s).trim().toUpperCase(); }
            function low(s) { return String(s == null ? "" : s).trim().toLowerCase(); }
            function norm(s) { try { return normText(s); } catch (e) { return low(s); } }
            function ready() { try { return !!appState.currentUser && typeof hubReady !== "undefined" && hubReady; } catch (e) { return false; } }
            function canSee(mod) { try { var role = appState.currentUser ? appState.currentUser.role : ""; return !!role && roleCanAccessModule(role, mod); } catch (e) { return false; } }

            // ---------- Shared data readers ----------
            function sheets() { return (appState.recruitment && appState.recruitment.sheets) || {}; }
            function allCases() {
                var out = [];
                Object.keys(sheets()).forEach(function (name) {
                    ((sheets()[name] || {}).cases || []).forEach(function (c) { if (c) out.push({ sheet: name, c: c }); });
                });
                return out;
            }
            function caseDisease(x) { return x.c.disease || (function () { try { return resolveDiseaseFromSheetName(x.sheet); } catch (e) { return x.sheet; } })(); }
            function schedRows() {
                var out = [];
                Object.keys(appState.scheduling || {}).forEach(function (m) { (((appState.scheduling[m] || {}).rows) || []).forEach(function (r) { if (r) out.push(r); }); });
                return out;
            }
            function sopList() {
                try { if (Array.isArray(sopRecordsList) && sopRecordsList.length) return sopRecordsList; } catch (e) { }
                return appState.sopRecords || [];
            }
            function released(r) { return low(r.status || (r.finalRelease || {}).status) === "released"; }
            function sopForCode(code) {
                if (!code) return [];
                var re = new RegExp("(^|[^A-Z0-9])" + code.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "($|[^A-Z0-9])");
                return sopList().filter(function (r) {
                    if (!r) return false;
                    if (up(r.patientCode) === code) return true;
                    return [r.sampleID, r.specimenId, r.finalRelease && r.finalRelease.sampleID].filter(Boolean).some(function (v) { return re.test(up(v)); });
                });
            }
            function dateKey(r) {
                var d = String(r["Visit Date"] || "").trim(), t = String(r["Visit Time"] || "").trim();
                var m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/.exec(d);
                if (m) d = m[3] + "-" + ("0" + m[2]).slice(-2) + "-" + ("0" + m[1]).slice(-2);
                return d + " " + t;
            }
            function apptText(r) {
                var when = [String(r["Visit Date"] || "").trim(), String(r["Visit Time"] || "").trim()].filter(Boolean).join(" ");
                var txt = [when, String(r["Visit Model"] || "").trim()].filter(Boolean).join(" \u00b7 ");
                var st = String(r["Appointment Status"] || "").trim();
                return (txt || "Appointment") + (st ? " (" + st + ")" : "");
            }
            function schedByCode() {
                var map = {};
                schedRows().forEach(function (r) {
                    var code = up(r["Patient Code"]); if (!code) return;
                    var e = map[code] || (map[code] = { active: [], all: 0 });
                    e.all++;
                    if (ACTIVE.indexOf(low(r["Appointment Status"])) >= 0) e.active.push(r);
                });
                Object.keys(map).forEach(function (k) { map[k].active.sort(function (a, b) { return dateKey(b).localeCompare(dateKey(a)); }); });
                return map;
            }

            // =====================================================================
            // 2. Automatic updates of Patient Recruitment
            // =====================================================================
            var syncing = false, syncTimer = null;
            function syncLinked() {
                if (syncing || !ready()) return;
                try { if (!canDo("recruitment", "edit")) return; } catch (e) { return; }
                var sched = schedByCode(), notes = [];
                allCases().forEach(function (x) {
                    var c = x.c, code = up(c.patientCode); if (!code) return;
                    var rs0 = normalizeRecordStatus(c.recordStatus), rs = rs0, what = [], touched = false;
                    var s = sched[code];
                    if (s && s.active.length) {
                        var txt = apptText(s.active[0]);
                        if (c.appointment !== txt) { c.appointment = txt; what.push("Appointment " + txt); touched = true; }
                        if (c.apptAuto !== txt) { c.apptAuto = txt; touched = true; }
                        if (EARLY.indexOf(rs) >= 0) rs = "Scheduled";
                    } else if (c.apptAuto) {
                        // The appointment that filled this case was cancelled or removed: back to Pending Scheduling,
                        // unless someone has since typed a different appointment by hand (then it is left alone).
                        var stillAuto = c.appointment === c.apptAuto;
                        c.apptAuto = null; touched = true;
                        if (stillAuto) {
                            c.appointment = null; what.push("Appointment cleared (appointment cancelled in Patient Scheduling)");
                            if (rs === "Scheduled") rs = "Pending Scheduling";
                        }
                    }
                    if (!c.processingDone && sopForCode(code).some(released)) { c.processingDone = true; what.push("Processing Completed"); touched = true; }
                    if (touched || rs !== rs0) {
                        var bs0 = normalizeReviewStatus(c.bsStatus, c.bsAccepted);
                        var r = recruitmentAutoRules({ bs: bs0, ax: normalizeReviewStatus(c.axiomStatus, c.axiomAccepted), rs: rs, processing: !!c.processingDone, shipment: !!c.shipmentDone });
                        if (r.bs !== bs0) { c.bsStatus = r.bs; c.bsAccepted = r.bs === "Accepted"; what.push("BioSenses Review " + r.bs); }
                        rs = r.rs;
                    }
                    if (rs !== rs0) { c.recordStatus = rs; what.push("Record Status " + rs0 + " \u2192 " + rs); }
                    if (what.length) notes.push(code + ": " + what.join(", "));
                    else if (touched) notes.push(null);
                });
                if (!notes.length) return;
                syncing = true;
                try {
                    saveToLocalStorage();
                    var real = notes.filter(Boolean);
                    if (real.length) logAudit("Patient Recruitment", "Update", "Automatic updates from Patient Scheduling and SOP Execution: " + real.join("; "), { count: real.length });
                    try { var mv = document.getElementById("mod-recruitment"); if (mv && !mv.classList.contains("hidden")) { renderRecruitmentTable(); renderRecruitmentStatsAndCharts(); } } catch (e) { }
                } finally { syncing = false; }
            }
            function scheduleSync() { if (syncing) return; clearTimeout(syncTimer); syncTimer = setTimeout(function () { try { syncLinked(); } catch (e) { } renderDash(); }, 400); }
            window.bsRecruitmentLinkSync = syncLinked;

            // =====================================================================
            // 1. Home dashboard
            // =====================================================================
            var dashState = { batch: "", disease: "", sort: "behind" };
            function ring(pct, label) {
                var c = 2 * Math.PI * 30, o = c * (1 - Math.max(0, Math.min(100, pct)) / 100);
                return '<svg width="78" height="78" viewBox="0 0 78 78" aria-hidden="true"><defs><linearGradient id="bsdRg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#12b3a1"/><stop offset="1" stop-color="#05668d"/></linearGradient></defs>' +
                    '<circle cx="39" cy="39" r="30" fill="none" stroke="#eef5f6" stroke-width="9"/><circle cx="39" cy="39" r="30" fill="none" stroke="url(#bsdRg)" stroke-width="9" stroke-linecap="round" stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + o.toFixed(1) + '" transform="rotate(-90 39 39)"/>' +
                    '<text x="39" y="44" text-anchor="middle" font-size="15" font-weight="800" fill="#0f2c39">' + esc(label) + '</text></svg>';
            }
            var TONES = { am: ["#fef3c7", "#92400e"], v: ["#ede9fe", "#5b21b6"], b: ["#e0efff", "#1d4f8a"], g: ["#d1fae5", "#047857"], t: ["#e8f6f4", "#0b5f58"],
                c: ["#ccfbf1", "#0f766e"], r: ["#ffe4e6", "#be123c"], dr: ["#fde2e7", "#881337"], s: ["#eef3f4", "#475569"] };
            function tile(label, val, tone) { var c = TONES[tone]; return '<div class="bsd-tile" style="background:' + c[0] + ';color:' + c[1] + '" title="' + esc(label) + '"><div class="tl">' + esc(label) + '</div><div class="tv">' + val + '</div></div>'; }
            function kpi(cls, label, value, sub) { return '<div class="bsd-kpi ' + cls + '"><div class="l">' + esc(label) + '</div><div class="v">' + value + '</div><div class="d">' + esc(sub || "") + '</div></div>'; }

            function computeStats() {
                var diseases = (appState.lookups.diseases || []).filter(Boolean);
                var byName = {};
                function entry(name) {
                    var key = norm(name); if (!key) return null;
                    if (!byName[key]) {
                        var d = diseases.find(function (x) { return norm(x.name) === key; }) || { name: name };
                        byName[key] = { name: d.name, acronym: d.acronym || "", batch: d.batchId || "", target: Number(d.targetCases) || 0, pipeline: 0, recruited: 0, rs: {},
                            bsPend: 0, axPend: 0, visitsDone: 0, visitsSched: 0, visitsPending: 0, visitsCancelled: 0, samples: 0, vials: 0 };
                    }
                    return byName[key];
                }
                diseases.forEach(function (d) { entry(d.name); });
                (appState.patients || []).forEach(function (p) { if (p && p.disease) { var e = entry(p.disease); if (e) e.pipeline++; } });
                var codeDisease = {};
                allCases().forEach(function (x) {
                    var e = entry(caseDisease(x)); if (!e) return;
                    var c = x.c; codeDisease[up(c.patientCode)] = e;
                    e.recruited++;
                    var rs = normalizeRecordStatus(c.recordStatus); e.rs[rs] = (e.rs[rs] || 0) + 1;
                    // Pending reviews exactly as the Recruitment work-queue cards count them.
                    if (recruitmentQuickMatch(c, "bs")) e.bsPend++;
                    if (recruitmentQuickMatch(c, "axiom")) e.axPend++;
                });
                function diseaseOfCode(code, fallback) {
                    if (codeDisease[code]) return codeDisease[code];
                    try { var p = findPatient(code); if (p && p.disease) return entry(p.disease); } catch (e) { }
                    return fallback ? entry(fallback) : null;
                }
                schedRows().forEach(function (r) {
                    var e = r["Disease"] ? entry(r["Disease"]) : diseaseOfCode(up(r["Patient Code"]));
                    if (!e) return;
                    var st = low(r["Appointment Status"]);
                    if (st === "completed") e.visitsDone++;
                    else if (st === "scheduled" || st === "confirmed") {
                        // visits whose time has passed are counted as "Pending update" instead
                        if (typeof schedulingDisplayStatus === "function" && schedulingDisplayStatus(r) === "Pending update") e.visitsPending++;
                        else e.visitsSched++;
                    }
                    else if (st === "cancelled") e.visitsCancelled++;
                });
                sopList().forEach(function (r) {
                    if (!r || !released(r)) return;
                    var e = r.disease ? entry(r.disease) : diseaseOfCode(up(r.patientCode));
                    if (!e) return;
                    e.samples++; e.vials += Number(r.cryovialCount) || 0;
                });
                return Object.keys(byName).map(function (k) { return byName[k]; });
            }

            function renderDash() {
                var home = document.getElementById("home-view"); if (!home) return;
                var box = document.getElementById("bsd-dash");
                if (!box) {
                    box = document.createElement("div"); box.id = "bsd-dash";
                    var first = home.firstElementChild;
                    home.insertBefore(box, first ? first.nextSibling : null);
                    box.addEventListener("change", function (e) {
                        var k = e.target.getAttribute("data-bsd"); if (!k) return;
                        dashState[k] = e.target.value; renderDash();
                    });
                    box.addEventListener("click", function (e) {
                        if (e.target.closest("[data-bsd-export]")) return exportDash();
                        var card = e.target.closest("[data-bsd-open]");
                        if (card) { try { openModule(card.getAttribute("data-bsd-open")); } catch (err) { } }
                    });
                }
                if (!appState.currentUser) { box.innerHTML = ""; return; }
                var seePipe = canSee("pipeline"), seeRec = canSee("recruitment"), seeSch = canSee("scheduling"), seeSop = canSee("sop");
                if (!seePipe && !seeRec && !seeSch && !seeSop) { box.innerHTML = ""; return; }
                var all = computeStats();
                var batches = Array.from(new Set(all.map(function (d) { return d.batch; }).filter(Boolean))).sort();
                var list = all.filter(function (d) { return (!dashState.batch || d.batch === dashState.batch) && (!dashState.disease || d.name === dashState.disease); });
                var sum = function (f) { return list.reduce(function (s, d) { return s + f(d); }, 0); };
                var target = sum(function (d) { return d.target; }), rec = sum(function (d) { return d.recruited; });
                var kpis = [];
                if (seePipe) kpis.push(kpi("bsd-t", "Pipeline patients", sum(function (d) { return d.pipeline; }), list.length + " disease" + (list.length === 1 ? "" : "s")));
                if (seeRec) {
                    kpis.push(kpi("bsd-b", "Recruited / target", rec + (target ? " <small>/ " + target + "</small>" : ""), target ? Math.round(rec / target * 100) + "% of target" : "No targets set"));
                    var bp = sum(function (d) { return d.bsPend; }), ap = sum(function (d) { return d.axPend; });
                    kpis.push(kpi("bsd-am", "Pending reviews", bp + ap, bp + " BioSenses \u00b7 " + ap + " AXIOM"));
                }
                if (seeSch) { var vPend = sum(function (d) { return d.visitsPending; }); kpis.push(kpi("bsd-v", "Scheduled visits", sum(function (d) { return d.visitsSched; }), sum(function (d) { return d.visitsDone; }) + " completed" + (vPend ? " \u00b7 " + vPend + " pending update" : ""))); }
                if (seeSop) {
                    kpis.push(kpi("bsd-g", "Samples processed", sum(function (d) { return d.samples; }), "Released SOP records"));
                    kpis.push(kpi("bsd-t", "Cryovials", sum(function (d) { return d.vials; }), "Full vials in released records"));
                }
                var sorted = list.slice().sort(function (a, b) {
                    if (dashState.sort === "name") return String(a.name).localeCompare(String(b.name));
                    if (dashState.sort === "recruited") return b.recruited - a.recruited;
                    var da = (a.rs["Completed"] || 0) + (a.rs["Pending Shipment"] || 0), db = (b.rs["Completed"] || 0) + (b.rs["Pending Shipment"] || 0);
                    var ga = a.target ? da / a.target : 9, gb = b.target ? db / b.target : 9;
                    return ga - gb || b.target - a.target;
                });
                var legend = '<div class="bsd-legend">' + STATUS_COLORS.map(function (s) { return '<span style="--c:' + s[1] + '">' + esc(s[0]) + '</span>'; }).join("") + '</div>';
                var cards = sorted.map(function (d) {
                    var done = (d.rs["Completed"] || 0) + (d.rs["Pending Shipment"] || 0);
                    var pct = d.target ? Math.round(done / d.target * 100) : null;
                    var stack = d.recruited ? STATUS_COLORS.map(function (s) { var n = d.rs[s[0]] || 0; return n ? '<div title="' + esc(s[0]) + ': ' + n + '" style="width:' + (n / d.recruited * 100).toFixed(2) + '%;background:' + s[1] + '"></div>' : ""; }).join("") : "";
                    var recTiles = [tile("Pending entries", d.rs["In-Progress"] || 0, "b"), tile("Pending BioSenses", d.bsPend, "am"), tile("Pending AXIOM", d.axPend, "am"),
                        tile("Pending scheduling", d.rs["Pending Scheduling"] || 0, "v"), tile("Pending shipment", d.rs["Pending Shipment"] || 0, "c"), tile("Completed", d.rs["Completed"] || 0, "g"),
                        tile("Cancelled", d.rs["Cancelled"] || 0, "r"), tile("Failed", d.rs["Failed"] || 0, "dr")];
                    var opsTiles = [];
                    if (seeSch) opsTiles.push(tile("Visits completed", d.visitsDone, "g"), tile("Visits scheduled", d.visitsSched, "t"), tile("Pending update", d.visitsPending, "am"), tile("Visits cancelled", d.visitsCancelled, "r"));
                    if (seeSop) opsTiles.push(tile("Samples processed", d.samples, "g"), tile("Cryovials", d.vials, "t"));
                    return '<div class="bsd-dis" data-bsd-open="recruitment" title="Open Patient Recruitment"><div class="bsd-dtop">' + ring(pct === null ? 0 : pct, pct === null ? String(done) : pct + "%") +
                        '<div style="min-width:0"><div class="ac">' + esc(d.acronym || d.batch || "") + '</div><div class="nm">' + esc(d.name) + '</div><div class="sb">' + done + ' completed or pending shipment' + (d.target ? ' of ' + d.target + ' target' : ' \u00b7 no target set') + '</div><div class="sb">' + d.recruited + ' recruited' + (d.batch ? ' \u00b7 ' + esc(d.batch) : '') + '</div></div></div>' +
                        '<div class="bsd-lab">Record status</div><div class="bsd-stack">' + stack + '</div>' +
                        '<div class="bsd-lab">Recruitment</div><div class="bsd-tiles">' + recTiles.join("") + '</div>' +
                        (opsTiles.length ? '<div class="bsd-lab">' + (seeSch && seeSop ? 'Scheduling & processing' : seeSch ? 'Scheduling' : 'Processing') + '</div><div class="bsd-tiles" style="grid-template-columns:repeat(' + opsTiles.length + ',minmax(0,1fr))">' + opsTiles.join("") + '</div>' : '') + '</div>';
                }).join("");
                var pipeRows = list.filter(function (d) { return d.pipeline; }).sort(function (a, b) { return b.pipeline - a.pipeline; });
                var pmax = Math.max.apply(null, pipeRows.map(function (d) { return d.pipeline; }).concat([1]));
                box.innerHTML = '<div class="bsd-wrap">' +
                    '<div class="bsd-head"><div><h2>Dashboard</h2><p>Live summary of all modules</p></div><div class="bsd-tools">' +
                    '<select data-bsd="batch"><option value="">Batch: All</option>' + batches.map(function (b) { return '<option ' + (b === dashState.batch ? "selected" : "") + '>' + esc(b) + '</option>'; }).join("") + '</select>' +
                    '<select data-bsd="disease"><option value="">Disease: All</option>' + all.map(function (d) { return d.name; }).sort().map(function (n) { return '<option ' + (n === dashState.disease ? "selected" : "") + '>' + esc(n) + '</option>'; }).join("") + '</select>' +
                    '<button type="button" class="bsd-btn" data-bsd-export><i class="fa-solid fa-file-excel" style="color:#0a9488;margin-right:6px"></i>Export</button></div></div>' +
                    '<div class="bsd-kpis">' + kpis.join("") + '</div>' +
                    (seeRec ? '<div class="bsd-card"><div class="bsd-ch"><div><h3>Patients requirement by disease</h3><p>Progress to target (completed + pending shipment), record statuses, reviews' + (seeSch ? ', scheduling' : '') + (seeSop ? ' and processing' : '') + '. Click a disease to open Patient Recruitment.</p></div>' +
                        '<select data-bsd="sort" class="bsd-btn"><option value="behind" ' + (dashState.sort === "behind" ? "selected" : "") + '>Sort: most behind target</option><option value="recruited" ' + (dashState.sort === "recruited" ? "selected" : "") + '>Sort: most recruited</option><option value="name" ' + (dashState.sort === "name" ? "selected" : "") + '>Sort: name</option></select></div>' +
                        legend + (cards ? '<div class="bsd-grid">' + cards + '</div>' : '<div class="bsd-empty">No diseases match the filters.</div>') + '</div>' : '') +
                    (seePipe ? '<div class="bsd-card"><div class="bsd-ch"><div><h3>Patients pipeline</h3><p>Patients per disease in the Patients Pipeline</p></div></div>' +
                        (pipeRows.length ? pipeRows.map(function (d) { return '<div class="bsd-hb"><span title="' + esc(d.name) + '" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(d.name) + '</span><div class="bsd-track"><div class="bsd-fill" style="width:' + (d.pipeline / pmax * 100).toFixed(1) + '%"></div></div><b>' + d.pipeline + '</b></div>'; }).join("") : '<div class="bsd-empty">No pipeline patients yet.</div>') + '</div>' : '') +
                    '</div>';
            }
            function exportDash() {
                if (typeof XLSX === "undefined") { try { showToast("Excel library unavailable.", "amber"); } catch (e) { } return; }
                var rows = computeStats().filter(function (d) { return (!dashState.batch || d.batch === dashState.batch) && (!dashState.disease || d.name === dashState.disease); }).map(function (d) {
                    return { "Disease": d.name, "Batch": d.batch, "Pipeline Patients": d.pipeline, "Target Cases": d.target, "Recruited": d.recruited,
                        "Pending Shipment": d.rs["Pending Shipment"] || 0, "Completed": d.rs["Completed"] || 0, "Pending BioSenses Review": d.bsPend, "Pending AXIOM Review": d.axPend,
                        "Pending Scheduling": d.rs["Pending Scheduling"] || 0, "Pending Entries": d.rs["In-Progress"] || 0, "Cancelled": d.rs["Cancelled"] || 0, "Failed": d.rs["Failed"] || 0,
                        "Scheduling - Completed": d.visitsDone, "Scheduling - Scheduled": d.visitsSched, "Scheduling - Pending Update": d.visitsPending, "Scheduling - Cancelled": d.visitsCancelled, "Total Samples Processed": d.samples, "Total Cryovials": d.vials };
                });
                var wb = XLSX.utils.book_new();
                XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), "By disease");
                var d = new Date(), p = function (n) { return ("0" + n).slice(-2); };
                XLSX.writeFile(wb, "BioSenses_Dashboard_" + d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + ".xlsx");
            }
            window.bsRenderDashboard = renderDash;

            // =====================================================================
            // 3. Recruitment form: stage cards and tabs
            // =====================================================================
            var TAB_LABELS = [["details", "Patient Details"], ["requirements", "Disease Requirements"], ["review", "Patient Review"]];
            var rsxTab = "details";
            function fieldsBox() { return document.getElementById("record-modal-fields"); }
            function isRecruitment() { try { return modalContext && modalContext.type === "recruitment"; } catch (e) { return false; } }
            function tabOf(el) {
                if (el.querySelector('[name="bsStatus"], [name="axiomStatus"]')) return "review";
                if (el.querySelector('#rec-core-tests-tbody, [name="sampleReq"], #rec-inc-tbody, #rec-exc-tbody')) return "requirements";
                return "details";
            }
            function showTab(t) {
                rsxTab = t;
                var box = fieldsBox(); if (!box) return;
                Array.prototype.forEach.call(box.children, function (el) {
                    var tt = el.getAttribute("data-rsx-tab"); if (!tt) return;
                    el.classList.toggle("rsx-off", tt !== t);
                });
                Array.prototype.forEach.call(box.querySelectorAll(".rsx-tab"), function (b) { b.classList.toggle("on", b.getAttribute("data-rsx") === t); });
            }
            function stageCards() {
                var box = fieldsBox(); if (!box) return;
                var target = box.querySelector("#rsx-stages"); if (!target) return;
                var f = function (n) { return box.querySelector('[name="' + n + '"]'); };
                var code = up((f("patientCode") || {}).value);
                var patient = null; try { patient = code ? findPatient(code) : null; } catch (e) { }
                var isNew = (function () { try { return modalContext.idx === null || modalContext.idx === undefined; } catch (e) { return true; } })();
                var bs = (f("bsStatus") || {}).value || "", ax = (f("axiomStatus") || {}).value || "";
                var chk = function (n) { var el = f(n); return !!(el && el.checked); };
                var sch = code ? (schedByCode()[code] || { active: [] }) : { active: [] };
                var appt = String((f("appointment") || {}).value || "").trim();
                var sop = code ? sopForCode(code) : [];
                var rel = sop.filter(released).length;
                var nextAppt = sch.active[0];
                var stages = [
                    ["In Pipeline", !!patient, patient ? (patient.recordDate || "Yes") : (code ? "Not found" : "Choose a patient")],
                    ["Recruited", !isNew, isNew ? "On save" : "Case saved"],
                    ["BioSenses review", bs === "Accepted", bs || "Pending", bs === "Rejected"],
                    ["AXIOM review", ax === "Accepted", ax || "Pending", ax === "Rejected"],
                    ["Scheduled", !!nextAppt || !!appt, nextAppt ? ([nextAppt["Visit Date"], nextAppt["Visit Time"]].filter(Boolean).join(" ") || nextAppt["Appointment Status"]) : (appt ? "Appointment set" : "")],
                    ["ICF completed", chk("icfDone"), ""],
                    ["Survey completed", chk("surveyDone"), ""],
                    ["Sample collected", chk("sampleCollected"), ""],
                    ["Processing completed", chk("processingDone"), rel ? rel + " released" : ""],
                    ["SOP logged", sop.length > 0, sop.length ? sop.length + " record" + (sop.length === 1 ? "" : "s") : ""],
                    ["Shipment completed", chk("shipmentDone"), ""]
                ];
                var done = stages.filter(function (s) { return s[1]; }).length;
                var nextIdx = stages.findIndex(function (s) { return !s[1] && !s[3]; });
                var rs = (f("recordStatus") || {}).value || "";
                box.querySelector("#rsx-count").textContent = "Record Status: " + rs + " \u00b7 " + done + " of " + stages.length + " stages done";
                target.innerHTML = stages.map(function (s, i) {
                    var cls = s[3] ? "rsx-bad" : s[1] ? "rsx-done" : i === nextIdx ? "rsx-now" : "rsx-todo";
                    var mark = s[3] ? "\u2715" : s[1] ? "\u2713" : String(i + 1);
                    var detail = s[3] ? "Rejected" : (i === nextIdx && !s[2] ? "Next step" : s[2]);
                    return '<div class="rsx-st ' + cls + '"><span class="n">' + mark + '</span><div class="tx"><div class="t">' + esc(s[0]) + '</div><div class="d">' + esc(detail || "") + '</div></div></div>';
                }).join("");
            }
            // Sample Requirements: read-only checklist built from the (hidden) original field, so saving is unchanged.
            function sampleReqList() {
                var box = fieldsBox(); if (!box) return;
                var list = box.querySelector("#rsx-req"), req = box.querySelector('textarea[name="sampleReq"]');
                if (!list || !req) return;
                var items = String(req.value || "").split(/[;\n]+/).map(function (x) { return x.replace(/^\s*[-\u2022*\u00b7]+\s*/, "").trim(); }).filter(Boolean);
                list.classList.toggle("empty", !items.length);
                list.innerHTML = items.length ? items.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("")
                    : "<li>No sample requirements are set for this disease. They are managed in Administration \u2192 Lookup Tables (Sample Requirements).</li>";
            }
            function enhanceRecruitmentForm() {
                if (!isRecruitment()) return;
                var box = fieldsBox(); if (!box || box.querySelector("#rsx-head")) return;
                Array.prototype.forEach.call(box.children, function (el) { el.setAttribute("data-rsx-tab", tabOf(el)); });
                var head = document.createElement("div");
                head.id = "rsx-head"; head.className = "sm:col-span-2";
                head.style.cssText = "display:flex;flex-direction:column;gap:12px";
                head.innerHTML = '<div class="rsx-progress"><div class="rsx-ph"><b>Patient progress</b><span id="rsx-count"></span></div><div class="rsx-stages" id="rsx-stages"></div></div>' +
                    '<div><div class="rsx-tabs" role="tablist">' + TAB_LABELS.map(function (t) { return '<button type="button" class="rsx-tab" role="tab" data-rsx="' + t[0] + '">' + esc(t[1]) + '</button>'; }).join("") + '</div></div>';
                box.insertBefore(head, box.firstChild);
                head.addEventListener("click", function (e) { var b = e.target.closest("[data-rsx]"); if (b) showTab(b.getAttribute("data-rsx")); });
                var req = box.querySelector('textarea[name="sampleReq"]');
                if (req) {
                    // A case saved without requirements takes them from the Lookups for its disease (the field is read-only now).
                    if (!String(req.value || "").trim()) {
                        try { var dis = (box.querySelector('[name="disease"]') || {}).value; var lk = dis ? sampleRequirementForDisease(dis) : ""; if (lk) req.value = lk; } catch (e) { }
                    }
                    req.classList.add("rsx-hide");
                    var hint = box.querySelector("#sample-req-hint"); if (hint) hint.classList.add("rsx-hide");
                    var list = document.createElement("ul"); list.id = "rsx-req"; list.className = "rsx-req";
                    req.parentNode.insertBefore(list, req.nextSibling);
                }
                showTab("details");
                stageCards();
                sampleReqList();
                var t = null, refresh = function () { clearTimeout(t); t = setTimeout(function () { stageCards(); sampleReqList(); }, 120); };
                box.addEventListener("change", refresh); box.addEventListener("input", refresh);
            }
            // Messages and missing fields on another tab: show that tab first.
            function hookForm() {
                var form = document.getElementById("record-modal-form");
                if (!form || form.__rsxHooked) return;
                form.__rsxHooked = true;
                form.addEventListener("invalid", function (e) {
                    if (!isRecruitment()) return;
                    var holder = e.target.closest("[data-rsx-tab]");
                    if (holder && holder.classList.contains("rsx-off")) showTab(holder.getAttribute("data-rsx-tab"));
                }, true);
                form.addEventListener("submit", function () {
                    if (!isRecruitment()) return;
                    var st = form.querySelector('[name="recordStatus"]'), ap = form.querySelector('[name="appointment"]');
                    var need = (!form.querySelector('[name="disease"]') || !form.querySelector('[name="disease"]').value) || !(form.querySelector('[name="patientCode"]') || {}).value
                        || (st && st.value === "Scheduled" && ap && !ap.value.trim());
                    if (need && rsxTab !== "details") showTab("details");
                }, true);
            }

            // ---------- Hooks into the existing app (wrap, never replace behaviour) ----------
            function wrap(name, after) {
                var orig = window[name];
                if (typeof orig !== "function" || orig.__bsWrapped) return;
                var w = function () { var res = orig.apply(this, arguments); try { after.apply(this, arguments); } catch (e) { } return res; };
                w.__bsWrapped = true;
                window[name] = w;
            }
            // Patient Scheduling opens on this month's tab (or the closest month that has a tab).
            function pickCurrentSchedulingMonth() {
                try {
                    var months = sortedSchedulingMonths(); if (!months.length) return;
                    var now = new Date(), cur = now.getFullYear() * 12 + now.getMonth();
                    var withIdx = months.map(function (m) { var p = parseSchedulingMonth(m); return { m: m, i: p ? p.year * 12 + p.month : null }; }).filter(function (x) { return x.i !== null; });
                    var exact = withIdx.find(function (x) { return x.i === cur; });
                    var past = withIdx.filter(function (x) { return x.i < cur; }).pop();
                    var next = withIdx.find(function (x) { return x.i > cur; });
                    var pick = exact || past || next;
                    if (pick) appState.schedulingMonth = pick.m;
                } catch (e) { }
            }
            (function () {
                var orig = window.openModule;
                if (typeof orig !== "function" || orig.__bsSched) return;
                var w = function (mod) { if (mod === "scheduling") pickCurrentSchedulingMonth(); return orig.apply(this, arguments); };
                w.__bsSched = true; w.__bsWrapped = orig.__bsWrapped;
                window.openModule = w;
            })();
            wrap("openRecruitmentModal", function () { enhanceRecruitmentForm(); });
            wrap("handleRecordModalSave", function () { scheduleSync(); });
            wrap("saveToLocalStorage", function () { scheduleSync(); });
            wrap("updateHomeSummaryCounts", function () { scheduleSync(); renderDash(); });
            wrap("goHome", function () { renderDash(); });
            // Shared with the Weekly Progress Report, so it shows exactly the dashboard's per-disease figures.
            window.bsdComputeStats = computeStats;
            window.BSD_STATUS_COLORS = STATUS_COLORS;
            window.bsdSopForCode = function (code) { return sopForCode(up(code)); };
            window.bsdReleased = released;
            function start() { hookForm(); renderDash(); }
            if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
        } catch (e) { /* If anything goes wrong, the rest of the app is not affected. */ }
    })();
