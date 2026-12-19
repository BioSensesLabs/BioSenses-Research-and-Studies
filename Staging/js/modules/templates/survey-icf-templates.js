        // ==================== OPTIONS D & E: SURVEY & ICF TEMPLATES ====================
        function renderTemplateGrid(kind) {
            const isSurveys = kind === "surveys";
            const list = isSurveys ? appState.surveyTemplates : appState.icfTemplates;
            const grid = document.getElementById(isSurveys ? "survey-templates-grid" : "icf-templates-grid");

            grid.innerHTML = list.map((tpl, idx) => {
                const hasFile = !!tpl.dataUrl;
                const kb = tpl.fileSize ? Math.max(1, Math.round(tpl.fileSize / 1024)) : null;
                const sizeLabel = hasFile ? (kb !== null ? kb + " KB" : "attached") : "No file attached";
                const badge = hasFile
                    ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200"><i class="fa-solid fa-paperclip mr-1"></i>${escapeHtml(sizeLabel)}</span>`
                    : `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200"><i class="fa-solid fa-triangle-exclamation mr-1"></i>${escapeHtml(sizeLabel)}</span>`;
                const downloadBtn = hasFile
                    ? `<button onclick="downloadTemplateFile('${kind}', ${idx})" class="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center space-x-1">
                            <i class="fa-solid fa-download"></i><span>Download</span>
                       </button>`
                    : `<button disabled title="No document bytes stored for this entry" class="px-3 py-1.5 rounded-lg bg-slate-200 text-slate-500 text-xs font-bold flex items-center space-x-1 cursor-not-allowed opacity-60">
                            <i class="fa-solid fa-download"></i><span>Download</span>
                       </button>`;
                const editBtn = isSurveys
                    ? `<button onclick="openSurveyTemplateModal(${idx})" class="btn-write${pv("surveys", "edit")} px-3 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-800 text-xs font-bold flex items-center space-x-1"><i class="fa-solid fa-pen"></i><span>Edit</span></button>`
                    : "";
                let mapWarn = "";
                if (isSurveys) {
                    const known = !!canonicalDiseaseName(tpl.disease);
                    const sameCount = list.filter(t => sameDisease(t.disease, tpl.disease)).length;
                    if (!known) mapWarn = `<div class="text-[11px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2 py-1"><i class="fa-solid fa-link-slash mr-1"></i>Not mapped to a disease \u2014 use Edit to choose one.</div>`;
                    else if (sameCount > 1) mapWarn = `<div class="text-[11px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2 py-1"><i class="fa-solid fa-triangle-exclamation mr-1"></i>${sameCount} templates for this disease \u2014 keep one (delete or re-map the others).</div>`;
                }
                const attachBtn = `<button onclick="attachTemplateFile('${kind}', ${idx})" class="btn-write${pv(kind === "icf" ? "icf" : "surveys", "edit")} px-3 py-1.5 rounded-lg ${hasFile ? "bg-slate-100 hover:bg-slate-200 text-slate-700" : "bg-blue-600 hover:bg-blue-700 text-white"} text-xs font-bold flex items-center space-x-1">
                        <i class="fa-solid fa-${hasFile ? "arrows-rotate" : "paperclip"}"></i><span>${hasFile ? "Replace" : "Attach file"}</span>
                   </button>`;

                return `
                <div class="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 flex flex-col justify-between space-y-4">
                    <div class="space-y-2">
                        <div class="flex items-center justify-between">
                            <span class="text-[11px] font-bold uppercase px-2.5 py-0.5 rounded-full ${isSurveys ? "bg-amber-100 text-amber-800" : "bg-teal-100 text-teal-800"}">${escapeHtml(tpl.disease || tpl.language || "Template")}</span>
                            <i class="fa-solid ${isSurveys ? "fa-file-word text-blue-600" : "fa-file-pdf text-rose-600"} text-lg"></i>
                        </div>
                        <h4 class="text-sm font-bold text-slate-900">${escapeHtml(tpl.title)}</h4>
                        <p class="text-xs font-mono text-slate-500 break-all">${escapeHtml(tpl.fileName)}</p>
                        <div>${badge}</div>
                        ${mapWarn}
                        <p class="text-xs text-slate-600 leading-relaxed">${escapeHtml(tpl.summary || "Standard bioregistry template.")}</p>
                    </div>
                    <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                        <div class="flex flex-wrap items-center gap-2">
                            ${downloadBtn}
                            ${editBtn}
                            ${isSurveys ? "" : attachBtn}
                        </div>
                        <button onclick="deleteTemplateFile('${kind}', ${idx})" class="btn-write${pv(kind === "icf" ? "icf" : "surveys", "delete")} px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold flex items-center space-x-1">
                            <i class="fa-solid fa-trash"></i><span>Delete</span>
                        </button>
                    </div>
                </div>
            `;
            }).join("");
            applyRolePermissions();
        }

        // Upload a NEW template, or attach/replace the document bytes of an EXISTING card (idx given).
        function handleTemplateUpload(event, kind, idx = null) {
            if (!(canDo(kind === "icf" ? "icf" : "surveys", idx === null || idx === undefined ? "add" : "edit"))) return;
            const file = event.target.files && event.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = function () {
                const list = kind === "surveys" ? appState.surveyTemplates : appState.icfTemplates;
                const finalize = function (dataUrl, note) {
                    if (idx !== null && list[idx]) {
                        list[idx].dataUrl = dataUrl;
                        list[idx].fileSize = file.size;
                        list[idx].mimeType = file.type || "";
                        list[idx].fileName = file.name;
                        list[idx].summary = `Attached document (${Math.max(1, Math.round(file.size / 1024))} KB) — Site ${appState.config.siteNumber}.`;
                    } else {
                        list.push({
                            id: kind + "-" + Date.now(),
                            title: file.name.replace(/\.[^/.]+$/, ""),
                            fileName: file.name,
                            disease: kind === "surveys" ? "Custom CRF" : "Consent Form",
                            language: kind === "icf" ? "Uploaded" : undefined,
                            summary: `Uploaded template (${Math.max(1, Math.round(file.size / 1024))} KB) — Site ${appState.config.siteNumber}.`,
                            dataUrl: dataUrl,
                            fileSize: file.size,
                            mimeType: file.type || ""
                        });
                    }
                    const saved = saveToLocalStorage();
                    renderTemplateGrid(kind);
                    if (!saved) {
                        showToast("Attached in this session, but storage is full — re-upload after freeing space (see note).", "amber");
                    } else {
                        showToast(note, "emerald");
                    }
                };

                // Large files are compressed into localStorage-friendly data URLs; anything over the
                // browser quota is reported instead of thrown.
                finalize(reader.result, (idx !== null ? "Replaced file for " : "Uploaded ") + file.name);
            };
            reader.onerror = function () {
                showToast("Could not read " + file.name + " — the file may be locked or unreadable.", "amber");
            };
            reader.readAsDataURL(file);
            event.target.value = "";
        }

        // ---- Survey template add/edit: disease first, one template per disease ----
        function surveyDiseaseNames() {
            return (appState.lookups.diseases || []).map(d => d.name).filter(Boolean);
        }

        // Disease names written slightly differently ("Rheumatoid Arthritis (RA)",
        // "Type 1 Diabetes (T1D)", "Crohn's" vs "Crohn’s") resolve to the name in
        // Administration \u2192 Diseases. Returns that name, or null if unclear.
        function canonicalDiseaseName(name) {
            const raw = String(name || "").trim();
            if (!raw) return null;
            const list = appState.lookups.diseases || [];
            const exact = list.find(d => normText(d.name) === normText(raw));
            if (exact) return exact.name;
            const base = (v) => String(v || "").toLowerCase().replace(/[\u2018\u2019`]/g, "'")
                .split("/")[0].replace(/\([^)]*\)/g, " ").replace(/\btype\s*1\b/g, "type i")
                .replace(/[^a-z0-9' ]+/g, " ").replace(/\s+/g, " ").trim();
            const acr = (v) => ((String(v || "").match(/\(([^)]+)\)/) || [])[1] || "").trim().toLowerCase();
            const b = base(raw), a = acr(raw);
            const hits = list.filter(d => {
                const db = base(d.name);
                return db === b || (a && (acr(d.name) === a || String(d.acronym || "").toLowerCase() === a));
            });
            return hits.length === 1 ? hits[0].name : null;
        }

        function sameDisease(x, y) {
            if (normText(x) === normText(y)) return !!normText(x);
            const cx = canonicalDiseaseName(x), cy = canonicalDiseaseName(y);
            return !!cx && cx === cy;
        }

        // Template for a disease that has a file attached (used for patient profiles).
        function surveyTemplateForDisease(disease) {
            if (!normText(disease)) return null;
            return (appState.surveyTemplates || []).find(t => t && t.dataUrl && sameDisease(t.disease, disease)) || null;
        }

        function openSurveyTemplateModal(idx = null) {
            if (!(canDo("surveys", idx === null || idx === undefined ? "add" : "edit"))) return;
            const tpl = idx !== null ? appState.surveyTemplates[idx] : null;
            if (idx !== null && !tpl) return;
            modalContext = { type: "surveyTemplate", idx };
            document.getElementById("record-modal-title").innerText = tpl ? "Edit Survey Template" : "Upload Survey Template";
            const others = (appState.surveyTemplates || []).filter((t, i) => i !== idx);
            const names = surveyDiseaseNames();
            const current = tpl ? (canonicalDiseaseName(tpl.disease) || "") : "";
            document.getElementById("record-modal-fields").innerHTML = `
                <div class="sm:col-span-2">
                    <label class="block font-bold text-slate-700 mb-1">1. Disease <span class="text-rose-600">*</span></label>
                    <select name="tplDisease" id="tpl-disease" class="table-input" required>
                        <option value="">-- Select Disease --</option>
                        ${names.map(d => {
                            const busy = others.some(t => sameDisease(t.disease, d));
                            return `<option value="${escapeAttr(d)}" ${d === current ? "selected" : ""} ${busy ? "disabled" : ""}>${escapeHtml(d)}${busy ? " (has template)" : ""}</option>`;
                        }).join("")}
                    </select>
                    <p class="text-[11px] text-slate-500 mt-1">Each disease can have only one survey template. To change a disease's template, use Edit on its card.</p>
                </div>
                <div class="sm:col-span-2">
                    <label class="block font-bold text-slate-700 mb-1">2. Template File ${tpl ? '<span class="text-[10px] font-semibold text-slate-500">leave empty to keep the current file</span>' : '<span class="text-rose-600">*</span>'}</label>
                    <input type="file" name="tplFile" id="tpl-file" accept=".doc,.docx,.pdf" class="table-input" ${tpl ? "" : "required"} onchange="onSurveyTemplateFileChange()">
                    ${tpl && tpl.fileName ? `<p class="text-[11px] text-slate-500 mt-1">Current file: <span class="font-mono">${escapeHtml(tpl.fileName)}</span>${tpl.dataUrl ? "" : ' <span class="text-rose-600 font-semibold">(no file attached yet)</span>'}</p>` : ""}
                </div>
                <div class="sm:col-span-2">
                    <label class="block font-bold text-slate-700 mb-1">3. Template Title <span class="text-rose-600">*</span></label>
                    <input type="text" name="tplTitle" id="tpl-title" class="table-input" required value="${escapeAttr(tpl ? (tpl.title || "") : "")}" placeholder="Filled from the file name">
                </div>
            `;
            const titleEl = document.getElementById("tpl-title");
            if (titleEl) titleEl.__auto = tpl ? "" : titleEl.value;
            document.getElementById("record-modal").classList.remove("hidden");
        }

        function onSurveyTemplateFileChange() {
            const f = document.getElementById("tpl-file");
            const t = document.getElementById("tpl-title");
            const file = f && f.files && f.files[0];
            if (!file || !t) return;
            const auto = file.name.replace(/\.[^/.]+$/, "");
            if (!t.value.trim() || t.value === t.__auto) { t.value = auto; t.__auto = auto; }
        }

        function saveSurveyTemplateFromModal(form) {
            const idx = modalContext.idx;
            const disease = String(form.querySelector('[name="tplDisease"]').value || "").trim();
            const title = String(form.querySelector('[name="tplTitle"]').value || "").trim();
            const file = (form.querySelector('[name="tplFile"]').files || [])[0] || null;
            const list = appState.surveyTemplates;
            const tpl = idx !== null ? list[idx] : null;
            if (!disease) { showToast("Select a disease first.", "amber"); return; }
            if (list.some((t, i) => i !== idx && sameDisease(t.disease, disease))) {
                showToast(disease + " already has a survey template. Edit that one instead.", "rose");
                return;
            }
            if (!tpl && !file) { showToast("Choose the template file to upload.", "amber"); return; }
            if (!title) { showToast("Enter a template title.", "amber"); return; }

            const commit = (dataUrl) => {
                const kb = file ? Math.max(1, Math.round(file.size / 1024)) : null;
                if (tpl) {
                    const before = tpl.disease;
                    Object.assign(tpl, { disease, title });
                    if (file) Object.assign(tpl, { dataUrl, fileName: file.name, fileSize: file.size, mimeType: file.type || "", summary: `Attached document (${kb} KB) \u2014 Site ${appState.config.siteNumber}.` });
                    logAudit("Survey Templates", "Update", "Updated survey template " + title + " (" + (before !== disease ? before + " \u2192 " : "") + disease + ")" + (file ? ", new file " + file.name : ""), { entity: title });
                } else {
                    list.push({
                        id: "surveys-" + Date.now(), title, disease, fileName: file.name,
                        summary: `Uploaded template (${kb} KB) \u2014 Site ${appState.config.siteNumber}.`,
                        dataUrl, fileSize: file.size, mimeType: file.type || ""
                    });
                    logAudit("Survey Templates", "Create", "Uploaded survey template " + title + " for " + disease, { entity: title });
                }
                saveToLocalStorage();
                closeRecordModal();
                renderTemplateGrid("surveys");
                showToast("Survey template saved for " + disease + ".", "emerald");
            };
            if (!file) { commit(null); return; }
            const reader = new FileReader();
            reader.onload = () => commit(reader.result);
            reader.onerror = () => showToast("Could not read " + file.name + ".", "rose");
            reader.readAsDataURL(file);
        }

        // Lets a card without bytes (or any card) receive a real document.
        function attachTemplateFile(kind, idx) {
            if (!(canDo(kind === "icf" ? "icf" : "surveys", "edit"))) return;
            const input = document.createElement("input");
            input.type = "file";
            input.style.display = "none";
            input.onchange = function (ev) { handleTemplateUpload(ev, kind, idx); };
            document.body.appendChild(input);
            input.click();
            setTimeout(() => { if (input.parentNode) input.parentNode.removeChild(input); }, 60000);
        }

        // Turn the stored data URL back into real bytes and hand the browser a Blob.
        // (Navigating a data: URL with `download` silently truncates or is refused for large
        //  documents in some browsers — which is what produced unopenable files.)
        function downloadTemplateFile(kind, idx) {
            const tpl = (kind === "surveys" ? appState.surveyTemplates : appState.icfTemplates)[idx];
            if (!tpl) return;
            if (!tpl.dataUrl) {
                showToast("No file attached to \"" + tpl.fileName + "\" — use Attach file to upload the real document.", "amber");
                return;
            }
            try {
                const raw = String(tpl.dataUrl);
                const comma = raw.indexOf(",");
                if (comma < 0) throw new Error("Malformed data URL");
                const meta = raw.slice(0, comma);
                const payload = raw.slice(comma + 1);
                const isBase64 = /;base64/i.test(meta);
                const mimeMatch = meta.match(/^data:([^;,]+)/);
                const mime = (mimeMatch && mimeMatch[1]) || tpl.mimeType || "application/octet-stream";

                let blob;
                if (isBase64) {
                    const binary = atob(payload);
                    const bytes = new Uint8Array(binary.length);
                    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
                    blob = new Blob([bytes], { type: mime });
                } else {
                    blob = new Blob([decodeURIComponent(payload)], { type: mime });
                }

                if (!blob.size) {
                    showToast("Stored document is empty — please re-attach " + tpl.fileName + ".", "amber");
                    return;
                }

                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download = tpl.fileName;
                a.rel = "noopener";
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                setTimeout(() => URL.revokeObjectURL(url), 5000);
                showToast("Downloading " + tpl.fileName + " (" + Math.max(1, Math.round(blob.size / 1024)) + " KB)", "emerald");
            } catch (err) {
                console.warn("Template download failed:", err);
                showToast("Could not rebuild \"" + tpl.fileName + "\" — the stored copy is corrupted. Please re-attach it.", "amber");
            }
        }

        function deleteTemplateFile(kind, idx) {
            if (!(canDo(kind === "icf" ? "icf" : "surveys", "delete"))) return;
            const list = kind === "surveys" ? appState.surveyTemplates : appState.icfTemplates;
            const tpl = list[idx];
            const label = (tpl && (tpl.title || tpl.fileName)) ? (tpl.title || tpl.fileName) : "this template";
            askConfirm("Delete the template \u201c" + label + "\u201d and its attached file? This cannot be undone.", function () {
                if (kind === "surveys") appState.surveyTemplates.splice(idx, 1);
                else appState.icfTemplates.splice(idx, 1);
                saveToLocalStorage();
                renderTemplateGrid(kind);
                logAudit(kind === "surveys" ? "Survey Templates" : "ICF Templates", "Delete",
                    "Deleted template: " + label, { entity: label });
                showToast("Template deleted.", "amber");
            });
        }
