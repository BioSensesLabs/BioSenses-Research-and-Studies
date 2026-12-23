        // ==================== WEEKLY SUMMARY REPORT ====================
        // International (ISO 8601) week: Monday to Sunday; week 1 holds the year's first Thursday.
        function isoWeekInfo(d) {
            const jp = joParts(d);
            const u = new Date(Date.UTC(jp.y, jp.m - 1, jp.d));
            const dow = u.getUTCDay() || 7;
            u.setUTCDate(u.getUTCDate() + 4 - dow);
            const yearStart = new Date(Date.UTC(u.getUTCFullYear(), 0, 1));
            const week = Math.ceil(((u - yearStart) / 864e5 + 1) / 7);
            const start = new Date(joInstant(jp.y, jp.m - 1, jp.d - ((jp.wd || 7) - 1)));
            const end = new Date(joInstant(jp.y, jp.m - 1, jp.d - ((jp.wd || 7) - 1) + 7) - 1);
            return { week: week, year: u.getUTCFullYear(), start: start, end: end };
        }
        // Any date the app stores (2026-12-08, 08/12/2026, an ISO time, an Excel serial) -> local midnight in ms.
        function weeklyDay(v) {
            if (v === null || v === undefined || v === "") return NaN;
            const k = schedulingSortKey({ "Visit Date": v });
            if (k === Number.MAX_SAFE_INTEGER) return NaN;
            const x = new Date(k);
            return joInstant(x.getUTCFullYear(), x.getUTCMonth(), x.getUTCDate());
        }
        function weeklySopList() {
            return ((Array.isArray(sopRecordsList) && sopRecordsList.length) ? sopRecordsList : (appState.sopRecords || [])).filter(Boolean);
        }
        function wkPlural(n, one, many) { return n + " " + (n === 1 ? one : (many || one + "s")); }
        function wkFmtDay(ms) { const p = joParts(ms); return p ? p.d + " " + JO_MONTHS[p.m - 1] + " " + p.y : ""; }
        function wkDelta(cur, prev) {
            if (prev === null || prev === undefined || typeof cur !== "number" || typeof prev !== "number") return null;
            return cur - prev;
        }
        function wkDeltaText(d) { return d === null ? "" : d === 0 ? "no change vs last week" : (d > 0 ? "+" : "−") + Math.abs(d).toLocaleString() + " vs last week"; }

        // ---------- Version 1 (calendar week). Kept so weekly reports saved before 2026.12.23 open unchanged. ----------
        function buildWeeklyModelV1(snaps) {
            const now = new Date();
            const wk = isoWeekInfo(now);
            const a = wk.start.getTime(), b = wk.end.getTime();
            const inWeek = v => { const d = weeklyDay(v); return isFinite(d) && d >= a && d <= b; };
            const t = computeReportTotals();
            const startKey = dayKey(wk.start);
            const prevKey = Object.keys(snaps || {}).filter(k => k < startKey).sort().pop() || "";
            const prev = prevKey && snaps[prevKey] ? (snaps[prevKey].totals || {}) : null;
            const pv = k => (prev && typeof prev[k] === "number") ? prev[k] : null;

            const cases = rpCases();
            const quick = key => cases.filter(({ c }) => recruitmentQuickMatch(c, key)).length;
            const rs = s => cases.filter(({ c }) => normalizeRecordStatus(c.recordStatus) === s).length;
            const sop = weeklySopList();
            const items = ((appState.inventory || {}).items || []).filter(Boolean);
            const low = items.filter(isLowStock);

            const t0 = rpStartOfDay(now).getTime(), t7 = t0 + 7 * 864e5;
            let visits = 0;
            Object.keys(appState.scheduling || {}).forEach(m => ((((appState.scheduling || {})[m] || {}).rows) || []).forEach(r => {
                if (!r || /cancel|no.?show|missed/i.test(String(r["Appointment Status"] || ""))) return;
                const d = weeklyDay(r["Visit Date"]);
                if (isFinite(d) && d >= t0 && d < t7) visits++;
            }));

            const risksVisible = canDo("risks", "view");
            const copy = x => ({ code: x.code || "", description: x.description || "", owner: x.owner || "", impact: x.impact || "",
                status: x.status || "Open", overdue: riskIsOverdue(x),
                actions: (x.actions || []).map(a => {
                    const lc = riskLastComment(a);
                    return { action: a.action || "", owner: a.owner || "", dueDate: a.dueDate || "", status: a.status || "Open", overdue: riskActionOverdue(a),
                        last: lc ? { text: lc.text || "", by: lc.by || "", at: lc.at || "" } : null };
                }) });
            const open = risksVisible ? riskItems().filter(x => x.status !== "Closed").sort(riskSort) : [];

            const finOk = reportFinAllowed();
            return {
                kind: "weekly",
                label: "Week " + wk.week + ", " + wk.year,
                week: wk.week, year: wk.year, from: a, to: b,
                reportDate: dayKey(now),
                generatedAt: now.toISOString(),
                generatedBy: auditActor().user,
                prevKey: prevKey,
                flow: {
                    patients: { v: t.patients, d: wkDelta(t.patients, pv("patients")) },
                    recruitment: { v: t.rec_total, d: wkDelta(t.rec_total, pv("rec_total")) },
                    sop: { v: t.sop_records, d: wkDelta(t.sop_records, pv("sop_records")) },
                    cryovials: { v: t.cryovials, d: wkDelta(t.cryovials, pv("cryovials")) }
                },
                breakdown: {
                    entries: quick("entries"), scheduling: quick("scheduling"), scheduled: rs("Scheduled"),
                    bs: quick("bs"), axiom: quick("axiom"), shipment: rs("Pending Shipment")
                },
                inventory: { low: low.length, healthy: items.length - low.length, lowNames: low.map(i => String(i.name || "")).filter(Boolean) },
                fin: finOk ? { balance: t.fin_balance, payments: t.fin_pay_jod, expenses: t.fin_expenses, paid: t.fin_paid, pending: t.fin_pending } : null,
                activity: {
                    newPatients: (appState.patients || []).filter(p => p && (p.recordDate ? inWeek(p.recordDate) : inWeek(p.createdAt))).length,
                    samples: sop.filter(r => inWeek(r.processingDate)).length,
                    visitsNext7: visits
                },
                risksVisible: risksVisible,
                risks: open.filter(x => x.type === "risk").map(copy),
                callouts: open.filter(x => x.type === "callout").map(copy)
            };
        }

        function wkActs(x) {
            if (Array.isArray(x.actions)) return x.actions;
            const text = x.mitigation || x.action;
            return text ? [{ action: text, owner: x.owner || "", dueDate: x.dueDate || "", status: x.status === "Closed" ? "Done" : (x.status || "Open"), overdue: !!x.overdue, last: null }] : [];
        }

        function weeklyNarrative(m) {
            const f = m.flow, br = m.breakdown, out = [];
            const dp = f.patients.d;
            out.push("The pipeline holds " + wkPlural(f.patients.v, "patient") + (dp ? " (" + (dp > 0 ? dp + " more" : Math.abs(dp) + " fewer") + " than last week)" : "") + ", with " + f.recruitment.v + " in recruitment.");
            out.push(br.scheduled + " " + (br.scheduled === 1 ? "patient is" : "patients are") + " scheduled and " + br.scheduling + " " + (br.scheduling === 1 ? "is" : "are") + " waiting for a visit date; " + br.bs + " " + (br.bs === 1 ? "case awaits" : "cases await") + " BioSenses review, " + br.axiom + " AXIOM review, and " + br.entries + " " + (br.entries === 1 ? "entry is" : "entries are") + " still in progress.");
            out.push(wkPlural(f.sop.v, "sample") + " " + (f.sop.v === 1 ? "has" : "have") + " been processed in total (" + m.activity.samples + " this week), producing " + wkPlural(f.cryovials.v, "cryovial") + "; " + br.shipment + " " + (br.shipment === 1 ? "is" : "are") + " pending shipment.");
            if (!m.inventory.low && !m.inventory.healthy) out.push("No inventory items are recorded yet.");
            else out.push(m.inventory.low ? wkPlural(m.inventory.low, "inventory item") + " " + (m.inventory.low === 1 ? "is" : "are") + " low on stock (" + m.inventory.lowNames.slice(0, 5).join(", ") + (m.inventory.lowNames.length > 5 ? ", …" : "") + ")." : "All " + wkPlural(m.inventory.healthy, "inventory item") + " are at healthy stock levels.");
            if (m.fin) out.push("The balance stands at " + money(m.fin.balance) + " JOD: payments of " + money(m.fin.payments) + " JOD less " + money(m.fin.paid) + " JOD of paid expenses; " + money(m.fin.pending) + " JOD of expenses are still pending.");
            if (m.risksVisible) {
                const high = m.risks.filter(x => x.impact === "High").length;
                const acts = m.risks.concat(m.callouts).reduce((l, x) => l.concat(wkActs(x)), []);
                const openActs = acts.filter(a => a.status !== "Done" && a.status !== "Closed").length;
                const overdue = acts.filter(a => a.overdue).length;
                out.push(m.risks.length || m.callouts.length
                    ? "There " + (m.risks.length === 1 ? "is " : "are ") + wkPlural(m.risks.length, "open risk") + (high ? " (" + high + " high impact)" : "") + " and " + wkPlural(m.callouts.length, "open callout") + ", with " + wkPlural(openActs, "action item") + " still open" + (overdue ? ", " + overdue + " of them overdue." : ".")
                    : "There are no open risks or callouts.");
            }
            out.push(wkPlural(m.activity.visitsNext7, "visit") + " " + (m.activity.visitsNext7 === 1 ? "is" : "are") + " booked for the next 7 days.");
            return out.join(" ");
        }

        function setReportMode(mode) {
            reportState.mode = mode === "weekly" ? "weekly" : "exec";
            if (reportState.mode === "exec") reportState.weeklySaved = null;
            renderReportsModule();
        }

        function renderWeeklyReport() {
            const view = document.getElementById("weekly-view");
            if (!view) return Promise.resolve(null);
            if (reportState.weeklySaved) { view.innerHTML = weeklyHtml(reportState.weeklySaved, true); return Promise.resolve(reportState.weeklySaved); }
            view.innerHTML = '<div class="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500"><i class="fa-solid fa-spinner fa-spin mr-2"></i>Building the weekly progress report...</div>';
            const token = (reportState.weeklyToken = (reportState.weeklyToken || 0) + 1);
            const P = weeklyPeriod(new Date());
            return Promise.all([fetchSnapshots(), fetchHistoryRange(P.prevFrom, P.to)]).then(([snaps, hist]) => {
                if (token !== reportState.weeklyToken) return null;
                reportState.weeklyModel = buildWeeklyModel(snaps, hist);
                if (reportState.mode === "weekly" && !reportState.weeklySaved) view.innerHTML = weeklyHtml(reportState.weeklyModel, false);
                return reportState.weeklyModel;
            }).catch(err => {
                view.innerHTML = `<div class="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl p-4 text-sm">Could not build the report: ${escapeHtml(err && err.message ? err.message : String(err))}</div>`;
                return null;
            });
        }

        // The report on screen. Same content as the PDF.
        function weeklyHtmlV1(m, saved) {
            const esc = escapeHtml;
            const kpi = (label, v, d, tone) => `<div class="bg-slate-50 border border-slate-200 rounded-xl p-3"><div class="text-[11px] text-slate-500 leading-tight">${esc(label)}</div><div class="text-2xl font-extrabold mt-0.5 ${tone || "text-slate-900"}">${esc(String(v))}</div>${d !== undefined && d !== null ? `<div class="text-[10px] mt-0.5 ${d > 0 ? "text-emerald-600" : d < 0 ? "text-rose-600" : "text-slate-400"}">${esc(wkDeltaText(d))}</div>` : ""}</div>`;
            const grp = t => `<div class="text-xs font-bold text-slate-500 uppercase tracking-wider mt-5 mb-2">${t}</div>`;
            const sec = (n, t) => `<h3 class="text-base font-extrabold text-slate-900 mt-7 mb-3 pb-1.5 border-b border-slate-200">${n}. ${t}</h3>`;
            const due = x => `<span class="${x.overdue ? "text-rose-600 font-bold" : ""}">${esc(x.dueDate ? rpFmtDay(x.dueDate) : "—")}${x.overdue ? " · overdue" : ""}</span>`;
            const th = h => `<th class="text-left py-2 pr-3 font-semibold text-slate-500">${h}</th>`;
            const td = (v, extra) => `<td class="py-2 pr-3 align-top ${extra || ""}">${v}</td>`;
            const f = m.flow, br = m.breakdown;

            const actList = x => {
                const acts = wkActs(x);
                if (!acts.length) return '<span class="text-slate-400">No action items</span>';
                return '<ol class="space-y-1.5">' + acts.map((a, i) => `<li class="${a.status === "Done" ? "text-slate-400" : ""}"><div><span class="text-slate-400 font-mono mr-1">${i + 1}.</span>${riskMultiline(a.action)}</div>
                    <div class="text-[10px] text-slate-500 mt-0.5">${esc(a.owner || "—")} · <span class="${a.overdue ? "text-rose-600 font-bold" : ""}">due ${esc(a.dueDate ? rpFmtDay(a.dueDate) : "—")}${a.overdue ? " · overdue" : ""}</span> · ${riskStatusPill(a.status)}</div>
                    ${a.last && a.last.text ? `<div class="text-[10px] text-slate-500 italic mt-0.5">Latest update (${esc(a.last.by)}, ${esc(rpFmtDT(Date.parse(a.last.at)))}): ${esc(a.last.text)}</div>` : ""}</li>`).join("") + "</ol>";
            };
            const risks = !m.risksVisible ? '<p class="text-xs text-slate-400">Risks and callouts are hidden for your role.</p>'
                : m.risks.length ? `<div class="overflow-x-auto"><table class="w-full text-xs"><thead><tr class="border-b border-slate-300">${["Risk ID", "Description", "Owner", "Impact", "Mitigation plan — action items", "Status"].map(th).join("")}</tr></thead><tbody class="divide-y divide-slate-100">${m.risks.map(x => `<tr>${td(esc(x.code), "font-mono font-bold text-rose-700 whitespace-nowrap")}${td(riskMultiline(x.description), "w-1/4")}${td(esc(x.owner), "whitespace-nowrap")}${td(riskImpactPill(x.impact))}${td(actList(x), "w-2/5")}${td(riskStatusPill(x.status))}</tr>`).join("")}</tbody></table></div>`
                : '<p class="text-xs text-slate-400">No open risks.</p>';
            const callouts = !m.risksVisible ? "" : m.callouts.length ? `<div class="overflow-x-auto"><table class="w-full text-xs"><thead><tr class="border-b border-slate-300">${["Callout ID", "Description", "Owner", "Action items", "Status"].map(th).join("")}</tr></thead><tbody class="divide-y divide-slate-100">${m.callouts.map(x => `<tr>${td(esc(x.code), "font-mono font-bold text-indigo-700 whitespace-nowrap")}${td(riskMultiline(x.description), "w-1/4")}${td(esc(x.owner), "whitespace-nowrap")}${td(actList(x), "w-2/5")}${td(riskStatusPill(x.status))}</tr>`).join("")}</tbody></table></div>`
                : '<p class="text-xs text-slate-400">No open callouts.</p>';

            const banner = saved ? `<div class="bg-violet-50 border border-violet-200 text-violet-900 rounded-xl px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 mb-4"><span><i class="fa-solid fa-box-archive mr-1"></i>Saved report <strong>${esc(m.title || m.label)}</strong> — figures as they were on ${esc(rpFmtDT(Date.parse(m.generatedAt)))}.</span><button onclick="closeSavedReport()" class="px-2.5 py-1 rounded-lg bg-white border border-violet-300 font-bold hover:bg-violet-100">Back to this week</button></div>` : "";

            return `${banner}<div class="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
                <div class="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200">
                    <div><div class="text-[11px] font-bold uppercase tracking-wider text-rose-700">BioSenses R&D Hub</div><div class="text-2xl font-extrabold text-slate-900">Weekly Summary Report</div></div>
                    <div class="text-xs text-slate-500 text-right leading-relaxed">Report date: <strong class="text-slate-900">${esc(rpFmtDay(m.reportDate))}</strong><br>Week: <strong class="text-slate-900">${m.week} (${esc(wkFmtDay(m.from))} – ${esc(wkFmtDay(m.to))})</strong><br>Prepared by: <strong class="text-slate-900">${esc(m.generatedBy || "")}</strong></div>
                </div>
                ${sec(1, "Executive summary")}
                <div class="border-l-4 border-rose-500 bg-rose-50/40 px-4 py-3 text-sm text-slate-800 leading-relaxed">${esc(weeklyNarrative(m))}</div>
                ${grp("Patient flow")}
                <div class="grid grid-cols-2 md:grid-cols-4 gap-3">${kpi("Patients in pipeline", f.patients.v, f.patients.d)}${kpi("Patients in recruitment", f.recruitment.v, f.recruitment.d)}${kpi("Patients in SOP execution", f.sop.v, f.sop.d)}${kpi("Cryovials", f.cryovials.v, f.cryovials.d)}</div>
                ${m.prevKey ? "" : '<p class="text-[10px] text-slate-400 mt-1">Changes vs last week appear once a daily snapshot from before this week exists.</p>'}
                ${grp("Recruitment breakdown")}
                <div class="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">${kpi("Pending entries", br.entries)}${kpi("Pending scheduling", br.scheduling)}${kpi("Already scheduled", br.scheduled)}${kpi("Pending BioSenses review", br.bs)}${kpi("Pending AXIOM review", br.axiom)}${kpi("Samples pending shipment", br.shipment)}</div>
                <div class="grid grid-cols-1 lg:grid-cols-[1fr_2.4fr] gap-5">
                    <div>${grp("Inventory")}<div class="grid grid-cols-2 gap-3">${kpi("Low stock", m.inventory.low, null, m.inventory.low ? "text-rose-600" : "")}${kpi("Healthy stock", m.inventory.healthy)}</div>${m.inventory.low ? `<p class="text-[11px] text-slate-500 mt-1.5">Low: ${esc(m.inventory.lowNames.join(", "))}</p>` : ""}</div>
                    <div>${grp("Financials (JOD)")}${m.fin ? `<div class="grid grid-cols-2 md:grid-cols-5 gap-3">${kpi("Balance", money(m.fin.balance))}${kpi("Total payments", money(m.fin.payments))}${kpi("Total expenses", money(m.fin.expenses))}${kpi("Expenses paid", money(m.fin.paid))}${kpi("Expenses pending", money(m.fin.pending))}</div>` : '<p class="text-xs text-slate-400">Financial figures are hidden for your role.</p>'}</div>
                </div>
                ${sec(2, "This week and next")}
                <div class="grid grid-cols-2 md:grid-cols-4 gap-3">${kpi("New patients added this week", m.activity.newPatients)}${kpi("Samples processed this week", m.activity.samples)}${kpi("Visits in the next 7 days", m.activity.visitsNext7)}${kpi("Open risks / callouts", m.risksVisible ? m.risks.length + " / " + m.callouts.length : "—")}</div>
                ${sec(3, "Risks")}${risks}
                ${sec(4, "Callouts")}${callouts}
                <div class="mt-8 pt-3 border-t border-slate-200 flex flex-wrap justify-between gap-2 text-[11px] text-slate-400"><span>© ${m.year} BioSenses Medical Labs. Confidential — internal use only.</span><span>Generated ${esc(rpFmtDT(Date.parse(m.generatedAt)))}</span></div>
            </div>`;
        }

        // Print-ready copy for the PDF (A4, no app styles needed).
        function weeklyPrintHtmlV1(m) {
            const esc = escapeHtml;
            const kpi = (label, v, d, cls) => `<div class="k"><div class="l">${esc(label)}</div><div class="v ${cls || ""}">${esc(String(v))}</div>${d !== undefined && d !== null ? `<div class="d ${d > 0 ? "up" : d < 0 ? "dn" : ""}">${esc(wkDeltaText(d))}</div>` : ""}</div>`;
            const ml = v => esc(String(v || "")).replace(/\n/g, "<br>");
            const due = x => `<span class="${x.overdue ? "od" : ""}">${esc(x.dueDate ? rpFmtDay(x.dueDate) : "—")}${x.overdue ? " · overdue" : ""}</span>`;
            const pill = (v, map) => `<span class="p ${map[v] || ""}">${esc(v || "")}</span>`;
            const imp = { High: "hi", Medium: "me", Low: "lo" }, st = { "Open": "me", "In Progress": "ip", "Closed": "" };
            const f = m.flow, br = m.breakdown;
            const st2 = { "Open": "me", "In Progress": "ip", "Done": "lo", "Closed": "" };
            const actList = x => {
                const acts = wkActs(x);
                if (!acts.length) return "<span class='muted'>No action items</span>";
                return acts.map((a, i) => `<div class="act ${a.status === "Done" ? "done" : ""}"><div>${i + 1}. ${ml(a.action)}</div><div class="am">${esc(a.owner || "—")} · <span class="${a.overdue ? "od" : ""}">due ${esc(a.dueDate ? rpFmtDay(a.dueDate) : "—")}${a.overdue ? " · overdue" : ""}</span> · ${pill(a.status, st2)}</div>${a.last && a.last.text ? `<div class="upd">Latest update (${esc(a.last.by)}, ${esc(rpFmtDT(Date.parse(a.last.at)))}): ${esc(a.last.text)}</div>` : ""}</div>`).join("");
            };
            const risks = !m.risksVisible ? "<p class='muted'>Hidden for this role.</p>" : m.risks.length ? `<table><thead><tr><th style="width:8%">Risk ID</th><th style="width:24%">Description</th><th style="width:11%">Owner</th><th style="width:8%">Impact</th><th style="width:39%">Mitigation plan — action items</th><th style="width:10%">Status</th></tr></thead><tbody>${m.risks.map(x => `<tr><td class="id r">${esc(x.code)}</td><td>${ml(x.description)}</td><td>${esc(x.owner)}</td><td>${pill(x.impact, imp)}</td><td>${actList(x)}</td><td>${pill(x.status, st)}</td></tr>`).join("")}</tbody></table>` : "<p class='muted'>No open risks.</p>";
            const callouts = !m.risksVisible ? "" : m.callouts.length ? `<table><thead><tr><th style="width:9%">Callout ID</th><th style="width:28%">Description</th><th style="width:12%">Owner</th><th style="width:41%">Action items</th><th style="width:10%">Status</th></tr></thead><tbody>${m.callouts.map(x => `<tr><td class="id c">${esc(x.code)}</td><td>${ml(x.description)}</td><td>${esc(x.owner)}</td><td>${actList(x)}</td><td>${pill(x.status, st)}</td></tr>`).join("")}</tbody></table>` : "<p class='muted'>No open callouts.</p>";
            return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>BioSenses_Weekly_Summary_W${m.week}_${m.year}</title><style>
                @page { size: A4; margin: 13mm; }
                body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; font-size: 10.5px; margin: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                .hd { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #be123c; padding-bottom: 8px; }
                .brand { font-size: 10px; font-weight: bold; color: #be123c; letter-spacing: .06em; text-transform: uppercase; } h1 { font-size: 21px; margin: 2px 0 0; }
                .meta { text-align: right; font-size: 10.5px; color: #475569; line-height: 1.6; } .meta b { color: #0f172a; }
                h2 { font-size: 13px; margin: 16px 0 7px; padding-bottom: 3px; border-bottom: 1px solid #cbd5e1; break-after: avoid; }
                .grp { font-size: 9.5px; font-weight: bold; color: #64748b; text-transform: uppercase; letter-spacing: .05em; margin: 10px 0 5px; }
                .sum { border-left: 4px solid #be123c; background: #fff1f2; padding: 7px 11px; font-size: 11.5px; line-height: 1.6; text-align: justify; }
                .g { display: grid; gap: 6px; } .g4 { grid-template-columns: repeat(4, 1fr); } .g6 { grid-template-columns: repeat(6, 1fr); } .g5 { grid-template-columns: repeat(5, 1fr); } .g2 { grid-template-columns: repeat(2, 1fr); }
                .row { display: grid; grid-template-columns: 1fr 2.5fr; gap: 12px; }
                .k { border: 1px solid #cbd5e1; border-radius: 6px; padding: 5px 7px; break-inside: avoid; } .k .l { color: #64748b; font-size: 9px; line-height: 1.2; } .k .v { font-size: 16px; font-weight: bold; margin-top: 2px; } .k .d { font-size: 8.5px; color: #64748b; } .k .up { color: #059669; } .k .dn { color: #dc2626; } .red { color: #dc2626; }
                .small { font-size: 9.5px; color: #475569; margin-top: 4px; } .muted { color: #94a3b8; font-size: 10px; }
                table { width: 100%; border-collapse: collapse; table-layout: fixed; } th, td { border: 1px solid #cbd5e1; padding: 4px 5px; text-align: left; vertical-align: top; word-wrap: break-word; } th { background: #f1f5f9; font-size: 9.5px; }
                tr { break-inside: avoid; } thead { display: table-header-group; }
                .id { font-family: monospace; font-weight: bold; } .id.r { color: #be123c; } .id.c { color: #4338ca; } .od { color: #dc2626; font-weight: bold; }
                .p { font-size: 9px; padding: 1px 6px; border-radius: 4px; background: #f1f5f9; white-space: nowrap; } .p.hi { background: #ffe4e6; color: #9f1239; } .p.me { background: #fef3c7; color: #92400e; } .p.lo { background: #d1fae5; color: #065f46; } .p.ip { background: #dbeafe; color: #1e40af; }
                .act { padding: 2px 0 4px; border-bottom: 1px dotted #e2e8f0; } .act:last-child { border-bottom: 0; } .act.done { color: #94a3b8; }
                .act .am { font-size: 8.5px; color: #64748b; margin-top: 1px; text-align: left; } .act .upd { font-size: 8.5px; color: #475569; font-style: italic; margin-top: 1px; }
                .ft { margin-top: 18px; padding-top: 6px; border-top: 1px solid #cbd5e1; display: flex; justify-content: space-between; color: #94a3b8; font-size: 9px; }
            </style></head><body>
                <div class="hd"><div><div class="brand">BioSenses R&D Hub</div><h1>Weekly Summary Report</h1></div>
                <div class="meta">Report date: <b>${esc(rpFmtDay(m.reportDate))}</b><br>Week: <b>${m.week} (${esc(wkFmtDay(m.from))} – ${esc(wkFmtDay(m.to))})</b><br>Prepared by: <b>${esc(m.generatedBy || "")}</b></div></div>
                <h2>1. Executive summary</h2><div class="sum">${esc(weeklyNarrative(m))}</div>
                <div class="grp">Patient flow</div><div class="g g4">${kpi("Patients in pipeline", f.patients.v, f.patients.d)}${kpi("Patients in recruitment", f.recruitment.v, f.recruitment.d)}${kpi("Patients in SOP execution", f.sop.v, f.sop.d)}${kpi("Cryovials", f.cryovials.v, f.cryovials.d)}</div>
                <div class="grp">Recruitment breakdown</div><div class="g g6">${kpi("Pending entries", br.entries)}${kpi("Pending scheduling", br.scheduling)}${kpi("Already scheduled", br.scheduled)}${kpi("Pending BioSenses review", br.bs)}${kpi("Pending AXIOM review", br.axiom)}${kpi("Samples pending shipment", br.shipment)}</div>
                <div class="row"><div><div class="grp">Inventory</div><div class="g g2">${kpi("Low stock", m.inventory.low, null, m.inventory.low ? "red" : "")}${kpi("Healthy stock", m.inventory.healthy)}</div>${m.inventory.low ? `<div class="small">Low: ${esc(m.inventory.lowNames.join(", "))}</div>` : ""}</div>
                <div><div class="grp">Financials (JOD)</div>${m.fin ? `<div class="g g5">${kpi("Balance", money(m.fin.balance))}${kpi("Total payments", money(m.fin.payments))}${kpi("Total expenses", money(m.fin.expenses))}${kpi("Expenses paid", money(m.fin.paid))}${kpi("Expenses pending", money(m.fin.pending))}</div>` : "<p class='muted'>Hidden for this role.</p>"}</div></div>
                <h2>2. This week and next</h2><div class="g g4">${kpi("New patients added this week", m.activity.newPatients)}${kpi("Samples processed this week", m.activity.samples)}${kpi("Visits in the next 7 days", m.activity.visitsNext7)}${kpi("Open risks / callouts", m.risksVisible ? m.risks.length + " / " + m.callouts.length : "—")}</div>
                <h2>3. Risks</h2>${risks}
                <h2>4. Callouts</h2>${callouts}
                <div class="ft"><span>© ${m.year} BioSenses Medical Labs. Confidential — internal use only.</span><span>Generated ${esc(rpFmtDT(Date.parse(m.generatedAt)))}</span></div>
            </body></html>`;
        }

        function currentWeeklyModel() { return reportState.weeklySaved || reportState.weeklyModel || null; }

        function downloadWeeklyPdf() {
            const go = m => {
                if (!m) { showToast("The weekly report is not ready yet.", "amber"); return; }
                let frame = document.getElementById("report-print-frame");
                if (frame) frame.remove();
                frame = document.createElement("iframe");
                frame.id = "report-print-frame";
                frame.setAttribute("aria-hidden", "true");
                frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;";
                document.body.appendChild(frame);
                const doc = frame.contentWindow.document;
                doc.open(); doc.write(weeklyPrintHtml(m)); doc.close();
                setTimeout(() => {
                    try { frame.contentWindow.focus(); frame.contentWindow.print(); }
                    catch (e) { showToast("Could not open the print dialog: " + (e && e.message ? e.message : e), "rose"); }
                }, 300);
                showToast("In the print dialog choose “Save as PDF” as the destination.", "blue");
                logAudit("Reports", "Export", "Weekly " + (m.version === 2 ? "progress" : "summary") + " report exported (PDF): " + m.label, { entity: m.label });
            };
            const m = currentWeeklyModel();
            if (m) go(m); else renderWeeklyReport().then(go);
        }

        function saveWeeklyReport() {
            if (!canDo("reports", "add")) { showToast("Your role cannot save reports.", "amber"); return; }
            if (reportState.weeklySaved) { showToast("This report is already saved.", "amber"); return; }
            const m = reportState.weeklyModel;
            if (!m) { showToast("The weekly report is not ready yet.", "amber"); return; }
            if (!db) { showToast("Firebase is not connected, so the report cannot be saved.", "rose"); return; }
            const id = rpId("wk");
            const title = m.version === 2 ? "Weekly Progress · " + m.label + " (" + wkFmtDay(m.from) + " – " + wkFmtDay(m.to) + ")" : "Weekly Summary · " + m.label;
            const rec = { id: id, kind: "weekly", title: title, savedAt: new Date().toISOString(), savedBy: auditActor().user, model: m };
            Promise.resolve(db.ref(REPORTS_NODE + "/" + id).set(sanitizeForFirebase(JSON.parse(JSON.stringify(rec))))).then(() => {
                logAudit("Reports", "Create", "Weekly " + (m.version === 2 ? "progress" : "summary") + " report saved: " + title, { entity: title });
                showToast("Weekly report saved to Firebase.", "emerald");
            }).catch(err => showToast("Could not save the report: " + (err && err.message ? err.message : err), "rose"));
        }

        // ==================== WEEKLY PROGRESS REPORT (version 2, from 2026.12.23) ====================
        // Period: the last 7 days including today (Jordan time), compared with the 7 days before.
        // Tagged with the international (ISO) week number of the report date.
        // Sources: dated records (visits, samples, patients), the change history (new cases, status changes),
        // and the daily snapshots (recruitment stages and per-disease progress a week ago).
        // Field Services and Patients Benefits are not part of this report.
        function weeklyPeriod(now) {
            const p = joParts(now);
            const from = joInstant(p.y, p.m - 1, p.d - 6);
            const prevFrom = joInstant(p.y, p.m - 1, p.d - 13);
            return { from: from, to: now.getTime(), prevFrom: prevFrom, prevTo: from - 1, today: joInstant(p.y, p.m - 1, p.d) };
        }
        function wkNorm(s) { try { return normText(s); } catch (e) { return String(s || "").trim().toLowerCase(); } }
        function wkPct(done, target) { return target ? Math.round(done / target * 100) : null; }
        // Per-disease progress as the Home dashboard computes it (also stored in the daily snapshot).
        function weeklyDiseaseStats() {
            if (typeof window.bsdComputeStats !== "function") return [];
            try { return window.bsdComputeStats() || []; } catch (e) { return []; }
        }
        function weeklyDiseaseSnapshot() {
            const out = {};
            weeklyDiseaseStats().forEach(d => {
                const done = (d.rs["Completed"] || 0) + (d.rs["Pending Shipment"] || 0);
                if (!d.target && !d.recruited) return;
                out[rpKey(d.name)] = { name: d.name, target: d.target || 0, recruited: d.recruited || 0, done: done,
                    completed: d.rs["Completed"] || 0, shipment: d.rs["Pending Shipment"] || 0 };
            });
            return out;
        }
        // The disease of an SOP record or appointment, the way the dashboard links them.
        function weeklyDiseaseIndex() {
            const byCode = {};
            rpCases().forEach(({ c, sh }) => {
                const code = String(c.patientCode || "").trim().toUpperCase();
                if (!code) return;
                let dis = c.disease;
                if (!dis) { try { dis = resolveDiseaseFromSheetName(sh); } catch (e) { dis = sh; } }
                byCode[code] = dis;
            });
            return (explicit, code) => {
                if (explicit) return explicit;
                const k = String(code || "").trim().toUpperCase();
                if (byCode[k]) return byCode[k];
                try { const p = findPatient(code); if (p && p.disease) return p.disease; } catch (e) { }
                return "";
            };
        }

        // Cryovials waiting to ship (all, not only this week): released SOP records of the cases in Record Status
        // Pending Shipment, linked by patient code or sample ID as on the Home dashboard. Also stored in the daily snapshot.
        function weeklyShipmentVials() {
            const shipCases = rpCases().filter(({ c }) => normalizeRecordStatus(c.recordStatus) === "Pending Shipment");
            const seenRec = new Set(), byDisease = {};
            let vials = 0, noVials = 0;
            shipCases.forEach(({ c, sh }) => {
                const recs = typeof window.bsdSopForCode === "function" ? window.bsdSopForCode(c.patientCode) : [];
                let n = 0;
                recs.forEach(r => {
                    const released = typeof window.bsdReleased === "function" ? window.bsdReleased(r) : String(r.status || "").toLowerCase() === "released";
                    const id = r.id || JSON.stringify([r.patientCode, r.sampleID, r.processingDate]);
                    if (!released || seenRec.has(id)) return;
                    seenRec.add(id); n += parseInt(r.cryovialCount) || 0;
                });
                if (!n) { noVials++; return; }
                vials += n;
                let dis = c.disease; if (!dis) { try { dis = resolveDiseaseFromSheetName(sh); } catch (e) { dis = sh; } }
                byDisease[dis || "Other"] = (byDisease[dis || "Other"] || 0) + n;
            });
            return { cases: shipCases.length, vials: vials, noVials: noVials, byDisease: byDisease };
        }

        function buildWeeklyModel(snaps, hist) {
            const now = new Date();
            const P = weeklyPeriod(now);
            const wk = isoWeekInfo(now), pwk = isoWeekInfo(new Date(P.prevTo));
            const inP = (v, a, b) => { const d = weeklyDay(v); return isFinite(d) && d >= a && d <= b; };
            const cur = v => inP(v, P.from, P.to), prev = v => inP(v, P.prevFrom, P.prevTo);
            const H = Array.isArray(hist) ? hist : [];
            const hIn = (e, a, b) => { const t = Date.parse(e.ts); return t >= a && t <= b; };
            const hCount = (pred, a, b) => H.filter(e => e && hIn(e, a, b) && pred(e)).length;
            const toRecord = st => e => e.m === "Recruitment" && e.k === "changed" && e.field === "record" && e.to === st;
            const created = e => e.m === "Recruitment" && e.k === "created";

            // Snapshot at the end of the previous period ("a week ago").
            const prevDay = dayKey(P.prevTo);
            const prevKey = Object.keys(snaps || {}).filter(k => k <= prevDay).sort().pop() || "";
            const prevSnap = prevKey ? snaps[prevKey] || {} : null;
            const pt = prevSnap ? prevSnap.totals || {} : null;
            const pdz = prevSnap && prevSnap.diseases && typeof prevSnap.diseases === "object" ? prevSnap.diseases : null;

            const disOf = weeklyDiseaseIndex();
            const sop = weeklySopList();
            const rows = [];
            Object.keys(appState.scheduling || {}).forEach(m => ((((appState.scheduling || {})[m] || {}).rows) || []).forEach(r => { if (r) rows.push(r); }));
            const stLow = r => String(r["Appointment Status"] || "").trim().toLowerCase();

            const pair = (fc, fp) => ({ v: fc, p: fp });
            const sopCur = sop.filter(r => cur(r.processingDate)), sopPrev = sop.filter(r => prev(r.processingDate));
            const glance = {
                newPatients: pair((appState.patients || []).filter(p => p && cur(p.recordDate || p.createdAt)).length, (appState.patients || []).filter(p => p && prev(p.recordDate || p.createdAt)).length),
                newCases: pair(hCount(created, P.from, P.to), hCount(created, P.prevFrom, P.prevTo)),
                visitsDone: pair(rows.filter(r => stLow(r) === "completed" && cur(r["Visit Date"])).length, rows.filter(r => stLow(r) === "completed" && prev(r["Visit Date"])).length),
                visitsCancelled: pair(rows.filter(r => stLow(r) === "cancelled" && cur(r["Visit Date"])).length, rows.filter(r => stLow(r) === "cancelled" && prev(r["Visit Date"])).length),
                samples: pair(sopCur.length, sopPrev.length),
                // All cryovials of samples pending shipment (filled in below, compared with the snapshot a week ago).
                shipVials: pair(0, null),
                toShipment: pair(hCount(toRecord("Pending Shipment"), P.from, P.to), hCount(toRecord("Pending Shipment"), P.prevFrom, P.prevTo)),
                toCompleted: pair(hCount(toRecord("Completed"), P.from, P.to), hCount(toRecord("Completed"), P.prevFrom, P.prevTo))
            };

            // Study progress by disease (dashboard figures) with last week's progress from the snapshot.
            const samplesByDisease = {};
            sopCur.forEach(r => { const k = wkNorm(disOf(r.disease, r.patientCode)); if (k) samplesByDisease[k] = (samplesByDisease[k] || 0) + 1; });
            const diseases = weeklyDiseaseStats().filter(d => d.target || d.recruited).map(d => {
                const completed = d.rs["Completed"] || 0, shipment = d.rs["Pending Shipment"] || 0, done = completed + shipment;
                const was = pdz ? pdz[rpKey(d.name)] : null;
                const pctNow = wkPct(done, d.target);
                const pctPrev = was && d.target ? wkPct(Number(was.done) || 0, d.target) : null;
                return { name: d.name, acronym: d.acronym || "", batch: d.batch || "", target: d.target || 0, recruited: d.recruited || 0,
                    completed: completed, shipment: shipment, done: done, remaining: Math.max(0, (d.target || 0) - done),
                    pct: pctNow, pctPrev: pctPrev, donePrev: was ? Number(was.done) || 0 : null,
                    rs: Object.assign({}, d.rs), samplesWeek: samplesByDisease[wkNorm(d.name)] || 0 };
            }).sort((a, b) => (b.pct === null ? -1 : b.pct) - (a.pct === null ? -1 : a.pct) || a.name.localeCompare(b.name));
            const sumD = k => diseases.reduce((a, d) => a + (d[k] || 0), 0);
            const tTarget = sumD("target"), tDone = sumD("done");
            const tDonePrev = pdz ? diseases.reduce((a, d) => a + (d.donePrev || 0), 0) : null;
            const overall = { target: tTarget, recruited: sumD("recruited"), completed: sumD("completed"), shipment: sumD("shipment"), done: tDone,
                remaining: Math.max(0, tTarget - tDone), pct: wkPct(tDone, tTarget), pctPrev: pdz && tTarget ? wkPct(tDonePrev, tTarget) : null, samplesWeek: sumD("samplesWeek") };
            // Behind: a started disease (at least one recruited patient) that is 15 or more points below the overall
            // average, or had no samples processed this week (targets not yet reached). Diseases not started yet are
            // reported once, together, instead.
            diseases.forEach(d => {
                d.started = (d.recruited || 0) > 0;
                d.behind = d.started && !!d.target && d.pct !== null && d.pct < 100 && ((overall.pct !== null && d.pct <= overall.pct - 15) || d.samplesWeek === 0);
                d.behindWhy = !d.behind ? "" : [overall.pct !== null && d.pct <= overall.pct - 15 ? (overall.pct - d.pct) + " points below the overall " + overall.pct + "%" : "", d.samplesWeek === 0 ? "no samples processed this week" : ""].filter(Boolean).join(", ");
            });

            // Recruitment pipeline now vs a week ago (snapshot totals).
            const cases = rpCases();
            const rsNow = s => cases.filter(({ c }) => normalizeRecordStatus(c.recordStatus) === s).length;
            // Review queues exactly as the Recruitment work-queue cards define them (Record Status Pending Review;
            // AXIOM only after BioSenses accepted). The two never overlap.
            const queueNow = key => cases.filter(({ c }) => recruitmentQuickMatch(c, key)).length;
            const snapNum = k => pt && typeof pt[k] === "number" ? pt[k] : null;
            const snapSum = ks => { if (!pt) return null; let n = 0, any = false; ks.forEach(k => { if (typeof pt[k] === "number") { n += pt[k]; any = true; } }); return any ? n : null; };
            const pipeline = [
                { label: "Pending entries (In-Progress)", now: rsNow("In-Progress"), prev: snapNum("rec_rs_in_progress") },
                { label: "Pending BioSenses review", now: queueNow("bs"), prev: snapNum("rec_q_bs") },
                { label: "Pending AXIOM review", now: queueNow("axiom"), prev: snapNum("rec_q_axiom") },
                { label: "Pending scheduling", now: rsNow("Pending Scheduling"), prev: snapNum("rec_rs_pending_scheduling") },
                { label: "Scheduled", now: rsNow("Scheduled"), prev: snapNum("rec_rs_scheduled") },
                { label: "Pending sample collection", now: rsNow("Pending Sample Collection"), prev: snapNum("rec_rs_pending_sample_collection") },
                { label: "Pending shipment", now: rsNow("Pending Shipment"), prev: snapNum("rec_rs_pending_shipment") },
                { label: "Completed", now: rsNow("Completed"), prev: snapNum("rec_rs_completed") },
                { label: "Cancelled / Failed", now: rsNow("Cancelled") + rsNow("Failed"), prev: snapSum(["rec_rs_cancelled", "rec_rs_failed"]) }
            ];

            // Visits.
            const pend = rows.filter(r => typeof schedulingDisplayStatus === "function" && schedulingDisplayStatus(r) === "Pending update")
                .map(r => ({ code: String(r["Patient Code"] || ""), disease: disOf(r["Disease"], r["Patient Code"]), date: String(r["Visit Date"] || ""), time: String(r["Visit Time"] || ""),
                    model: String(r["Visit Model"] || ""), status: String(r["Appointment Status"] || ""), key: typeof schedulingSortKey === "function" ? schedulingSortKey(r) : 0 }))
                .sort((a, b) => a.key - b.key);
            const t7 = P.today + 7 * 864e5;
            const booked = rows.filter(r => {
                const st = stLow(r); if (st !== "scheduled" && st !== "confirmed") return false;
                if (typeof schedulingDisplayStatus === "function" && schedulingDisplayStatus(r) === "Pending update") return false;
                const d = weeklyDay(r["Visit Date"]); return isFinite(d) && d >= P.today && d < t7;
            });
            const byModel = {};
            booked.forEach(r => { const k = String(r["Visit Model"] || "Not set").trim() || "Not set"; byModel[k] = (byModel[k] || 0) + 1; });
            const visits = { done: glance.visitsDone.v, cancelled: glance.visitsCancelled.v, pendingUpdate: pend.length,
                pendingList: pend.slice(0, 15).map(x => { const c = Object.assign({}, x); delete c.key; return c; }), pendingMore: Math.max(0, pend.length - 15),
                next7: booked.length, next7ByModel: byModel };

            // Inventory, financials, risks (as before; financials and risks follow the role).
            const t = computeReportTotals();
            const items = ((appState.inventory || {}).items || []).filter(Boolean);
            const low = items.filter(isLowStock);
            const finOk = reportFinAllowed();
            const risksVisible = canDo("risks", "view");
            const copy = x => ({ code: x.code || "", description: x.description || "", owner: x.owner || "", impact: x.impact || "",
                status: x.status || "Open", overdue: riskIsOverdue(x),
                actions: (x.actions || []).map(a => {
                    const lc = riskLastComment(a);
                    return { action: a.action || "", owner: a.owner || "", dueDate: a.dueDate || "", status: a.status || "Open", overdue: riskActionOverdue(a),
                        last: lc ? { text: lc.text || "", by: lc.by || "", at: lc.at || "" } : null };
                }) });
            const open = risksVisible ? riskItems().filter(x => x.status !== "Closed").sort(riskSort) : [];
            const risks = open.filter(x => x.type === "risk").map(copy), callouts = open.filter(x => x.type === "callout").map(copy);
            const overdueActs = risks.concat(callouts).reduce((n, x) => n + x.actions.filter(a => a.overdue).length, 0);
            const bsPend = queueNow("bs"), axPend = queueNow("axiom");

            const shipment = weeklyShipmentVials();
            glance.shipVials = pair(shipment.vials, snapNum("ship_vials"));

            const m = {
                kind: "weekly", version: 2,
                label: "Week " + wk.week + ", " + wk.year,
                week: wk.week, year: wk.year, prevWeek: pwk.week, prevYear: pwk.year,
                from: P.from, to: P.to, prevFrom: P.prevFrom, prevTo: P.prevTo,
                reportDate: dayKey(now), generatedAt: now.toISOString(), generatedBy: auditActor().user,
                prevKey: prevKey, hasDiseaseHistory: !!pdz,
                glance: glance, diseases: diseases, overall: overall, pipeline: pipeline, visits: visits,
                reviews: { bs: bsPend, axiom: axPend }, shipment: shipment,
                inventory: { low: low.length, healthy: items.length - low.length, lowNames: low.map(i => String(i.name || "")).filter(Boolean) },
                fin: finOk ? { balance: t.fin_balance, payments: t.fin_pay_jod, expenses: t.fin_expenses, paid: t.fin_paid, pending: t.fin_pending } : null,
                risksVisible: risksVisible, risks: risks, callouts: callouts, overdueActions: overdueActs
            };
            m.highlights = weeklyHighlights(m);
            m.attention = weeklyAttention(m);
            m.summary = weeklySummaryText(m);
            return m;
        }

        function wkCmp(v, p) {
            if (p === null || p === undefined) return "";
            const d = v - p;
            return d === 0 ? "same as last week" : (d > 0 ? "\u25B2 " : "\u25BC ") + Math.abs(d).toLocaleString() + " vs " + p.toLocaleString();
        }
        function weeklyHighlights(m) {
            const g = m.glance, o = m.overall, out = [];
            if (o.pct !== null) out.push(o.pctPrev !== null ? "Overall completion " + o.pctPrev + "% \u2192 " + o.pct + "% (" + o.done + " of " + o.target + " target)" : "Overall completion " + o.pct + "% (" + o.done + " of " + o.target + " target)");
            if (g.samples.v) out.push(wkPlural(g.samples.v, "sample") + " processed" + (g.samples.p !== null && g.samples.v > g.samples.p ? " (up from " + g.samples.p + ")" : ""));
            if (g.visitsDone.v) out.push(wkPlural(g.visitsDone.v, "visit") + " completed");
            if (g.toShipment.v) out.push(wkPlural(g.toShipment.v, "case") + " moved to Pending Shipment");
            if (g.toCompleted.v) out.push(wkPlural(g.toCompleted.v, "case") + " moved to Completed");
            const mover = m.diseases.filter(d => d.pct !== null && d.pctPrev !== null && d.pct > d.pctPrev).sort((a, b) => (b.pct - b.pctPrev) - (a.pct - a.pctPrev))[0];
            if (mover) out.push(mover.name + " gained " + (mover.pct - mover.pctPrev) + " points (" + mover.pctPrev + "% \u2192 " + mover.pct + "%)");
            if (g.newPatients.v) out.push(wkPlural(g.newPatients.v, "new patient") + " added to the pipeline");
            return out.slice(0, 5);
        }
        function weeklyAttention(m) {
            const out = [];
            m.diseases.filter(d => d.behind).forEach(d => out.push(d.name + " at " + d.pct + "% of target: " + d.behindWhy));
            const ns = m.diseases.filter(d => !d.started && d.target);
            if (ns.length) out.push(wkPlural(ns.length, "disease") + " with a target " + (ns.length === 1 ? "has" : "have") + " no recruited patients yet: " + ns.slice(0, 4).map(d => d.name).join(", ") + (ns.length > 4 ? " and " + (ns.length - 4) + " more" : ""));
            if (m.visits.pendingUpdate) out.push(wkPlural(m.visits.pendingUpdate, "visit") + " past their time still need a status update" + (m.visits.pendingList[0] ? " (oldest " + m.visits.pendingList[0].code + ", " + m.visits.pendingList[0].date + ")" : ""));
            const sh = m.shipment;
            if (sh && sh.cases) {
                const parts = Object.keys(sh.byDisease).sort((a, b) => sh.byDisease[b] - sh.byDisease[a]).map(k => k + " " + sh.byDisease[k]);
                out.push(sh.vials
                    ? wkPlural(sh.vials, "cryovial") + " pending shipment from " + wkPlural(sh.cases - sh.noVials, "case") + (parts.length > 1 ? " (" + parts.slice(0, 4).join(" \u00b7 ") + (parts.length > 4 ? " \u00b7 \u2026" : "") + ")" : "") +
                      (sh.noVials ? "; " + wkPlural(sh.noVials, "more case") + " pending shipment " + (sh.noVials === 1 ? "has" : "have") + " no released SOP record with cryovials" : "")
                    : wkPlural(sh.cases, "case") + " pending shipment, but no released SOP record with cryovials was found for " + (sh.cases === 1 ? "it" : "them"));
            }
            if (m.reviews.bs || m.reviews.axiom) out.push((m.reviews.bs + m.reviews.axiom) + " cases waiting for review (" + m.reviews.bs + " BioSenses \u00b7 " + m.reviews.axiom + " AXIOM)");
            if (m.risksVisible && m.overdueActions) out.push(wkPlural(m.overdueActions, "risk or callout action") + " overdue");
            if (m.inventory.low) out.push(wkPlural(m.inventory.low, "inventory item") + " low on stock");
            return out;
        }
        function weeklySummaryText(m) {
            const g = m.glance, o = m.overall, out = [];
            out.push("In the last 7 days " + wkPlural(g.samples.v, "sample") + " " + (g.samples.v === 1 ? "was" : "were") + " processed" + (g.samples.p !== null ? " (" + (g.samples.v - g.samples.p >= 0 ? "+" : "\u2212") + Math.abs(g.samples.v - g.samples.p) + " vs the previous week)" : "") +
                " and " + wkPlural(g.visitsDone.v, "visit") + " " + (g.visitsDone.v === 1 ? "was" : "were") + " completed.");
            if (o.pct !== null) out.push("Overall study completion is " + o.pct + "% (" + o.done + " of " + o.target + " target patients completed or pending shipment)" + (o.pctPrev !== null ? (o.pct === o.pctPrev ? ", unchanged from last week." : ", " + (o.pct > o.pctPrev ? "up" : "down") + " from " + o.pctPrev + "% last week.") : "."));
            const ds = m.diseases.filter(d => d.pct !== null);
            if (ds.length) {
                const best = ds[0], behind = m.diseases.filter(d => d.behind);
                const names = behind.slice(0, 3).map(d => d.name + " (" + d.pct + "%)").join(", ") + (behind.length > 3 ? " and " + (behind.length - 3) + " more" : "");
                out.push(best.name + " is closest to target at " + best.pct + "%" + (behind.length ? "; " + names + (behind.length === 1 ? " is" : " are") + " behind." : "."));
            }
            const att = [];
            if (m.visits.pendingUpdate) att.push(wkPlural(m.visits.pendingUpdate, "visit") + " still need a status update");
            if (m.risksVisible && m.overdueActions) att.push(wkPlural(m.overdueActions, "risk action") + " " + (m.overdueActions === 1 ? "is" : "are") + " overdue");
            if (att.length) out.push(att.join(" and ").replace(/^./, c => c.toUpperCase()) + ".");
            return out.join(" ");
        }

        // Styles shared by the screen and the PDF (scoped to .wr).
        const WR_CSS = `
            .wr{font-family:Inter,Arial,Helvetica,sans-serif;color:#0f172a;background:#fff}
            .wr .hd{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;border-bottom:3px solid #0f766e;padding-bottom:12px}
            .wr .logo{height:34px}.wr .ttl{font-size:24px;font-weight:800;margin-top:6px;line-height:1.15}.wr .sub{color:#64748b;font-size:12.5px;margin-top:2px}
            .wr .wk{background:#0f766e;color:#fff;border-radius:12px;padding:9px 16px;text-align:center;min-width:64px}.wr .wk b{display:block;font-size:26px;line-height:1.05}.wr .wk span{font-size:10.5px;opacity:.85;letter-spacing:.06em}
            .wr .meta{font-size:11.5px;color:#475569;line-height:1.7;text-align:right;margin-top:8px}.wr .meta b{color:#0f172a}
            .wr h2{font-size:14.5px;font-weight:800;margin:22px 0 9px;padding-bottom:5px;border-bottom:1px solid #e2e8f0;display:flex;align-items:center;gap:8px;break-after:avoid}
            .wr h2 .n{background:#0f766e;color:#fff;border-radius:6px;min-width:22px;height:22px;display:inline-flex;align-items:center;justify-content:center;font-size:12px}
            .wr h2 .hint{font-weight:400;font-size:10.5px;color:#94a3b8;margin-left:auto;text-align:right}
            .wr .sum{background:#f0fdfa;border-left:4px solid #0f766e;padding:11px 15px;font-size:12.5px;line-height:1.65;border-radius:0 10px 10px 0}
            .wr .two{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:11px}
            .wr .box{border:1px solid #e2e8f0;border-radius:10px;padding:9px 13px;font-size:12px;line-height:1.6;break-inside:avoid}.wr .box h4{margin:0 0 5px;font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:.05em}
            .wr .box.g h4{color:#047857}.wr .box.a h4{color:#b45309}.wr .box ul{margin:0;padding-left:17px;list-style:disc}.wr .box li{margin:1px 0}.wr .box .none{color:#94a3b8}
            .wr .kp{display:grid;grid-template-columns:repeat(4,1fr);gap:9px}
            .wr .k{border:1px solid #e2e8f0;border-radius:10px;padding:9px 11px;break-inside:avoid}.wr .k .l{font-size:10.5px;color:#64748b;line-height:1.25}.wr .k .v{font-size:22px;font-weight:800;margin-top:2px}
            .wr .k .c{font-size:10.5px;margin-top:1px;color:#64748b}.wr .k.warn{border-color:#fcd34d;background:#fffbeb}.wr .k.warn .v{color:#b45309}
            .wr .dz{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
            .wr .d{border:1px solid #e2e8f0;border-radius:12px;padding:11px 13px;break-inside:avoid}.wr .d.all{background:#f0fdfa;border-color:#99f6e4}.wr .d.behind{border-color:#fcd34d}
            .wr .d .top{display:flex;gap:11px;align-items:center}
            .wr .ring{width:64px;height:64px;border-radius:50%;display:flex;align-items:center;justify-content:center;flex-shrink:0}
            .wr .ring i{width:49px;height:49px;border-radius:50%;background:#fff;display:flex;align-items:center;justify-content:center;font-style:normal;font-weight:800;font-size:14px}
            .wr .d .nm{font-weight:800;font-size:13.5px;line-height:1.2}.wr .d .s{font-size:11px;color:#475569;margin-top:2px}.wr .d .w{font-size:10.5px;margin-top:3px;font-weight:700}
            .wr .bar{display:flex;height:8px;border-radius:8px;overflow:hidden;margin-top:9px;background:#f1f5f9}
            .wr .mini{display:grid;grid-template-columns:repeat(4,1fr);gap:5px;margin-top:8px;font-size:10px;text-align:center;color:#475569}.wr .mini div{background:#f8fafc;border-radius:7px;padding:4px 2px}.wr .mini b{display:block;font-size:12.5px;color:#0f172a}
            .wr .leg{display:flex;flex-wrap:wrap;gap:9px;font-size:10px;color:#475569;margin-top:7px}.wr .leg span:before{content:"";display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:4px;background:var(--c)}
            .wr table{width:100%;border-collapse:collapse;font-size:11.5px}.wr th{background:#f1f5f9;text-align:left;padding:6px 8px;font-size:10.5px;color:#475569;font-weight:700}.wr td{padding:6px 8px;border-bottom:1px solid #f1f5f9;vertical-align:top}
            .wr tr{break-inside:avoid}.wr thead{display:table-header-group}.wr .r{text-align:right}
            .wr .up{color:#059669}.wr .dn{color:#dc2626}.wr .fl{color:#94a3b8}.wr .am{color:#b45309}
            .wr .k .c.up,.wr .d .w.up{color:#059669}.wr .k .c.dn,.wr .d .w.dn{color:#dc2626}.wr .k .c.fl,.wr .d .w.fl{color:#94a3b8}
            .wr .pill{font-size:10px;font-weight:700;border-radius:999px;padding:2px 8px;white-space:nowrap;border:1px solid transparent;display:inline-block}
            .wr .note{font-size:10.5px;color:#94a3b8;margin-top:6px}
            .wr .ft{margin-top:22px;padding-top:9px;border-top:1px solid #e2e8f0;display:flex;justify-content:space-between;gap:10px;font-size:10.5px;color:#94a3b8}
            .wr .id{font-family:ui-monospace,monospace;font-weight:700}.wr .id.r{color:#be123c;text-align:left}.wr .id.c{color:#4338ca}
            .wr .act{padding:2px 0 4px;border-bottom:1px dotted #e2e8f0}.wr .act:last-child{border-bottom:0}.wr .act.done{color:#94a3b8}.wr .act .am2{font-size:9.5px;color:#64748b;margin-top:1px}.wr .act .upd{font-size:9.5px;color:#475569;font-style:italic}
            .wr .od{color:#dc2626;font-weight:700}
            .wr .p-hi{background:#ffe4e6;color:#9f1239}.wr .p-me{background:#fef3c7;color:#92400e}.wr .p-lo{background:#d1fae5;color:#065f46}.wr .p-ip{background:#dbeafe;color:#1e40af}.wr .p-gr{background:#f1f5f9;color:#475569}
            @media (max-width: 900px){.wr .kp{grid-template-columns:repeat(2,1fr)}.wr .dz{grid-template-columns:1fr}.wr .two{grid-template-columns:1fr}}`;

        function weeklyV2Body(m, logoUrl) {
            const esc = escapeHtml, g = m.glance, o = m.overall;
            const n = (x, t, hint) => `<h2><span class="n">${x}</span>${t}${hint ? `<span class="hint">${hint}</span>` : ""}</h2>`;
            const cmpCls = (v, p, goodUp) => p === null || p === undefined || v === p ? "fl" : ((v > p) === (goodUp !== false) ? "up" : "dn");
            const k = (label, x, goodUp) => `<div class="k"><div class="l">${esc(label)}</div><div class="v">${x.v.toLocaleString()}</div><div class="c ${cmpCls(x.v, x.p, goodUp)}">${esc(wkCmp(x.v, x.p) || "\u00a0")}</div></div>`;
            const COLORS = Array.isArray(window.BSD_STATUS_COLORS) ? window.BSD_STATUS_COLORS : [];
            const ringCol = p => p === null ? "#cbd5e1" : p >= 50 ? "#0f766e" : p >= 30 ? "#0ea5e9" : "#f59e0b";
            const ring = p => `<div class="ring" style="background:conic-gradient(${ringCol(p)} ${Math.min(100, p || 0)}%,#e2e8f0 0)"><i>${p === null ? "\u2014" : p + "%"}</i></div>`;
            const moved = (p, pp) => pp === null || p === null ? `<div class="w fl">${m.hasDiseaseHistory ? "no figure for last week" : "change shown from next week"}</div>` : p > pp ? `<div class="w up">\u25B2 +${p - pp} pts this week (${pp}% \u2192 ${p}%)</div>` : p < pp ? `<div class="w dn">\u25BC ${p - pp} pts this week (${pp}% \u2192 ${p}%)</div>` : `<div class="w fl">no change this week</div>`;
            const stack = d => { const tot = d.recruited || 0; return tot ? COLORS.map(c => { const v = (d.rs || {})[c[0]] || 0; return v ? `<div title="${esc(c[0])}: ${v}" style="width:${(v / tot * 100).toFixed(2)}%;background:${c[1]}"></div>` : ""; }).join("") : ""; };
            const mini = d => `<div class="mini"><div><b>${d.completed}</b>Completed</div><div><b>${d.shipment}</b>Pending ship.</div><div><b>${d.remaining}</b>Remaining</div><div><b>${d.samplesWeek}</b>Samples wk</div></div>`;
            const card = d => `<div class="d${d.behind ? " behind" : ""}"><div class="top">${ring(d.pct)}<div style="min-width:0"><div class="nm">${esc(d.name)}</div><div class="s">${d.done} of ${d.target || "\u2014"} target \u00b7 ${d.recruited} recruited${d.batch ? " \u00b7 " + esc(d.batch) : ""}</div>${moved(d.pct, d.pctPrev)}</div></div><div class="bar">${stack(d)}</div>${mini(d)}</div>`;
            const allCard = `<div class="d all"><div class="top">${ring(o.pct)}<div><div class="nm">All studies</div><div class="s">${o.done} of ${o.target} target \u00b7 ${o.recruited} recruited</div>${moved(o.pct, o.pctPrev)}</div></div>${mini(o)}</div>`;
            const legend = `<div class="leg">${COLORS.map(c => `<span style="--c:${c[1]}">${esc(c[0])}</span>`).join("")}</div>`;
            const dtable = `<table style="margin-top:10px"><thead><tr><th>Disease</th><th>Batch</th><th class="r">Target</th><th class="r">Recruited</th><th class="r">Completed</th><th class="r">Pending shipment</th><th class="r">Remaining</th><th class="r">Progress last week</th><th class="r">Progress now</th><th class="r">Samples this week</th></tr></thead><tbody>${m.diseases.map(d => `<tr><td><b>${esc(d.name)}</b>${d.behind ? ' <span class="pill p-me">behind</span>' : !d.started ? ' <span class="pill p-gr">not started</span>' : ""}</td><td style="white-space:nowrap">${esc(d.batch)}</td><td class="r">${d.target || "\u2014"}</td><td class="r">${d.recruited}</td><td class="r">${d.completed}</td><td class="r">${d.shipment}</td><td class="r">${d.remaining}</td><td class="r">${d.pctPrev === null ? "\u2014" : d.pctPrev + "%"}</td><td class="r"><b>${d.pct === null ? "\u2014" : d.pct + "%"}</b></td><td class="r">${d.samplesWeek}</td></tr>`).join("")}<tr style="background:#f8fafc;font-weight:700"><td>All studies</td><td></td><td class="r">${o.target}</td><td class="r">${o.recruited}</td><td class="r">${o.completed}</td><td class="r">${o.shipment}</td><td class="r">${o.remaining}</td><td class="r">${o.pctPrev === null ? "\u2014" : o.pctPrev + "%"}</td><td class="r">${o.pct === null ? "\u2014" : o.pct + "%"}</td><td class="r">${o.samplesWeek}</td></tr></tbody></table>`;
            const pipe = `<table><thead><tr><th>Stage</th><th class="r">Now</th><th class="r">A week ago${m.prevKey ? " (" + esc(rpFmtDay(m.prevKey)) + ")" : ""}</th><th class="r">Change</th></tr></thead><tbody>${m.pipeline.map(x => `<tr><td>${esc(x.label)}</td><td class="r"><b>${x.now}</b></td><td class="r">${x.prev === null ? "\u2014" : x.prev}</td><td class="r">${x.prev === null ? '<span class="fl">\u2014</span>' : x.now === x.prev ? '<span class="fl">no change</span>' : (x.now > x.prev ? "\u25B2 " : "\u25BC ") + Math.abs(x.now - x.prev)}</td></tr>`).join("")}</tbody></table>`;
            const v = m.visits;
            const models = Object.keys(v.next7ByModel || {}).sort().map(x => v.next7ByModel[x] + " " + x.toLowerCase().replace(/ visit$/, "")).join(" \u00b7 ");
            const schPill = s => `<span class="pill" style="${/confirm/i.test(s) ? "background:#f5f3ff;color:#6d28d9" : "background:#eff6ff;color:#1d4ed8"}">${esc(s)}</span>`;
            const pendTable = v.pendingList.length ? `<table style="margin-top:9px"><thead><tr><th>Pending update</th><th>Disease</th><th>Visit</th><th>Model</th><th>Status saved</th></tr></thead><tbody>${v.pendingList.map(x => `<tr><td><b>${esc(x.code)}</b></td><td>${esc(x.disease)}</td><td>${esc([x.date, x.time].filter(Boolean).join(" "))}</td><td>${esc(x.model)}</td><td>${schPill(x.status)}</td></tr>`).join("")}</tbody></table>${v.pendingMore ? `<div class="note">and ${v.pendingMore} more in Patient Scheduling.</div>` : ""}` : "";
            const pill = (val, map) => `<span class="pill ${map[val] || "p-gr"}">${esc(val || "")}</span>`;
            const imp = { High: "p-hi", Medium: "p-me", Low: "p-lo" }, st = { "Open": "p-me", "In Progress": "p-ip", "Done": "p-lo", "Closed": "p-gr" };
            const ml = x => esc(String(x || "")).replace(/\n/g, "<br>");
            const actList = x => !x.actions.length ? '<span class="fl">No action items</span>' : x.actions.map((a, i) => `<div class="act ${a.status === "Done" ? "done" : ""}"><div>${i + 1}. ${ml(a.action)}</div><div class="am2">${esc(a.owner || "\u2014")} \u00b7 <span class="${a.overdue ? "od" : ""}">due ${esc(a.dueDate ? rpFmtDay(a.dueDate) : "\u2014")}${a.overdue ? " \u00b7 overdue" : ""}</span> \u00b7 ${pill(a.status, st)}</div>${a.last && a.last.text ? `<div class="upd">Latest update (${esc(a.last.by)}, ${esc(rpFmtDT(Date.parse(a.last.at)))}): ${esc(a.last.text)}</div>` : ""}</div>`).join("");
            const riskT = !m.risksVisible ? '<div class="note">Risks and callouts are hidden for your role.</div>' : m.risks.length ? `<table><thead><tr><th style="width:9%">Risk ID</th><th style="width:25%">Description</th><th style="width:11%">Owner</th><th style="width:8%">Impact</th><th>Mitigation plan \u2014 action items</th><th style="width:9%">Status</th></tr></thead><tbody>${m.risks.map(x => `<tr><td class="id r">${esc(x.code)}</td><td>${ml(x.description)}</td><td>${esc(x.owner)}</td><td>${pill(x.impact, imp)}</td><td>${actList(x)}</td><td>${pill(x.status, st)}</td></tr>`).join("")}</tbody></table>` : '<div class="note">No open risks.</div>';
            const callT = !m.risksVisible ? "" : m.callouts.length ? `<table style="margin-top:10px"><thead><tr><th style="width:9%">Callout ID</th><th style="width:30%">Description</th><th style="width:12%">Owner</th><th>Action items</th><th style="width:9%">Status</th></tr></thead><tbody>${m.callouts.map(x => `<tr><td class="id c">${esc(x.code)}</td><td>${ml(x.description)}</td><td>${esc(x.owner)}</td><td>${actList(x)}</td><td>${pill(x.status, st)}</td></tr>`).join("")}</tbody></table>` : '<div class="note">No open callouts.</div>';
            const fk = (l, val) => `<div class="k"><div class="l">${esc(l)}</div><div class="v" style="font-size:18px">${esc(val)}</div></div>`;
            const list = (items, empty) => items.length ? "<ul>" + items.map(x => `<li>${esc(x)}</li>`).join("") + "</ul>" : `<div class="none">${empty}</div>`;
            return `<div class="hd"><div>${logoUrl ? `<img class="logo" src="${esc(logoUrl)}" alt="BioSenses">` : ""}<div class="ttl">Weekly Progress Report</div><div class="sub">R&amp;D studies: patients, recruitment, visits and sample processing</div></div>
                    <div class="wk"><span>WEEK</span><b>${m.week}</b><span>${m.year}</span></div></div>
                <div class="meta">Reporting period: <b>${esc(wkFmtDay(m.from))} \u2013 ${esc(wkFmtDay(m.to))}</b> (last 7 days, including today) \u00b7 Compared with: <b>${esc(wkFmtDay(m.prevFrom))} \u2013 ${esc(wkFmtDay(m.prevTo))}</b> (week ${m.prevWeek})<br>Report date: <b>${esc(rpFmtDT(Date.parse(m.generatedAt)))}</b> \u00b7 Prepared by: <b>${esc(m.generatedBy || "")}</b></div>
                ${n(1, "Executive summary")}
                <div class="sum">${esc(m.summary)}</div>
                <div class="two"><div class="box g"><h4>Highlights</h4>${list(m.highlights, "No activity recorded this week.")}</div><div class="box a"><h4>Needs attention</h4>${list(m.attention, "Nothing needs attention this week.")}</div></div>
                ${n(2, "Week at a glance", "last 7 days \u00b7 change vs the previous 7 days")}
                <div class="kp">${k("New patients in pipeline", g.newPatients)}${k("New recruitment cases", g.newCases)}${k("Visits completed", g.visitsDone)}${k("Visits cancelled", g.visitsCancelled, false)}${k("Samples processed", g.samples)}${k("Cryovials pending shipment", g.shipVials)}${k("Cases \u2192 Pending Shipment", g.toShipment)}${k("Cases \u2192 Completed", g.toCompleted)}</div>
                ${n(3, "Study progress by disease", "same figures as the Home dashboard \u00b7 progress = completed + pending shipment \u00f7 target")}
                ${m.diseases.length ? `<div class="dz">${m.diseases.filter(d => d.started).map(card).join("")}${allCard}</div>${legend}${dtable}${m.hasDiseaseHistory ? "" : '<div class="note">"Progress last week" fills in once the daily snapshots include per-disease figures for a week (they are recorded from 23 Dec 2026).</div>'}` : '<div class="note">No diseases with a target or recruited patients yet.</div>'}
                ${n(4, "Recruitment pipeline", "cases by stage, now vs a week ago")}
                ${pipe}${m.prevKey ? "" : '<div class="note">"A week ago" appears once a daily snapshot from before this period exists.</div>'}
                ${n(5, "Visits")}
                <div class="kp"><div class="k"><div class="l">Completed (last 7 days)</div><div class="v">${v.done}</div></div><div class="k"><div class="l">Cancelled (last 7 days)</div><div class="v">${v.cancelled}</div></div>
                    <div class="k${v.pendingUpdate ? " warn" : ""}"><div class="l">Pending update</div><div class="v">${v.pendingUpdate}</div><div class="c">time passed, status not updated</div></div>
                    <div class="k"><div class="l">Booked for the next 7 days</div><div class="v">${v.next7}</div><div class="c">${esc(models || "\u00a0")}</div></div></div>
                ${pendTable}
                ${n(6, "Inventory &amp; financials")}
                <div class="kp">${fk("Low-stock items", m.inventory.low)}${fk("Healthy stock items", m.inventory.healthy)}${m.fin ? fk("Balance (JOD)", money(m.fin.balance)) + fk("Expenses pending (JOD)", money(m.fin.pending)) : ""}</div>
                ${m.inventory.low ? `<div class="note" style="color:#475569">Low: ${esc(m.inventory.lowNames.join(", "))}</div>` : ""}
                ${m.fin ? `<div class="note" style="color:#475569">Total payments ${esc(money(m.fin.payments))} JOD \u00b7 total expenses ${esc(money(m.fin.expenses))} JOD (paid ${esc(money(m.fin.paid))}, pending ${esc(money(m.fin.pending))}).</div>` : '<div class="note">Financial figures are hidden for your role.</div>'}
                ${n(7, "Risks &amp; callouts")}
                ${riskT}${callT}
                <div class="ft"><span>\u00a9 ${m.year} BioSenses Medical Labs \u00b7 Confidential \u2014 internal use only</span><span>Week ${m.week} \u00b7 ${m.year} \u00b7 Generated ${esc(rpFmtDT(Date.parse(m.generatedAt)))}</span></div>`;
        }
        function weeklyLogoUrl() { try { return new URL("assets/logo-full.png", location.href).href; } catch (e) { return "assets/logo-full.png"; } }

        function weeklyHtml(m, saved) {
            if (!m || m.version !== 2) return weeklyHtmlV1(m, saved);
            const esc = escapeHtml;
            const banner = saved ? `<div class="bg-violet-50 border border-violet-200 text-violet-900 rounded-xl px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 mb-4"><span><i class="fa-solid fa-box-archive mr-1"></i>Saved report <strong>${esc(m.title || m.label)}</strong> \u2014 figures as they were on ${esc(rpFmtDT(Date.parse(m.generatedAt)))}.</span><button onclick="closeSavedReport()" class="px-2.5 py-1 rounded-lg bg-white border border-violet-300 font-bold hover:bg-violet-100">Back to this week</button></div>` : "";
            return `${banner}<style>${WR_CSS}</style><div class="wr bg-white rounded-2xl shadow-sm border border-slate-200 p-6">${weeklyV2Body(m, weeklyLogoUrl())}</div>`;
        }
        function weeklyPrintHtml(m) {
            if (!m || m.version !== 2) return weeklyPrintHtmlV1(m);
            return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>BioSenses_Weekly_Progress_W${m.week}_${m.year}</title><style>
                @page { size: A4; margin: 11mm; }
                body { margin: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                ${WR_CSS}
                .wr { font-size: 11px; } .wr .dz { grid-template-columns: repeat(3, 1fr); } .wr .kp { grid-template-columns: repeat(4, 1fr); } .wr .two { grid-template-columns: 1fr 1fr; }
            </style></head><body><div class="wr">${weeklyV2Body(m, weeklyLogoUrl())}</div></body></html>`;
        }
