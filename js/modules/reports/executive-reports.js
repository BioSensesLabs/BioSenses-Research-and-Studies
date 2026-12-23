        // ==================== EXECUTIVE REPORTS: CHANGE HISTORY, DAILY SNAPSHOTS, REPORT ====================
        // Firebase nodes (nothing here lives only in the browser):
        //   axiomHistory/<YYYY-MM-DD>/<id>  one entry per record created, changed (field old -> new) or deleted,
        //                                   found by comparing tracked fields before and after every local save.
        //   axiomSnapshots/<YYYY-MM-DD>     the day's main totals, refreshed through the day (last write = end of day),
        //                                   and (from 2026.12.23) per-disease progress for the Weekly Progress Report.
        //   axiomReports/<id>               reports saved from the Reports module, kept exactly as generated.
        const HISTORY_NODE = "axiomHistory", SNAPSHOT_NODE = "axiomSnapshots", REPORTS_NODE = "axiomReports";
        var historyBaseline = null, historyUnsent = [], historyRecent = [], historyFlushTimer = null;
        var snapshotLastSig = "", snapshotLastAt = 0, snapshotTimer = null;

        function rpPad(n) { return String(n).padStart(2, "0"); }
        // ---------- Jordan time (Asia/Amman) ----------
        // Every date and time the app shows, and every "today", "this week" or "this month", is Jordan time,
        // whatever time zone the computer is set to. Stored timestamps stay as absolute ISO instants.
        function joFmt() {
            if (!joFmt.f) joFmt.f = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Amman", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23", weekday: "short" });
            return joFmt.f;
        }
        // Jordan wall-clock parts of an instant: { y, m (1-12), d, H, M, S, wd (0 = Sunday) }, or null for an invalid date.
        function joParts(v) {
            const x = v instanceof Date ? v : new Date(v === undefined ? Date.now() : v);
            if (isNaN(x.getTime())) return null;
            const o = {};
            joFmt().formatToParts(x).forEach(part => { o[part.type] = part.value; });
            return { y: +o.year, m: +o.month, d: +o.day, H: (+o.hour) % 24, M: +o.minute, S: +o.second, wd: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(o.weekday) };
        }
        // The instant (ms) of a Jordan wall-clock time. Month is 0-11 and may overflow, like Date.UTC.
        function joInstant(y, m0, d, H, M, S) {
            const guess = Date.UTC(y, m0, d, H || 0, M || 0, S || 0);
            const p = joParts(guess);
            return guess - (Date.UTC(p.y, p.m - 1, p.d, p.H, p.M, p.S) - guess);
        }
        // "2026-12-12T21:05" (as typed in a date-time box) read as Jordan time.
        function joParseLocal(str) {
            const m = String(str || "").match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/);
            return m ? joInstant(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)) : Date.parse(str);
        }
        const JO_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
        function joToday() { return dayKey(new Date()); }
        // 12 Dec 2026 21:05 (seconds optional)
        function joDateTime(v, withSeconds) {
            const p = joParts(v);
            if (!p) return String(v || "");
            return rpPad(p.d) + " " + JO_MONTHS[p.m - 1] + " " + p.y + " " + rpPad(p.H) + ":" + rpPad(p.M) + (withSeconds ? ":" + rpPad(p.S) : "");
        }
        function joTime(v) { const p = joParts(v); return p ? rpPad(p.H) + ":" + rpPad(p.M) + ":" + rpPad(p.S) : ""; }

        function dayKey(d) { const p = joParts(d); return p ? p.y + "-" + rpPad(p.m) + "-" + rpPad(p.d) : "NaN-NaN-NaN"; }
        function rpYes(v) { return v ? "Yes" : "No"; }
        function rpKey(s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, "_"); }
        function rpId(prefix) { return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

        // The fields whose changes are worth reporting, per record. Keys are stable across saves.
        function trackEntities() {
            const out = {}, refs = {};
            const put = (key, m, e, f, obj, d) => {
                let k = key, n = 2;
                while (out[k]) k = key + "#" + (n++);
                out[k] = { m: m, e: String(e || ""), d: String(d || ""), f: f };
                if (obj && typeof obj === "object") refs[k] = obj;
            };
            const sheets = (appState.recruitment && appState.recruitment.sheets) || {};
            Object.keys(sheets).forEach(sh => (((sheets[sh] || {}).cases) || []).forEach((c, i) => {
                if (!c || typeof c !== "object") return;
                const code = String(c.patientCode || "").trim();
                put("rec|" + (code ? code.toUpperCase() : sh + "#" + i), "Recruitment", code || ("Case " + (i + 1) + " · " + sh), {
                    disease: String(c.disease || sh),
                    bs: normalizeReviewStatus(c.bsStatus, c.bsAccepted),
                    axiom: normalizeReviewStatus(c.axiomStatus, c.axiomAccepted),
                    record: normalizeRecordStatus(c.recordStatus),
                    survey: rpYes(c.surveyDone), icf: rpYes(c.icfDone), sample: rpYes(c.sampleCollected),
                    processing: rpYes(c.processingDone), shipment: rpYes(c.shipmentDone),
                    profile: String(c.profileUrl || "").trim() ? "Linked" : "Missing"
                }, c, c.disease || sh);
            }));
            (appState.patients || []).forEach((p, i) => p && put("pat|" + String(p.patientCode || i).toUpperCase(), "Pipeline", p.patientCode || ("Patient " + (i + 1)), { disease: String(p.disease || "") }, p, p.disease));
            Object.keys(appState.sourcing || {}).forEach(tab => ((((appState.sourcing || {})[tab] || {}).rows) || []).forEach((r, i) => r &&
                put("src|" + tab + "|" + String(r.name || i), "Sourcing", (r.name || "Row " + (i + 1)) + " (" + tab + ")", { visit: String(r.visitStatus || "") }, r)));
            (appState.patientProfiles || []).forEach(p => p && put("prof|" + String(p.patientCode || "").toUpperCase(), "Repository", p.patientCode, { survey: p.surveyDocId ? "Created" : "None" }, p, p.disease));
            (appState.patientDocuments || []).forEach((d, i) => d && put("doc|" + (d.id || d.driveFileId || i), "Documents", (d.patientCode || "") + " · " + (d.category || ""), { category: String(d.category || "") }, d, d.disease));
            Object.keys(appState.scheduling || {}).forEach(month => ((((appState.scheduling || {})[month] || {}).rows) || []).forEach((r, i) => r &&
                put("sch|" + month + "|" + (r["Patient Code"] || r["Batch ID"] || i), "Scheduling", (r["Patient Code"] || r["Batch ID"] || "Row " + (i + 1)) + " · " + month,
                    { status: String(r["Appointment Status"] || ""), date: String(r["Visit Date"] || "") }, r, r["Disease"])));
            const inv = appState.inventory || {};
            (inv.items || []).forEach((it, i) => it && put("item|" + (it.id || i), "Inventory", it.name, { qty: String(Number(it.qty) || 0), stock: isLowStock(it) ? "Low" : "OK" }, it));
            (inv.suppliers || []).forEach((s, i) => s && put("sup|" + (s.id || i), "Inventory", s.name, { kind: "Supplier" }, s));
            const fin = appState.financial || {};
            [["patientTxns", "Patient"], ["batchTxns", "Batch"]].forEach(([k, label]) => (fin[k] || []).forEach((t, i) => t &&
                put("tx|" + (t.id || k + i), "Financial", label + " · " + (t.description || t.type || ""),
                    { status: normalizeFinStatus(t.status), amount: String(Number(t.amount) || 0), invoice: String(t.invoiceNo || "") }, t, t.patientCode)));
            (fin.axiomPayments || []).forEach((x, i) => x && put("pay|" + (x.id || i), "Payments", x.paymentId || x.description, { jod: String(Number(x.amountJOD) || 0) }, x));
            (fin.invoices || []).forEach((x, i) => x && put("invc|" + (x.id || i), "Invoices", x.invoiceNo, { total: String(Number(x.totalJOD) || 0) }, x));
            const con = appState.contracting || {};
            (con.contracts || []).forEach((x, i) => x && put("con|" + (x.id || i), "Contracting", "Contract " + (x.id || i + 1), { status: String(x.status || "") }, x));
            (con.pricing || []).forEach((x, i) => x && put("pri|" + (x.id || i), "Contracting", "Pricing " + (x.id || i + 1), { status: String(x.status || "") }, x));
            (((appState.risks || {}).items) || []).forEach((x, i) => x && put("risk|" + (x.id || i), "Risks", (x.code || "") + " · " + String(x.description || "").slice(0, 60),
                { status: String(x.status || ""), owner: String(x.owner || ""), impact: String(x.impact || ""),
                  actions: (x.actions || []).map(a => [a.status, a.owner, a.dueDate, String(a.action || "").slice(0, 40)].join(" | ")).join(" ; "),
                  updates: String((x.actions || []).reduce((n, a) => n + (a.comments || []).length, 0)) }, x));
            (appState.surveyTemplates || []).forEach((x, i) => x && put("stpl|" + (x.id || i), "Templates", x.title, { kind: "Survey" }, x));
            (appState.icfTemplates || []).forEach((x, i) => x && put("itpl|" + (x.id || i), "Templates", x.title, { kind: "ICF" }, x));
            return { out: out, refs: refs };
        }

        function historyDiff(prev, next) {
            const ev = [];
            Object.keys(next).forEach(k => {
                const n = next[k], p = prev[k];
                if (!p) { ev.push({ key: k, m: n.m, e: n.e, d: n.d, k: "created", fields: n.f }); return; }
                Object.keys(n.f).forEach(f => {
                    const a = String(p.f[f] ?? ""), b = String(n.f[f] ?? "");
                    if (a !== b) ev.push({ key: k, m: n.m, e: n.e, d: n.d, k: "changed", field: f, from: a, to: b });
                });
            });
            Object.keys(prev).forEach(k => {
                if (!next[k]) { const p = prev[k]; ev.push({ key: k, m: p.m, e: p.e, d: p.d, k: "deleted", fields: p.f }); }
            });
            return ev;
        }

        // Called at the start of every save. Changes that arrive from Firebase only move the
        // baseline, so each change is recorded once, by the person who made it.
        function trackHistoryChanges() {
            try {
                const snap = trackEntities();
                const live = historyBaseline && !isApplyingRemoteSync && hubReady && appState.currentUser && canWrite();
                if (live) {
                    const ev = historyDiff(historyBaseline, snap.out);
                    if (ev.length) {
                        const now = new Date().toISOString(), actor = auditActor();
                        ev.forEach(e => {
                            const o = snap.refs[e.key];
                            // Timing kept on the record too, so "waiting since" works without reading history.
                            if (o && e.k === "created" && !o.createdAt) o.createdAt = now;
                            if (o && e.k === "changed" && e.m === "Recruitment" && (e.field === "bs" || e.field === "axiom" || e.field === "record")) o[e.field + "ChangedAt"] = now;
                            e.id = rpId("h");
                            e.ts = now; e.user = actor.user; e.role = actor.role;
                            historyUnsent.push(e);
                            historyRecent.push(e);
                        });
                        if (historyRecent.length > 5000) historyRecent = historyRecent.slice(-5000);
                        flushHistory();
                    }
                }
                historyBaseline = snap.out;
                if (hubReady && appState.currentUser && canWrite() && !isApplyingRemoteSync) scheduleSnapshot();
            } catch (err) {
                console.warn("Change history failed:", err);
            }
        }

        function flushHistory() {
            if (!db || !historyUnsent.length) return;
            const batch = historyUnsent.splice(0);
            batch.forEach(e => {
                Promise.resolve(db.ref(HISTORY_NODE + "/" + dayKey(e.ts) + "/" + e.id).set(JSON.parse(JSON.stringify(e)))).catch(err => {
                    console.warn("History write failed, will retry:", err && err.message);
                    historyUnsent.push(e);
                    clearTimeout(historyFlushTimer);
                    historyFlushTimer = setTimeout(flushHistory, 15000);
                });
            });
        }

        function rpCases() {
            const list = [];
            const sheets = (appState.recruitment && appState.recruitment.sheets) || {};
            Object.keys(sheets).forEach(sh => (((sheets[sh] || {}).cases) || []).forEach(c => c && list.push({ c: c, sh: sh })));
            return list;
        }

        function rpTxns() {
            const fin = appState.financial || {};
            return (fin.patientTxns || []).concat(fin.batchTxns || []).filter(Boolean);
        }

        function rpRound(n) { return Math.round((Number(n) || 0) * 100) / 100; }

        // The totals a daily snapshot keeps.
        function computeReportTotals() {
            const t = {};
            const cases = rpCases();
            t.rec_total = cases.length;
            REVIEW_STATUSES.forEach(s => { t["rec_bs_" + rpKey(s)] = 0; t["rec_ax_" + rpKey(s)] = 0; });
            RECORD_STATUSES.forEach(s => { t["rec_rs_" + rpKey(s)] = 0; });
            ["survey", "icf", "sample", "processing", "shipment", "profile_missing", "both_accepted"].forEach(k => { t["rec_" + k] = 0; });
            cases.forEach(({ c }) => {
                const bs = normalizeReviewStatus(c.bsStatus, c.bsAccepted), ax = normalizeReviewStatus(c.axiomStatus, c.axiomAccepted);
                t["rec_bs_" + rpKey(bs)]++;
                t["rec_ax_" + rpKey(ax)]++;
                t["rec_rs_" + rpKey(normalizeRecordStatus(c.recordStatus))]++;
                if (c.surveyDone) t.rec_survey++;
                if (c.icfDone) t.rec_icf++;
                if (c.sampleCollected) t.rec_sample++;
                if (c.processingDone) t.rec_processing++;
                if (c.shipmentDone) t.rec_shipment++;
                if (!String(c.profileUrl || "").trim()) t.rec_profile_missing++;
                if (bs === "Accepted" && ax === "Accepted") t.rec_both_accepted++;
            });
            // Recruitment work queues, as on the Recruitment cards (used by the Weekly Progress Report).
            ["entries", "scheduling", "bs", "axiom"].forEach(k => { t["rec_q_" + k] = cases.filter(({ c }) => recruitmentQuickMatch(c, k)).length; });
            // Cryovials of samples pending shipment (Weekly Progress Report).
            if (typeof weeklyShipmentVials === "function") { try { t.ship_vials = weeklyShipmentVials().vials; } catch (e) { } }
            t.patients = (appState.patients || []).length;
            t.sourcing = Object.keys(appState.sourcing || {}).reduce((a, k) => a + ((((appState.sourcing[k] || {}).rows) || []).length), 0);
            t.profiles = (appState.patientProfiles || []).length;
            t.survey_docs = (appState.patientProfiles || []).filter(p => p && p.surveyDocId).length;
            t.documents = (appState.patientDocuments || []).length;
            t.appointments = Object.keys(appState.scheduling || {}).reduce((a, k) => a + ((((appState.scheduling[k] || {}).rows) || []).length), 0);
            const items = ((appState.inventory || {}).items || []).filter(Boolean);
            t.inv_items = items.length;
            t.inv_low = items.filter(isLowStock).length;
            t.suppliers = ((appState.inventory || {}).suppliers || []).length;
            t.sop_records = (Array.isArray(sopRecordsList) && sopRecordsList.length) ? sopRecordsList.length : (appState.sopRecords || []).length;
            t.cryovials = weeklySopList().reduce((a, r) => a + (parseInt(r && r.cryovialCount) || 0), 0);
            const openRisks = riskItems().filter(x => x.status !== "Closed");
            t.risks_open = openRisks.filter(x => x.type === "risk").length;
            t.callouts_open = openRisks.filter(x => x.type === "callout").length;
            const fin = appState.financial || {};
            const txns = rpTxns();
            const sum = (list) => list.reduce((a, x) => a + (Number(x.amount) || 0), 0);
            t.fin_paid = rpRound(sum(txns.filter(x => normalizeFinStatus(x.status) === "Paid")));
            t.fin_pending = rpRound(sum(txns.filter(x => normalizeFinStatus(x.status) === "Pending")));
            t.fin_expenses = rpRound(t.fin_paid + t.fin_pending);
            t.fin_pay_jod = rpRound((fin.axiomPayments || []).reduce((a, x) => a + (Number(x && x.amountJOD) || 0), 0));
            t.fin_pay_usd = rpRound((fin.axiomPayments || []).reduce((a, x) => a + (Number(x && x.amountUSD) || 0), 0));
            t.fin_balance = rpRound(t.fin_pay_jod - t.fin_paid);
            t.fin_invoices = (fin.invoices || []).length;
            t.fin_invoiced = rpRound((fin.invoices || []).reduce((a, x) => a + (Number(x && x.totalJOD) || 0), 0));
            const invIds = new Set((fin.invoices || []).map(x => x && x.id));
            const uninv = txns.filter(x => normalizeFinStatus(x.status) === "Pending" && !(x.invoiceId && invIds.has(x.invoiceId)));
            t.fin_uninvoiced_count = uninv.length;
            t.fin_uninvoiced = rpRound(sum(uninv));
            t.contracts = ((appState.contracting || {}).contracts || []).length;
            t.pricing = ((appState.contracting || {}).pricing || []).length;
            return t;
        }

        function scheduleSnapshot() {
            clearTimeout(snapshotTimer);
            const newDay = !snapshotLastAt || dayKey(new Date()) !== dayKey(snapshotLastAt);
            const wait = newDay ? 0 : Math.max(1000, 60000 - (Date.now() - snapshotLastAt));
            snapshotTimer = setTimeout(writeSnapshot, wait);
        }

        function writeSnapshot() {
            if (!db || !appState.currentUser || !canWrite() || !hubReady) return;
            const totals = computeReportTotals();
            const diseases = typeof weeklyDiseaseSnapshot === "function" ? weeklyDiseaseSnapshot() : {};
            const day = dayKey(new Date());
            const sig = day + JSON.stringify(totals) + JSON.stringify(diseases);
            if (sig === snapshotLastSig) return;
            snapshotLastSig = sig;
            snapshotLastAt = Date.now();
            Promise.resolve(db.ref(SNAPSHOT_NODE + "/" + day).set({ date: day, at: new Date().toISOString(), by: auditActor().user, totals: totals, diseases: diseases }))
                .catch(err => { snapshotLastSig = ""; console.warn("Snapshot write failed:", err && err.message); });
        }

        // ---------- Report: ranges ----------
        const REPORT_PRESETS = [
            ["24h", "Last 24 hours"], ["today", "Today"], ["yesterday", "Yesterday"], ["7d", "Last 7 days"],
            ["30d", "Last 30 days"], ["month", "This month"], ["lastmonth", "Last month"], ["custom", "Custom range"]
        ];
        const reportState = { preset: "24h", from: "", to: "", model: null, saved: null, loading: false, savedList: [], savedBound: false };

        function rpStartOfDay(d) { const p = joParts(d); return new Date(p ? joInstant(p.y, p.m - 1, p.d) : NaN); }

        function reportRange() {
            const now = new Date();
            const sod = rpStartOfDay(now);
            let from, to = now;
            switch (reportState.preset) {
                case "today": from = sod; break;
                case "yesterday": to = new Date(sod.getTime() - 1); from = rpStartOfDay(sod.getTime() - 12 * 3600e3); break;
                case "7d": from = rpStartOfDay(sod.getTime() - 6 * 864e5 + 12 * 3600e3); break;
                case "30d": from = rpStartOfDay(sod.getTime() - 29 * 864e5 + 12 * 3600e3); break;
                case "month": { const p = joParts(now); from = new Date(joInstant(p.y, p.m - 1, 1)); break; }
                case "lastmonth": { const p = joParts(now); from = new Date(joInstant(p.y, p.m - 2, 1)); to = new Date(joInstant(p.y, p.m - 1, 1) - 1); break; }
                case "custom":
                    from = reportState.from ? new Date(joParseLocal(reportState.from)) : new Date(now.getTime() - 864e5);
                    to = reportState.to ? new Date(joParseLocal(reportState.to)) : now;
                    break;
                default: from = new Date(now.getTime() - 864e5);
            }
            const label = (REPORT_PRESETS.find(p => p[0] === reportState.preset) || ["", "Last 24 hours"])[1];
            return { from: from.getTime(), to: to.getTime(), label: label };
        }

        function rpFmtDT(ms) { return joDateTime(ms); }
        function rpFmtDay(key) {
            if (!key) return "—";
            const d = new Date(key + "T00:00:00");
            return isNaN(d) ? key : d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
        }

        // ---------- Report: data ----------
        function fetchHistoryRange(fromMs, toMs) {
            const local = () => historyRecent.slice();
            const inRange = list => {
                const seen = new Set();
                return list.filter(e => {
                    if (!e || !e.ts || seen.has(e.id)) return false;
                    seen.add(e.id);
                    const t = Date.parse(e.ts);
                    return t >= fromMs && t <= toMs;
                });
            };
            if (!db) return Promise.resolve(inRange(local()));
            const days = [];
            for (let d = rpStartOfDay(fromMs).getTime(); d <= toMs; d = rpStartOfDay(d + 36 * 3600e3).getTime()) days.push(dayKey(d));
            const vals = v => (v && typeof v === "object") ? Object.keys(v).map(k => v[k]) : [];
            const read = days.length > 92
                ? db.ref(HISTORY_NODE).once("value").then(s => {
                    const v = s.val() || {};
                    return [].concat.apply([], Object.keys(v).filter(k => k >= days[0] && k <= days[days.length - 1]).map(k => vals(v[k])));
                })
                : Promise.all(days.map(k => db.ref(HISTORY_NODE + "/" + k).once("value").then(s => vals(s.val())))).then(a => [].concat.apply([], a));
            return read.then(list => inRange(list.concat(local()))).catch(err => {
                console.warn("History read failed:", err && err.message);
                return inRange(local());
            });
        }

        function fetchSnapshots() {
            if (!db) return Promise.resolve({});
            return db.ref(SNAPSHOT_NODE).once("value").then(s => s.val() || {}).catch(() => ({}));
        }

        // A date-only field (2026-12-05) belongs to the period its day starts in.
        function rpDateIn(dateStr, a, b) {
            if (!dateStr) return false;
            const s = String(dateStr);
            const t = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(s + "T00:00:00").getTime() : Date.parse(s);
            return isFinite(t) && t >= a && t <= b;
        }
        function rpTsIn(ts, a, b) { const t = Date.parse(ts); return isFinite(t) && t >= a && t <= b; }

        const RP_AUDIT_MODULE = {
            "Sourcing Reference": "sourcing", "Patients Pipeline": "pipeline", "Patient Recruitment": "recruitment",
            "Patient Repository": "repository", "Survey Templates": "surveys", "ICF Templates": "icf",
            "Patient Scheduling": "scheduling", "SOP Execution": "sop", "Inventory": "inventory",
            "Financial": "financial", "Contracting": "contracting", "Risks & Callouts": "risks", "Administration": "admin", "Reports": "reports"
        };

        function reportMetrics(a, b, hist) {
            const H = hist.filter(e => rpTsIn(e.ts, a, b));
            const n = pred => H.filter(pred).length;
            const ch = (mod, field, to) => n(e => e.m === mod && e.k === "changed" && e.field === field && (Array.isArray(to) ? to.includes(e.to) : e.to === to));
            const m = {};
            m.newCases = n(e => e.m === "Recruitment" && e.k === "created");
            m.casesRemoved = n(e => e.m === "Recruitment" && e.k === "deleted");
            m.bsAccepted = ch("Recruitment", "bs", "Accepted");
            m.bsRejected = ch("Recruitment", "bs", "Rejected");
            m.bsInProgress = ch("Recruitment", "bs", "In-Progress");
            m.axAccepted = ch("Recruitment", "axiom", "Accepted");
            m.axRejected = ch("Recruitment", "axiom", "Rejected");
            m.axInProgress = ch("Recruitment", "axiom", "In-Progress");
            m.completed = ch("Recruitment", "record", "Completed");
            m.cancelled = ch("Recruitment", "record", ["Cancelled", "Failed"]);
            m.surveysDone = ch("Recruitment", "survey", "Yes");
            m.icfDone = ch("Recruitment", "icf", "Yes");
            m.samples = ch("Recruitment", "sample", "Yes");
            m.processing = ch("Recruitment", "processing", "Yes");
            m.shipments = ch("Recruitment", "shipment", "Yes");
            m.profilesLinked = ch("Recruitment", "profile", "Linked");
            m.patients = n(e => e.m === "Pipeline" && e.k === "created");
            m.patientsRemoved = n(e => e.m === "Pipeline" && e.k === "deleted");
            m.sourcing = n(e => e.m === "Sourcing" && e.k === "created");
            m.visits = ch("Sourcing", "visit", "Completed");
            const profilesByDate = (appState.patientProfiles || []).filter(p => p && rpTsIn(p.createdAt, a, b)).length;
            m.profiles = Math.max(profilesByDate, n(e => e.m === "Repository" && e.k === "created"));
            m.profilesRemoved = n(e => e.m === "Repository" && e.k === "deleted");
            m.surveyDocs = n(e => e.m === "Repository" && ((e.k === "changed" && e.field === "survey" && e.to === "Created") || (e.k === "created" && e.fields && e.fields.survey === "Created")));
            const docs = (appState.patientDocuments || []).filter(d => d && rpTsIn(d.uploadedAt, a, b));
            m.documents = docs.length;
            m.docsByCategory = {};
            docs.forEach(d => { const c = d.category || "Other"; m.docsByCategory[c] = (m.docsByCategory[c] || 0) + 1; });
            m.appointments = n(e => e.m === "Scheduling" && e.k === "created");
            m.apptChanges = n(e => e.m === "Scheduling" && e.k === "changed" && e.field === "status");
            m.itemsAdded = n(e => e.m === "Inventory" && e.k === "created");
            m.stockUpdates = n(e => e.m === "Inventory" && e.k === "changed" && e.field === "qty");
            m.wentLow = ch("Inventory", "stock", "Low");
            m.templates = n(e => e.m === "Templates" && e.k === "created");
            m.contracts = n(e => e.m === "Contracting" && e.k === "created");
            m.contractChanges = n(e => e.m === "Contracting" && e.k === "changed");
            // Financial follows each record's own date.
            const txns = rpTxns();
            const spent = txns.filter(t => rpDateIn(t.date, a, b) && ["Paid", "Pending"].includes(normalizeFinStatus(t.status)));
            m.expenses = rpRound(spent.reduce((s, t) => s + (Number(t.amount) || 0), 0));
            m.expenseCount = spent.length;
            m.txAdded = Math.max(txns.filter(t => rpTsIn(t.createdAt, a, b)).length, n(e => e.m === "Financial" && e.k === "created"));
            m.markedPaid = ch("Financial", "status", "Paid");
            const pays = ((appState.financial || {}).axiomPayments || []).filter(x => x && rpDateIn(x.date, a, b));
            m.payJOD = rpRound(pays.reduce((s, x) => s + (Number(x.amountJOD) || 0), 0));
            m.payUSD = rpRound(pays.reduce((s, x) => s + (Number(x.amountUSD) || 0), 0));
            m.payCount = pays.length;
            const invs = ((appState.financial || {}).invoices || []).filter(x => x && rpDateIn(x.date, a, b));
            m.invCount = invs.length;
            m.invTotal = rpRound(invs.reduce((s, x) => s + (Number(x.totalJOD) || 0), 0));
            // Audit log: actions per module and per person.
            // Field Services and Patients Benefits are kept to their own modules: its entries are not counted here.
            const audit = (appState.auditLog || []).filter(x => x && x.module !== "Field Services" && x.module !== "Patients Benefits" && rpTsIn(x.timestamp, a, b));
            m.auditByModule = {};
            audit.forEach(x => {
                if (x.action === "Login" || x.action === "Logout") return;
                const k = RP_AUDIT_MODULE[x.module] || "other";
                m.auditByModule[k] = (m.auditByModule[k] || 0) + 1;
            });
            m.sopCreated = audit.filter(x => x.module === "SOP Execution" && x.action === "Create").length;
            m.sopUpdated = audit.filter(x => x.module === "SOP Execution" && x.action === "Update").length;
            m.sopDeleted = audit.filter(x => x.module === "SOP Execution" && x.action === "Delete").length;
            const team = {};
            const person = u => team[u] || (team[u] = { user: u, role: "", actions: 0, logins: 0, changes: 0, mods: {} });
            audit.forEach(x => {
                const p = person(x.user || "System");
                if (x.role && x.role !== "—") p.role = x.role;
                if (x.action === "Login") { p.logins++; return; }
                if (x.action === "Logout") return;
                p.actions++;
                p.mods[x.module] = (p.mods[x.module] || 0) + 1;
            });
            H.forEach(e => { const p = person(e.user || "System"); p.changes++; if (!p.role && e.role) p.role = e.role; });
            m.team = Object.keys(team).map(k => team[k]);
            m.historyCount = H.length;
            // By disease (recruitment).
            const dis = {};
            const dd = e => dis[e.d || "—"] || (dis[e.d || "—"] = { disease: e.d || "—", newCases: 0, bsAccepted: 0, axAccepted: 0, completed: 0, rejected: 0 });
            H.filter(e => e.m === "Recruitment").forEach(e => {
                if (e.k === "created") dd(e).newCases++;
                if (e.k === "changed" && e.field === "bs" && e.to === "Accepted") dd(e).bsAccepted++;
                if (e.k === "changed" && e.field === "axiom" && e.to === "Accepted") dd(e).axAccepted++;
                if (e.k === "changed" && (e.field === "bs" || e.field === "axiom") && e.to === "Rejected") dd(e).rejected++;
                if (e.k === "changed" && e.field === "record" && e.to === "Completed") dd(e).completed++;
            });
            m.byDisease = Object.keys(dis).map(k => dis[k]).sort((x, y) => (y.newCases + y.axAccepted + y.completed) - (x.newCases + x.axAccepted + x.completed));
            // Review movement: from -> to.
            const mv = {};
            H.filter(e => e.m === "Recruitment" && e.k === "changed" && ["bs", "axiom", "record"].includes(e.field)).forEach(e => {
                const k = e.field + "|" + e.from + "|" + e.to;
                mv[k] = (mv[k] || 0) + 1;
            });
            m.movement = Object.keys(mv).map(k => { const p = k.split("|"); return { field: p[0], from: p[1], to: p[2], count: mv[k] }; });
            return m;
        }

        function rpSnapshotBefore(snaps, key) {
            const keys = Object.keys(snaps || {}).filter(k => k < key).sort();
            return keys.length ? Object.assign({ date: keys[keys.length - 1] }, snaps[keys[keys.length - 1]]) : null;
        }
        function rpSnapshotAtOrBefore(snaps, key) {
            const keys = Object.keys(snaps || {}).filter(k => k <= key).sort();
            return keys.length ? Object.assign({ date: keys[keys.length - 1] }, snaps[keys[keys.length - 1]]) : null;
        }

        function buildReportModel(range, compare, hist, snaps) {
            const len = Math.max(1, range.to - range.from);
            const cur = reportMetrics(range.from, range.to, hist);
            const prev = compare ? reportMetrics(range.from - len - 1, range.from - 1, hist) : null;
            const P = k => prev ? prev[k] : null;
            const kpi = (id, label, mod, fin, fmt) => ({ id: id, label: label, mod: mod, fin: !!fin, fmt: fmt || "n", value: cur[id], prev: P(id) });
            const kpis = [
                kpi("newCases", "New recruitment cases", "recruitment"),
                kpi("bsAccepted", "BioSenses accepted", "recruitment"),
                kpi("axAccepted", "AXIOM accepted", "recruitment"),
                kpi("completed", "Cases completed", "recruitment"),
                kpi("patients", "Patients added (Pipeline)", "pipeline"),
                kpi("profiles", "Patient profiles created", "repository"),
                kpi("documents", "Documents uploaded", "repository"),
                kpi("samples", "Samples collected", "recruitment"),
                kpi("shipments", "Shipments completed", "recruitment"),
                kpi("appointments", "Appointments added", "scheduling"),
                kpi("expenses", "Expenses (JOD)", "financial", true, "jod"),
                kpi("payJOD", "AXIOM payments (JOD)", "financial", true, "jod"),
                kpi("invCount", "Invoices issued", "financial", true)
            ];

            const now = computeReportTotals();
            const cases = rpCases();
            const trackingStart = Object.keys(snaps || {}).sort()[0] || dayKey(new Date());
            const startMs = new Date(trackingStart + "T00:00:00").getTime();
            const weekAgo = Date.now() - 7 * 864e5;
            const waiting = (field, statusKey, accKey) => {
                const open = cases.filter(({ c }) => ["Pending", "In-Progress"].includes(normalizeReviewStatus(c[statusKey], c[accKey])));
                const stale = open.filter(({ c }) => {
                    const since = Date.parse(c[field + "ChangedAt"] || c.createdAt || "") || startMs;
                    return since < weekAgo;
                });
                return { open: open.length, stale: stale.length };
            };
            const bsW = waiting("bs", "bsStatus", "bsAccepted"), axW = waiting("axiom", "axiomStatus", "axiomAccepted");
            const both = cases.filter(({ c }) => normalizeReviewStatus(c.bsStatus, c.bsAccepted) === "Accepted" && normalizeReviewStatus(c.axiomStatus, c.axiomAccepted) === "Accepted");
            const att = (label, value, mod, tone, fin, note) => ({ label: label, value: value, mod: mod, tone: tone || "warn", fin: !!fin, note: note || "" });
            const attention = [
                att("Waiting for BioSenses review 7+ days", bsW.stale, "recruitment", bsW.stale ? "warn" : "ok", false, bsW.open + " pending or in progress in total"),
                att("Waiting for AXIOM review 7+ days", axW.stale, "recruitment", axW.stale ? "warn" : "ok", false, axW.open + " pending or in progress in total"),
                att("Rejected in this period (BioSenses + AXIOM)", cur.bsRejected + cur.axRejected, "recruitment", (cur.bsRejected + cur.axRejected) ? "bad" : "ok"),
                att("Recruitment cases without a Patient Profile link", now.rec_profile_missing, "recruitment", now.rec_profile_missing ? "warn" : "ok"),
                att("Accepted by both reviews, ICF not completed", both.filter(({ c }) => !c.icfDone).length, "recruitment"),
                att("Accepted by both reviews, sample not collected", both.filter(({ c }) => !c.sampleCollected).length, "recruitment"),
                att("Inventory items at or below minimum", now.inv_low, "inventory", now.inv_low ? "bad" : "ok"),
                att("Pending transactions not on an invoice", now.fin_uninvoiced_count, "financial", now.fin_uninvoiced_count ? "warn" : "ok", true, "JOD " + money(now.fin_uninvoiced)),
                att("Balance (JOD)", now.fin_balance, "financial", now.fin_balance < 0 ? "bad" : "ok", true, "AXIOM payments − Paid expenses")
            ].map(x => Object.assign(x, { tone: x.value ? x.tone : "ok" }));
            attention.forEach(x => { if (x.label.indexOf("Balance") === 0) x.tone = x.value < 0 ? "bad" : "ok"; });

            const docCats = Object.keys(cur.docsByCategory).map(k => k + " " + cur.docsByCategory[k]).join(" · ");
            const modules = [
                { mod: "recruitment", name: "Patient Recruitment", rows: [["New cases", cur.newCases], ["BioSenses accepted / rejected", cur.bsAccepted + " / " + cur.bsRejected],
                    ["AXIOM accepted / rejected", cur.axAccepted + " / " + cur.axRejected], ["Cases completed", cur.completed], ["Cancelled or failed", cur.cancelled],
                    ["Survey / ICF completed", cur.surveysDone + " / " + cur.icfDone], ["Samples collected / processed / shipped", cur.samples + " / " + cur.processing + " / " + cur.shipments],
                    ["Profile links added", cur.profilesLinked], ["Cases removed", cur.casesRemoved]] },
                { mod: "repository", name: "Patient Repository", rows: [["Patient profiles created", cur.profiles], ["Documents uploaded", cur.documents + (docCats ? " (" + docCats + ")" : "")],
                    ["Survey documents created", cur.surveyDocs], ["Profiles deleted", cur.profilesRemoved]] },
                { mod: "pipeline", name: "Patients Pipeline", rows: [["Patients added", cur.patients], ["Patients removed", cur.patientsRemoved]] },
                { mod: "sourcing", name: "Sourcing Reference", rows: [["New contacts", cur.sourcing], ["Visits completed", cur.visits]] },
                { mod: "scheduling", name: "Patient Scheduling", rows: [["Appointments added", cur.appointments], ["Appointment status changes", cur.apptChanges]] },
                { mod: "sop", name: "SOP Execution", rows: [["SOP records added / edited / deleted", cur.sopCreated + " / " + cur.sopUpdated + " / " + cur.sopDeleted]] },
                { mod: "surveys", name: "Survey & ICF Templates", rows: [["Templates added", cur.templates]] },
                { mod: "inventory", name: "Inventory", rows: [["Items added", cur.itemsAdded], ["Stock quantity updates", cur.stockUpdates], ["Items that fell to minimum", cur.wentLow], ["Items at or below minimum now", now.inv_low]] },
                { mod: "financial", name: "Financial", fin: true, rows: [["Transactions added", cur.txAdded], ["Expenses dated in period (Paid + Pending)", "JOD " + money(cur.expenses) + " · " + cur.expenseCount + (cur.expenseCount === 1 ? " entry" : " entries")],
                    ["Transactions marked Paid", cur.markedPaid], ["AXIOM payments received", cur.payCount + " · JOD " + money(cur.payJOD) + " · USD " + money(cur.payUSD)],
                    ["Invoices issued", cur.invCount + " · JOD " + money(cur.invTotal)]] },
                { mod: "contracting", name: "Contracting & Agreements", rows: [["Contracts / pricing agreements added", cur.contracts], ["Contract changes", cur.contractChanges]] }
            ];
            modules.forEach(x => { x.actions = cur.auditByModule[x.mod] || 0; });

            const startSnap = rpSnapshotBefore(snaps, dayKey(range.from));
            const live = range.to >= Date.now() - 120000;
            const endSnap = live ? { date: "", totals: now } : rpSnapshotAtOrBefore(snaps, dayKey(range.to));
            const S = (k) => startSnap && startSnap.totals && startSnap.totals[k] !== undefined ? startSnap.totals[k] : null;
            const E = (k) => endSnap && endSnap.totals && endSnap.totals[k] !== undefined ? endSnap.totals[k] : null;
            const pos = (label, k, mod, fin, fmt) => ({ label: label, start: S(k), end: E(k), mod: mod, fin: !!fin, fmt: fmt || "n" });
            const position = {
                startLabel: startSnap ? "End of " + rpFmtDay(startSnap.date) : "No snapshot yet",
                endLabel: live ? "Now" : (endSnap ? "End of " + rpFmtDay(endSnap.date) : "No snapshot yet"),
                rows: [
                    pos("Recruitment cases", "rec_total", "recruitment"), pos("BioSenses accepted", "rec_bs_accepted", "recruitment"),
                    pos("AXIOM accepted", "rec_ax_accepted", "recruitment"), pos("Accepted by both", "rec_both_accepted", "recruitment"),
                    pos("Records completed", "rec_rs_completed", "recruitment"), pos("Samples collected", "rec_sample", "recruitment"),
                    pos("Shipments completed", "rec_shipment", "recruitment"), pos("Patients in Pipeline", "patients", "pipeline"),
                    pos("Patient profiles", "profiles", "repository"), pos("Documents", "documents", "repository"),
                    pos("Survey documents", "survey_docs", "repository"), pos("Appointments", "appointments", "scheduling"),
                    pos("SOP records", "sop_records", "sop"), pos("Items at or below minimum", "inv_low", "inventory"),
                    pos("Expenses (Paid + Pending)", "fin_expenses", "financial", true, "jod"), pos("AXIOM payments (JOD)", "fin_pay_jod", "financial", true, "jod"),
                    pos("Balance (JOD)", "fin_balance", "financial", true, "jod"), pos("Invoices", "fin_invoices", "financial", true)
                ]
            };

            const firstDay = trackingStart;
            const coverage = dayKey(range.from) < firstDay
                ? "Change history and daily snapshots start on " + rpFmtDay(firstDay) + ". Before that date, status changes, new cases and the start position cannot be reconstructed; counts that come from record dates (profiles, documents, financial) and the audit log are still complete."
                : "";

            return {
                v: 1, from: range.from, to: range.to, label: range.label, compare: !!compare,
                generatedAt: new Date().toISOString(), generatedBy: auditActor().user,
                kpis: kpis, metrics: { cur: rpModelMetrics(cur), prev: prev ? rpModelMetrics(prev) : null },
                attention: attention, modules: modules, movement: cur.movement, byDisease: cur.byDisease,
                team: cur.team.sort((x, y) => (y.actions + y.changes) - (x.actions + x.changes)).map(p => ({
                    user: p.user, role: p.role, actions: p.actions, logins: p.logins, changes: p.changes,
                    top: Object.keys(p.mods).sort((x, y) => p.mods[y] - p.mods[x]).slice(0, 2).join(", ")
                })),
                position: position, coverage: coverage, historyCount: cur.historyCount,
                extra: { docsByCategory: Object.keys(cur.docsByCategory).sort((x, y) => cur.docsByCategory[y] - cur.docsByCategory[x]).map(k => [k, cur.docsByCategory[k]]) }
            };
        }

        // Only plain numbers go into a saved report's metrics.
        function rpModelMetrics(m) {
            const o = {};
            Object.keys(m).forEach(k => { if (typeof m[k] === "number") o[k] = m[k]; });
            return o;
        }

        // ---------- Report: role filtering ----------
        function reportRole() { return appState.currentUser ? appState.currentUser.role : "Viewer"; }
        function reportFinAllowed() { return canDo("financial", "view") && tabVisible("reports", "financial"); }
        function reportItemVisible(x) {
            if (!x) return false;
            if (x.fin && !reportFinAllowed()) return false;
            if (x.mod === "financial" && !reportFinAllowed()) return false;
            if (x.mod && !roleCanAccessModule(reportRole(), x.mod)) return false;
            return true;
        }
        function reportTeamVisible() { return tabVisible("reports", "team"); }

        // The view of a model this person may see; everything renders and exports from this.
        function reportView(model) {
            const v = Object.assign({}, model);
            v.kpis = (model.kpis || []).filter(reportItemVisible);
            v.attention = (model.attention || []).filter(reportItemVisible);
            v.modules = (model.modules || []).filter(reportItemVisible);
            v.position = Object.assign({}, model.position, { rows: ((model.position || {}).rows || []).filter(reportItemVisible) });
            v.team = reportTeamVisible() ? (model.team || []) : [];
            const rec = roleCanAccessModule(reportRole(), "recruitment");
            v.movement = rec ? (model.movement || []) : [];
            v.byDisease = rec ? (model.byDisease || []) : [];
            v.summary = reportSummaryParagraphs(model, reportFinAllowed());
            return v;
        }

        // The summary is written as narrative paragraphs; each paragraph only appears when it has something to say,
        // and only covers what this role may see.
        function reportSummaryParagraphs(model, finOk) {
            const c = (model.metrics && model.metrics.cur) || {};
            const p = (model.metrics && model.metrics.prev) || null;
            const x = model.extra || {};
            const role = reportRole();
            const can = mod => roleCanAccessModule(role, mod);
            const num = n => Number(n || 0).toLocaleString();
            const cnt = (n, one, many) => num(n) + " " + (Number(n) === 1 ? one : (many || one + "s"));
            const was = n => Number(n) === 1 ? "was" : "were";
            const list = items => items.length <= 1 ? (items[0] || "") : items.slice(0, -1).join(", ") + " and " + items[items.length - 1];
            const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
            // Comparison with the previous period: only where it had activity, in full the first time, short after that.
            let trendUsed = false;
            const trend = (k, jod) => {
                if (!p || p[k] === undefined || p[k] === null || c[k] === undefined) return "";
                const a = Number(c[k]) || 0, b = Number(p[k]) || 0;
                if (!b || a === b) return "";
                const t = " (" + (a > b ? "up" : "down") + " from " + (jod ? "JOD " + money(b) : num(b)) + (trendUsed ? "" : " in the previous period") + ")";
                trendUsed = true;
                return t;
            };
            const paras = [];

            // 1. Overview
            const visibleMods = (model.modules || []).filter(reportItemVisible);
            const actions = visibleMods.reduce((s, m) => s + (Number(m.actions) || 0), 0);
            const busiest = visibleMods.filter(m => m.actions > 0).sort((a, b) => b.actions - a.actions).slice(0, 3).map(m => m.name);
            const people = reportTeamVisible() ? (model.team || []).filter(t => t.actions || t.changes).length : 0;
            const period = "Between " + rpFmtDT(model.from) + " and " + rpFmtDT(model.to) + " (" + String(model.label || "").toLowerCase() + ")";
            if (!model.historyCount && !actions) {
                paras.push(period + ", no progress was recorded in the hub. The sections below show the current position of each module and the items that still need attention.");
            } else {
                let s = period + ", " + cnt(model.historyCount || 0, "record change") + " " + was(model.historyCount || 0) + " saved across the hub";
                if (actions) s += ", alongside " + cnt(actions, "logged action") + (people ? " by " + cnt(people, "team member") : "");
                s += ".";
                if (busiest.length) s += " Most of the work took place in " + list(busiest) + ".";
                if (p && p.historyCount !== undefined) {
                    const a = model.historyCount || 0, b = p.historyCount || 0;
                    s += b ? " The previous period of the same length had " + cnt(b, "record change") + ", so activity " + (a > b ? "increased" : a < b ? "decreased" : "held steady") + "." : " No changes were recorded in the previous period of the same length.";
                }
                paras.push(s);
            }

            // 2. Recruitment
            if (can("recruitment")) {
                const s = [];
                const dis = (model.byDisease || []).filter(d => d.newCases > 0);
                if (c.newCases) {
                    let t = "On recruitment, " + cnt(c.newCases, "new case") + " " + was(c.newCases) + " registered" + trend("newCases");
                    if (dis.length > 1) t += ", spread across " + dis.length + " diseases and led by " + dis[0].disease + " with " + dis[0].newCases;
                    else if (dis.length === 1) t += ", all for " + dis[0].disease;
                    s.push(t + ".");
                } else s.push("No new recruitment cases were registered in this period" + (p && p.newCases ? ", compared with " + num(p.newCases) + " in the previous period" : "") + ".");
                const bsTotal = (c.bsAccepted || 0) + (c.bsRejected || 0);
                if (bsTotal || c.bsInProgress) {
                    let t = "On the BioSenses review, " + cnt(c.bsAccepted, "case") + " " + was(c.bsAccepted) + " accepted" + trend("bsAccepted");
                    if (c.bsRejected) t += " and " + num(c.bsRejected) + " rejected";
                    if (c.bsInProgress) t += ", while " + num(c.bsInProgress) + " moved into review";
                    s.push(t + ".");
                }
                const axTotal = (c.axAccepted || 0) + (c.axRejected || 0);
                if (axTotal || c.axInProgress) {
                    let t = "AXIOM accepted " + cnt(c.axAccepted, "case") + trend("axAccepted");
                    t += c.axRejected ? " and rejected " + num(c.axRejected) : " with no rejections";
                    if (c.axInProgress) t += ", and started reviewing " + num(c.axInProgress) + " more";
                    s.push(t + ".");
                }
                if (!bsTotal && !axTotal && !c.bsInProgress && !c.axInProgress) s.push("Neither BioSenses nor AXIOM recorded a review decision.");
                if (c.completed || c.cancelled) {
                    const parts = [];
                    if (c.completed) parts.push(cnt(c.completed, "case") + " reached Completed status" + trend("completed"));
                    if (c.cancelled) parts.push(num(c.cancelled) + " " + (c.cancelled === 1 ? "was" : "were") + " cancelled or failed");
                    s.push("Overall, " + list(parts) + ".");
                }
                paras.push(s.join(" "));

                // 3. Patient journey
                const j = [];
                if (c.surveysDone) j.push(cnt(c.surveysDone, "survey") + " " + was(c.surveysDone) + " marked completed");
                if (c.icfDone) j.push(cnt(c.icfDone, "consent form (ICF)", "consent forms (ICF)") + " " + was(c.icfDone) + " completed");
                if (c.samples) j.push(cnt(c.samples, "sample") + " " + was(c.samples) + " collected" + trend("samples"));
                if (c.processing) j.push(num(c.processing) + " " + was(c.processing) + " processed");
                if (c.shipments) j.push(cnt(c.shipments, "shipment") + " " + was(c.shipments) + " completed" + trend("shipments"));
                let js = j.length ? "Along the patient journey, " + list(j) + "." : "";
                if (can("scheduling") && (c.appointments || c.apptChanges)) {
                    js += (js ? " " : "") + (c.appointments ? cnt(c.appointments, "appointment") + " " + was(c.appointments) + " added to the schedule" + trend("appointments") : "The schedule had no new appointments");
                    js += c.apptChanges ? " and " + cnt(c.apptChanges, "appointment status", "appointment statuses") + " " + was(c.apptChanges) + " updated." : ".";
                }
                if (can("sop") && (c.sopCreated || c.sopUpdated)) js += (js ? " " : "") + "In SOP Execution, " + cnt(c.sopCreated, "new record") + " " + was(c.sopCreated) + " logged" + (c.sopUpdated ? " and " + num(c.sopUpdated) + " updated" : "") + ".";
                if (js) paras.push(js);
            }

            // 4. Repository, pipeline, sourcing
            const d = [];
            if (can("repository")) {
                if (c.profiles) d.push(cnt(c.profiles, "patient profile") + " " + was(c.profiles) + " created in the Patient Repository" + trend("profiles"));
                if (c.documents) {
                    const cats = (x.docsByCategory || []).map(([k, v]) => k + " " + v);
                    d.push(cnt(c.documents, "document") + " " + was(c.documents) + " uploaded" + trend("documents") + (cats.length ? ", covering " + list(cats) : ""));
                }
                if (c.surveyDocs) d.push(cnt(c.surveyDocs, "survey document") + " " + was(c.surveyDocs) + " generated from the disease templates");
                if (c.profilesLinked) d.push(cnt(c.profilesLinked, "recruitment case") + " " + was(c.profilesLinked) + " linked to a patient profile");
            }
            if (can("pipeline") && c.patients) d.push(cnt(c.patients, "patient") + " joined the Patients Pipeline" + trend("patients"));
            if (can("sourcing") && (c.sourcing || c.visits)) d.push((c.sourcing ? cnt(c.sourcing, "new sourcing contact") + " " + was(c.sourcing) + " added" : "") + (c.sourcing && c.visits ? " and " : "") + (c.visits ? cnt(c.visits, "sourcing visit") + " " + was(c.visits) + " completed" : ""));
            if (d.length) paras.push("On documentation and patient intake, " + list(d) + ".");

            // 5. Inventory
            if (can("inventory") && (c.itemsAdded || c.stockUpdates || c.wentLow)) {
                const i = [];
                if (c.itemsAdded) i.push(cnt(c.itemsAdded, "inventory item") + " " + was(c.itemsAdded) + " added");
                if (c.stockUpdates) i.push("stock quantities were updated " + cnt(c.stockUpdates, "time"));
                if (c.wentLow) i.push(cnt(c.wentLow, "item") + " fell to the minimum level");
                paras.push("In Inventory, " + list(i) + ".");
            }

            // 6. Financial (Admin and Editor only)
            if (finOk && can("financial")) {
                const f = [];
                if (c.expenses) f.push("JOD " + money(c.expenses) + " of expenses are dated in this period across " + cnt(c.expenseCount, "entry", "entries") + trend("expenses", true));
                else f.push("no expenses are dated in this period");
                if (c.markedPaid) f.push(cnt(c.markedPaid, "transaction") + " " + was(c.markedPaid) + " marked as paid");
                let s = "Financially, " + list(f) + ".";
                if (c.payJOD) s += " AXIOM paid JOD " + money(c.payJOD) + (c.payUSD ? " (USD " + money(c.payUSD) + ")" : "") + " in " + cnt(c.payCount, "payment") + ".";
                if (c.invCount) s += " " + cap(cnt(c.invCount, "invoice")) + " worth JOD " + money(c.invTotal) + " " + was(c.invCount) + " issued.";
                const bal = (model.attention || []).find(a => a.label.indexOf("Balance") === 0);
                const un = (model.attention || []).find(a => a.label.indexOf("Pending transactions") === 0);
                if (bal) s += " The overall balance now stands at JOD " + money(bal.value) + (un && un.value ? ", with " + cnt(un.value, "pending transaction") + " (" + un.note + ") not yet on an invoice" : "") + ".";
                paras.push(s);
            }

            // 7. Attention
            const watch = (model.attention || []).filter(a => reportItemVisible(a) && a.tone !== "ok" && a.label.indexOf("Balance") !== 0 && a.label.indexOf("Pending transactions") !== 0);
            const phr = a => {
                const v = num(a.value);
                if (a.label.indexOf("BioSenses review") !== -1) return v + " " + (a.value === 1 ? "case has" : "cases have") + " been waiting more than 7 days for the BioSenses review";
                if (a.label.indexOf("AXIOM review") !== -1) return v + " " + (a.value === 1 ? "case has" : "cases have") + " been waiting more than 7 days for the AXIOM review";
                if (a.label.indexOf("Rejected") === 0) return v + " " + (a.value === 1 ? "case was" : "cases were") + " rejected in this period";
                if (a.label.indexOf("Patient Profile link") !== -1) return v + " recruitment " + (a.value === 1 ? "case has" : "cases have") + " no Patient Profile link";
                if (a.label.indexOf("ICF not completed") !== -1) return v + " " + (a.value === 1 ? "case accepted by both reviews still lacks" : "cases accepted by both reviews still lack") + " a completed ICF";
                if (a.label.indexOf("sample not collected") !== -1) return v + " " + (a.value === 1 ? "case accepted by both reviews is" : "cases accepted by both reviews are") + " still waiting for sample collection";
                if (a.label.indexOf("Inventory") === 0) return v + " inventory " + (a.value === 1 ? "item is" : "items are") + " at or below the minimum level";
                return a.label.toLowerCase() + ": " + v;
            };
            if (watch.length) paras.push("Looking ahead, a few points need attention: " + list(watch.map(phr)) + ".");
            else paras.push("Nothing currently needs attention: no reviews have been waiting more than a week and no other follow-ups are outstanding.");
            return paras;
        }

        // ---------- Report: module UI ----------
        function renderReportsModule() {
            const modeBox = document.getElementById("report-mode-switch");
            const weekly = reportState.mode === "weekly";
            if (modeBox) modeBox.innerHTML = [["exec", "fa-chart-line", "Executive Progress Report"], ["weekly", "fa-calendar-week", "Weekly Progress Report"]].map(([k, icon, label]) =>
                `<button onclick="setReportMode('${k}')" class="px-4 py-2 rounded-xl text-sm font-bold border ${(reportState.mode || "exec") === k ? "bg-slate-900 text-white border-slate-900" : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"}"><i class="fa-solid ${icon} mr-1.5"></i>${label}</button>`).join("");
            ["weekly-toolbar", "weekly-view"].forEach(id => { const el = document.getElementById(id); if (el) el.classList.toggle("hidden", !weekly); });
            ["report-exec-toolbar", "report-view"].forEach(id => { const el = document.getElementById(id); if (el) el.classList.toggle("hidden", weekly); });
            if (weekly) {
                bindSavedReports();
                renderWeeklyReport();
                return;
            }
            const box = document.getElementById("report-presets");
            if (box) box.innerHTML = REPORT_PRESETS.map(([k, l]) => `<button onclick="setReportPreset('${k}')" class="px-3 py-1.5 rounded-lg text-xs font-bold border ${reportState.preset === k && !reportState.saved ? "bg-indigo-600 text-white border-indigo-600" : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"}">${k === "custom" ? '<i class="fa-solid fa-calendar-days mr-1"></i>' : ""}${l}</button>`).join("");
            const custom = document.getElementById("report-custom");
            if (custom) custom.classList.toggle("hidden", reportState.preset !== "custom");
            bindSavedReports();
            if (reportState.saved) renderReport();
            else generateReport();
        }

        function setReportPreset(k) {
            reportState.preset = k;
            reportState.saved = null;
            if (k === "custom") {
                const f = document.getElementById("report-from"), t = document.getElementById("report-to");
                const toLocal = ms => { const p = joParts(ms); return dayKey(ms) + "T" + rpPad(p.H) + ":" + rpPad(p.M); };
                if (f && !f.value) f.value = toLocal(Date.now() - 7 * 864e5);
                if (t && !t.value) t.value = toLocal(Date.now());
                reportState.from = f ? f.value : "";
                reportState.to = t ? t.value : "";
            }
            renderReportsModule();
        }

        function applyCustomReportRange() {
            const f = document.getElementById("report-from").value, t = document.getElementById("report-to").value;
            if (!f || !t) { showToast("Choose both the From and To date and time.", "amber"); return; }
            if (joParseLocal(f) > joParseLocal(t)) { showToast("The From date is after the To date.", "amber"); return; }
            reportState.from = f; reportState.to = t; reportState.saved = null;
            generateReport();
        }

        function generateReport() {
            const view = document.getElementById("report-view");
            if (!view) return Promise.resolve(null);
            const range = reportRange();
            const compare = !!(document.getElementById("report-compare") || {}).checked;
            const len = Math.max(1, range.to - range.from);
            reportState.loading = true;
            view.innerHTML = `<div class="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500"><i class="fa-solid fa-spinner fa-spin mr-2"></i>Building the report for ${escapeHtml(rpFmtDT(range.from))} → ${escapeHtml(rpFmtDT(range.to))}...</div>`;
            const token = (reportState.token = (reportState.token || 0) + 1);
            return Promise.all([fetchHistoryRange(compare ? range.from - len - 1 : range.from, range.to), fetchSnapshots()]).then(([hist, snaps]) => {
                if (token !== reportState.token) return null;
                reportState.model = buildReportModel(range, compare, hist, snaps);
                reportState.loading = false;
                renderReport();
                return reportState.model;
            }).catch(err => {
                reportState.loading = false;
                view.innerHTML = `<div class="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl p-4 text-sm">Could not build the report: ${escapeHtml(err && err.message ? err.message : String(err))}</div>`;
                return null;
            });
        }

        function rpVal(v, fmt) {
            if (v === null || v === undefined || v === "") return "—";
            return fmt === "jod" ? money(v) : (typeof v === "number" ? v.toLocaleString() : String(v));
        }
        function rpDelta(v, p, fmt) {
            if (p === null || p === undefined || typeof v !== "number") return { text: "", cls: "" };
            const d = rpRound(v - p);
            if (!d) return { text: "= same as before", cls: "text-slate-400" };
            return { text: (d > 0 ? "↑ " : "↓ ") + (fmt === "jod" ? money(Math.abs(d)) : Math.abs(d).toLocaleString()) + " vs previous", cls: d > 0 ? "text-emerald-600" : "text-rose-600" };
        }

        const RP_FIELD_LABEL = { bs: "BioSenses Review", axiom: "AXIOM Review", record: "Record Status" };

        function renderReport() {
            const view = document.getElementById("report-view");
            const model = reportState.saved || reportState.model;
            if (!view || !model) return;
            const v = reportView(model);
            const toneCls = { ok: "bg-emerald-50 border-emerald-200 text-emerald-900", warn: "bg-amber-50 border-amber-200 text-amber-900", bad: "bg-rose-50 border-rose-200 text-rose-900" };
            const card = (title, icon, inner, extra) => `<div class="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 ${extra || ""}"><h3 class="text-sm font-bold text-slate-900 mb-3"><i class="fa-solid ${icon} mr-1.5 text-indigo-600"></i>${title}</h3>${inner}</div>`;
            const table = (heads, rows, rightFrom) => `<div class="overflow-x-auto"><table class="w-full text-xs"><thead><tr class="text-slate-500 border-b border-slate-200">${heads.map((h, i) => `<th class="py-1.5 pr-3 ${i >= (rightFrom || 99) ? "text-right" : "text-left"} font-semibold">${h}</th>`).join("")}</tr></thead><tbody class="divide-y divide-slate-100">${rows.map(r => `<tr>${r.map((c, i) => `<td class="py-1.5 pr-3 ${i >= (rightFrom || 99) ? "text-right font-mono" : ""}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;

            const savedBanner = reportState.saved ? `<div class="bg-violet-50 border border-violet-200 text-violet-900 rounded-xl px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2"><span><i class="fa-solid fa-box-archive mr-1"></i>Saved report <strong>${escapeHtml(reportState.saved.title || "")}</strong> — generated ${escapeHtml(rpFmtDT(Date.parse(model.generatedAt)))} by ${escapeHtml(model.generatedBy || "")}. Figures are as they were then.</span><button onclick="closeSavedReport()" class="px-2.5 py-1 rounded-lg bg-white border border-violet-300 font-bold hover:bg-violet-100">Back to live report</button></div>` : "";
            const head = `<div class="bg-white rounded-2xl shadow-sm border border-slate-200 p-5"><div class="flex flex-wrap items-start justify-between gap-3"><div><div class="text-[11px] font-bold uppercase tracking-wider text-indigo-700">Executive progress report · ${escapeHtml(model.label || "")}</div><div class="text-lg font-extrabold text-slate-900 mt-0.5">${escapeHtml(rpFmtDT(model.from))} → ${escapeHtml(rpFmtDT(model.to))}</div><div class="text-[11px] text-slate-500 mt-0.5">Generated ${escapeHtml(rpFmtDT(Date.parse(model.generatedAt)))} by ${escapeHtml(model.generatedBy || "")}${model.compare ? " · compared with the previous period of the same length" : ""}</div></div>${reportFinAllowed() ? "" : '<span class="text-[11px] px-2 py-1 rounded-lg bg-slate-100 text-slate-600"><i class="fa-solid fa-eye-slash mr-1"></i>Financial figures hidden for your role</span>'}</div>
                <div class="mt-4 border-l-4 border-indigo-500 bg-indigo-50/50 px-5 py-4 text-sm text-slate-800 leading-relaxed space-y-2.5"><div class="text-[11px] font-bold uppercase tracking-wider text-indigo-700">Executive summary</div>${v.summary.map(t => `<p>${escapeHtml(t)}</p>`).join("")}</div>
                ${model.coverage ? `<div class="mt-3 text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2"><i class="fa-solid fa-circle-info mr-1"></i>${escapeHtml(model.coverage)}</div>` : ""}</div>`;

            const kpis = `<div class="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-6 gap-3">${v.kpis.map(k => {
                const d = rpDelta(k.value, k.prev, k.fmt);
                return `<div class="bg-white rounded-xl border ${k.fin ? "border-amber-200" : "border-slate-200"} p-3.5"><div class="text-[11px] text-slate-500 leading-tight">${escapeHtml(k.label)}</div><div class="text-2xl font-extrabold text-slate-900 mt-1">${rpVal(k.value, k.fmt)}</div>${d.text ? `<div class="text-[10px] mt-0.5 ${d.cls}">${d.text}</div>` : ""}</div>`;
            }).join("")}</div>`;

            const attention = card("Needs attention", "fa-triangle-exclamation", `<div class="space-y-1.5">${v.attention.map(a => `<div class="flex items-center justify-between gap-3 border rounded-lg px-3 py-2 text-xs ${toneCls[a.tone] || toneCls.ok}"><div><div class="font-semibold">${escapeHtml(a.label)}</div>${a.note ? `<div class="text-[10px] opacity-80">${escapeHtml(a.note)}</div>` : ""}</div><div class="text-base font-extrabold">${a.label.indexOf("Balance") === 0 ? money(a.value) : escapeHtml(String(a.value))}</div></div>`).join("")}</div>`);

            const movementRows = v.movement.slice().sort((x, y) => y.count - x.count).map(m => [escapeHtml(RP_FIELD_LABEL[m.field] || m.field), escapeHtml(m.from) + ' <i class="fa-solid fa-arrow-right text-slate-300 mx-1"></i> <strong>' + escapeHtml(m.to) + "</strong>", String(m.count)]);
            const movement = card("Recruitment status movement", "fa-arrows-turn-right", movementRows.length ? table(["Review", "From → To", "Cases"], movementRows, 2) : '<p class="text-xs text-slate-400">No status changes recorded in this period.</p>');
            const disease = card("By disease", "fa-virus", v.byDisease.length ? table(["Disease", "New cases", "BS accepted", "AXIOM accepted", "Rejected", "Completed"], v.byDisease.map(d => [escapeHtml(d.disease), d.newCases, d.bsAccepted, d.axAccepted, d.rejected, d.completed]), 1) : '<p class="text-xs text-slate-400">No recruitment activity recorded in this period.</p>');

            const modules = card("Progress by module", "fa-table-cells-large", `<div class="grid grid-cols-1 md:grid-cols-2 gap-3">${v.modules.map(m => `<div class="border border-slate-200 rounded-xl p-3"><div class="flex items-center justify-between mb-1.5"><div class="text-xs font-bold text-slate-800">${escapeHtml(m.name)}</div><span class="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">${m.actions} logged action${m.actions === 1 ? "" : "s"}</span></div>${m.rows.map(r => `<div class="flex justify-between gap-3 text-xs py-0.5 border-t border-slate-100"><span class="text-slate-600">${escapeHtml(r[0])}</span><span class="font-semibold text-slate-900 text-right">${escapeHtml(String(r[1]))}</span></div>`).join("")}</div>`).join("")}</div>`);

            const posRows = v.position.rows.map(r => {
                const ch = (typeof r.start === "number" && typeof r.end === "number") ? rpRound(r.end - r.start) : null;
                return [escapeHtml(r.label), rpVal(r.start, r.fmt), rpVal(r.end, r.fmt), ch === null ? "—" : `<span class="${ch > 0 ? "text-emerald-600" : ch < 0 ? "text-rose-600" : "text-slate-400"}">${ch > 0 ? "+" : ""}${r.fmt === "jod" ? money(ch) : ch}</span>`];
            });
            const position = card("Position: start vs end of period", "fa-scale-balanced", table(["Measure", escapeHtml(v.position.startLabel), escapeHtml(v.position.endLabel), "Change"], posRows, 1) + '<p class="text-[10px] text-slate-400 mt-2">From the daily snapshots saved in Firebase.</p>');

            const team = v.team.length || reportTeamVisible() ? card("Team activity", "fa-users", v.team.length ? table(["User", "Role", "Actions", "Record changes", "Sign-ins", "Most active in"], v.team.map(p => [escapeHtml(p.user), escapeHtml(p.role || ""), p.actions, p.changes, p.logins, escapeHtml(p.top || "—")]), 2) : '<p class="text-xs text-slate-400">No activity recorded in this period.</p>') : "";

            view.innerHTML = `<div class="space-y-5">${savedBanner}${head}${kpis}<div class="grid grid-cols-1 xl:grid-cols-2 gap-5">${attention}${movement}</div>${modules}<div class="grid grid-cols-1 xl:grid-cols-2 gap-5">${position}${disease}</div>${team}</div>`;
        }

        // ---------- Saved reports (Firebase axiomReports) ----------
        function bindSavedReports() {
            if (reportState.savedBound || !db) { renderSavedReports(); return; }
            reportState.savedBound = true;
            db.ref(REPORTS_NODE).on("value", snap => {
                const raw = snap.val() || {};
                const v = unsanitizeFromFirebase(raw) || {};
                reportState.savedList = Object.keys(v).map(k => v[k]).filter(x => x && x.id).sort((a, b) => String(b.savedAt).localeCompare(String(a.savedAt)));
                renderSavedReports();
            }, () => { reportState.savedBound = false; });
        }

        function renderSavedReports() {
            const box = document.getElementById("report-saved-list");
            if (!box) return;
            const list = reportState.savedList || [];
            if (!list.length) { box.innerHTML = '<p class="text-xs text-slate-400">No saved reports yet. Generate a report and click <strong>Save report</strong> to keep it exactly as it is.</p>'; return; }
            const w = canDo("reports", "delete");
            box.innerHTML = `<div class="overflow-x-auto"><table class="w-full text-xs"><thead><tr class="text-slate-500 border-b border-slate-200"><th class="text-left py-1.5 pr-3">Report</th><th class="text-left py-1.5 pr-3">Period</th><th class="text-left py-1.5 pr-3">Saved</th><th class="text-right py-1.5">Actions</th></tr></thead><tbody class="divide-y divide-slate-100">${list.map(r => `<tr class="${(reportState.saved && reportState.saved.id === r.id) || (reportState.weeklySaved && reportState.weeklySaved.id === r.id) ? "bg-violet-50" : ""}"><td class="py-1.5 pr-3 font-semibold text-slate-800"><span class="text-[10px] font-bold px-1.5 py-0.5 rounded mr-1.5 ${r.kind === "weekly" ? "bg-rose-50 text-rose-700" : "bg-indigo-50 text-indigo-700"}">${r.kind === "weekly" ? "Weekly" : "Executive"}</span>${escapeHtml(r.title || r.id)}</td><td class="py-1.5 pr-3 text-slate-600">${escapeHtml(rpFmtDT(r.model.from))} → ${escapeHtml(rpFmtDT(r.model.to))}</td><td class="py-1.5 pr-3 text-slate-600">${escapeHtml(rpFmtDT(Date.parse(r.savedAt)))} · ${escapeHtml(r.savedBy || "")}</td><td class="py-1.5 text-right whitespace-nowrap"><button onclick="openSavedReport('${escapeAttr(r.id)}')" class="px-2 py-1 rounded bg-indigo-50 text-indigo-700 font-bold hover:bg-indigo-100" title="Open"><i class="fa-solid fa-eye"></i></button> ${r.kind === "weekly" ? "" : `<button onclick="openSavedReport('${escapeAttr(r.id)}');downloadReportWord()" class="px-2 py-1 rounded bg-blue-50 text-blue-700 font-bold hover:bg-blue-100" title="Word"><i class="fa-solid fa-file-word"></i></button> `}<button onclick="openSavedReport('${escapeAttr(r.id)}');${r.kind === "weekly" ? "downloadWeeklyPdf()" : "downloadReportPdf()"}" class="px-2 py-1 rounded bg-rose-50 text-rose-700 font-bold hover:bg-rose-100" title="PDF"><i class="fa-solid fa-file-pdf"></i></button>${w ? ` <button onclick="deleteSavedReport('${escapeAttr(r.id)}')" class="px-2 py-1 rounded bg-slate-100 text-slate-600 font-bold hover:bg-rose-100 hover:text-rose-700" title="Delete"><i class="fa-solid fa-trash"></i></button>` : ""}</td></tr>`).join("")}</tbody></table></div>`;
        }

        function saveCurrentReport() {
            if (!(canDo("reports", "add"))) { showToast("Your role cannot save reports.", "amber"); return; }
            const model = reportState.saved ? null : reportState.model;
            if (!model) { showToast(reportState.saved ? "This report is already saved." : "Generate a report first.", "amber"); return; }
            if (!db) { showToast("Firebase is not connected, so the report cannot be saved.", "rose"); return; }
            const id = rpId("rpt");
            const title = model.label + " · " + rpFmtDay(dayKey(model.from)) + (dayKey(model.from) !== dayKey(model.to) ? " – " + rpFmtDay(dayKey(model.to)) : "");
            const rec = { id: id, title: title, savedAt: new Date().toISOString(), savedBy: auditActor().user, model: model };
            Promise.resolve(db.ref(REPORTS_NODE + "/" + id).set(sanitizeForFirebase(JSON.parse(JSON.stringify(rec))))).then(() => {
                logAudit("Reports", "Create", "Executive report saved: " + title, { entity: title });
                showToast("Report saved to Firebase.", "emerald");
            }).catch(err => showToast("Could not save the report: " + (err && err.message ? err.message : err), "rose"));
        }

        function openSavedReport(id) {
            const r = (reportState.savedList || []).find(x => x.id === id);
            if (!r) return;
            if (r.kind === "weekly") {
                reportState.mode = "weekly";
                reportState.weeklySaved = Object.assign({}, r.model, { id: r.id, title: r.title });
                renderReportsModule();
                const wv = document.getElementById("weekly-view");
                if (wv && wv.scrollIntoView) wv.scrollIntoView({ behavior: "smooth", block: "start" });
                return;
            }
            reportState.mode = "exec";
            reportState.weeklySaved = null;
            reportState.saved = Object.assign({}, r.model, { id: r.id, title: r.title });
            renderReportsModule();
            const view = document.getElementById("report-view");
            if (view && view.scrollIntoView) view.scrollIntoView({ behavior: "smooth", block: "start" });
        }

        function closeSavedReport() {
            reportState.saved = null;
            reportState.weeklySaved = null;
            renderReportsModule();
        }

        function deleteSavedReport(id) {
            if (!(canDo("reports", "delete"))) return;
            const r = (reportState.savedList || []).find(x => x.id === id);
            if (!r) return;
            askConfirm("Delete the saved report \"" + (r.title || id) + "\"? The live report is not affected.", () => {
                Promise.resolve(db.ref(REPORTS_NODE + "/" + id).remove()).then(() => {
                    if (reportState.saved && reportState.saved.id === id) reportState.saved = null;
                    if (reportState.weeklySaved && reportState.weeklySaved.id === id) reportState.weeklySaved = null;
                    logAudit("Reports", "Delete", "Saved report deleted: " + (r.title || id), { entity: r.title || id });
                    showToast("Saved report deleted.", "emerald");
                    renderReportsModule();
                });
            });
        }

        // ---------- Export: Word (letterhead template) and PDF (print) ----------
        function currentReportView() {
            const model = reportState.saved || reportState.model;
            return model ? { model: model, view: reportView(model) } : null;
        }

        function reportFileName(model, ext) {
            return "AXIOM_Executive_Report_" + dayKey(model.from) + (dayKey(model.from) !== dayKey(model.to) ? "_to_" + dayKey(model.to) : "") + "." + ext;
        }

        function wxP(text, o) {
            o = o || {};
            const rpr = `<w:rPr>${o.b ? "<w:b/>" : ""}${o.i ? "<w:i/>" : ""}${o.color ? `<w:color w:val="${o.color}"/>` : ""}<w:sz w:val="${o.sz || 20}"/><w:szCs w:val="${o.sz || 20}"/></w:rPr>`;
            return `<w:p><w:pPr>${o.keep ? "<w:keepNext/>" : ""}<w:spacing w:before="${o.before || 0}" w:after="${o.after === undefined ? 80 : o.after}"${o.line ? ` w:line="${o.line}" w:lineRule="auto"` : ""}/><w:ind w:left="290"/>${o.jc ? `<w:jc w:val="${o.jc}"/>` : ""}</w:pPr><w:r>${rpr}<w:t xml:space="preserve">${invXml(text)}</w:t></w:r></w:p>`;
        }
        function wxH(text) { return wxP(text, { b: true, sz: 24, color: "1F3A68", before: 240, after: 100, keep: true }); }
        function wxTable(headers, rows, widths, rightFrom) {
            const total = widths.reduce((a, b) => a + b, 0);
            const cell = (t, w, head, right) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${head ? '<w:shd w:val="clear" w:color="auto" w:fill="E8EEF7"/>' : ""}</w:tcPr><w:p><w:pPr><w:spacing w:before="30" w:after="30"/>${right ? '<w:jc w:val="right"/>' : ""}</w:pPr><w:r><w:rPr>${head ? "<w:b/>" : ""}<w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr><w:t xml:space="preserve">${invXml(t)}</w:t></w:r></w:p></w:tc>`;
            const borders = ["top", "left", "bottom", "right", "insideH", "insideV"].map(s => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="BFC8D6"/>`).join("");
            const row = (r, head) => `<w:tr>${head ? "<w:trPr><w:cantSplit/><w:tblHeader/></w:trPr>" : "<w:trPr><w:cantSplit/></w:trPr>"}${r.map((c, i) => cell(String(c ?? ""), widths[i], head, rpRight(i, rightFrom))).join("")}</w:tr>`;
            return `<w:tbl><w:tblPr><w:tblW w:w="${total}" w:type="dxa"/><w:tblInd w:w="290" w:type="dxa"/><w:tblBorders>${borders}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${widths.map(w => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid>${row(headers, true)}${rows.map(r => row(r, false)).join("")}</w:tbl>` + wxP("", { after: 60 });
        }

        // Right-aligned columns: a number means "this column and the ones after it", an array lists them.
        function rpRight(i, r) { return Array.isArray(r) ? r.indexOf(i) !== -1 : i >= (r || 99); }

        function rpPlainDelta(v, p, fmt) {
            if (p === null || p === undefined || typeof v !== "number") return "";
            const d = rpRound(v - p);
            return d ? (d > 0 ? "+" : "−") + (fmt === "jod" ? money(Math.abs(d)) : Math.abs(d)) : "0";
        }

        // Plain-text sections shared by the Word and PDF exports.
        function reportExportSections(m, v) {
            const s = [];
            s.push({ h: "Headline numbers", head: m.compare ? ["Measure", "This period", "Previous period", "Change"] : ["Measure", "This period"],
                rows: v.kpis.map(k => m.compare ? [k.label, rpVal(k.value, k.fmt), rpVal(k.prev, k.fmt), rpPlainDelta(k.value, k.prev, k.fmt)] : [k.label, rpVal(k.value, k.fmt)]),
                w: m.compare ? [4400, 1800, 1800, 1800] : [6800, 3000], right: 1 });
            s.push({ h: "Needs attention", head: ["Item", "Value", "Details"], rows: v.attention.map(a => [a.label, a.label.indexOf("Balance") === 0 ? money(a.value) : String(a.value), a.note || ""]), w: [4600, 1400, 3800], right: [1] });
            if (v.movement.length) s.push({ h: "Recruitment status movement", head: ["Review", "From", "To", "Cases"], rows: v.movement.slice().sort((x, y) => y.count - x.count).map(x => [RP_FIELD_LABEL[x.field] || x.field, x.from, x.to, String(x.count)]), w: [2800, 2600, 2600, 1800], right: 3 });
            if (v.byDisease.length) s.push({ h: "By disease", head: ["Disease", "New", "BS acc.", "AXIOM acc.", "Rejected", "Completed"], rows: v.byDisease.map(d => [d.disease, d.newCases, d.bsAccepted, d.axAccepted, d.rejected, d.completed].map(String)), w: [3800, 1200, 1200, 1200, 1200, 1200], right: 1 });
            const modRows = [];
            v.modules.forEach(x => x.rows.concat([["Logged actions", x.actions]]).forEach((r, i) => modRows.push([i ? "" : x.name, r[0], String(r[1])])));
            s.push({ h: "Progress by module", head: ["Module", "Measure", "Value"], rows: modRows, w: [2400, 4600, 2800], right: [2] });
            s.push({ h: "Position: start vs end of period", head: ["Measure", v.position.startLabel, v.position.endLabel, "Change"],
                rows: v.position.rows.map(r => [r.label, rpVal(r.start, r.fmt), rpVal(r.end, r.fmt), (typeof r.start === "number" && typeof r.end === "number") ? rpPlainDelta(r.end, r.start, r.fmt) : "—"]), w: [4000, 2000, 2000, 1800], right: 1 });
            if (v.team.length) s.push({ h: "Team activity", head: ["User", "Role", "Actions", "Changes", "Sign-ins", "Most active in"], rows: v.team.map(p => [p.user, p.role || "", String(p.actions), String(p.changes), String(p.logins), p.top || "—"]), w: [1700, 1300, 1000, 1000, 1000, 3800], right: 2 });
            return s;
        }

        function buildReportDocx(m, v) {
            if (typeof JSZip === "undefined") return Promise.reject(new Error("The Word library (JSZip) did not load. Check the connection and reload the page."));
            // The template's first line is empty so the content starts inside the page frame.
            let body = wxP("", { after: 0 }) + wxP("Executive Progress Report", { b: true, sz: 32, color: "1F3A68", after: 60 }) +
                wxP((m.label || "") + ": " + rpFmtDT(m.from) + " → " + rpFmtDT(m.to), { b: true, sz: 22, after: 40 }) +
                wxP("Generated " + rpFmtDT(Date.parse(m.generatedAt)) + " by " + (m.generatedBy || "") + (m.compare ? " · compared with the previous period of the same length" : "") + (reportFinAllowed() ? "" : " · financial figures hidden for this role"), { sz: 18, color: "64748B", after: 160 }) +
                wxH("Executive summary") + v.summary.map(t => wxP(t, { sz: 21, after: 120, line: 300, jc: "both" })).join("");
            if (m.coverage) body += wxP(m.coverage, { i: true, sz: 17, color: "92400E", after: 120 });
            reportExportSections(m, v).forEach(sec => { body += wxH(sec.h) + wxTable(sec.head, sec.rows, sec.w, sec.right); });
            return JSZip.loadAsync(INVOICE_TEMPLATE_B64, { base64: true }).then(zip =>
                // The report keeps the letterhead logo and footer but drops the background watermark.
                zip.file("word/header1.xml").async("string").then(h => {
                    zip.file("word/header1.xml", h.replace(/<w:pict>[\s\S]*?<\/w:pict>/g, ""));
                    return zip.file("word/_rels/header1.xml.rels").async("string");
                }).then(rels => {
                    zip.file("word/_rels/header1.xml.rels", rels.replace(/<Relationship Id="rId1"[^>]*image3\.jpg"\/>/, ""));
                    zip.remove("word/media/image3.jpg");
                    return zip.file("word/document.xml").async("string");
                }).then(xml => {
                    const a = xml.indexOf("<w:body>") + "<w:body>".length, b = xml.lastIndexOf("<w:sectPr");
                    // Top and bottom margins clear the letterhead logo and footer on every page.
                    zip.file("word/document.xml", xml.slice(0, a) + body + xml.slice(b).replace('w:top="1440"', 'w:top="2500"').replace('w:bottom="1440"', 'w:bottom="2100"'));
                    return zip.generateAsync({ type: "blob", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", compression: "DEFLATE" });
                }));
        }

        function downloadReportWord() {
            const cur = currentReportView();
            if (!cur) { showToast("Generate a report first.", "amber"); return Promise.resolve(); }
            return buildReportDocx(cur.model, cur.view).then(blob => {
                const a = document.createElement("a");
                a.href = URL.createObjectURL(blob);
                a.download = reportFileName(cur.model, "docx");
                document.body.appendChild(a);
                a.click();
                setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
                logAudit("Reports", "Export", "Executive report downloaded (Word): " + (cur.model.label || ""), { entity: cur.model.label || "" });
            }).catch(e => showToast("Could not create the Word file: " + (e && e.message ? e.message : e), "rose"));
        }

        function buildReportHtml(m, v) {
            const esc = escapeHtml;
            const tbl = sec => `<h2>${esc(sec.h)}</h2><table><thead><tr>${sec.head.map((h, i) => `<th class="${rpRight(i, sec.right) ? "r" : ""}">${esc(String(h))}</th>`).join("")}</tr></thead><tbody>${sec.rows.map(r => `<tr class="${r[0] === "" ? "" : "grp"}">${r.map((c, i) => `<td class="${rpRight(i, sec.right) ? "r" : ""}">${esc(String(c))}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
            const kpiGrid = `<div class="kpis">${v.kpis.map(k => `<div class="kpi"><div class="l">${esc(k.label)}</div><div class="v">${esc(rpVal(k.value, k.fmt))}</div>${m.compare && k.prev !== null && k.prev !== undefined ? `<div class="d">${esc(rpPlainDelta(k.value, k.prev, k.fmt))} vs previous</div>` : ""}</div>`).join("")}</div>`;
            const secs = reportExportSections(m, v).slice(1).map(tbl).join("");
            return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(reportFileName(m, "pdf").replace(/\.pdf$/, ""))}</title><style>
                @page { size: A4; margin: 14mm; }
                body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; font-size: 11px; margin: 0; }
                h1 { font-size: 20px; color: #1f3a68; margin: 0 0 2px; } h2 { font-size: 13px; color: #1f3a68; margin: 16px 0 6px; break-after: avoid; }
                .sub { color: #475569; font-size: 11px; } .meta { color: #64748b; font-size: 10px; margin-bottom: 10px; }
                .summary { border-left: 4px solid #4f46e5; background: #eef2ff; padding: 4px 12px; font-size: 12px; line-height: 1.55; text-align: justify; } .summary p { margin: 6px 0; }
                .cov { background: #fffbeb; border: 1px solid #fcd34d; color: #92400e; padding: 6px 8px; font-size: 10px; margin-top: 6px; }
                .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin-top: 10px; }
                .kpi { border: 1px solid #cbd5e1; border-radius: 6px; padding: 6px 8px; break-inside: avoid; } .kpi .l { color: #64748b; font-size: 9.5px; } .kpi .v { font-size: 17px; font-weight: bold; } .kpi .d { font-size: 9px; color: #475569; }
                table { width: 100%; border-collapse: collapse; } th, td { border: 1px solid #cbd5e1; padding: 3px 6px; text-align: left; vertical-align: top; } th { background: #e8eef7; } .r { text-align: right; }
                tr { break-inside: avoid; } thead { display: table-header-group; }
            </style></head><body>
                <h1>Executive Progress Report</h1>
                <div class="sub"><strong>${esc(m.label || "")}</strong>: ${esc(rpFmtDT(m.from))} → ${esc(rpFmtDT(m.to))}</div>
                <div class="meta">BioSenses · AXIOM Bioregistry · Generated ${esc(rpFmtDT(Date.parse(m.generatedAt)))} by ${esc(m.generatedBy || "")}${m.compare ? " · compared with the previous period of the same length" : ""}${reportFinAllowed() ? "" : " · financial figures hidden for this role"}</div>
                <h2>Executive summary</h2><div class="summary">${v.summary.map(t => `<p>${esc(t)}</p>`).join("")}</div>${m.coverage ? `<div class="cov">${esc(m.coverage)}</div>` : ""}
                <h2>Headline numbers</h2>${kpiGrid}${secs}
            </body></html>`;
        }

        // Opens the browser's print dialog on a clean copy of the report; choose "Save as PDF".
        function downloadReportPdf() {
            const cur = currentReportView();
            if (!cur) { showToast("Generate a report first.", "amber"); return; }
            const html = buildReportHtml(cur.model, cur.view);
            let frame = document.getElementById("report-print-frame");
            if (frame) frame.remove();
            frame = document.createElement("iframe");
            frame.id = "report-print-frame";
            frame.setAttribute("aria-hidden", "true");
            frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;";
            document.body.appendChild(frame);
            const doc = frame.contentWindow.document;
            doc.open(); doc.write(html); doc.close();
            setTimeout(() => {
                try { frame.contentWindow.focus(); frame.contentWindow.print(); }
                catch (e) { showToast("Could not open the print dialog: " + (e && e.message ? e.message : e), "rose"); }
            }, 300);
            showToast("In the print dialog choose “Save as PDF” as the destination.", "blue");
            logAudit("Reports", "Export", "Executive report exported (PDF): " + (cur.model.label || ""), { entity: cur.model.label || "" });
        }

