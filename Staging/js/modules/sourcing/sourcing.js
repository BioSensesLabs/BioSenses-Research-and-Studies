        // ==================== OPTION A: PATIENT SOURCING ====================
        // ---- destructive-action confirmation ----
        let confirmCallback = null;

        function askConfirm(message, onConfirm, options) {
            const opts = options || {};
            confirmCallback = onConfirm;
            const modal = document.getElementById("confirm-modal");
            if (!modal) {
                // Never proceed silently if the dialog is somehow missing.
                if (window.confirm(message)) onConfirm();
                return;
            }
            document.getElementById("confirm-title").textContent = opts.title || "Confirm deletion";
            document.getElementById("confirm-message").textContent = message;
            const ok = document.getElementById("confirm-ok");
            ok.textContent = opts.okLabel || "Delete";
            ok.className = "px-4 py-2 rounded-lg text-white text-xs font-bold " +
                (opts.danger === false ? "bg-blue-600 hover:bg-blue-700" : "bg-rose-600 hover:bg-rose-700");
            modal.classList.remove("hidden");
            ok.focus();
        }

        function acceptConfirm() {
            const fn = confirmCallback;
            confirmCallback = null;
            document.getElementById("confirm-modal").classList.add("hidden");
            if (typeof fn === "function") fn();
        }

        function closeConfirm() {
            confirmCallback = null;
            const modal = document.getElementById("confirm-modal");
            if (modal) modal.classList.add("hidden");
        }

        // ---- duplicate-detection helpers (shared by every module) ----
        function normText(v) {
            return String(v === null || v === undefined ? "" : v).trim().toLowerCase().replace(/\s+/g, " ");
        }
        function normDigits(v) {
            return String(v === null || v === undefined ? "" : v).replace(/\D/g, "");
        }
        // A patient's primary disease first, then any additional ones.
        function patientDiseases(p) {
            if (!p) return [];
            const out = [];
            const push = v => {
                const s = String(v === null || v === undefined ? "" : v).trim();
                if (s && !out.some(x => x.toLowerCase() === s.toLowerCase())) out.push(s);
            };
            push(p.disease);
            (Array.isArray(p.additionalDiseases) ? p.additionalDiseases : splitMulti(p.additionalDiseases)).forEach(push);
            return out;
        }
        function findDuplicateSourcing(sheetName, candidate, excludeIdx) {
            return (appState.sourcing[sheetName].rows || []).findIndex((r, i) => {
                if (excludeIdx !== null && excludeIdx !== undefined && i === excludeIdx) return false;
                return normText(r.name) === normText(candidate.name)
                    && normDigits(r.contactNumber) === normDigits(candidate.contactNumber);
            });
        }
        function findDuplicatePatient(candidate, excludeIdx) {
            return (appState.patients || []).findIndex((p, i) => {
                if (excludeIdx !== null && excludeIdx !== undefined && i === excludeIdx) return false;
                return normText(p.patientName) === normText(candidate.patientName)
                    && normText(p.disease) === normText(candidate.disease)
                    && normDigits(p.nationalId) === normDigits(candidate.nationalId)
                    && normDigits(p.contactNumber) === normDigits(candidate.contactNumber);
            });
        }
        function findRecruitmentCodeUse(code, excludeSheet, excludeIdx) {
            const wanted = String(code || "").trim().toUpperCase();
            if (!wanted) return false;
            const sheets = (appState.recruitment && appState.recruitment.sheets) || {};
            return Object.keys(sheets).some(sheetName => {
                const cases = (sheets[sheetName] && sheets[sheetName].cases) || [];
                return cases.some((c, i) => {
                    if (!c) return false;
                    if (sheetName === excludeSheet && i === excludeIdx) return false;
                    return String(c.patientCode || "").trim().toUpperCase() === wanted;
                });
            });
        }
        function findSchedulingCodeUse(code, excludeIdx) {
            const wanted = String(code || "").trim().toUpperCase();
            if (!wanted) return false;
            const rows = ((appState.scheduling[appState.schedulingMonth] || {}).rows) || [];
            return rows.some((r, i) => {
                if (i === excludeIdx) return false;
                return normText(r && r["Patient Code"]) === normText(wanted);
            });
        }
        function findDuplicateLookupValue(cat, item, excludeIdx) {
            const list = appState.lookups[cat] || [];
            const identity = (o) => (cat === "diseases") ? normText(o && o.name) : normText(o && (o.value || o.valueAr));
            const scoped = ["sampleTypes", "coreTests", "sampleRequirements", "inclusionCriteria", "exclusionCriteria"].includes(cat);
            const want = identity(item);
            if (!want) return -1;
            return list.findIndex((o, i) => {
                if (excludeIdx !== null && excludeIdx !== undefined && i === excludeIdx) return false;
                if (identity(o) !== want) return false;
                if (scoped && normText(o.disease) !== normText(item.disease)) return false;
                return true;
            });
        }
