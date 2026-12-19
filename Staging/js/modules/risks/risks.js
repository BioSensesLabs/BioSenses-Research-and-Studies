        // ==================== RISKS & CALLOUTS ====================
        // Stored in the hub document (axiomHub/risks/items), like every other module.
        // A risk or callout holds one or more action items; each action item has its own owner, due date,
        // status and a thread of updates / comments.
        const RISK_STATUSES = ["Open", "In Progress", "Closed"];
        const RISK_IMPACTS = ["High", "Medium", "Low"];
        const RISK_ACTION_STATUSES = ["Open", "In Progress", "Done"];
        const riskCollapsed = new Set();   // item ids whose action items are folded away in the list

        function normalizeRisks() {
            if (!appState.risks || typeof appState.risks !== "object") appState.risks = { items: [] };
            let items = appState.risks.items;
            if (items && !Array.isArray(items) && typeof items === "object") items = Object.keys(items).map(k => items[k]);
            if (!Array.isArray(items)) items = [];
            // Keep the same array when it is already clean, so callers can push into it.
            if (items !== appState.risks.items || items.some(x => !x || typeof x !== "object")) appState.risks.items = items.filter(x => x && typeof x === "object");
            appState.risks.items.forEach(riskUpgradeItem);
            return appState.risks;
        }
        // Items saved before action items existed: their single mitigation plan / action becomes the first action item.
        function riskUpgradeItem(x) {
            let acts = x.actions;
            if (acts && !Array.isArray(acts) && typeof acts === "object") acts = Object.keys(acts).map(k => acts[k]);
            if (!Array.isArray(acts)) acts = [];
            if (!acts.length && (x.mitigation || x.action)) {
                acts = [{ id: (x.id || "risk") + "-a1", action: String(x.mitigation || x.action), owner: x.owner || "", dueDate: x.dueDate || "",
                    status: x.status === "Closed" ? "Done" : "Open", createdAt: x.createdAt || "", createdBy: x.createdBy || "", comments: [] }];
            }
            if ("mitigation" in x) delete x.mitigation;
            if ("action" in x) delete x.action;
            if ("dueDate" in x) delete x.dueDate;
            acts = acts.filter(a => a && typeof a === "object");
            acts.forEach(a => {
                let c = a.comments;
                if (c && !Array.isArray(c) && typeof c === "object") c = Object.keys(c).map(k => c[k]);
                a.comments = (Array.isArray(c) ? c : []).filter(z => z && typeof z === "object");
                if (RISK_ACTION_STATUSES.indexOf(a.status) === -1) a.status = "Open";
            });
            if (x.actions !== acts) x.actions = acts;
            return x;
        }
        function riskItems() { return normalizeRisks().items; }
        function riskToday() { return dayKey(new Date()); }
        function riskActionOverdue(a) { return !!a && a.status !== "Done" && !!a.dueDate && String(a.dueDate) < riskToday(); }
        function riskIsOverdue(x) { return !!x && x.status !== "Closed" && (x.actions || []).some(riskActionOverdue); }
        function riskNextDue(x) { return (x.actions || []).filter(a => a.status !== "Done" && a.dueDate).map(a => String(a.dueDate)).sort()[0] || ""; }
        function riskTypeLabel(t) { return t === "callout" ? "Callout" : "Risk"; }
        function riskNorm(v) { return String(v || "").trim().toLowerCase(); }
        function riskIsMine(a) {
            const me = appState.currentUser;
            if (!me || !a) return false;
            const o = riskNorm(a.owner);
            return !!o && (o === riskNorm(me.username) || (!!me.email && o === riskNorm(me.email)));
        }
        // Updates on an action item: its owner, or anyone whose role can edit the module.
        function riskCanUpdate(a) { return canDo("risks", "edit") || riskIsMine(a); }
        function riskNextCode(type) {
            const prefix = type === "callout" ? "C-" : "R-";
            const max = riskItems().filter(x => x.type === type).reduce((a, x) => Math.max(a, parseInt(String(x.code || "").replace(/^[A-Z]-/, ""), 10) || 0), 0);
            return prefix + String(max + 1).padStart(3, "0");
        }
        // Risks first (High impact first), then callouts; each by the next due action.
        function riskSort(a, b) {
            if (a.type !== b.type) return a.type === "risk" ? -1 : 1;
            const ia = RISK_IMPACTS.indexOf(a.impact), ib = RISK_IMPACTS.indexOf(b.impact);
            if (a.type === "risk" && ia !== ib) return (ia < 0 ? 9 : ia) - (ib < 0 ? 9 : ib);
            return String(riskNextDue(a) || "9999").localeCompare(String(riskNextDue(b) || "9999")) || String(a.code).localeCompare(String(b.code));
        }
        function riskImpactPill(v) {
            const cls = { High: "bg-rose-100 text-rose-800", Medium: "bg-amber-100 text-amber-800", Low: "bg-emerald-100 text-emerald-800" }[v];
            return v ? `<span class="px-2 py-0.5 rounded-md text-[11px] font-bold ${cls || "bg-slate-100 text-slate-700"}">${escapeHtml(v)}</span>` : '<span class="text-slate-300">—</span>';
        }
        function riskStatusPill(v) {
            const cls = { "Open": "bg-amber-100 text-amber-800", "In Progress": "bg-blue-100 text-blue-800", "Closed": "bg-slate-200 text-slate-700", "Done": "bg-emerald-100 text-emerald-800" }[v];
            return `<span class="px-2 py-0.5 rounded-md text-[11px] font-bold whitespace-nowrap ${cls || "bg-slate-100 text-slate-700"}">${escapeHtml(v || "Open")}</span>`;
        }
        function riskMultiline(v) { return escapeHtml(String(v || "")).replace(/\n/g, "<br>"); }
        function riskLastComment(a) { const c = (a.comments || []).filter(z => z.text); return c.length ? c[c.length - 1] : null; }

        function setRiskQuickFilter(type, status) {
            const t = document.getElementById("risks-type-filter"), s = document.getElementById("risks-status-filter");
            if (t) t.value = type; if (s) s.value = status;
            renderRisksModule();
        }
        function toggleRiskRow(id) {
            if (riskCollapsed.has(id)) riskCollapsed.delete(id); else riskCollapsed.add(id);
            renderRisksModule();
        }
        function setAllRiskRows(expand) {
            riskCollapsed.clear();
            if (!expand) riskItems().forEach(x => riskCollapsed.add(x.id));
            renderRisksModule();
        }

        function renderRisksModule() {
            const tbody = document.getElementById("risks-tbody");
            if (!tbody) return;
            const all = riskItems();
            const open = all.filter(x => x.status !== "Closed");
            const weekStart = dayKey(isoWeekInfo(new Date()).start);
            const myOpen = open.reduce((n, x) => n + (x.actions || []).filter(a => a.status !== "Done" && riskIsMine(a)).length, 0);
            const overdueActs = open.reduce((n, x) => n + (x.actions || []).filter(riskActionOverdue).length, 0);
            const cards = [
                ["Open risks", open.filter(x => x.type === "risk").length, "fa-triangle-exclamation", "text-rose-600", "risk", "active"],
                ["High-impact risks", open.filter(x => x.type === "risk" && x.impact === "High").length, "fa-fire", "text-rose-700", "risk", "active"],
                ["Open callouts", open.filter(x => x.type === "callout").length, "fa-bullhorn", "text-indigo-600", "callout", "active"],
                ["Overdue action items", overdueActs, "fa-clock", "text-amber-600", "", "overdue"],
                ["My open action items", myOpen, "fa-user-check", "text-blue-600", "", "mine"],
                ["Closed this week", all.filter(x => x.status === "Closed" && x.closedAt && dayKey(x.closedAt) >= weekStart).length, "fa-circle-check", "text-emerald-600", "", "Closed"]
            ];
            const cardBox = document.getElementById("risks-cards");
            if (cardBox) cardBox.innerHTML = cards.map(([label, n, icon, tone, type, status]) =>
                `<button type="button" onclick="setRiskQuickFilter('${type}','${status}')" class="text-left bg-white rounded-2xl shadow-sm border border-slate-200 hover:border-slate-400 p-4"><div class="flex items-center justify-between gap-2 text-xs font-semibold text-slate-500"><span>${label}</span><i class="fa-solid ${icon} ${tone}"></i></div><div class="text-2xl font-extrabold text-slate-900 mt-1">${n}</div></button>`).join("");

            const q = ((document.getElementById("risks-search") || {}).value || "").trim().toLowerCase();
            const type = (document.getElementById("risks-type-filter") || {}).value || "";
            const st = (document.getElementById("risks-status-filter") || {}).value || "";
            const rows = all.filter(x => {
                if (type && x.type !== type) return false;
                if (st === "active" && x.status === "Closed") return false;
                if (st === "overdue" && !riskIsOverdue(x)) return false;
                if (st === "mine" && !(x.status !== "Closed" && (x.actions || []).some(a => a.status !== "Done" && riskIsMine(a)))) return false;
                if (st && ["active", "overdue", "mine"].indexOf(st) === -1 && x.status !== st) return false;
                if (!q) return true;
                const hay = [x.code, x.description, x.owner, x.impact, x.status].concat((x.actions || []).reduce((l, a) => l.concat([a.action, a.owner, a.status, a.dueDate]), []));
                return hay.some(v => String(v || "").toLowerCase().includes(q));
            }).sort((a, b) => (a.status === "Closed") - (b.status === "Closed") || riskSort(a, b));

            if (!rows.length) {
                tbody.innerHTML = `<tr><td colspan="10" class="px-4 py-8 text-center text-slate-400">${all.length ? "No items match the filters." : "No risks or callouts yet. Use Add Risk or Add Callout to log the first one."}</td></tr>`;
                return;
            }
            tbody.innerHTML = rows.map(x => {
                const acts = x.actions || [];
                const done = acts.filter(a => a.status === "Done").length;
                const overdue = riskIsOverdue(x);
                const nextDue = riskNextDue(x);
                const expanded = !riskCollapsed.has(x.id);
                const last = x.updatedAt ? rpFmtDT(Date.parse(x.updatedAt)) + " · " + (x.updatedBy || "") : "";
                const pct = acts.length ? Math.round(done / acts.length * 100) : 0;
                const main = `<tr class="hover:bg-slate-50 ${x.status === "Closed" ? "text-slate-400" : ""}">
                    <td class="px-2 py-2.5 align-top"><button type="button" onclick="toggleRiskRow('${escapeAttr(x.id)}')" class="w-6 h-6 rounded hover:bg-slate-200 text-slate-500" title="${expanded ? "Hide" : "Show"} action items"><i class="fa-solid ${expanded ? "fa-chevron-down" : "fa-chevron-right"} text-[11px]"></i></button></td>
                    <td class="px-3 py-2.5 align-top font-mono font-bold whitespace-nowrap ${x.type === "risk" ? "text-rose-700" : "text-indigo-700"}">${escapeHtml(x.code || "")}</td>
                    <td class="px-3 py-2.5 align-top">${riskTypeLabel(x.type)}</td>
                    <td class="px-3 py-2.5 align-top">${riskMultiline(x.description)}</td>
                    <td class="px-3 py-2.5 align-top whitespace-nowrap">${escapeHtml(x.owner || "")}</td>
                    <td class="px-3 py-2.5 align-top">${x.type === "risk" ? riskImpactPill(x.impact) : '<span class="text-slate-300">—</span>'}</td>
                    <td class="px-3 py-2.5 align-top min-w-[170px]">
                        <button type="button" onclick="toggleRiskRow('${escapeAttr(x.id)}')" class="w-full text-left">
                            <div class="flex items-center justify-between text-[11px] font-bold text-slate-600"><span>${done} of ${acts.length} done</span>${overdue ? '<span class="text-rose-600 uppercase text-[10px]">Overdue</span>' : ""}</div>
                            <div class="h-1.5 rounded-full bg-slate-200 mt-1 overflow-hidden"><div class="h-full ${overdue ? "bg-rose-500" : "bg-emerald-500"}" style="width:${pct}%"></div></div>
                            <div class="text-[11px] mt-1 ${overdue ? "text-rose-600 font-bold" : "text-slate-500"}">${nextDue ? "Next due " + escapeHtml(rpFmtDay(nextDue)) : (acts.length ? "All actions done" : "No action items")}</div>
                        </button>
                    </td>
                    <td class="px-3 py-2.5 align-top">${riskStatusPill(x.status)}</td>
                    <td class="px-3 py-2.5 align-top text-[11px] text-slate-500 whitespace-nowrap">${escapeHtml(last)}</td>
                    <td class="px-3 py-2.5 align-top text-right whitespace-nowrap">
                        <button onclick="openRiskModal('${x.type}','${escapeAttr(x.id)}')" class="btn-write${pv("risks", "edit")} text-blue-600 hover:text-blue-800 px-1.5" title="Edit"><i class="fa-solid fa-pen"></i></button>
                        <button onclick="deleteRisk('${escapeAttr(x.id)}')" class="btn-write${pv("risks", "delete")} text-rose-600 hover:text-rose-800 px-1.5" title="Delete"><i class="fa-solid fa-trash"></i></button>
                    </td></tr>`;
                if (!expanded) return main;
                const sub = acts.length ? acts.map((a, i) => {
                    const lc = riskLastComment(a);
                    const n = (a.comments || []).filter(z => z.text).length;
                    const od = riskActionOverdue(a);
                    return `<tr class="${a.status === "Done" ? "text-slate-400" : ""}">
                        <td class="py-1.5 pr-2 text-slate-400 font-mono align-top">${i + 1}</td>
                        <td class="py-1.5 pr-3 align-top ${a.status === "Done" ? "line-through decoration-slate-300" : ""}">${riskMultiline(a.action)}</td>
                        <td class="py-1.5 pr-3 align-top whitespace-nowrap">${escapeHtml(a.owner || "")}${riskIsMine(a) ? ' <span class="text-[9px] font-bold px-1 rounded bg-blue-100 text-blue-700">YOU</span>' : ""}</td>
                        <td class="py-1.5 pr-3 align-top whitespace-nowrap ${od ? "text-rose-600 font-bold" : ""}">${escapeHtml(a.dueDate ? rpFmtDay(a.dueDate) : "—")}${od ? '<div class="text-[9px] uppercase">Overdue</div>' : ""}</td>
                        <td class="py-1.5 pr-3 align-top">${riskStatusPill(a.status)}</td>
                        <td class="py-1.5 pr-3 align-top text-[11px] text-slate-600 max-w-[300px]">${lc ? `<div class="line-clamp-2">${escapeHtml(lc.text)}</div><div class="text-[10px] text-slate-400">${escapeHtml(lc.by || "")} · ${escapeHtml(rpFmtDT(Date.parse(lc.at)))}</div>` : '<span class="text-slate-300">No updates yet</span>'}</td>
                        <td class="py-1.5 align-top text-right whitespace-nowrap"><button type="button" onclick="openRiskUpdateModal('${escapeAttr(x.id)}','${escapeAttr(a.id)}')" class="px-2 py-1 rounded-lg ${riskCanUpdate(a) ? "bg-slate-900 text-white hover:bg-slate-700" : "bg-slate-100 text-slate-600 hover:bg-slate-200"} text-[11px] font-bold"><i class="fa-solid fa-comment-dots mr-1"></i>${riskCanUpdate(a) ? "Update" : "View"}${n ? " (" + n + ")" : ""}</button></td>
                    </tr>`;
                }).join("") : `<tr><td colspan="7" class="py-2 text-slate-400">No action items yet.</td></tr>`;
                return main + `<tr class="bg-slate-50/70"><td></td><td colspan="9" class="px-3 pb-3 pt-1">
                    <div class="border-l-2 ${x.type === "risk" ? "border-rose-300" : "border-indigo-300"} pl-3">
                        <div class="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">${x.type === "risk" ? "Mitigation plan — action items" : "Action items"}</div>
                        <table class="w-full text-xs"><thead><tr class="text-left text-[10px] uppercase text-slate-400"><th class="py-1 pr-2 w-6">#</th><th class="py-1 pr-3">Action</th><th class="py-1 pr-3">Owner</th><th class="py-1 pr-3">Due date</th><th class="py-1 pr-3">Status</th><th class="py-1 pr-3">Latest update</th><th></th></tr></thead><tbody class="divide-y divide-slate-200">${sub}</tbody></table>
                    </div></td></tr>`;
            }).join("");
        }

        function riskSetError(msg) {
            const el = document.getElementById("risk-f-error");
            if (!el) return;
            el.textContent = msg || "";
            el.classList.toggle("hidden", !msg);
        }
        function riskFillOwnerOptions() {
            const dl = document.getElementById("risk-owner-options");
            if (dl) dl.innerHTML = (appState.users || []).map(u => `<option value="${escapeAttr(u.username)}"></option>`).join("");
        }

        // One editable action-item row in the Risk / Callout form.
        function addRiskActionRow(a) {
            const box = document.getElementById("risk-f-actions");
            if (!box) return;
            a = a || { status: "Open" };
            const row = document.createElement("div");
            row.className = "risk-act-row grid grid-cols-1 md:grid-cols-[1fr_150px_140px_120px_32px] gap-2 items-start bg-white border border-slate-200 rounded-lg p-2";
            row.dataset.id = a.id || "";
            row.innerHTML = `<textarea rows="2" class="table-input ra-action" placeholder="What will be done">${escapeHtml(a.action || "")}</textarea>
                <input type="text" class="table-input ra-owner" list="risk-owner-options" placeholder="Owner" value="${escapeAttr(a.owner || "")}">
                <input type="date" class="table-input ra-due" value="${escapeAttr(a.dueDate || "")}">
                <select class="table-input ra-status">${RISK_ACTION_STATUSES.map(s => `<option${s === (a.status || "Open") ? " selected" : ""}>${s}</option>`).join("")}</select>
                <button type="button" onclick="this.closest('.risk-act-row').remove()" class="h-9 rounded-lg text-rose-600 hover:bg-rose-50" title="Remove action item"><i class="fa-solid fa-trash"></i></button>`;
            box.appendChild(row);
            if (!a.id) { const t = row.querySelector(".ra-action"); if (t && document.getElementById("risk-modal") && !document.getElementById("risk-modal").classList.contains("hidden")) t.focus(); }
        }

        function openRiskModal(type, id) {
            if (!canDo("risks", id ? "edit" : "add")) { showToast("Your role does not allow this in Risks & Callouts.", "amber"); return; }
            const x = id ? riskItems().find(r => r.id === id) : null;
            if (id && !x) return;
            type = x ? x.type : (type === "callout" ? "callout" : "risk");
            const isRisk = type === "risk", label = riskTypeLabel(type);
            riskFillOwnerOptions();
            document.getElementById("risk-modal-title").textContent = (x ? "Edit " : "Add ") + label;
            document.getElementById("risk-modal-sub").textContent = isRisk ? "Something that could put the project at risk, and the actions that mitigate it." : "Something the team needs to know, and the actions it needs.";
            document.getElementById("risk-f-id").value = x ? x.id : "";
            document.getElementById("risk-f-type").value = type;
            document.getElementById("risk-f-code-label").textContent = label + " ID";
            document.getElementById("risk-f-code").value = x ? x.code : riskNextCode(type);
            document.getElementById("risk-f-desc-label").innerHTML = label + ' Description <span class="text-rose-600">*</span>';
            document.getElementById("risk-f-actions-label").innerHTML = isRisk ? "Mitigation plan &mdash; action items" : "Action items";
            document.getElementById("risk-f-impact-wrap").classList.toggle("hidden", !isRisk);
            document.getElementById("risk-f-desc").value = x ? (x.description || "") : "";
            document.getElementById("risk-f-owner").value = x ? (x.owner || "") : "";
            document.getElementById("risk-f-impact").value = x ? (x.impact || "") : "";
            document.getElementById("risk-f-status").value = x ? (x.status || "Open") : "Open";
            document.getElementById("risk-f-actions").innerHTML = "";
            if (x && (x.actions || []).length) x.actions.forEach(a => addRiskActionRow(a)); else addRiskActionRow();
            const trace = [];
            if (x && x.createdAt) trace.push("Created " + rpFmtDT(Date.parse(x.createdAt)) + " by " + (x.createdBy || "—"));
            if (x && x.updatedAt && x.updatedAt !== x.createdAt) trace.push("last updated " + rpFmtDT(Date.parse(x.updatedAt)) + " by " + (x.updatedBy || "—"));
            if (x && x.status === "Closed" && x.closedAt) trace.push("closed " + rpFmtDT(Date.parse(x.closedAt)) + " by " + (x.closedBy || "—"));
            document.getElementById("risk-f-trace").textContent = trace.length ? trace.join(", ") + "." : "";
            riskSetError("");
            document.getElementById("risk-modal").classList.remove("hidden");
            const descEl = document.getElementById("risk-f-desc");
            if (descEl) descEl.focus();
        }

        function closeRiskModal() { document.getElementById("risk-modal").classList.add("hidden"); }

        function saveRisk(e) {
            if (e) e.preventDefault();
            const id = document.getElementById("risk-f-id").value;
            if (!canDo("risks", id ? "edit" : "add")) { showToast("Your role does not allow this in Risks & Callouts.", "amber"); return; }
            const type = document.getElementById("risk-f-type").value === "callout" ? "callout" : "risk";
            const isRisk = type === "risk";
            const v = {
                description: document.getElementById("risk-f-desc").value.trim(),
                owner: document.getElementById("risk-f-owner").value.trim(),
                impact: isRisk ? document.getElementById("risk-f-impact").value : "",
                status: document.getElementById("risk-f-status").value
            };
            const rows = Array.from(document.querySelectorAll("#risk-f-actions .risk-act-row")).map(r => ({
                id: r.dataset.id || "",
                action: r.querySelector(".ra-action").value.trim(),
                owner: r.querySelector(".ra-owner").value.trim(),
                dueDate: r.querySelector(".ra-due").value,
                status: r.querySelector(".ra-status").value
            })).filter(r => r.id || r.action || r.owner || r.dueDate);
            const missing = [];
            if (!v.description) missing.push("Description");
            if (!v.owner) missing.push("Owner");
            if (isRisk && !v.impact) missing.push("Impact");
            if (!rows.length) missing.push("at least one action item");
            rows.forEach((r, i) => {
                const gaps = [!r.action && "action", !r.owner && "owner", !r.dueDate && "due date"].filter(Boolean);
                if (gaps.length) missing.push("action item " + (i + 1) + " (" + gaps.join(", ") + ")");
            });
            if (missing.length) { riskSetError("Fill in: " + missing.join("; ") + "."); return; }
            if (RISK_STATUSES.indexOf(v.status) === -1) v.status = "Open";

            const now = new Date().toISOString(), who = auditActor().user;
            const items = riskItems();
            let x = id ? items.find(r => r.id === id) : null;
            const before = x ? x.status : "";
            if (!x) {
                x = { id: rpId("risk"), type: type, code: riskNextCode(type), createdAt: now, createdBy: who, actions: [] };
                items.push(x);
            }
            const changes = [];
            const oldActs = x.actions || [];
            const kept = rows.map(r => {
                const old = r.id ? oldActs.find(a => a.id === r.id) : null;
                const a = old || { id: rpId("act"), createdAt: now, createdBy: who, comments: [] };
                if (!old) changes.push("added action: " + r.action.slice(0, 60));
                else {
                    const diff = ["action", "owner", "dueDate", "status"].filter(k => String(old[k] || "") !== String(r[k] || ""));
                    if (diff.length) changes.push("changed action “" + r.action.slice(0, 40) + "” (" + diff.map(k => k === "dueDate" ? "due date" : k).join(", ") + ")");
                    if (old.status !== r.status) a.comments.push({ id: rpId("cm"), by: who, at: now, text: "", statusFrom: old.status, statusTo: r.status });
                }
                a.action = r.action; a.owner = r.owner; a.dueDate = r.dueDate;
                if (a.status !== "Done" && r.status === "Done") { a.doneAt = now; a.doneBy = who; }
                if (r.status !== "Done") { delete a.doneAt; delete a.doneBy; }
                a.status = r.status;
                if (old && changes.length) { a.updatedAt = now; a.updatedBy = who; }
                return a;
            });
            oldActs.filter(a => !kept.includes(a)).forEach(a => changes.push("removed action: " + String(a.action || "").slice(0, 60)));
            x.actions = kept;
            x.description = v.description;
            x.owner = v.owner;
            x.status = v.status;
            if (isRisk) x.impact = v.impact; else delete x.impact;
            x.updatedAt = now; x.updatedBy = who;
            if (v.status === "Closed" && before !== "Closed") { x.closedAt = now; x.closedBy = who; }
            if (v.status !== "Closed") { delete x.closedAt; delete x.closedBy; }
            saveToLocalStorage();
            const label = riskTypeLabel(type) + " " + x.code;
            logAudit("Risks & Callouts", id ? "Update" : "Create", (id ? "Updated " : "Created ") + label + (id && before !== v.status ? " (status " + before + " → " + v.status + ")" : "") + ": " + v.description.slice(0, 100) + (id && changes.length ? " — " + changes.join("; ") : (id ? "" : " — " + kept.length + " action item" + (kept.length === 1 ? "" : "s"))), { entity: x.code });
            closeRiskModal();
            riskCollapsed.delete(x.id);
            renderRisksModule();
            showToast(label + (id ? " updated." : " added."), "emerald");
        }

        function deleteRisk(id) {
            if (!canDo("risks", "delete")) { showToast("Your role does not allow this in Risks & Callouts.", "amber"); return; }
            const items = riskItems();
            const i = items.findIndex(r => r.id === id);
            if (i === -1) return;
            const x = items[i];
            askConfirm("Delete " + riskTypeLabel(x.type).toLowerCase() + " " + x.code + " and its action items? To keep it on record, set its status to Closed instead.", () => {
                const j = riskItems().findIndex(r => r.id === id);
                if (j === -1) return;
                riskItems().splice(j, 1);
                saveToLocalStorage();
                logAudit("Risks & Callouts", "Delete", "Deleted " + riskTypeLabel(x.type) + " " + x.code + ": " + String(x.description || "").slice(0, 120), { entity: x.code });
                renderRisksModule();
                showToast(x.code + " deleted.", "emerald");
            });
        }

        // ---------- Action item updates / comments ----------
        function riskFindAction(itemId, actId) {
            const x = riskItems().find(r => r.id === itemId);
            const a = x ? (x.actions || []).find(z => z.id === actId) : null;
            return { x: x, a: a, n: x && a ? x.actions.indexOf(a) + 1 : 0 };
        }
        function openRiskUpdateModal(itemId, actId) {
            const { x, a, n } = riskFindAction(itemId, actId);
            if (!x || !a) return;
            document.getElementById("risk-upd-item").value = itemId;
            document.getElementById("risk-upd-act").value = actId;
            document.getElementById("risk-upd-title").textContent = x.code + " · Action item " + n;
            document.getElementById("risk-upd-sub").textContent = riskTypeLabel(x.type) + ": " + String(x.description || "").slice(0, 140);
            const od = riskActionOverdue(a);
            document.getElementById("risk-upd-action").innerHTML = `<div class="font-semibold text-slate-900">${riskMultiline(a.action)}</div>
                <div class="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-xs text-slate-600"><span><i class="fa-solid fa-user mr-1 text-slate-400"></i>${escapeHtml(a.owner || "—")}</span><span class="${od ? "text-rose-600 font-bold" : ""}"><i class="fa-solid fa-calendar mr-1 text-slate-400"></i>Due ${escapeHtml(a.dueDate ? rpFmtDay(a.dueDate) : "—")}${od ? " · overdue" : ""}</span><span>${riskStatusPill(a.status)}</span></div>`;
            const thread = (a.comments || []).slice().reverse();
            document.getElementById("risk-upd-thread").innerHTML = thread.length ? thread.map(c => `<div class="border border-slate-200 rounded-xl px-3 py-2 ${c.text ? "bg-white" : "bg-slate-50"}">
                    <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500"><span><strong class="text-slate-800">${escapeHtml(c.by || "—")}</strong>${c.statusTo ? ` changed status ${escapeHtml(c.statusFrom || "")} → <strong class="text-slate-800">${escapeHtml(c.statusTo)}</strong>` : ""}</span><span>${escapeHtml(rpFmtDT(Date.parse(c.at)))}</span></div>
                    ${c.text ? `<div class="text-sm text-slate-800 mt-1">${riskMultiline(c.text)}</div>` : ""}
                </div>`).join("") : '<p class="text-xs text-slate-400">No updates yet.</p>';
            const can = riskCanUpdate(a);
            document.getElementById("risk-upd-form").classList.toggle("hidden", !can);
            document.getElementById("risk-upd-locked").classList.toggle("hidden", can);
            document.getElementById("risk-upd-status").value = a.status || "Open";
            document.getElementById("risk-upd-text").value = "";
            const err = document.getElementById("risk-upd-error"); err.textContent = ""; err.classList.add("hidden");
            document.getElementById("risk-update-modal").classList.remove("hidden");
            if (can) document.getElementById("risk-upd-text").focus();
        }
        function closeRiskUpdateModal() { document.getElementById("risk-update-modal").classList.add("hidden"); }

        function postRiskUpdate(e) {
            if (e) e.preventDefault();
            const itemId = document.getElementById("risk-upd-item").value, actId = document.getElementById("risk-upd-act").value;
            const { x, a, n } = riskFindAction(itemId, actId);
            if (!x || !a) return;
            if (!riskCanUpdate(a)) { showToast("Only the action owner, or a role that can edit Risks & Callouts, can post updates.", "amber"); return; }
            const text = document.getElementById("risk-upd-text").value.trim();
            const status = document.getElementById("risk-upd-status").value;
            const err = document.getElementById("risk-upd-error");
            if (!text && status === a.status) { err.textContent = "Write an update or change the status."; err.classList.remove("hidden"); return; }
            const now = new Date().toISOString(), who = auditActor().user;
            const c = { id: rpId("cm"), by: who, at: now, text: text };
            if (status !== a.status) {
                c.statusFrom = a.status; c.statusTo = status;
                if (status === "Done") { a.doneAt = now; a.doneBy = who; } else { delete a.doneAt; delete a.doneBy; }
                a.status = status;
            }
            a.comments = (a.comments || []).concat([c]);
            a.updatedAt = now; a.updatedBy = who;
            x.updatedAt = now; x.updatedBy = who;
            saveToLocalStorage();
            logAudit("Risks & Callouts", c.statusTo ? "Update" : "Comment", x.code + " action " + n + (c.statusTo ? " status " + c.statusFrom + " → " + c.statusTo : "") + (text ? ": " + text.slice(0, 120) : ""), { entity: x.code });
            renderRisksModule();
            openRiskUpdateModal(itemId, actId);
            showToast("Update posted.", "emerald");
        }
