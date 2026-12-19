        // ==================== AUDIT TRAIL ====================
        const AUDIT_MODULES = ["Sourcing Reference", "Patients Pipeline", "Patient Recruitment",
            "Patient Repository", "Survey Templates", "ICF Templates", "Patient Scheduling",
            "SOP Execution", "Inventory", "Financial", "Contracting", "Risks & Callouts", "Reports", "Administration", "System"];
        const AUDIT_ACTIONS = ["Create", "Update", "Comment", "Delete", "Bulk Upload", "Login", "Logout",
            "Export", "Download", "Config", "Restore"];

        function auditActor() {
            const u = appState.currentUser || {};
            return { user: u.username || "System", role: u.role || "—" };
        }

        // Records one action. Never throws, so a logging problem can't break a save.
        function logAudit(module, action, description, opts) {
            try {
                const o = opts || {};
                const actor = auditActor();
                if (!Array.isArray(appState.auditLog)) appState.auditLog = [];
                appState.auditLog.push({
                    id: "aud-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7),
                    timestamp: new Date().toISOString(),
                    user: o.user || actor.user,
                    role: o.role || actor.role,
                    module: module,
                    action: action,
                    entity: o.entity || "",
                    detail: description || "",
                    count: typeof o.count === "number" ? o.count : null
                });
                // Keep the log bounded so localStorage doesn't fill up.
                if (appState.auditLog.length > 5000) {
                    appState.auditLog = appState.auditLog.slice(-5000);
                }
                // Persist immediately: most callers save before logging, so the
                // entry would otherwise be lost until the next unrelated save.
                if (typeof saveToLocalStorage === "function") saveToLocalStorage();
            } catch (e) {
                console.warn("Audit logging failed:", e);
            }
        }

        function normalizeAuditLog() {
            if (!Array.isArray(appState.auditLog)) appState.auditLog = [];
            appState.auditLog = appState.auditLog
                .filter(e => e && typeof e === "object" && e.timestamp)
                .map(e => ({
                    id: e.id || ("aud-" + Math.random().toString(36).slice(2, 9)),
                    timestamp: e.timestamp,
                    user: e.user || "System",
                    role: e.role || "—",
                    module: e.module || "System",
                    action: e.action || "Update",
                    entity: e.entity || "",
                    detail: e.detail || "",
                    count: (typeof e.count === "number" ? e.count : null)
                }))
                .sort((a, b) => String(a.timestamp).localeCompare(String(b.timestamp)));
        }

        function auditTimeLabel(iso) {
            const d = new Date(iso);
            if (isNaN(d.getTime())) return String(iso);
            return dayKey(d) + " " + joTime(d);
        }

        function auditFilteredEntries() {
            normalizeAuditLog();
            const el = id => document.getElementById(id);
            const moduleF = el("audit-filter-module") ? el("audit-filter-module").value : "";
            const actionF = el("audit-filter-action") ? el("audit-filter-action").value : "";
            const userF = el("audit-filter-user") ? el("audit-filter-user").value : "";
            const fromF = el("audit-filter-from") ? el("audit-filter-from").value : "";
            const toF = el("audit-filter-to") ? el("audit-filter-to").value : "";
            const q = el("audit-search") ? String(el("audit-search").value || "").toLowerCase().trim() : "";

            return appState.auditLog
                .filter(e => {
                    if (moduleF && e.module !== moduleF) return false;
                    if (actionF && e.action !== actionF) return false;
                    if (userF && e.user !== userF) return false;
                    if (fromF) {
                        const stamp = dayKey(e.timestamp);
                        if (stamp < fromF) return false;
                    }
                    if (toF) {
                        const stamp = dayKey(e.timestamp);
                        if (stamp > toF) return false;
                    }
                    if (!q) return true;
                    return [e.user, e.role, e.module, e.action, e.entity, e.detail]
                        .some(v => String(v || "").toLowerCase().includes(q));
                })
                // Newest first reads better in an audit view.
                .sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp)));
        }

        function renderAuditTrail() {
            normalizeAuditLog();
            const moduleSel = document.getElementById("audit-filter-module");
            const actionSel = document.getElementById("audit-filter-action");
            const userSel = document.getElementById("audit-filter-user");
            if (!moduleSel) return;

            const keep = { m: moduleSel.value, a: actionSel.value, u: userSel.value };
            moduleSel.innerHTML = '<option value="">All modules</option>' +
                AUDIT_MODULES.map(m => `<option value="${escapeAttr(m)}">${escapeHtml(m)}</option>`).join("");
            actionSel.innerHTML = '<option value="">All action types</option>' +
                AUDIT_ACTIONS.map(a => `<option value="${escapeAttr(a)}">${escapeHtml(a)}</option>`).join("");
            const users = Array.from(new Set(appState.auditLog.map(e => e.user))).sort();
            userSel.innerHTML = '<option value="">All users</option>' +
                users.map(u => `<option value="${escapeAttr(u)}">${escapeHtml(u)}</option>`).join("");
            moduleSel.value = keep.m || "";
            actionSel.value = keep.a || "";
            userSel.value = keep.u || "";

            const rows = auditFilteredEntries();
            const countEl = document.getElementById("audit-count");
            if (countEl) {
                countEl.innerText = rows.length + " of " + appState.auditLog.length + " entries (times in Jordan time)";
            }

            const tbody = document.getElementById("audit-tbody");
            if (!tbody) return;
            if (!rows.length) {
                tbody.innerHTML = `<tr><td colspan="7" class="px-4 py-8 text-center text-slate-400">No audit entries match these filters.</td></tr>`;
                return;
            }
            const tone = {
                "Create": "bg-emerald-100 text-emerald-800 border-emerald-200",
                "Update": "bg-blue-100 text-blue-800 border-blue-200",
                "Bulk Upload": "bg-indigo-100 text-indigo-800 border-indigo-200",
                "Delete": "bg-rose-100 text-rose-800 border-rose-200",
                "Login": "bg-teal-100 text-teal-800 border-teal-200",
                "Logout": "bg-slate-100 text-slate-700 border-slate-200",
                "Export": "bg-amber-100 text-amber-800 border-amber-200",
                "Download": "bg-amber-100 text-amber-800 border-amber-200",
                "Config": "bg-violet-100 text-violet-800 border-violet-200",
                "Restore": "bg-orange-100 text-orange-800 border-orange-200"
            };
            tbody.innerHTML = rows.slice(0, 500).map(e => `
                <tr class="hover:bg-slate-50 align-top">
                    <td class="px-3 py-2 font-mono text-[11px] text-slate-600 whitespace-nowrap">${escapeHtml(auditTimeLabel(e.timestamp))}</td>
                    <td class="px-3 py-2 font-semibold text-slate-900 whitespace-nowrap">${escapeHtml(e.user)}</td>
                    <td class="px-3 py-2 text-slate-600 whitespace-nowrap">${escapeHtml(e.role)}</td>
                    <td class="px-3 py-2 text-slate-700">${escapeHtml(e.module)}</td>
                    <td class="px-3 py-2 whitespace-nowrap"><span class="inline-block px-2 py-0.5 rounded border text-[11px] font-bold ${tone[e.action] || "bg-slate-100 text-slate-700 border-slate-200"}">${escapeHtml(e.action)}</span></td>
                    <td class="px-3 py-2 text-slate-700">${escapeHtml(e.entity)}</td>
                    <td class="px-3 py-2 text-slate-600">${escapeHtml(e.detail)}</td>
                </tr>
            `).join("") + (rows.length > 500
                ? `<tr><td colspan="7" class="px-4 py-3 text-center text-[11px] text-slate-500">Showing the newest 500 of ${rows.length} matching entries — narrow the filters to see more.</td></tr>`
                : "");
        }

        function clearAuditFilters() {
            ["audit-filter-module", "audit-filter-action", "audit-filter-user",
             "audit-filter-from", "audit-filter-to", "audit-search"].forEach(id => {
                const el = document.getElementById(id);
                if (el) el.value = "";
            });
            renderAuditTrail();
        }

        function exportAuditLog() {
            const rows = auditFilteredEntries().map(e => ({
                "Time (Jordan)": auditTimeLabel(e.timestamp),
                "User": e.user,
                "Role": e.role,
                "Module": e.module,
                "Action Type": e.action,
                "Record": e.entity,
                "Details": e.detail
            }));
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), "Audit Trail");
            XLSX.writeFile(wb, "Audit_Trail_" + joToday() + ".xlsx");
            logAudit("Administration", "Export", "Exported " + rows.length + " audit entries", { count: rows.length });
            saveToLocalStorage();
            showToast("Audit trail exported (" + rows.length + " entries).", "emerald");
        }

        // ---- selective clearing ----
        // Reads the audit filter controls and reports what a clear would affect,
        // so the Admin can see the scope before committing to it.
        function auditClearScope() {
            const moduleF = (document.getElementById("audit-filter-module") || {}).value || "";
            const actionF = (document.getElementById("audit-filter-action") || {}).value || "";
            const userF = (document.getElementById("audit-filter-user") || {}).value || "";
            const fromF = (document.getElementById("audit-filter-from") || {}).value || "";
            const toF = (document.getElementById("audit-filter-to") || {}).value || "";
            const q = String((document.getElementById("audit-search") || {}).value || "").toLowerCase().trim();
            const filtered = Boolean(moduleF || actionF || userF || fromF || toF || q);

            const desc = [];
            if (moduleF) desc.push("module = " + moduleF);
            if (actionF) desc.push("action = " + actionF);
            if (userF) desc.push("user = " + userF);
            if (fromF) desc.push("from " + fromF);
            if (toF) desc.push("to " + toF);
            if (q) desc.push("search \u201c" + q + "\u201d");

            return {
                filtered: filtered,
                matches: filtered ? auditFilteredEntries() : [],
                description: desc.join(", ")
            };
        }

        function requestClearFilteredAudit() {
            if (!(canDo("admin", "delete"))) {
                showToast("Only an Admin can clear the audit trail.", "amber");
                return;
            }
            const scope = auditClearScope();
            if (!scope.filtered) {
                showToast("Set at least one filter to clear a subset, or use Clear All.", "amber");
                return;
            }
            const ids = new Set(scope.matches.map(e => e.id));
            if (!ids.size) {
                showToast("No audit entries match the current filters.", "amber");
                return;
            }
            askConfirm("Delete " + ids.size + " audit entr" + (ids.size === 1 ? "y" : "ies") +
                " matching " + scope.description + "? This cannot be undone.",
                function () {
                    appState.auditLog = appState.auditLog.filter(e => !ids.has(e.id));
                    logAudit("Administration", "Delete", "Cleared " + ids.size + " filtered audit entries (" + scope.description + ")",
                        { count: ids.size });
                    saveToLocalStorage();
                    renderAuditTrail();
                    showToast("Removed " + ids.size + " audit entr" + (ids.size === 1 ? "y" : "ies") + ".", "amber");
                });
        }

        function requestClearAuditLog() {
            if (!(canDo("admin", "delete"))) {
                showToast("Only an Admin can clear the audit trail.", "amber");
                return;
            }
            const total = appState.auditLog.length;
            askConfirm("Clear the ENTIRE audit trail? All " + total + " logged actions will be permanently removed. This cannot be undone.",
                function () {
                    const removed = appState.auditLog.length;
                    appState.auditLog = [];
                    logAudit("Administration", "Delete", "Cleared the entire audit trail (" + removed + " entries removed)", { count: removed });
                    saveToLocalStorage();
                    renderAuditTrail();
                    showToast("Audit trail cleared (" + removed + " entries).", "amber");
                });
        }
