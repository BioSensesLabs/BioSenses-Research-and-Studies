        // ==================== OPTION C: PATIENT REPOSITORY ====================
        function renderRepositoryTable() {
            const search = (document.getElementById("repo-search").value || "").toLowerCase().trim();
            const filtered = appState.repository.filter(item =>
                !search || [item.disease, item.driveUrl, item.updatedAt]
                    .some(v => v && String(v).toLowerCase().includes(search))
            );
            document.getElementById("repo-count").innerText = filtered.length;
            const tbody = document.getElementById("repo-tbody");
            if (!filtered.length) {
                tbody.innerHTML = `<tr><td colspan="5" class="px-4 py-8 text-center text-slate-400">No repository records found.</td></tr>`;
                return;
            }
            tbody.innerHTML = filtered.map((item) => {
                const realIdx = appState.repository.indexOf(item);
                return `
                <tr ondblclick="handleRowDoubleClick(event, () => openRepoModal(${realIdx}))" class="hover:bg-slate-50 cursor-pointer" title="Double-click to edit">
                    <td class="px-4 py-2.5 font-bold text-slate-900">${escapeHtml(item.disease || "")}</td>
                    <td class="px-4 py-2.5"><a href="${escapeAttr(item.driveUrl || appState.config.driveUrl)}" target="_blank" rel="noopener noreferrer" class="text-emerald-700 underline font-semibold">Open Drive Link</a></td>
                    <td class="px-4 py-2.5 text-slate-600">${(() => {
                        const n = (appState.patientProfiles || []).filter(pp => sameDisease(pp.disease, item.disease)).length;
                        return n ? `<span class="inline-block px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-bold">${n} created</span>` : `<span class="text-slate-400">—</span>`;
                    })()}</td>
                    <td class="px-4 py-2.5 text-slate-500">${escapeHtml(item.updatedAt || "")}</td>
                    <td class="px-4 py-2.5 text-right space-x-1 whitespace-nowrap">
                        <button onclick="openRepoModal(${realIdx})" class="btn-write${pv("repository", "edit")} px-2 py-1 rounded bg-amber-100 text-amber-800 font-bold" title="Edit"><i class="fa-solid fa-pen"></i></button>
                        <button onclick="deleteRepoItem(${realIdx})" class="btn-write${pv("repository", "delete")} px-2 py-1 rounded bg-rose-100 text-rose-800 font-bold" title="Delete"><i class="fa-solid fa-trash"></i></button>
                    </td>
                </tr>
            `;
            }).join("");
            applyRolePermissions();
        }

        function openRepoModal(idx = null) {
            if (!(canDo("repository", idx === null || idx === undefined ? "add" : "edit"))) return;
            const existing = idx !== null ? appState.repository[idx] : {
                disease: "",
                driveUrl: appState.config.driveUrl,
                updatedAt: joToday()
            };
            modalContext = { type: "repository", idx };
            document.getElementById("record-modal-title").innerText = (idx !== null ? "Edit" : "Add") + " Disease Profile";

            const diseaseOptions = (appState.lookups.diseases || []).map(d => d.name).filter(Boolean);
            const selectedDisease = idx !== null ? (canonicalDiseaseName(existing.disease) || existing.disease || "") : "";
            // One disease profile per disease.
            const taken = appState.repository.filter((r, i) => i !== idx).map(r => r.disease);
            const today = joToday();
            const dateVal = /^\d{4}-\d{2}-\d{2}$/.test(String(existing.updatedAt || "")) ? existing.updatedAt : today;

            document.getElementById("record-modal-fields").innerHTML = `
                <div class="sm:col-span-2"><label class="block font-bold text-slate-700 mb-1">1. Disease <span class="text-rose-600">*</span></label>
                    <select name="disease" class="table-input" required>
                        <option value="">-- Select Disease --</option>
                        ${diseaseOptions.map(d => {
                            const busy = taken.some(t => sameDisease(t, d));
                            return `<option value="${escapeAttr(d)}" ${d === selectedDisease ? "selected" : ""} ${busy ? "disabled" : ""}>${escapeHtml(d)}${busy ? " (already has a profile)" : ""}</option>`;
                        }).join("")}
                    </select>
                    <p class="text-[11px] text-slate-500 mt-1">From Administration \u2192 Diseases. Each disease has one profile.</p>
                </div>
                <div class="sm:col-span-2"><label class="block font-bold text-slate-700 mb-1">2. Google Drive Folder Link <span class="text-rose-600">*</span></label>
                    <input type="text" name="driveUrl" required value="${escapeAttr(idx !== null ? (existing.driveUrl || "") : "")}" class="table-input" placeholder="https://drive.google.com/drive/folders/...">
                    <p class="text-[11px] text-slate-500 mt-1">Open the disease's folder in Google Drive and copy the address. Patient profile folders are created inside it.</p>
                </div>
                <div><label class="block font-bold text-slate-700 mb-1">3. Update Date</label>
                    <input type="date" name="updatedAt" value="${escapeAttr(dateVal)}" class="table-input">
                </div>
            `;
            document.getElementById("record-modal").classList.remove("hidden");
        }

        function deleteRepoItem(idx) {
            if (!(canDo("repository", "delete"))) return;
            const item = appState.repository[idx];
            const label = (item && item.disease) ? item.disease : "this entry";
            const nProfiles = (appState.patientProfiles || []).filter(pp => item && sameDisease(pp.disease, item.disease)).length;
            askConfirm("Delete the disease profile for " + label + "?" +
                (nProfiles ? " Its " + nProfiles + " patient profile(s) stay in the Patients Repository and in Google Drive." : "") +
                " Nothing is deleted from Google Drive.", function () {
                appState.repository.splice(idx, 1);
                saveToLocalStorage();
                renderRepositoryModule();
                logAudit("Patient Repository", "Delete", "Deleted repository link for " + label, { entity: label });
                showToast("Repository record removed.", "amber");
            });
        }
