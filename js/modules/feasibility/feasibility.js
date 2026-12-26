        // ==================== FEASIBILITY STUDIES ====================
        // Feasibility studies reviewed by BioSenses and AXIOM. Standalone: nothing else in the Hub reads this data,
        // and it does not go through the main data sync (appState); it has its own places in the database:
        //   feasibility/<id>          { code, name, startDate, endDate, status, owner, description, currentVer,
        //                               versions: { <ver>: { n, fileName, size, note, uploadedAt, uploadedBy } },
        //                               comments: { <cid>: { n, ver, quote, type, text, by, at, resolved, ax: { resp, text, by, at } } },
        //                               decisions: { bs: { decision, note, by, at }, ax: {...} },
        //                               notes: { <nid>: { text, side, by, at } }, log: { <lid>: { at, by, text } }, created/updated stamps }
        //   feasibilityDocs/<id>/<ver>/file     { dataUrl, mime }        the Word file as uploaded (read only when downloaded)
        //   feasibilityDocs/<id>/<ver>/content  { html, rev, editedAt, editedBy }   the document as edited in the Hub,
        //                                        with comment marks <span class="fz-cm" data-cid="..">
        // Rights: the usual View / Add / Edit / Delete, plus two role chips in Roles & Permissions:
        //   "side_bs" = acts for BioSenses (comments, BioSenses decision), "side_ax" = acts for AXIOM (feedback, AXIOM decision).
        const FZ_MODULE = "Feasibility Studies";
        const FZ_STATUSES = ["Open", "Pending BS", "Pending AXIOM", "In-Progress", "Cancelled", "Approved", "Rejected"];
        const FZ_TABS = [
            { key: "document", label: "Document & BioSenses Review" },
            { key: "axiom", label: "AXIOM Review" },
            { key: "decision", label: "Decision & Notes" },
            { key: "history", label: "History" }
        ];
        const FZ_COMMENT_TYPES = ["Major", "Minor", "Question"];
        const FZ_AX_RESPONSES = ["Agreed", "Partly agreed", "Not agreed", "Needs discussion"];
        const FZ_MAX_BYTES = 2 * 1024 * 1024;
        const FZ_LIBS = {
            mammoth: "https://cdn.jsdelivr.net/npm/mammoth@1.8.0/mammoth.browser.min.js",
            htmlDocx: "https://cdn.jsdelivr.net/npm/html-docx-js@0.3.1/dist/html-docx.js"
        };
        const FZ = { studies: {}, content: null, attached: false, openId: null, tab: "document", ver: null, editing: false, dirty: false,
            baseRev: 0, activeCid: null, pending: null, axFilter: "", docUnsub: null, remoteNewer: false, picked: {} };

        // ---------- helpers ----------
        function fzE(s) { return escapeHtml(s == null ? "" : String(s)); }
        function fzUser() { return appState.currentUser ? appState.currentUser.username : ""; }
        function fzNow() { return new Date().toISOString(); }
        function fzId(p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
        function fzList(v) { return v && typeof v === "object" ? Object.keys(v).map(k => Object.assign({ id: k }, v[k])).filter(x => x && typeof x === "object") : []; }
        function fzDate(iso) { if (!iso) return ""; const d = new Date(iso); return isNaN(d) ? String(iso) : d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }); }
        function fzDateTime(iso) { if (!iso) return ""; const d = new Date(iso); return isNaN(d) ? String(iso) : d.toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }); }
        function fzDay(ymd) { return ymd ? fzDate(ymd + "T00:00:00") : ""; }
        function fzPill(status) { return `<span class="fz-pill fz-st-${String(status || "Open").replace(/[^A-Za-z]/g, "")}">${fzE(status || "Open")}</span>`; }
        function fzCan(a) { return canDo("feasibility", a); }
        function fzSide(side) { return fzCan("view") && tabVisible("feasibility", side === "bs" ? "side_bs" : "side_ax"); }
        function fzStudy(id) { const s = FZ.studies[id || FZ.openId]; return s ? Object.assign({ id: id || FZ.openId }, s) : null; }
        function fzStudies() { return Object.keys(FZ.studies).map(fzStudy).filter(Boolean); }
        function fzComments(s, ver) { return fzList(s && s.comments).filter(c => !ver || c.ver === ver).sort((a, b) => (a.n || 0) - (b.n || 0)); }
        function fzVersions(s) { return fzList(s && s.versions).sort((a, b) => (a.n || 0) - (b.n || 0)); }
        function fzDecisionText(d) { return !d || !d.decision ? "—" : d.decision === "Approved" ? "✓ Approved" : "✗ Rejected"; }
        function closeFzModal(id) { const m = document.getElementById(id); if (m) m.classList.add("hidden"); }
        function fzLoadScript(url, globalName) {
            if (window[globalName]) return Promise.resolve(window[globalName]);
            return new Promise((resolve, reject) => {
                const s = document.createElement("script"); s.src = url; s.async = true;
                s.onload = () => window[globalName] ? resolve(window[globalName]) : reject(new Error(globalName + " did not load"));
                s.onerror = () => reject(new Error("Could not download " + globalName + " (check the internet connection)"));
                document.head.appendChild(s);
            });
        }

        // ---------- database ----------
        // Writes go to the database and are applied here at once, so the screen does not wait for the round trip.
        function fzApplyLocal(path, value) {
            const parts = path.split("/").filter(Boolean);
            let root;
            if (parts[0] === "feasibility") { root = FZ; parts[0] = "studies"; }
            else if (parts[0] === "feasibilityDocs") {
                if (parts[1] !== FZ.openId || parts[2] !== FZ.ver || parts[3] !== "content") return;
                if (parts.length === 4) { FZ.content = value; return; }
                FZ.content = FZ.content || {}; root = { c: FZ.content }; parts.splice(0, 4, "c");
            } else return;
            let o = root;
            for (let i = 0; i < parts.length - 1; i++) { if (!o[parts[i]] || typeof o[parts[i]] !== "object") o[parts[i]] = {}; o = o[parts[i]]; }
            const last = parts[parts.length - 1];
            if (value === null) delete o[last]; else o[last] = JSON.parse(JSON.stringify(value));
        }
        function fzWrite(updates, auditAction, auditDetail, entity) {
            if (!db) { showToast("No connection to the database. Please sign in again.", "rose"); return Promise.reject(new Error("no db")); }
            Object.keys(updates).forEach(p => fzApplyLocal(p, updates[p]));
            return db.ref().update(updates).then(() => { if (auditAction) logAudit(FZ_MODULE, auditAction, auditDetail || "", { entity: entity || "" }); })
                .catch(err => { console.warn("Feasibility save failed", err); showToast("Could not save: " + (err && err.message || err) + ". If this keeps happening, paste the latest database.rules.json into Firebase.", "rose"); throw err; });
        }
        function fzLog(id, text) { return { [`feasibility/${id}/log/${fzId("l")}`]: { at: fzNow(), by: fzUser(), text } }; }
        function fzAttach() {
            if (FZ.attached || !db) return;
            FZ.attached = true;
            db.ref("feasibility").on("value", snap => {
                FZ.studies = (snap && snap.val()) || {};
                if (typeof hubNotifyRefresh === "function") hubNotifyRefresh("fz");
                if (appState.activeModule === "feasibility") { if (FZ.openId) fzRenderStudy(true); else renderFzList(); }
            }, err => { FZ.attached = false; console.warn("Feasibility read failed", err); const tb = document.getElementById("fz-tbody"); if (tb) tb.innerHTML = `<tr><td colspan="10" class="px-4 py-6 text-center text-rose-700">The feasibility studies could not be read (${fzE(err && err.message)}). Paste the latest database.rules.json into Firebase.</td></tr>`; });
        }
        function fzWatchContent() {
            if (FZ.docUnsub) { FZ.docUnsub(); FZ.docUnsub = null; }
            FZ.content = null; FZ.remoteNewer = false;
            const s = fzStudy(); if (!s || !FZ.ver || !db) return;
            const ref = db.ref(`feasibilityDocs/${s.id}/${FZ.ver}/content`);
            const cb = ref.on("value", snap => {
                const v = snap && snap.val();
                if (FZ.dirty && v && (v.rev || 0) !== FZ.baseRev) { FZ.remoteNewer = v; fzPaintBanner(); return; }
                FZ.content = v || { html: "", rev: 0 }; FZ.baseRev = FZ.content.rev || 0; FZ.remoteNewer = false;
                if (FZ.tab === "document" && !FZ.editing) fzRenderDoc(); else if (FZ.tab === "document") fzPaintBanner();
            });
            FZ.docUnsub = () => ref.off("value", cb);
        }

        // ---------- clean HTML (documents are shown and stored only with safe tags) ----------
        const FZ_DROP = { SCRIPT: 1, STYLE: 1, IFRAME: 1, OBJECT: 1, EMBED: 1, LINK: 1, META: 1, NOSCRIPT: 1, TEMPLATE: 1, SVG: 1, MATH: 1, FORM: 1, INPUT: 1, BUTTON: 1, SELECT: 1, TEXTAREA: 1 };
        const FZ_KEEP = { P: 1, H1: 1, H2: 1, H3: 1, H4: 1, H5: 1, H6: 1, STRONG: 1, B: 1, EM: 1, I: 1, U: 1, S: 1, SUB: 1, SUP: 1, BR: 1, UL: 1, OL: 1, LI: 1,
            TABLE: 1, THEAD: 1, TBODY: 1, TFOOT: 1, TR: 1, TD: 1, TH: 1, A: 1, IMG: 1, SPAN: 1, BLOCKQUOTE: 1, HR: 1 };
        function fzClean(html) {
            const t = document.createElement("template"); t.innerHTML = String(html || "");
            const walk = (node) => {
                Array.from(node.childNodes).forEach(n => {
                    if (n.nodeType === 8) { n.remove(); return; }
                    if (n.nodeType !== 1) return;
                    const tag = n.tagName.toUpperCase();
                    if (FZ_DROP[tag]) { n.remove(); return; }
                    walk(n);
                    if (tag === "DIV") { const p = document.createElement("p"); while (n.firstChild) p.appendChild(n.firstChild); n.replaceWith(p); return; }
                    if (!FZ_KEEP[tag]) { n.replaceWith(...Array.from(n.childNodes)); return; }
                    const keep = {};
                    if (tag === "A" && /^(https?:|mailto:)/i.test(n.getAttribute("href") || "")) keep.href = n.getAttribute("href");
                    if (tag === "IMG" && /^data:image\/(png|jpe?g|gif|webp|bmp);/i.test(n.getAttribute("src") || "")) keep.src = n.getAttribute("src");
                    if ((tag === "TD" || tag === "TH") && /^\d+$/.test(n.getAttribute("colspan") || "")) keep.colspan = n.getAttribute("colspan");
                    if ((tag === "TD" || tag === "TH") && /^\d+$/.test(n.getAttribute("rowspan") || "")) keep.rowspan = n.getAttribute("rowspan");
                    const cid = n.getAttribute("data-cid");
                    const isMark = tag === "SPAN" && n.classList.contains("fz-cm") && /^[\w-]{1,40}$/.test(cid || "");
                    Array.from(n.attributes).forEach(a => n.removeAttribute(a.name));
                    Object.keys(keep).forEach(k => n.setAttribute(k, keep[k]));
                    if (tag === "IMG" && !keep.src) { n.remove(); return; }
                    if (tag === "SPAN") { if (isMark) { n.className = "fz-cm"; n.setAttribute("data-cid", cid); } else n.replaceWith(...Array.from(n.childNodes)); }
                });
            };
            walk(t.content);
            return t.innerHTML;
        }

        // ---------- list ----------
        function renderFeasibilityModule() {
            fzAttach();
            const st = document.getElementById("fz-f-status");
            if (st && st.options.length <= 1) FZ_STATUSES.forEach(s => st.add(new Option(s, s)));
            if (FZ.openId && fzStudy()) fzRenderStudy(); else { FZ.openId = null; fzShowList(); }
        }
        function fzShowList() {
            document.getElementById("fz-list-view").classList.remove("hidden");
            document.getElementById("fz-study-view").classList.add("hidden");
            renderFzList();
        }
        function fzFiltered() {
            const q = (document.getElementById("fz-search") || {}).value || "", st = (document.getElementById("fz-f-status") || {}).value || "", yr = (document.getElementById("fz-f-year") || {}).value || "";
            const ql = q.trim().toLowerCase();
            return fzStudies().filter(s => (!st || s.status === st) && (!yr || String(s.startDate || "").startsWith(yr))
                && (!ql || [s.code, s.name, s.owner, s.description].join(" ").toLowerCase().includes(ql)))
                .sort((a, b) => String(b.code || "").localeCompare(String(a.code || ""), undefined, { numeric: true }));
        }
        function renderFzList() {
            const tb = document.getElementById("fz-tbody"); if (!tb) return;
            const all = fzStudies();
            const ys = document.getElementById("fz-f-year");
            if (ys) { const cur = ys.value; const years = [...new Set(all.map(s => String(s.startDate || "").slice(0, 4)).filter(Boolean))].sort().reverse(); ys.innerHTML = '<option value="">All years</option>' + years.map(y => `<option ${y === cur ? "selected" : ""}>${y}</option>`).join(""); }
            const n = (f) => all.filter(f).length;
            const card = (l, v, c, sub) => `<div class="bg-white rounded-xl border border-slate-200 p-4" style="border-left:4px solid ${c}"><div class="text-xs text-slate-500">${fzE(l)}</div><div class="text-2xl font-extrabold mt-1" style="color:${c}">${v}</div><div class="text-[10px] text-slate-400 mt-0.5">${fzE(sub || "")}</div></div>`;
            document.getElementById("fz-cards").innerHTML = card("Open & in review", n(s => ["Open", "Pending BS", "Pending AXIOM", "In-Progress"].includes(s.status)), "#0369a1", `${n(s => s.status === "Pending BS")} pending BioSenses · ${n(s => s.status === "Pending AXIOM")} pending AXIOM`)
                + card("Approved", n(s => s.status === "Approved"), "#15803d", "") + card("Rejected / Cancelled", n(s => s.status === "Rejected" || s.status === "Cancelled"), "#b91c1c", "")
                + card("Comments not answered by AXIOM", all.reduce((t, s) => t + fzComments(s).filter(c => !(c.ax && c.ax.resp)).length, 0), "#6d28d9", "across all studies");
            const rows = fzFiltered();
            const b = "px-2 py-1 rounded-md text-[11px] font-bold";
            tb.innerHTML = rows.map(s => {
                const cs = fzComments(s, s.currentVer), ans = cs.filter(c => c.ax && c.ax.resp).length, v = (s.versions || {})[s.currentVer] || {};
                const d = s.decisions || {};
                return `<tr class="hover:bg-slate-50 cursor-pointer" onclick="fzOpen('${s.id}')">
                    <td class="px-4 py-3 font-bold whitespace-nowrap">${fzE(s.code)}</td>
                    <td class="px-4 py-3"><div class="font-bold text-slate-900">${fzE(s.name)}</div>${s.owner ? `<div class="text-[11px] text-slate-500">${fzE(s.owner)}</div>` : ""}</td>
                    <td class="px-4 py-3 whitespace-nowrap">${fzE(fzDay(s.startDate))}</td><td class="px-4 py-3 whitespace-nowrap">${fzE(fzDay(s.endDate)) || '<span class="text-slate-300">—</span>'}</td>
                    <td class="px-4 py-3">${fzPill(s.status)}</td>
                    <td class="px-4 py-3 whitespace-nowrap">${fzE(fzDecisionText(d.bs))}</td><td class="px-4 py-3 whitespace-nowrap">${fzE(fzDecisionText(d.ax))}</td>
                    <td class="px-4 py-3 whitespace-nowrap">${cs.length ? `${cs.length} · ${ans} answered` : '<span class="text-slate-300">—</span>'}</td>
                    <td class="px-4 py-3 whitespace-nowrap">${v.fileName ? `<i class="fa-solid fa-file-word text-blue-600"></i> v${fzE(v.n)}` : ""}</td>
                    <td class="px-4 py-3" onclick="event.stopPropagation()"><div class="flex gap-1.5 justify-end whitespace-nowrap">
                        <button type="button" title="Open" onclick="fzOpen('${s.id}')" class="${b} bg-slate-100 text-slate-700 hover:bg-slate-200"><i class="fa-solid fa-eye"></i></button>
                        <button type="button" title="Edit details" data-perm="feasibility:edit" onclick="openFzStudyModal('${s.id}')" class="${b} bg-slate-100 text-slate-700 hover:bg-slate-200${pv("feasibility", "edit")}"><i class="fa-solid fa-pen"></i></button>
                        <button type="button" title="Delete" data-perm="feasibility:delete" onclick="fzDeleteStudy('${s.id}')" class="${b}${pv("feasibility", "delete")}" style="background:#fff1f2;color:#be123c"><i class="fa-solid fa-trash"></i></button></div></td></tr>`;
            }).join("") || `<tr><td colspan="10" class="px-4 py-10 text-center text-slate-400">${all.length ? "No study matches the filters." : "No feasibility studies yet."}</td></tr>`;
        }
        function exportFzExcel() {
            if (typeof XLSX === "undefined") { showToast("Excel library unavailable.", "amber"); return; }
            const rows = fzFiltered().map(s => { const cs = fzComments(s, s.currentVer), d = s.decisions || {}; return {
                "Code": s.code || "", "Name": s.name || "", "FS Start Date": s.startDate || "", "FS Completion Date": s.endDate || "", "FS Status": s.status || "", "Owner": s.owner || "",
                "BioSenses Decision": (d.bs && d.bs.decision) || "", "AXIOM Decision": (d.ax && d.ax.decision) || "", "Comments": cs.length, "Answered by AXIOM": cs.filter(c => c.ax && c.ax.resp).length,
                "Document Version": ((s.versions || {})[s.currentVer] || {}).n || "", "Description": s.description || "" }; });
            const ws = XLSX.utils.json_to_sheet(rows.length ? rows : [{ "Code": "" }]); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "Feasibility Studies");
            XLSX.writeFile(wb, "Feasibility_Studies.xlsx");
        }

        // ---------- create / edit / delete a study ----------
        function fzNextCode() {
            const y = new Date().getFullYear(), pre = `FS-${y}-`;
            const n = Math.max(0, ...fzStudies().map(s => String(s.code || "")).filter(c => c.startsWith(pre)).map(c => Number(c.slice(pre.length)) || 0)) + 1;
            return pre + String(n).padStart(3, "0");
        }
        function openFzStudyModal(id) {
            const s = id ? fzStudy(id) : null;
            if (!canDo("feasibility", s ? "edit" : "add")) { showToast("Your role does not allow this in Feasibility Studies.", "amber"); return; }
            const set = (k, v) => { document.getElementById(k).value = v == null ? "" : v; };
            const st = document.getElementById("fz-s-status"); st.innerHTML = FZ_STATUSES.map(x => `<option>${x}</option>`).join("");
            set("fz-s-id", s ? s.id : ""); set("fz-s-name", s ? s.name : ""); set("fz-s-start", s ? s.startDate : new Date().toISOString().slice(0, 10));
            set("fz-s-end", s ? s.endDate : ""); set("fz-s-status", s ? s.status : "Open"); set("fz-s-owner", s ? s.owner : ""); set("fz-s-desc", s ? s.description : "");
            document.getElementById("fz-s-doc-wrap").classList.toggle("hidden", !!s);
            document.getElementById("fz-s-file").value = ""; FZ.picked["fz-s-file"] = null;
            document.getElementById("fz-s-drop").innerHTML = '<i class="fa-solid fa-file-word"></i> Choose a Word file';
            document.getElementById("fz-s-error").classList.add("hidden");
            document.getElementById("fz-study-modal-title").innerText = s ? `Edit ${s.code} · ${s.name}` : "New Feasibility Study";
            document.getElementById("fz-study-modal").classList.remove("hidden");
        }
        // Read a chosen Word file: keep its bytes and turn it into the page shown in the Hub.
        function fzPickFile(input) {
            const f = input.files && input.files[0]; const drop = document.getElementById(input.id === "fz-s-file" ? "fz-s-drop" : "fz-v-drop");
            FZ.picked[input.id] = null;
            if (!f) return;
            if (!/\.docx$/i.test(f.name)) { drop.innerHTML = '<span class="text-rose-700">Please choose a Word .docx file (older .doc files: open in Word and "Save as" .docx).</span>'; return; }
            if (f.size > FZ_MAX_BYTES) { drop.innerHTML = `<span class="text-rose-700">${fzE(f.name)} is larger than 2 MB.</span>`; return; }
            drop.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Reading ${fzE(f.name)}…`;
            const job = Promise.all([
                new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result || "")); r.onerror = () => rej(new Error("The file could not be read")); r.readAsDataURL(f); }),
                f.arrayBuffer().then(buf => fzLoadScript(FZ_LIBS.mammoth, "mammoth").then(m => m.convertToHtml({ arrayBuffer: buf }, { styleMap: ["p[style-name='Title'] => h1:fresh", "p[style-name='Subtitle'] => h2:fresh"] })))
            ]).then(([dataUrl, res]) => {
                const html = fzClean(res.value || "");
                if (!html.replace(/<[^>]+>/g, "").trim()) throw new Error("The document looks empty");
                FZ.picked[input.id] = { name: f.name, size: f.size, mime: f.type || "application/vnd.openxmlformats-officedocument.wordprocessingml.document", dataUrl, html };
                drop.innerHTML = `<i class="fa-solid fa-file-word"></i> ${fzE(f.name)} · ${Math.max(1, Math.round(f.size / 1024))} KB <span class="text-slate-500 font-normal">(click to change)</span>`;
            }).catch(e => {
                const msg = /central directory|zip|corrupt/i.test(String(e && e.message)) ? "it is not a valid Word .docx file (or it is damaged). Open it in Word and save it again as .docx." : (e.message || e);
                drop.innerHTML = `<span class="text-rose-700">Could not open ${fzE(f.name)}: ${fzE(msg)}</span>`; });
            FZ.picked[input.id + "_job"] = job;
        }
        function fzVersionUpdates(id, file, n, note) {
            const ver = fzId("v"), at = fzNow(), by = fzUser();
            return { ver, updates: {
                [`feasibility/${id}/versions/${ver}`]: { n, fileName: file.name, size: file.size, note: note || "", uploadedAt: at, uploadedBy: by },
                [`feasibility/${id}/currentVer`]: ver,
                [`feasibilityDocs/${id}/${ver}/file`]: { dataUrl: file.dataUrl, mime: file.mime },
                [`feasibilityDocs/${id}/${ver}/content`]: { html: file.html, rev: 1, editedAt: at, editedBy: by }
            } };
        }
        async function saveFzStudy(ev) {
            if (ev) ev.preventDefault();
            const v = (k) => String(document.getElementById(k).value || "").trim();
            const err = (m) => { const e = document.getElementById("fz-s-error"); e.textContent = m; e.classList.toggle("hidden", !m); };
            const id = v("fz-s-id"), s = id ? fzStudy(id) : null;
            if (!canDo("feasibility", s ? "edit" : "add")) return err("Your role does not allow this.");
            const d = { name: v("fz-s-name"), startDate: v("fz-s-start"), endDate: v("fz-s-end"), status: v("fz-s-status") || "Open", owner: v("fz-s-owner"), description: v("fz-s-desc") };
            if (!d.name) return err("Enter the name.");
            if (!d.startDate) return err("Enter the FS start date.");
            if (d.endDate && d.endDate < d.startDate) return err("The completion date cannot be before the start date.");
            if (fzStudies().some(x => x.id !== id && x.name.trim().toLowerCase() === d.name.toLowerCase())) return err("A study with this name already exists.");
            const btn = document.getElementById("fz-s-save"); btn.disabled = true; btn.textContent = "Saving…";
            try {
                if (s) {
                    const changes = Object.keys(d).filter(k => (s[k] || "") !== d[k]);
                    if (!changes.length) { closeFzModal("fz-study-modal"); return; }
                    const u = { ...fzLog(id, "Updated details: " + changes.map(k => k === "status" ? `status ${s.status || "Open"} → ${d.status}` : k).join(", ")), [`feasibility/${id}/updatedAt`]: fzNow(), [`feasibility/${id}/updatedBy`]: fzUser() };
                    Object.keys(d).forEach(k => { u[`feasibility/${id}/${k}`] = d[k]; });
                    await fzWrite(u, "Update", `Updated feasibility study ${s.code} ${d.name}`, s.code);
                } else {
                    if (FZ.picked["fz-s-file_job"]) await FZ.picked["fz-s-file_job"].catch(() => {});
                    const file = FZ.picked["fz-s-file"];
                    if (!file) return err("Choose the feasibility document (Word .docx).");
                    const nid = fzId("fz"), code = fzNextCode();
                    const { updates } = fzVersionUpdates(nid, file, 1, "First version");
                    const rec = { ...d, code, createdAt: fzNow(), createdBy: fzUser(), updatedAt: fzNow(), updatedBy: fzUser() };
                    Object.keys(rec).forEach(k => { updates[`feasibility/${nid}/${k}`] = rec[k]; });
                    Object.assign(updates, fzLog(nid, `Created with ${file.name} (status ${d.status})`));
                    await fzWrite(updates, "Create", `Created feasibility study ${code} ${d.name}`, code);
                    closeFzModal("fz-study-modal"); fzOpen(nid); return;
                }
                closeFzModal("fz-study-modal");
                if (FZ.openId) fzRenderStudy(); else renderFzList();
            } catch (e) { err("Could not save: " + (e.message || e)); }
            finally { btn.disabled = false; btn.textContent = "Save"; }
        }
        function fzDeleteStudy(id) {
            const s = fzStudy(id); if (!s) return;
            if (!fzCan("delete")) { showToast("Your role does not allow deleting feasibility studies.", "amber"); return; }
            askConfirm(`Delete the feasibility study ${s.code} “${s.name}” with its documents, comments, decisions and notes? This cannot be undone.`, () => {
                fzWrite({ [`feasibility/${id}`]: null, [`feasibilityDocs/${id}`]: null }, "Delete", `Deleted feasibility study ${s.code} ${s.name}`, s.code).then(() => {
                    if (FZ.openId === id) fzBack(true); else renderFzList();
                    showToast("Feasibility study deleted.");
                });
            });
        }

        // ---------- one study ----------
        function fzOpen(id) {
            if (!fzStudy(id)) return;
            const go = () => { FZ.openId = id; const s = fzStudy(); FZ.ver = s.currentVer; FZ.editing = false; FZ.dirty = false; FZ.pending = null; FZ.activeCid = null;
                FZ.tab = firstVisibleTab("feasibility", FZ.tab || "document", FZ_TABS.map(t => t.key)); fzWatchContent(); fzRenderStudy(); window.scrollTo({ top: 0 }); };
            if (FZ.dirty) return askConfirm("Your edits to the document are not saved. Leave without saving?", go, { title: "Unsaved changes", okLabel: "Leave without saving" }); go();
        }
        function fzBack(force) {
            const go = () => { if (FZ.docUnsub) { FZ.docUnsub(); FZ.docUnsub = null; } FZ.openId = null; FZ.editing = false; FZ.dirty = false; FZ.pending = null; fzShowList(); };
            if (FZ.dirty && !force) return askConfirm("Your edits to the document are not saved. Leave without saving?", go, { title: "Unsaved changes", okLabel: "Leave without saving" }); go();
        }
        function fzSetTab(t) {
            const go = () => { if (FZ.editing && FZ.dirty) { FZ.editing = false; FZ.dirty = false; } FZ.editing = false; FZ.tab = t; FZ.pending = null; fzRenderStudy(); };
            if (FZ.dirty) return askConfirm("Your edits to the document are not saved. Switch tab without saving?", go, { title: "Unsaved changes", okLabel: "Leave without saving" }); go();
        }
        function fzSetVer(ver) {
            const go = () => { FZ.ver = ver; FZ.editing = false; FZ.dirty = false; FZ.pending = null; FZ.activeCid = null; fzWatchContent(); fzRenderStudy(); };
            if (FZ.dirty) return askConfirm("Your edits to the document are not saved. Switch version without saving?", go, { title: "Unsaved changes", okLabel: "Leave without saving" }); go();
        }
        function fzFlow(status) {
            const steps = ["Open", "Pending BS", "Pending AXIOM", "In-Progress", "Decision"];
            const end = ["Approved", "Rejected", "Cancelled"].includes(status);
            const i = end ? 4 : steps.indexOf(status);
            return `<div class="fz-flow">${steps.map((x, k) => `<div class="fz-fl ${k < i ? "done" : k === i ? (end ? (status === "Approved" ? "end-ok" : "end-no") : "cur") : ""}"><i></i>${k === 4 && end ? fzE(status) : fzE(x)}</div>`).join("")}</div>`;
        }
        function fzRenderStudy(fromRemote) {
            const s = fzStudy(); const box = document.getElementById("fz-study-view");
            if (!s) { fzBack(true); if (fromRemote) showToast("This feasibility study was deleted by someone else.", "amber"); return; }
            if (fromRemote && FZ.tab === "document" && (FZ.editing || FZ.pending)) { fzRenderSide(); return; } // keep the editor and the open comment form as they are
            document.getElementById("fz-list-view").classList.add("hidden"); box.classList.remove("hidden");
            if (!(s.versions || {})[FZ.ver]) { FZ.ver = s.currentVer; fzWatchContent(); }
            const vers = fzVersions(s), v = (s.versions || {})[FZ.ver] || {}, isCur = FZ.ver === s.currentVer;
            const cs = fzComments(s, FZ.ver), answered = cs.filter(c => c.ax && c.ax.resp).length;
            const tabs = FZ_TABS.filter(t => tabVisible("feasibility", t.key));
            if (!tabs.some(t => t.key === FZ.tab)) FZ.tab = (tabs[0] || FZ_TABS[0]).key;
            box.innerHTML = `
                <div class="flex items-center gap-2"><button type="button" class="fz-btn" onclick="fzBack()"><i class="fa-solid fa-arrow-left"></i> All feasibility studies</button></div>
                <div class="bg-white rounded-2xl border border-slate-200 p-5">
                    <div class="flex flex-wrap items-start gap-3">
                        <div class="flex-1 min-w-[280px]"><div class="text-xs text-slate-500 font-bold">${fzE(s.code)}</div><h2 class="text-xl font-extrabold text-slate-900">${fzE(s.name)}</h2>
                            <div class="text-xs text-slate-500 mt-1 flex flex-wrap gap-x-3 gap-y-1"><span>FS start <b class="text-slate-700">${fzE(fzDay(s.startDate))}</b></span><span>FS completion <b class="text-slate-700">${fzE(fzDay(s.endDate)) || "—"}</b></span>${s.owner ? `<span>Owner <b class="text-slate-700">${fzE(s.owner)}</b></span>` : ""}<span>Document <b class="text-slate-700">${fzE(v.fileName || "")}</b> (v${fzE(v.n)})</span></div>
                            ${s.description ? `<div class="text-sm text-slate-600 mt-2 whitespace-pre-line">${fzE(s.description)}</div>` : ""}</div>
                        <div class="flex flex-wrap items-center gap-2">
                            ${fzCan("edit") ? `<select class="fz-in" style="width:auto;font-weight:700" onchange="fzSetStatus(this.value)" title="FS Status">${FZ_STATUSES.map(x => `<option ${x === (s.status || "Open") ? "selected" : ""}>${x}</option>`).join("")}</select>` : fzPill(s.status)}
                            <select class="fz-in" style="width:auto" onchange="fzSetVer(this.value)" title="Document version">${vers.map(x => `<option value="${x.id}" ${x.id === FZ.ver ? "selected" : ""}>Version ${fzE(x.n)}${x.id === s.currentVer ? " (current)" : ""}</option>`).join("")}</select>
                            <button type="button" class="fz-btn" onclick="fzDownloadMenu(this)"><i class="fa-solid fa-download"></i> Word</button>
                            ${fzCan("edit") ? '<button type="button" class="fz-btn" onclick="openFzVersionModal()"><i class="fa-solid fa-upload"></i> New version</button>' : ""}
                            ${fzCan("edit") ? `<button type="button" class="fz-btn" onclick="openFzStudyModal('${s.id}')"><i class="fa-solid fa-pen"></i> Details</button>` : ""}
                        </div>
                    </div>
                    ${fzFlow(s.status || "Open")}
                    ${!isCur ? `<div class="mt-3 text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">You are looking at an earlier version (v${fzE(v.n)}). It can be read and downloaded; edits and new comments go on the current version.</div>` : ""}
                </div>
                <div class="fz-tabs">${tabs.map(t => `<button type="button" class="fz-tab ${t.key === FZ.tab ? "on" : ""}" onclick="fzSetTab('${t.key}')">${fzE(t.label)}${t.key === "document" ? ` <span class="fz-chip">${cs.length}</span>` : t.key === "axiom" ? ` <span class="fz-chip">${answered}/${cs.length}</span>` : ""}</button>`).join("")}</div>
                <div id="fz-tab-body"></div>`;
            if (FZ.tab === "document") fzRenderDocTab();
            else if (FZ.tab === "axiom") fzRenderAxTab();
            else if (FZ.tab === "decision") fzRenderDecisionTab();
            else fzRenderHistory();
        }
        function fzSetStatus(status) {
            const s = fzStudy(); if (!s || !fzCan("edit") || status === (s.status || "Open")) return;
            fzWrite({ [`feasibility/${s.id}/status`]: status, [`feasibility/${s.id}/updatedAt`]: fzNow(), [`feasibility/${s.id}/updatedBy`]: fzUser(), ...fzLog(s.id, `Status ${s.status || "Open"} → ${status}`) },
                "Update", `${s.code}: status ${s.status || "Open"} → ${status}`, s.code).then(() => { showToast("Status set to " + status + "."); fzRenderStudy(); });
        }

        // ---------- document tab: editor + BioSenses comments ----------
        function fzRenderDocTab() {
            const s = fzStudy(), isCur = FZ.ver === s.currentVer;
            const canEditDoc = fzCan("edit") && isCur;
            const tb = (cmd, icon, title, arg) => `<button type="button" class="fz-tb" title="${title}" onmousedown="event.preventDefault()" onclick="fzCmd('${cmd}'${arg ? `,'${arg}'` : ""})">${icon}</button>`;
            document.getElementById("fz-tab-body").innerHTML = `<div class="fz-ws">
                <div>
                    <div id="fz-banner"></div>
                    ${FZ.editing ? `<div class="fz-toolbar">
                        ${tb("bold", "<b>B</b>", "Bold")}${tb("italic", "<i>I</i>", "Italic")}${tb("underline", "<u>U</u>", "Underline")}<span class="fz-sep"></span>
                        ${tb("formatBlock", "H2", "Heading", "H2")}${tb("formatBlock", "H3", "Sub-heading", "H3")}${tb("formatBlock", "¶", "Normal text", "P")}<span class="fz-sep"></span>
                        ${tb("insertUnorderedList", "•", "Bulleted list")}${tb("insertOrderedList", "1.", "Numbered list")}${tb("removeFormat", "<s>T</s>", "Clear formatting")}<span class="fz-sep"></span>
                        ${tb("undo", "↶", "Undo")}${tb("redo", "↷", "Redo")}<span style="flex:1"></span>
                        <span id="fz-dirty" class="fz-dirty">${FZ.dirty ? "Unsaved changes" : ""}</span>
                        <button type="button" class="fz-btn fz-btn-sm" onclick="fzCancelEdit()">Cancel</button>
                        <button type="button" class="fz-btn fz-btn-p fz-btn-sm" id="fz-save-doc" onclick="fzSaveDoc()"><i class="fa-solid fa-floppy-disk"></i> Save document</button></div>`
                    : `<div class="flex flex-wrap items-center gap-2 mb-2"><span class="fz-small fz-muted">${fzSide("bs") && isCur ? "Select text in the document to comment on it." : "The document as reviewed in the Hub."}${FZ.content && FZ.content.editedAt ? ` · Last saved ${fzE(fzDateTime(FZ.content.editedAt))} by ${fzE(FZ.content.editedBy || "")}` : ""}</span><span style="flex:1"></span>
                        ${canEditDoc ? '<button type="button" class="fz-btn fz-btn-p fz-btn-sm" onclick="fzStartEdit()"><i class="fa-solid fa-pen-to-square"></i> Edit document</button>' : ""}</div>`}
                    <div id="fz-doc" class="fz-doc ${FZ.editing ? "" : "fz-ro"}" ${FZ.editing ? 'contenteditable="true" spellcheck="true"' : ""}></div>
                </div>
                <div class="fz-side" id="fz-side"></div></div>`;
            fzRenderDoc(); fzRenderSide();
        }
        function fzRenderDoc() {
            const el = document.getElementById("fz-doc"); if (!el) return;
            if (!FZ.content) { el.innerHTML = '<p class="fz-muted">Loading the document…</p>'; return; }
            el.innerHTML = fzClean(FZ.content.html || "") || '<p class="fz-muted">This document has no text.</p>';
            fzDecorate(); fzPaintBanner();
            el.oninput = () => { if (!FZ.dirty) { FZ.dirty = true; const d = document.getElementById("fz-dirty"); if (d) d.textContent = "Unsaved changes"; } };
            el.onpaste = (e) => {
                if (!FZ.editing) return;
                const cd = e.clipboardData; if (!cd) return;
                e.preventDefault();
                const html = cd.getData("text/html"), txt = cd.getData("text/plain");
                document.execCommand("insertHTML", false, html ? fzClean(html).replace(/<span class="fz-cm" data-cid="[^"]*">/g, "<span>") : fzE(txt).replace(/\n/g, "<br>"));
            };
            el.onmouseup = el.onkeyup = () => setTimeout(fzSelectionChanged, 0);
            el.onclick = (e) => { const m = e.target.closest && e.target.closest(".fz-cm"); if (m) fzActivate(m.getAttribute("data-cid"), "doc"); };
        }
        // Numbers, colours and the active highlight are added for the screen only; they are removed again before saving.
        function fzDecorate() {
            const el = document.getElementById("fz-doc"); if (!el) return;
            const s = fzStudy(), cs = {}; fzComments(s, FZ.ver).forEach(c => { cs[c.id] = c; });
            const groups = {};
            el.querySelectorAll(".fz-cm").forEach(m => { const c = cs[m.getAttribute("data-cid")]; if (!c) { m.classList.add("fz-orphan"); return; } (groups[c.id] = groups[c.id] || []).push(m);
                m.classList.toggle("fz-res", !!c.resolved); m.classList.toggle("fz-act", c.id === FZ.activeCid); m.title = `#${c.n} ${c.type || ""}: ${c.text || ""}`; });
            Object.keys(groups).forEach(id => { const last = groups[id][groups[id].length - 1]; const sup = document.createElement("sup"); sup.className = "fz-n"; sup.setAttribute("contenteditable", "false"); sup.textContent = cs[id].n; sup.style.cssText = "font:700 10px Inter,Arial;color:#b45309;margin-left:1px;user-select:none"; last.appendChild(sup); });
        }
        function fzDocHtml() {
            const el = document.getElementById("fz-doc"); if (!el) return "";
            const c = el.cloneNode(true); c.querySelectorAll("sup.fz-n").forEach(x => x.remove());
            return fzClean(c.innerHTML);
        }
        function fzPaintBanner() {
            const b = document.getElementById("fz-banner"); if (!b) return;
            b.innerHTML = FZ.remoteNewer ? `<div class="mb-2 text-xs font-bold text-amber-900 bg-amber-50 border border-amber-300 rounded-lg px-3 py-2 flex items-center gap-2">${fzE(FZ.remoteNewer.editedBy || "Someone")} saved a newer copy of this document at ${fzE(fzDateTime(FZ.remoteNewer.editedAt))}. <span style="flex:1"></span><button type="button" class="fz-btn fz-btn-sm" onclick="fzReloadRemote()">Load their copy (drops your edits)</button></div>` : "";
        }
        function fzReloadRemote() { if (!FZ.remoteNewer) return; FZ.content = FZ.remoteNewer; FZ.baseRev = FZ.content.rev || 0; FZ.remoteNewer = false; FZ.dirty = false; FZ.editing = false; fzRenderStudy(); }
        function fzStartEdit() { if (!fzCan("edit")) return; FZ.editing = true; FZ.dirty = false; FZ.pending = null; fzRenderStudy(); const el = document.getElementById("fz-doc"); if (el) el.focus(); }
        function fzCancelEdit() { const go = () => { FZ.editing = false; FZ.dirty = false; fzRenderStudy(); }; if (FZ.dirty) return askConfirm("Drop your unsaved edits to the document?", go, { title: "Unsaved changes", okLabel: "Drop edits" }); go(); }
        function fzCmd(cmd, arg) { const el = document.getElementById("fz-doc"); if (!el || !FZ.editing) return; el.focus(); document.execCommand(cmd, false, arg || null); FZ.dirty = true; const d = document.getElementById("fz-dirty"); if (d) d.textContent = "Unsaved changes"; }
        // Save the document (and, when given, comment changes in the same write) — refuses to overwrite a newer copy silently.
        async function fzSaveContent(extra, auditAction, auditDetail) {
            const s = fzStudy(); const html = fzDocHtml();
            const path = `feasibilityDocs/${s.id}/${FZ.ver}/content`;
            let remoteRev = FZ.baseRev;
            try { const snap = await db.ref(path + "/rev").once("value"); remoteRev = (snap && snap.val()) || 0; } catch (e) { /* offline: keep local */ }
            const write = () => { const rev = Math.max(remoteRev, FZ.baseRev) + 1; const at = fzNow();
                const u = { [path]: { html, rev, editedAt: at, editedBy: fzUser() }, [`feasibility/${s.id}/updatedAt`]: at, [`feasibility/${s.id}/updatedBy`]: fzUser(), ...(extra || {}) };
                return fzWrite(u, auditAction, auditDetail, s.code).then(() => { FZ.baseRev = rev; FZ.dirty = false; FZ.remoteNewer = false; }); };
            if (remoteRev !== FZ.baseRev) return new Promise((res, rej) => askConfirm("Someone else saved this document after you opened it. Save your copy over theirs?", () => write().then(res, rej), { title: "Newer copy saved by someone else", okLabel: "Save over it" }));
            return write();
        }
        function fzSaveDoc() {
            const s = fzStudy();
            fzSaveContent(fzLog(s.id, `Edited the document (v${((s.versions || {})[FZ.ver] || {}).n})`), "Update", `${s.code}: edited the feasibility document`)
                .then(() => { FZ.editing = false; showToast("Document saved."); fzRenderStudy(); })
                .catch(() => {});
        }

        // ---------- selecting text and commenting ----------
        function fzSelectionChanged() {
            if (!fzSide("bs") || FZ.ver !== fzStudy().currentVer) return;
            const el = document.getElementById("fz-doc"), sel = window.getSelection();
            if (!el || !sel || sel.rangeCount === 0 || sel.isCollapsed) return;
            const range = sel.getRangeAt(0);
            if (!el.contains(range.commonAncestorContainer)) return;
            const quote = String(sel.toString() || range.toString()).replace(/\s+/g, " ").trim(); // paragraph breaks become spaces
            if (!quote) return;
            FZ.pending = { range: range.cloneRange(), quote: quote.length > 300 ? quote.slice(0, 297) + "…" : quote };
            fzRenderSide();
            const t = document.getElementById("fz-new-text"); if (t) t.focus({ preventScroll: true });
        }
        // Wrap the selected text in comment marks (one mark per piece of text, so it works across paragraphs).
        function fzWrapRange(range, cid) {
            const root = document.getElementById("fz-doc"), texts = [];
            const walker = document.createTreeWalker(range.commonAncestorContainer.nodeType === 3 ? range.commonAncestorContainer.parentNode : range.commonAncestorContainer, NodeFilter.SHOW_TEXT);
            let n; while ((n = walker.nextNode())) { if (range.intersectsNode(n) && n.nodeValue.trim() && root.contains(n) && !(n.parentNode.closest && n.parentNode.closest("sup.fz-n"))) texts.push(n); }
            let count = 0;
            texts.forEach(t => {
                let start = t === range.startContainer ? range.startOffset : 0, end = t === range.endContainer ? range.endOffset : t.nodeValue.length;
                if (end <= start) return;
                let node = t;
                if (start > 0) { node = node.splitText(start); end -= start; }
                if (end < node.nodeValue.length) node.splitText(end);
                const span = document.createElement("span"); span.className = "fz-cm"; span.setAttribute("data-cid", cid);
                node.parentNode.insertBefore(span, node); span.appendChild(node); count++;
            });
            return count;
        }
        function fzAddComment() {
            const s = fzStudy(); if (!FZ.pending || !fzSide("bs")) return;
            const text = String(document.getElementById("fz-new-text").value || "").trim(), type = document.getElementById("fz-new-type").value;
            const err = document.getElementById("fz-new-err");
            if (!text) { err.textContent = "Write the comment."; return; }
            const cid = fzId("c");
            if (!fzWrapRange(FZ.pending.range, cid)) { err.textContent = "That selection cannot hold a comment. Select some text again."; return; }
            const n = Math.max(0, ...fzComments(s).map(c => c.n || 0)) + 1;
            const c = { n, ver: FZ.ver, quote: FZ.pending.quote, type, text, by: fzUser(), at: fzNow(), resolved: false };
            FZ.pending = null; window.getSelection().removeAllRanges();
            fzSaveContent({ [`feasibility/${s.id}/comments/${cid}`]: c, ...fzLog(s.id, `Comment #${n} (${type}) added`) }, "Create", `${s.code}: BioSenses comment #${n} added`)
                .then(() => { FZ.activeCid = cid; if (FZ.editing) { fzDecorate(); fzRenderSide(); } else fzRenderStudy(); showToast(`Comment #${n} added.`); })
                .catch(() => fzRenderStudy());
        }
        function fzCancelNew() { FZ.pending = null; fzRenderSide(); }
        function fzActivate(cid, from) {
            FZ.activeCid = cid;
            if (FZ.tab !== "document") { FZ.tab = "document"; fzRenderStudy(); }
            document.querySelectorAll("#fz-doc .fz-cm").forEach(m => m.classList.toggle("fz-act", m.getAttribute("data-cid") === cid));
            document.querySelectorAll("#fz-side .fz-card[data-cid]").forEach(c => c.classList.toggle("on", c.getAttribute("data-cid") === cid));
            const mark = document.querySelector(`#fz-doc .fz-cm[data-cid="${cid}"]`), card = document.querySelector(`#fz-side .fz-card[data-cid="${cid}"]`);
            if (from !== "doc" && mark) mark.scrollIntoView({ block: "center", behavior: "smooth" });
            if (from !== "side" && card) card.scrollIntoView({ block: "nearest", behavior: "smooth" });
        }
        function fzRenderSide() {
            const side = document.getElementById("fz-side"); if (!side) return;
            const s = fzStudy(), cs = fzComments(s, FZ.ver), isCur = FZ.ver === s.currentVer, bs = fzSide("bs") && isCur;
            const marked = new Set(Array.from(document.querySelectorAll("#fz-doc .fz-cm")).map(m => m.getAttribute("data-cid")));
            const typeOpts = (sel) => FZ_COMMENT_TYPES.map(t => `<option ${t === sel ? "selected" : ""}>${t}</option>`).join("");
            side.innerHTML = `<div class="flex items-center gap-2 mb-2"><b class="text-sm">BioSenses comments</b><span class="fz-chip">${cs.length}</span><span style="flex:1"></span><span class="fz-small fz-muted">${cs.filter(c => c.resolved).length} resolved</span></div>
                ${FZ.pending ? `<div class="fz-new"><div class="fz-small fz-muted">New comment on: <i>“${fzE(FZ.pending.quote)}”</i></div>
                    <select id="fz-new-type" class="fz-in" style="margin:8px 0">${typeOpts("Major")}</select>
                    <textarea id="fz-new-text" rows="3" class="fz-in" placeholder="Your comment"></textarea><div id="fz-new-err" class="fz-small" style="color:#be123c;margin-top:4px"></div>
                    <div class="flex gap-2 justify-end mt-2"><button type="button" class="fz-btn fz-btn-sm" onclick="fzCancelNew()">Cancel</button><button type="button" class="fz-btn fz-btn-p fz-btn-sm" id="fz-new-add" onclick="fzAddComment()">Add comment</button></div></div>`
                : bs ? `<div class="fz-small fz-muted mb-2">Select text in the document, then write your comment here.</div>` : ""}
                ${cs.map(c => `<div class="fz-card ${c.id === FZ.activeCid ? "on" : ""}" data-cid="${c.id}" onclick="if(!event.target.closest('button,textarea,select'))fzActivate('${c.id}','side')">
                    <div class="flex items-center gap-2 fz-small"><b>#${fzE(c.n)}</b><span class="fz-chip fz-chip-${fzE(c.type)}">${fzE(c.type)}</span><span class="fz-muted">${fzE(c.by)} · ${fzE(fzDate(c.at))}</span>${c.resolved ? '<span class="fz-chip" style="background:#dcfce7;color:#15803d">Resolved</span>' : ""}<span style="flex:1"></span>
                        ${bs ? `<button type="button" class="fz-btn fz-btn-sm" title="${c.resolved ? "Reopen" : "Mark resolved"}" onclick="fzToggleResolved('${c.id}')">${c.resolved ? "↺" : "✓"}</button><button type="button" class="fz-btn fz-btn-sm" title="Edit" onclick="fzEditComment('${c.id}')">✎</button><button type="button" class="fz-btn fz-btn-sm fz-btn-r" title="Delete" onclick="fzDeleteComment('${c.id}')">🗑</button>` : ""}</div>
                    <div class="fz-quote ${marked.has(c.id) || !document.getElementById("fz-doc") ? "" : "gone"}" title="${marked.has(c.id) ? "" : "This text was removed from the document"}">“${fzE(c.quote)}”</div>
                    <div class="text-sm whitespace-pre-line" id="fz-ct-${c.id}">${fzE(c.text)}</div>
                    ${c.ax && c.ax.resp ? `<div class="fz-ax"><div class="flex items-center gap-2 fz-small"><b style="color:#6d28d9">AXIOM</b><span class="fz-chip">${fzE(c.ax.resp)}</span><span class="fz-muted">${fzE(c.ax.by)} · ${fzE(fzDate(c.ax.at))}</span></div><div class="whitespace-pre-line mt-1">${fzE(c.ax.text || "")}</div></div>` : ""}
                </div>`).join("") || (FZ.pending ? "" : '<div class="fz-small fz-muted">No comments on this version yet.</div>')}`;
        }
        function fzEditComment(cid) {
            const s = fzStudy(), c = (s.comments || {})[cid]; if (!c || !fzSide("bs")) return;
            const box = document.getElementById("fz-ct-" + cid);
            box.innerHTML = `<select id="fz-ec-type-${cid}" class="fz-in" style="margin:4px 0">${FZ_COMMENT_TYPES.map(t => `<option ${t === c.type ? "selected" : ""}>${t}</option>`).join("")}</select><textarea id="fz-ec-${cid}" rows="3" class="fz-in">${fzE(c.text)}</textarea>
                <div class="flex gap-2 justify-end mt-1"><button type="button" class="fz-btn fz-btn-sm" onclick="fzRenderSide()">Cancel</button><button type="button" class="fz-btn fz-btn-p fz-btn-sm" onclick="fzSaveCommentEdit('${cid}')">Save</button></div>`;
        }
        function fzSaveCommentEdit(cid) {
            const s = fzStudy(), c = (s.comments || {})[cid]; const text = String(document.getElementById("fz-ec-" + cid).value || "").trim(), type = document.getElementById("fz-ec-type-" + cid).value;
            if (!text) { showToast("The comment cannot be empty.", "amber"); return; }
            fzWrite({ [`feasibility/${s.id}/comments/${cid}/text`]: text, [`feasibility/${s.id}/comments/${cid}/type`]: type, [`feasibility/${s.id}/comments/${cid}/editedAt`]: fzNow(), ...fzLog(s.id, `Comment #${c.n} edited`) }, "Update", `${s.code}: comment #${c.n} edited`).then(() => { fzRenderSide(); fzDecorateRefresh(); });
        }
        function fzToggleResolved(cid) {
            const s = fzStudy(), c = (s.comments || {})[cid]; if (!c || !fzSide("bs")) return;
            const r = !c.resolved;
            fzWrite({ [`feasibility/${s.id}/comments/${cid}/resolved`]: r, [`feasibility/${s.id}/comments/${cid}/resolvedBy`]: r ? fzUser() : "", [`feasibility/${s.id}/comments/${cid}/resolvedAt`]: r ? fzNow() : "", ...fzLog(s.id, `Comment #${c.n} ${r ? "resolved" : "reopened"}`) },
                "Update", `${s.code}: comment #${c.n} ${r ? "resolved" : "reopened"}`).then(() => { fzRenderSide(); fzDecorateRefresh(); });
        }
        function fzDecorateRefresh() { const el = document.getElementById("fz-doc"); if (!el) return; el.querySelectorAll("sup.fz-n").forEach(x => x.remove()); fzDecorate(); }
        function fzDeleteComment(cid) {
            const s = fzStudy(), c = (s.comments || {})[cid]; if (!c || !fzSide("bs")) return;
            askConfirm(`Delete comment #${c.n}${c.ax && c.ax.resp ? " and AXIOM's feedback on it" : ""}?`, () => {
                document.querySelectorAll(`#fz-doc .fz-cm[data-cid="${cid}"]`).forEach(m => { m.querySelectorAll("sup.fz-n").forEach(x => x.remove()); m.replaceWith(...Array.from(m.childNodes)); });
                fzSaveContent({ [`feasibility/${s.id}/comments/${cid}`]: null, ...fzLog(s.id, `Comment #${c.n} deleted`) }, "Delete", `${s.code}: comment #${c.n} deleted`)
                    .then(() => { if (FZ.editing) fzRenderSide(); else fzRenderStudy(); });
            });
        }

        // ---------- AXIOM review ----------
        function fzRenderAxTab() {
            const s = fzStudy(), all = fzComments(s, FZ.ver), ax = fzSide("ax") && FZ.ver === s.currentVer;
            const list = all.filter(c => !FZ.axFilter || (FZ.axFilter === "open" ? !(c.ax && c.ax.resp) : !!(c.ax && c.ax.resp)));
            const ansN = all.filter(c => c.ax && c.ax.resp).length;
            document.getElementById("fz-tab-body").innerHTML = `
                <div class="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center gap-3 mb-4"><div><b>BioSenses comments for AXIOM</b><div class="fz-small fz-muted">${ax ? "Give your response and feedback on each comment. BioSenses sees them next to their comments." : "AXIOM's responses to the BioSenses comments."}</div></div><span style="flex:1"></span>
                    <select class="fz-in" style="width:auto" onchange="FZ.axFilter=this.value;fzRenderAxTab()"><option value="">All comments (${all.length})</option><option value="open" ${FZ.axFilter === "open" ? "selected" : ""}>Not answered (${all.length - ansN})</option><option value="done" ${FZ.axFilter === "done" ? "selected" : ""}>Answered (${ansN})</option></select></div>
                ${list.map(c => { const a = c.ax || {}; return `<div class="bg-white rounded-2xl border border-slate-200 p-4 mb-3"><div class="fz-grid2">
                    <div><div class="flex items-center gap-2 fz-small"><b>#${fzE(c.n)}</b><span class="fz-chip fz-chip-${fzE(c.type)}">${fzE(c.type)}</span><span class="fz-muted">BioSenses · ${fzE(c.by)} · ${fzE(fzDate(c.at))}</span>${c.resolved ? '<span class="fz-chip" style="background:#dcfce7;color:#15803d">Resolved</span>' : ""}</div>
                        <div class="fz-quote">“${fzE(c.quote)}” <a href="#" onclick="event.preventDefault();fzActivate('${c.id}')" style="color:#0f766e;font-style:normal;font-weight:700">show in document</a></div><div class="text-sm whitespace-pre-line">${fzE(c.text)}</div></div>
                    <div id="fz-axbox-${c.id}">${a.resp ? fzAxView(c, ax) : ax ? fzAxForm(c) : '<div class="fz-small fz-muted">Not answered by AXIOM yet.</div>'}</div></div></div>`; }).join("") || `<div class="bg-white rounded-2xl border border-slate-200 p-8 text-center fz-muted">${all.length ? "No comment matches the filter." : "BioSenses has not added comments to this version yet."}</div>`}`;
        }
        function fzAxView(c, canEdit) { const a = c.ax; return `<div class="fz-ax"><div class="flex items-center gap-2 fz-small"><b style="color:#6d28d9">AXIOM feedback</b><span class="fz-chip">${fzE(a.resp)}</span><span style="flex:1"></span><span class="fz-muted">${fzE(a.by)} · ${fzE(fzDateTime(a.at))}</span>${canEdit ? `<button type="button" class="fz-btn fz-btn-sm" onclick="document.getElementById('fz-axbox-${c.id}').innerHTML=fzAxForm(fzStudy().comments['${c.id}']?Object.assign({id:'${c.id}'},fzStudy().comments['${c.id}']):null)">✎</button>` : ""}</div><div class="whitespace-pre-line mt-1 text-sm">${fzE(a.text || "")}</div></div>`; }
        function fzAxForm(c) { if (!c) return ""; const a = c.ax || {}; return `<label class="block text-[11px] font-bold text-slate-600 mb-1">AXIOM response *</label><select id="fz-axr-${c.id}" class="fz-in" style="width:auto;margin-bottom:6px"><option value="">Choose…</option>${FZ_AX_RESPONSES.map(r => `<option ${r === a.resp ? "selected" : ""}>${r}</option>`).join("")}</select>
            <textarea id="fz-axt-${c.id}" rows="3" class="fz-in" placeholder="Your feedback on this comment">${fzE(a.text || "")}</textarea><div class="flex justify-end mt-2"><button type="button" class="fz-btn fz-btn-p fz-btn-sm" onclick="fzSaveAx('${c.id}')">Save feedback</button></div>`; }
        function fzSaveAx(cid) {
            const s = fzStudy(), c = (s.comments || {})[cid]; if (!c || !fzSide("ax")) return;
            const resp = document.getElementById("fz-axr-" + cid).value, text = String(document.getElementById("fz-axt-" + cid).value || "").trim();
            if (!resp) { showToast("Choose AXIOM's response.", "amber"); return; }
            fzWrite({ [`feasibility/${s.id}/comments/${cid}/ax`]: { resp, text, by: fzUser(), at: fzNow() }, ...fzLog(s.id, `AXIOM feedback on comment #${c.n}: ${resp}`) }, "Update", `${s.code}: AXIOM feedback on comment #${c.n} (${resp})`)
                .then(() => { showToast("Feedback saved."); fzRenderStudy(); });
        }

        // ---------- decisions and overall notes ----------
        function fzRenderDecisionTab() {
            const s = fzStudy(), d = s.decisions || {};
            const box = (side, title) => { const x = d[side] || {}, can = fzSide(side); return `<div class="bg-white rounded-2xl border border-slate-200 p-5"><h4 class="font-extrabold text-slate-900 mb-3">${title}</h4>
                ${x.decision ? `<div class="flex flex-wrap items-center gap-2 mb-2"><span class="fz-pill fz-st-${x.decision}">${x.decision === "Approved" ? "✓ Approved" : "✗ Rejected"}</span><span class="fz-small fz-muted">${fzE(x.by)} · ${fzE(fzDateTime(x.at))}</span></div>${x.note ? `<div class="text-sm whitespace-pre-line">“${fzE(x.note)}”</div>` : ""}` : '<div class="fz-small fz-muted mb-2">Not decided yet.</div>'}
                ${can ? `<div class="mt-3" id="fz-dec-${side}">${x.decision ? `<button type="button" class="fz-btn fz-btn-sm" onclick="fzDecisionForm('${side}')">Change decision</button>` : fzDecisionFormHtml(side)}</div>` : ""}</div>`; };
            const notes = fzList(s.notes).sort((a, b) => String(a.at).localeCompare(String(b.at)));
            const sides = [fzSide("bs") && "BioSenses", fzSide("ax") && "AXIOM"].filter(Boolean);
            document.getElementById("fz-tab-body").innerHTML = `<div class="fz-grid2">${box("bs", "BioSenses decision")}${box("ax", "AXIOM decision")}</div>
                <div class="bg-white rounded-2xl border border-slate-200 p-5 mt-4"><div class="flex items-center gap-2 mb-2"><h4 class="font-extrabold text-slate-900">Overall notes</h4><span style="flex:1"></span><span class="fz-small fz-muted">Shared by BioSenses and AXIOM</span></div>
                    ${notes.map(n => `<div class="py-2" style="border-bottom:1px solid #f1f5f9"><div class="fz-small"><b>${fzE(n.by)}</b> <span class="fz-chip">${fzE(n.side)}</span> <span class="fz-muted">${fzE(fzDateTime(n.at))}</span>${n.by === fzUser() || isSuperAdmin() ? ` <a href="#" class="fz-muted" onclick="event.preventDefault();fzDeleteNote('${n.id}')">delete</a>` : ""}</div><div class="text-sm whitespace-pre-line">${fzE(n.text)}</div></div>`).join("") || '<div class="fz-small fz-muted">No notes yet.</div>'}
                    ${sides.length ? `<textarea id="fz-note-text" rows="2" class="fz-in" style="margin-top:10px" placeholder="Add a note…"></textarea><div class="flex items-center justify-end gap-2 mt-2">${sides.length > 1 ? `<select id="fz-note-side" class="fz-in" style="width:auto">${sides.map(x => `<option>${x}</option>`).join("")}</select>` : `<span class="fz-small fz-muted">as ${sides[0]}</span>`}<button type="button" class="fz-btn fz-btn-p fz-btn-sm" onclick="fzAddNote()">Add note</button></div>` : ""}
                </div>
                <div class="fz-small fz-muted mt-3">The FS Status is set by hand at the top of the page; the decisions above do not change it.</div>`;
        }
        function fzDecisionFormHtml(side) { return `<label class="block text-[11px] font-bold text-slate-600 mb-1">Decision note</label><textarea id="fz-dn-${side}" rows="3" class="fz-in" placeholder="Reason or conditions"></textarea>
            <div class="flex items-center gap-2 mt-2"><button type="button" class="fz-btn fz-btn-r" onclick="fzDecide('${side}','Rejected')"><i class="fa-solid fa-xmark"></i> Reject FS</button><span style="flex:1"></span><button type="button" class="fz-btn fz-btn-g" onclick="fzDecide('${side}','Approved')"><i class="fa-solid fa-check"></i> Approve FS</button></div>`; }
        function fzDecisionForm(side) { document.getElementById("fz-dec-" + side).innerHTML = fzDecisionFormHtml(side); }
        function fzDecide(side, decision) {
            const s = fzStudy(); if (!fzSide(side)) return;
            const note = String(document.getElementById("fz-dn-" + side).value || "").trim(), who = side === "bs" ? "BioSenses" : "AXIOM";
            if (decision === "Rejected" && !note) { showToast("Please write the reason for rejecting.", "amber"); return; }
            askConfirm(`${decision === "Approved" ? "Approve" : "Reject"} ${s.code} for ${who}?`, () => {
                fzWrite({ [`feasibility/${s.id}/decisions/${side}`]: { decision, note, by: fzUser(), at: fzNow() }, ...fzLog(s.id, `${who} decision: ${decision}${note ? " — " + note : ""}`) }, "Update", `${s.code}: ${who} ${decision.toLowerCase()} the feasibility study`, s.code)
                    .then(() => { showToast(`${who} decision saved: ${decision}.`); fzRenderStudy(); });
            }, { title: `${who} decision`, okLabel: decision === "Approved" ? "Approve" : "Reject", danger: decision !== "Approved" });
        }
        function fzAddNote() {
            const s = fzStudy(); const text = String(document.getElementById("fz-note-text").value || "").trim();
            const sel = document.getElementById("fz-note-side"); const side = sel ? sel.value : (fzSide("bs") ? "BioSenses" : "AXIOM");
            if (!text) { showToast("Write the note first.", "amber"); return; }
            fzWrite({ [`feasibility/${s.id}/notes/${fzId("n")}`]: { text, side, by: fzUser(), at: fzNow() }, ...fzLog(s.id, `${side} note added`) }, "Create", `${s.code}: overall note added`).then(() => fzRenderStudy());
        }
        function fzDeleteNote(nid) {
            const s = fzStudy(); askConfirm("Delete this note?", () => fzWrite({ [`feasibility/${s.id}/notes/${nid}`]: null, ...fzLog(s.id, "A note was deleted") }, "Delete", `${s.code}: overall note deleted`).then(() => fzRenderStudy()));
        }
        function fzRenderHistory() {
            const s = fzStudy(), log = fzList(s.log).sort((a, b) => String(b.at).localeCompare(String(a.at)));
            const vers = fzVersions(s).slice().reverse();
            document.getElementById("fz-tab-body").innerHTML = `<div class="fz-grid2"><div class="bg-white rounded-2xl border border-slate-200 p-5"><h4 class="font-extrabold mb-2">Activity</h4>
                ${log.map(l => `<div class="py-2 text-sm" style="border-bottom:1px solid #f1f5f9"><span class="fz-muted fz-small">${fzE(fzDateTime(l.at))} · ${fzE(l.by)}</span><div>${fzE(l.text)}</div></div>`).join("") || '<div class="fz-small fz-muted">Nothing yet.</div>'}</div>
                <div class="bg-white rounded-2xl border border-slate-200 p-5"><h4 class="font-extrabold mb-2">Document versions</h4>
                ${vers.map(v => `<div class="py-2 text-sm flex items-center gap-2" style="border-bottom:1px solid #f1f5f9"><i class="fa-solid fa-file-word text-blue-600"></i><div class="flex-1"><b>Version ${fzE(v.n)}</b>${v.id === s.currentVer ? ' <span class="fz-chip">current</span>' : ""} · ${fzE(v.fileName)}<div class="fz-small fz-muted">${fzE(fzDateTime(v.uploadedAt))} · ${fzE(v.uploadedBy)}${v.note ? " · " + fzE(v.note) : ""}</div></div><button type="button" class="fz-btn fz-btn-sm" onclick="fzSetVer('${v.id}');fzSetTab('document')">Open</button></div>`).join("")}</div></div>`;
        }

        // ---------- new version ----------
        function openFzVersionModal() {
            if (!fzCan("edit")) return;
            const go = () => { FZ.dirty = false; FZ.editing = false; document.getElementById("fz-v-file").value = ""; FZ.picked["fz-v-file"] = null; document.getElementById("fz-v-note").value = "";
                document.getElementById("fz-v-drop").innerHTML = '<i class="fa-solid fa-file-word"></i> Choose a Word file'; document.getElementById("fz-v-error").classList.add("hidden"); document.getElementById("fz-version-modal").classList.remove("hidden"); };
            if (FZ.dirty) return askConfirm("Your edits to the document are not saved. Continue without saving?", go, { title: "Unsaved changes", okLabel: "Leave without saving" }); go();
        }
        async function saveFzVersion() {
            const s = fzStudy(); const err = (m) => { const e = document.getElementById("fz-v-error"); e.textContent = m; e.classList.toggle("hidden", !m); };
            if (FZ.picked["fz-v-file_job"]) await FZ.picked["fz-v-file_job"].catch(() => {});
            const file = FZ.picked["fz-v-file"]; if (!file) return err("Choose the new Word file.");
            const n = Math.max(0, ...fzVersions(s).map(v => v.n || 0)) + 1, note = String(document.getElementById("fz-v-note").value || "").trim();
            const { ver, updates } = fzVersionUpdates(s.id, file, n, note);
            Object.assign(updates, fzLog(s.id, `Uploaded version ${n} (${file.name})${note ? " — " + note : ""}`), { [`feasibility/${s.id}/updatedAt`]: fzNow(), [`feasibility/${s.id}/updatedBy`]: fzUser() });
            const btn = document.getElementById("fz-v-save"); btn.disabled = true;
            try { await fzWrite(updates, "Update", `${s.code}: uploaded document version ${n}`, s.code); closeFzModal("fz-version-modal"); FZ.ver = ver; FZ.content = updates[`feasibilityDocs/${s.id}/${ver}/content`]; FZ.baseRev = 1; fzWatchContent(); FZ.content = FZ.content || updates[`feasibilityDocs/${s.id}/${ver}/content`]; FZ.tab = "document"; fzRenderStudy(); showToast(`Version ${n} uploaded.`); }
            catch (e) { err("Could not upload: " + (e.message || e)); } finally { btn.disabled = false; }
        }

        // ---------- Word downloads ----------
        function fzDownloadMenu(btn) {
            const old = document.getElementById("fz-dl-menu"); if (old) { old.remove(); return; }
            const m = document.createElement("div"); m.id = "fz-dl-menu";
            m.style.cssText = "position:absolute;z-index:40;background:#fff;border:1px solid #e2e8f0;border-radius:12px;box-shadow:0 12px 30px rgba(15,23,42,.18);padding:6px;width:300px";
            const item = (fn, t, d) => `<button type="button" onclick="document.getElementById('fz-dl-menu').remove();${fn}" style="display:block;width:100%;text-align:left;border:0;background:none;padding:8px 10px;border-radius:8px;cursor:pointer" onmouseover="this.style.background='#f1f5f9'" onmouseout="this.style.background='none'"><b class="text-sm">${t}</b><div class="fz-small fz-muted">${d}</div></button>`;
            m.innerHTML = item("fzDownloadEdited(true)", "Edited, with comments", "As edited in the Hub; comments highlighted and listed at the end with AXIOM's feedback")
                + item("fzDownloadEdited(false)", "Edited, clean", "As edited in the Hub, without comments")
                + item("fzDownloadOriginal()", "Original file", "The Word file exactly as it was uploaded");
            const r = btn.getBoundingClientRect(); m.style.top = (window.scrollY + r.bottom + 6) + "px"; m.style.left = Math.max(10, window.scrollX + r.right - 300) + "px";
            document.body.appendChild(m);
            setTimeout(() => document.addEventListener("click", function close(e) { if (!m.contains(e.target)) { m.remove(); document.removeEventListener("click", close); } }), 0);
        }
        function fzFileBase() { const s = fzStudy(), v = (s.versions || {})[FZ.ver] || {}; return `${s.code}_${String(s.name).replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "_").slice(0, 60)}_v${v.n}`; }
        function fzSaveBlob(blob, name) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); }
        function fzDownloadOriginal() {
            const s = fzStudy(), v = (s.versions || {})[FZ.ver] || {};
            db.ref(`feasibilityDocs/${s.id}/${FZ.ver}/file`).once("value").then(snap => {
                const f = snap && snap.val(); if (!f || !f.dataUrl) { showToast("The original file is not available.", "amber"); return; }
                const [meta, b64] = String(f.dataUrl).split(","); const bin = atob(b64 || ""); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
                fzSaveBlob(new Blob([bytes], { type: f.mime || (meta.match(/data:([^;]+)/) || [])[1] || "application/octet-stream" }), v.fileName || (fzFileBase() + ".docx"));
            }).catch(e => showToast("Could not download: " + (e.message || e), "rose"));
        }
        function fzExportHtml(withComments) {
            const s = fzStudy(), cs = {}; fzComments(s, FZ.ver).forEach(c => { cs[c.id] = c; });
            const t = document.createElement("template"); t.innerHTML = FZ.editing ? fzDocHtml() : fzClean((FZ.content || {}).html || "");
            const seen = {}, groups = {};
            t.content.querySelectorAll(".fz-cm").forEach(m => { const id = m.getAttribute("data-cid"); (groups[id] = groups[id] || []).push(m); });
            Object.keys(groups).forEach(id => groups[id].forEach((m, i) => {
                const c = cs[id];
                if (!withComments || !c) { m.replaceWith(...Array.from(m.childNodes)); return; }
                const h = document.createElement("span"); h.setAttribute("style", `background:${c.resolved ? "#c6efce" : "#ffeb9c"}`); while (m.firstChild) h.appendChild(m.firstChild); m.replaceWith(h);
                if (i === groups[id].length - 1 && !seen[id]) { seen[id] = 1; const sup = document.createElement("sup"); sup.textContent = `[${c.n}]`; h.after(sup); }
            }));
            let body = t.innerHTML;
            if (withComments) {
                const list = fzComments(s, FZ.ver);
                if (list.length) body += `<br><h2>Review comments</h2><table style="border-collapse:collapse;width:100%"><tr><th>#</th><th>Text</th><th>BioSenses comment</th><th>AXIOM feedback</th></tr>${list.map(c => `<tr><td>${c.n}</td><td><i>${fzE(c.quote)}</i></td><td><b>${fzE(c.type)}</b>${c.resolved ? " (resolved)" : ""}: ${fzE(c.text)}<br><small>${fzE(c.by)}, ${fzE(fzDate(c.at))}</small></td><td>${c.ax && c.ax.resp ? `<b>${fzE(c.ax.resp)}</b>: ${fzE(c.ax.text || "")}<br><small>${fzE(c.ax.by)}, ${fzE(fzDate(c.ax.at))}</small>` : "—"}</td></tr>`).join("")}</table>`;
            }
            return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>body{font-family:Calibri,Arial,sans-serif;font-size:11pt}table{border-collapse:collapse}td,th{border:1px solid #999;padding:4px;vertical-align:top}th{background:#eee}</style></head><body>${body}</body></html>`;
        }
        function fzDownloadEdited(withComments) {
            fzLoadScript(FZ_LIBS.htmlDocx, "htmlDocx").then(lib => {
                fzSaveBlob(lib.asBlob(fzExportHtml(withComments)), fzFileBase() + (withComments ? "_with_comments" : "_edited") + ".docx");
            }).catch(e => showToast("Could not make the Word file: " + (e.message || e), "rose"));
        }

        // Called when the main Hub data syncs or permissions change: never interrupts someone editing or commenting.
        function fzRerenderSafe() { if (FZ.editing || FZ.dirty || FZ.pending) return; if (FZ.openId) fzRenderStudy(); else renderFzList(); }

        // Unsaved document edits: ask before the browser page is closed.
        window.addEventListener("beforeunload", function (e) { if (FZ.dirty) { e.preventDefault(); e.returnValue = ""; } });
