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

        function buildWeeklyModel(snaps) {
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
            view.innerHTML = '<div class="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500"><i class="fa-solid fa-spinner fa-spin mr-2"></i>Building this week\'s report...</div>';
            const token = (reportState.weeklyToken = (reportState.weeklyToken || 0) + 1);
            return fetchSnapshots().then(snaps => {
                if (token !== reportState.weeklyToken) return null;
                reportState.weeklyModel = buildWeeklyModel(snaps);
                if (reportState.mode === "weekly" && !reportState.weeklySaved) view.innerHTML = weeklyHtml(reportState.weeklyModel, false);
                return reportState.weeklyModel;
            }).catch(err => {
                view.innerHTML = `<div class="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl p-4 text-sm">Could not build the report: ${escapeHtml(err && err.message ? err.message : String(err))}</div>`;
                return null;
            });
        }

        // The report on screen. Same content as the PDF.
        function weeklyHtml(m, saved) {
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
        function weeklyPrintHtml(m) {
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
                logAudit("Reports", "Export", "Weekly summary report exported (PDF): " + m.label, { entity: m.label });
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
            const title = "Weekly Summary · " + m.label;
            const rec = { id: id, kind: "weekly", title: title, savedAt: new Date().toISOString(), savedBy: auditActor().user, model: m };
            Promise.resolve(db.ref(REPORTS_NODE + "/" + id).set(sanitizeForFirebase(JSON.parse(JSON.stringify(rec))))).then(() => {
                logAudit("Reports", "Create", "Weekly summary report saved: " + title, { entity: title });
                showToast("Weekly report saved to Firebase.", "emerald");
            }).catch(err => showToast("Could not save the report: " + (err && err.message ? err.message : err), "rose"));
        }
