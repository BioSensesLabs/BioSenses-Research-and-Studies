// ==================== MODULE: SOP EXECUTION (logic ported verbatim from index (18).html) ====================
        // Data layer: realtime listener on db.ref('records'), saving via db.ref('records/...').
        let sopRecordsList = [];
        let sopChartInstances = {};
        let sopEditingRecordId = null;
        let sopModuleInitialised = false;
const defaultMaterials = [

            { name: "15 mL sterile tubes" },

            { name: "50 mL sterile tubes" },

            { name: "K2 EDTA tube 10 mL" },

            { name: "Plain tube 10 mL" },

            { name: "10 mL serological pipettes" },

            { name: "25 mL serological pipettes" },

            { name: "Ficoll / Lymphoprep", hasInputs: true },

            { name: "PBS 1X or NaCl 0.9%", hasInputs: true },

            { name: "MACS Freezing Solution", hasInputs: true },

            { name: "Cryovials", hasInputs: true },

            { name: "Isopropanol freezing container" },

            { name: "Centrifuge with temperature control", hasInputs: true },

            { name: "Freezer -80°C", hasInputs: true },

            { name: "Liquid nitrogen container", hasInputs: true },

            { name: "Biosafety cabinet", hasInputs: true },

            { name: "Counting and Viability (Trypan blue)", hasInputs: true }

        ];


        function createNewRecordMode() {
            if (!canDo("sop", "add")) return;
            cancelEditMode();
            switchSopTab('entry');
        }


        function cancelEditMode() {
            sopEditingRecordId = null;
            sopViewOnly = false;
            const editBtn = document.getElementById('banner-edit-btn');
            if (editBtn) editBtn.classList.add('hidden');
            // Without this, the next "save" would still overwrite the record that was open.
            const activeEditInput = document.getElementById('active-edit-id');
            if (activeEditInput) activeEditInput.value = '';
            const banner = document.getElementById('edit-mode-banner');
            if (banner) banner.classList.add('hidden');
            clearSopForm(true);
            applySopRolePermissions();
        }

        // Show which disease / patient the opened record belongs to.
        function restoreSopPatientSelection(rec) {
            const sel = document.getElementById("sop-disease-select");
            const input = document.getElementById("sop-patient-code");
            if (!sel || !input) return;
            const disease = rec.disease || (rec.patientCode ? (findPatient(rec.patientCode) || {}).disease : "") || "";
            if (disease && !Array.from(sel.options).some(o => o.value === disease)) {
                sel.insertAdjacentHTML("beforeend", `<option value="${escapeAttr(disease)}">${escapeHtml(disease)}</option>`);
            }
            sel.value = disease;
            input.value = rec.patientCode || "";
            onSopDiseaseChange(true);
            input.value = rec.patientCode || "";
            sopSelectedPatientCode = rec.patientCode || null;
            const box = document.getElementById("sop-patient-matches");
            if (box) box.classList.add("hidden");
            const note = document.getElementById("sop-patient-note");
            if (note && rec.patientCode) {
                note.className = "text-xs font-semibold text-blue-700";
                note.innerText = "This record belongs to " + rec.patientCode + (disease ? " \u2014 " + disease : "") + ".";
            }
        }


        function initMaterialsTable() {
            const tbody = document.getElementById('materials-tbody');
            if (!tbody) return;
            tbody.innerHTML = '';
            defaultMaterials.forEach(item => {
                const tr = document.createElement('tr');
                if (item.hasInputs) {
                    tr.innerHTML = '<td class="p-2 font-medium">' + item.name + '</td>' +
                        '<td class="p-2 flex gap-4">' +
                            '<input type="text" class="table-input" placeholder="Lot / ID:">' +
                            '<input type="text" class="table-input" placeholder="Exp / Status:">' +
                        '</td>' +
                        '<td class="p-2 text-center no-print">' +
                            '<button onclick="this.closest(\'tr\').remove()" class="text-rose-500 hover:text-rose-700 p-1"><i class="fa-solid fa-trash"></i></button>' +
                        '</td>';
                } else {
                    tr.innerHTML = '<td class="p-2 font-medium">' + item.name + '</td>' +
                        '<td class="p-2">' +
                            '<label class="inline-flex items-center mr-4"><input type="checkbox" class="mr-1"> Available</label>' +
                            '<label class="inline-flex items-center"><input type="checkbox" class="mr-1"> Acceptable</label>' +
                        '</td>' +
                        '<td class="p-2 text-center no-print">' +
                            '<button onclick="this.closest(\'tr\').remove()" class="text-rose-500 hover:text-rose-700 p-1"><i class="fa-solid fa-trash"></i></button>' +
                        '</td>';
                }
                tbody.appendChild(tr);
            });
            if (!canAnyWrite("sop")) applySopRolePermissions();
        }


        function initCryovialRows() {
            const tbody = document.getElementById('cryovial-tbody');
            if (!tbody) return;
            tbody.innerHTML = '';
            for (let i = 1; i <= 5; i++) {
                addCryovialRow(i);
            }
            if (!canAnyWrite("sop")) applySopRolePermissions();
        }


        function fetchRecordsFromFirebase() {
            if (!db || window.__recordsListenerAttached) return;
            window.__recordsListenerAttached = true;
            try {
                db.ref('records').on('value', function(snapshot) {
                    sopRecordsList = [];
                    setTimeout(updateHomeSummaryCounts, 0);
                    snapshot.forEach(function(childSnapshot) {
                        const record = childSnapshot.val();
                        record.id = childSnapshot.key;
                        sopRecordsList.push(record);
                    });
                    renderLogsTable(sopRecordsList);
                    updateKPICards(sopRecordsList);
                    if (typeof refreshFinancialConsolidationIfOpen === "function") refreshFinancialConsolidationIfOpen();
                }, function () { window.__recordsListenerAttached = false; });
            } catch(e) {
                console.error("Firebase listener error:", e);
            }
        }


        function addCryovialRow(idx = null) {
            const tbody = document.getElementById('cryovial-tbody');
            if (!tbody) return;
            const rowCount = tbody.rows.length + 1;
            const vialNum = idx || rowCount;
            const tr = document.createElement('tr');
            tr.className = "cryo-row";
            tr.innerHTML = '<td class="p-2 text-center font-bold text-slate-600">' + vialNum + '</td>' +
                '<td class="p-2"><input type="text" class="table-input cryo-id" placeholder="Cryovial ID"></td>' +
                '<td class="p-2"><input type="text" class="table-input cryo-vol" value="1.0"></td>' +
                '<td class="p-2"><input type="text" class="table-input cryo-target" value="10,000,000"></td>' +
                '<td class="p-2"><input type="time" class="table-input cryo-80time"></td>' +
                '<td class="p-2"><input type="time" class="table-input cryo-ln2time"></td>' +
                '<td class="p-2"><input type="text" class="table-input cryo-loc" placeholder="Tank/Rack/Box/Slot"></td>' +
                '<td class="p-2"><input type="text" class="table-input cryo-init" placeholder="Init"></td>' +
                '<td class="p-2 text-center no-print">' +
                    '<button onclick="this.closest(\'tr\').remove()" class="text-rose-500 hover:text-rose-700 p-1"><i class="fa-solid fa-trash"></i></button>' +
                '</td>';
            tbody.appendChild(tr);
            if (!canAnyWrite("sop")) applySopRolePermissions();
        }


        function addEquipmentRow() {
            const tbody = document.getElementById('materials-tbody');
            if (!tbody) return;
            const tr = document.createElement('tr');
            tr.innerHTML = '<td class="p-2 font-medium"><input type="text" class="table-input" placeholder="New Item Name"></td>' +
                '<td class="p-2">' +
                    '<label class="inline-flex items-center mr-4"><input type="checkbox" class="mr-1"> Available</label>' +
                    '<label class="inline-flex items-center"><input type="checkbox" class="mr-1"> Acceptable</label>' +
                '</td>' +
                '<td class="p-2 text-center no-print">' +
                    '<button onclick="this.closest(\'tr\').remove()" class="text-rose-500 hover:text-rose-700 p-1"><i class="fa-solid fa-trash"></i></button>' +
                '</td>';
            tbody.appendChild(tr);
            if (!canAnyWrite("sop")) applySopRolePermissions();
        }


        function addDeviationRow() {
            const tbody = document.getElementById('deviation-tbody');
            if (!tbody) return;
            const count = tbody.rows.length + 1;
            const devCode = "DEV-" + String(count).padStart(3, '0');
            const tr = document.createElement('tr');
            tr.innerHTML = '<td class="p-2"><input type="text" class="table-input" value="' + devCode + '"></td>' +
                '<td class="p-2"><input type="datetime-local" class="table-input"></td>' +
                '<td class="p-2"><textarea class="table-input" rows="1" placeholder="Description of non-conformance & action taken"></textarea></td>' +
                '<td class="p-2"><input type="text" class="table-input" placeholder="Supervisor sign"></td>' +
                '<td class="p-2 text-center no-print">' +
                    '<button onclick="this.closest(\'tr\').remove()" class="text-rose-500 hover:text-rose-700 p-1"><i class="fa-solid fa-trash"></i></button>' +
                '</td>';
            tbody.appendChild(tr);
            if (!canAnyWrite("sop")) applySopRolePermissions();
        }


        function setupCustodyAutoPopulate() {
            const site = document.getElementById('custody-site-code');
            const cond = document.getElementById('custody-condition');
            const pid = document.getElementById('custody-patient-id');
            const samid = document.getElementById('custody-sample-type');
            const op = document.getElementById('custody-operator');

            function updateSampleID() {
                const sampleID = (site?.value || 'XX') + '-' + (cond?.value || 'RA') + '-' + (pid?.value || '001') + '-' + (samid?.value || 'PBMC');
                const finalIdInput = document.getElementById('final-sample-id');
                if (finalIdInput) finalIdInput.value = sampleID;
                
                const headerIdInput = document.getElementById('procHeaderSampleId');
                if (headerIdInput) headerIdInput.value = sampleID;
                
                const barcodeBox = document.getElementById('barcode-display-box');
                if (barcodeBox) barcodeBox.innerText = sampleID;
            }

            if (site) site.addEventListener('input', updateSampleID);
            if (cond) cond.addEventListener('input', updateSampleID);
            if (pid) pid.addEventListener('input', updateSampleID);
            if (samid) samid.addEventListener('input', updateSampleID);
            if (op) {
                op.addEventListener('input', function() {
                    const finalOp = document.getElementById('final-operator');
                    if (finalOp) finalOp.value = op.value;
                });
            }
            updateSampleID();
        }


        function calculateFicoll() {
            const bloodVolInput = document.getElementById('step-4-blood-vol');
             const StrileVolInput = document.getElementById('step-5-Sterile-vol');
            const bloodVol = parseFloat(bloodVolInput?.value) || 0;
             const sterileVol = parseFloat(StrileVolInput?.value) || 0;
              const FVOL = sterileVol+ bloodVol;

            const finalStartVol = document.getElementById('final-start-vol');
            if (finalStartVol) {
                finalStartVol.value = FVOL > 0 ? FVOL + " mL" : "";
            }

            const dilVolInput = document.getElementById('step-10-dil-vol');
            const ficollCalcInput = document.getElementById('step-11-ficoll-calc');
            const ficollAddedInput = document.getElementById('step-12-ficoll-added');

            if (bloodVol > 0) {
                const dilutedVol = FVOL;
                const ficollVol = dilutedVol / 2;

                if (dilVolInput) dilVolInput.value = dilutedVol + " mL";
                if (ficollCalcInput) ficollCalcInput.value = "Calculation: " + dilutedVol + " ÷ 2 = " + ficollVol + " mL";
                if (ficollAddedInput) ficollAddedInput.value = ficollVol;
            } else {
                if (dilVolInput) dilVolInput.value = "";
                if (ficollCalcInput) ficollCalcInput.value = "";
            }
        }


        function calculateCellMetrics() {
            const b1v = parseFloat(document.getElementById('box1-v')?.value) || 0;
            const b1nv = parseFloat(document.getElementById('box1-nv')?.value) || 0;
            const b2v = parseFloat(document.getElementById('box2-v')?.value) || 0;
            const b2nv = parseFloat(document.getElementById('box2-nv')?.value) || 0;
            const b3v = parseFloat(document.getElementById('box3-v')?.value) || 0;
            const b3nv = parseFloat(document.getElementById('box3-nv')?.value) || 0;

            const df = parseFloat(document.getElementById('dilution-factor')?.value) || 2;

            const avgViable = (b1v + b2v + b3v) / 3;
            const avgNonViable = (b1nv + b2nv + b3nv) / 3;
            const totalAvg = avgViable + avgNonViable;

            let viabilityPct = 0;
            if (totalAvg > 0) {
                viabilityPct = ((avgViable / totalAvg) * 100).toFixed(1);
            }

            const viabEl = document.getElementById('res-viability-pct');
            if (viabEl) viabEl.innerText = viabilityPct;

            const conc = avgViable * 10000 * df;
            const totalYield = conc * 10;

            const concEl = document.getElementById('res-conc');
            if (concEl) concEl.innerText = conc.toLocaleString();

            const yieldEl = document.getElementById('res-total-yield');
            if (yieldEl) yieldEl.innerText = totalYield.toLocaleString();

            const finalCells = document.getElementById('final-total-cells');
            if (finalCells) finalCells.value = totalYield > 0 ? totalYield.toLocaleString() + " cells" : "";

            const finalConc = document.getElementById('final-conc');
            if (finalConc) finalConc.value = conc > 0 ? conc.toLocaleString() + " cells/mL" : "";

            const macsVol = totalYield > 0 ? (totalYield / 10000000).toFixed(2) : "0.00";
            const macsVolEl = document.getElementById('res-macs-vol');
            if (macsVolEl) macsVolEl.innerText = macsVol;
        }


        function syncFinalVials() {
            const fullV = document.getElementById('step-50-full-vials')?.value || '';
            const partV = document.getElementById('step-50-partial-vials')?.value || '';
            const finalFull = document.getElementById('final-full-vials');
            const finalPart = document.getElementById('final-partial-vials');
            if (finalFull) finalFull.value = fullV;
            if (finalPart) finalPart.value = partV;
        }


        // ---- SOP full-form snapshot ----
        // The structured fields below only cover controls that were mapped by hand,
        // so anything unmapped (5.4 initials/times, section 9 checklist, ...) was
        // lost. Every control in the entry form is also captured here and restored
        // on edit/view. Dynamic tables keep their own structured save/restore.
        const SOP_SNAPSHOT_EXCLUDE = ["#materials-tbody", "#cryovial-tbody", "#deviation-tbody", "#sop-patient-panel"];
        const SOP_SNAPSHOT_SKIP_IDS = ["active-edit-id", "permanent-edit-key"];
        let sopPristineSnapshot = null;

        function sopSnapshotControls() {
            const root = document.getElementById("sop-panel-entry");
            if (!root) return [];
            return Array.from(root.querySelectorAll("input, select, textarea")).filter(el => {
                if (SOP_SNAPSHOT_SKIP_IDS.includes(el.id)) return false;
                const t = String(el.type || "").toLowerCase();
                if (["file", "button", "submit", "reset", "image"].includes(t)) return false;
                return !SOP_SNAPSHOT_EXCLUDE.some(sel => el.closest(sel));
            });
        }

        // Key: id when present, name=value for radios, otherwise document position.
        // The fingerprint guards positional keys against a changed form layout.
        function sopSnapshotWalk(fn) {
            let pos = 0;
            sopSnapshotControls().forEach(el => {
                const t = String(el.type || "").toLowerCase();
                let key;
                if (el.id) key = "id:" + el.id;
                else if (t === "radio" && el.name) key = "radio:" + el.name + "=" + el.value;
                else key = "pos:" + (pos++);
                const fp = [el.tagName, t, el.name || "", el.placeholder || ""].join("|");
                fn(el, key, fp, t);
            });
        }

        function captureSopFormSnapshot() {
            const out = [];
            sopSnapshotWalk((el, k, f, t) => {
                if (t === "checkbox" || t === "radio") out.push({ k, f, c: !!el.checked });
                else if (el.tagName === "SELECT" && el.multiple) out.push({ k, f, m: Array.from(el.selectedOptions).map(o => o.value) });
                else out.push({ k, f, v: String(el.value ?? "") });
            });
            return out;
        }

        function applySopFormSnapshot(snap) {
            if (!snap) return 0;
            const list = Array.isArray(snap) ? snap : Object.values(snap);
            const byKey = new Map();
            list.forEach(e => { if (e && e.k) byKey.set(e.k, e); });
            let applied = 0;
            sopSnapshotWalk((el, k, f, t) => {
                const e = byKey.get(k);
                if (!e || e.f !== f) return;
                if (t === "checkbox" || t === "radio") el.checked = !!e.c;
                else if (el.tagName === "SELECT" && el.multiple) {
                    const want = Array.isArray(e.m) ? e.m : [];
                    Array.from(el.options).forEach(o => { o.selected = want.includes(o.value); });
                } else el.value = e.v ?? "";
                applied++;
            });
            return applied;
        }

        // Blank-form baseline, taken once the page has built the SOP form.
        window.addEventListener("load", function () {
            try { sopPristineSnapshot = captureSopFormSnapshot(); } catch (e) { sopPristineSnapshot = null; }
        });

        function saveRecordToFirebase() {
            {
                const editingId = sopEditingRecordId || (document.getElementById('active-edit-id') || {}).value;
                if (!canDo("sop", editingId ? "edit" : "add")) { showToast("Your role cannot " + (editingId ? "edit" : "add") + " SOP records.", "amber"); return; }
            }
            if (sopViewOnly) { showToast("This record is open in read-only view. Use \u201cEdit This Record\u201d to change it.", "amber"); return; }

            const activeEditId = sopEditingRecordId || document.getElementById('active-edit-id')?.value;
            const sampleID = document.getElementById('final-sample-id')?.value || 'XX-RA-001-PBMC';

            // 1. Critical Rules
            const criticalRules = {};
            for (let i = 1; i <= 8; i++) {
                const el = document.getElementById('rule-' + i);
                criticalRules['rule' + i] = el ? el.checked : false;
            }

            // 2. Chain of Custody
            const custody = {
                siteCode: document.getElementById('custody-site-code')?.value || '',
                condition: document.getElementById('custody-condition')?.value || '',
                patientID: document.getElementById('custody-patient-id')?.value || '',
                sampleType: document.getElementById('custody-sample-type')?.value || 'Whole Blood',
                collectionDate: document.getElementById('custody-collection-date')?.value || '',
                collectionTime: document.getElementById('custody-collection-time')?.value || '',
                procDate: document.getElementById('custody-proc-date')?.value || '',
                procTime: document.getElementById('custody-proc-time')?.value || '',
                operator: document.getElementById('custody-operator')?.value || '',
                checker: document.getElementById('custody-checker')?.value || ''
            };

            // 3. Section 3: Required Materials & Equipment
            const materials = [];
            document.querySelectorAll('#materials-tbody tr').forEach(tr => {
                const nameInput = tr.cells[0]?.querySelector('input');
                const name = nameInput ? nameInput.value.trim() : (tr.cells[0]?.innerText ? tr.cells[0].innerText.trim() : '');
                const inputs = tr.cells[1]?.querySelectorAll('input[type="text"]');
                const checkboxes = tr.cells[1]?.querySelectorAll('input[type="checkbox"]');
                
                materials.push({
                    name: name,
                    hasInputs: inputs && inputs.length > 0,
                    isCustom: !!nameInput,
                    lotOrId: inputs && inputs[0] ? inputs[0].value : '',
                    expOrStatus: inputs && inputs[1] ? inputs[1].value : '',
                    available: checkboxes && checkboxes[0] ? checkboxes[0].checked : false,
                    acceptable: checkboxes && checkboxes[1] ? checkboxes[1].checked : false
                });
            });

            // 4. Section 4: Pre-Processing Readiness
            const readiness = {
                reagentRtTime: document.getElementById('ready-reagent-rt-time')?.value || '',
                reagentRtInit: document.getElementById('ready-reagent-rt-init')?.value || '',
                bloodRtTime: document.getElementById('ready-blood-rt-time')?.value || '',
                bloodRtInit: document.getElementById('ready-blood-rt-init')?.value || '',
                bscTime: document.getElementById('ready-bsc-time')?.value || '',
                bscInit: document.getElementById('ready-bsc-init')?.value || '',
                cent37Res: document.getElementById('ready-cent-37-res')?.value || '',
                cent37Init: document.getElementById('ready-cent-37-init')?.value || '',
                cent4Res: document.getElementById('ready-cent-4-res')?.value || '',
                cent4Init: document.getElementById('ready-cent-4-init')?.value || '',
                cryovialsRes: document.getElementById('ready-cryovials-res')?.value || '',
                cryovialsInit: document.getElementById('ready-cryovials-init')?.value || '',
                freezerRes: document.getElementById('ready-freezer-res')?.value || '',
                freezerInit: document.getElementById('ready-freezer-init')?.value || ''
            };

            // 5. Section 5 Steps Records (Steps 1 - 53)
            const stepRecords = {};
            document.querySelectorAll('[data-step]').forEach(tr => {
                const stepNum = tr.getAttribute('data-step');
                const doneChk = tr.querySelector('input[type="checkbox"]');
                const inputs = tr.querySelectorAll('input:not([type="checkbox"]), select, textarea');
                const fieldValues = [];
                inputs.forEach(inp => {
                    if (inp.type === 'radio') {
                        if (inp.checked) fieldValues.push(inp.value);
                    } else {
                        fieldValues.push(inp.value);
                    }
                });

                const radios = tr.querySelectorAll('input[type="radio"]:checked');
                const radioValues = [];
                radios.forEach(r => radioValues.push({ name: r.name, value: r.value }));

                stepRecords[stepNum] = {
                    done: doneChk ? doneChk.checked : false,
                    fieldValues: fieldValues,
                    radioValues: radioValues
                };
            });

            // Hemocytometer Metrics
            const metrics = {
                bloodVol: document.getElementById('step-4-blood-vol')?.value || '',
                dilutionFactor: document.getElementById('dilution-factor')?.value || '2',
                box1v: document.getElementById('box1-v')?.value || '',
                box1nv: document.getElementById('box1-nv')?.value || '',
                box2v: document.getElementById('box2-v')?.value || '',
                box2nv: document.getElementById('box2-nv')?.value || '',
                box3v: document.getElementById('box3-v')?.value || '',
                box3nv: document.getElementById('box3-nv')?.value || '',
                viabilityPct: document.getElementById('res-viability-pct')?.innerText || '0',
                conc: document.getElementById('res-conc')?.innerText || '0',
                totalYield: document.getElementById('res-total-yield')?.innerText || '0',
                macsVol: document.getElementById('res-macs-vol')?.innerText || '0.00'
            };

            // Section 6: Cryovials
            const cryovials = [];
            document.querySelectorAll('#cryovial-tbody tr').forEach(tr => {
                cryovials.push({
                    vialNum: tr.cells[0]?.innerText.trim() || '',
                    id: tr.querySelector('.cryo-id')?.value || '',
                    vol: tr.querySelector('.cryo-vol')?.value || '1.0',
                    target: tr.querySelector('.cryo-target')?.value || '10,000,000',
                    time80: tr.querySelector('.cryo-80time')?.value || '',
                    timeLn2: tr.querySelector('.cryo-ln2time')?.value || '',
                    loc: tr.querySelector('.cryo-loc')?.value || '',
                    init: tr.querySelector('.cryo-init')?.value || ''
                });
            });

            // Section 7: Quality Control Points
            const qcPoints = [];
            document.querySelectorAll('#qc-tbody tr').forEach(tr => {
                qcPoints.push({
                    point: tr.cells[0]?.innerText.trim() || '',
                    obs: tr.cells[1]?.querySelector('input')?.value || '',
                    status: tr.cells[2]?.querySelector('select')?.value || 'Pass',
                    init: tr.cells[3]?.querySelector('input')?.value || ''
                });
            });

            // Section 8: Deviations
            const deviations = [];
            document.querySelectorAll('#deviation-tbody tr').forEach(tr => {
                deviations.push({
                    devID: tr.cells[0]?.querySelector('input')?.value || '',
                    dateTime: tr.cells[1]?.querySelector('input')?.value || '',
                    desc: tr.cells[2]?.querySelector('textarea')?.value || '',
                    sign: tr.cells[3]?.querySelector('input')?.value || ''
                });
            });

            // Section 9: Final Release
            const procStatusEl = document.querySelector('input[name="proc_status"]:checked');
            const finalRelease = {
                sampleID: document.getElementById('final-sample-id')?.value || '',
                startVol: document.getElementById('final-start-vol')?.value || '',
                totalCells: document.getElementById('final-total-cells')?.value || '',
                conc: document.getElementById('final-conc')?.value || '',
                fullVials: document.getElementById('final-full-vials')?.value || '0',
                partialVials: document.getElementById('final-partial-vials')?.value || '0',
                storageLoc: document.getElementById('final-storage-loc')?.value || '',
                operator: document.getElementById('final-operator')?.value || '',
                reviewer: document.getElementById('final-reviewer')?.value || '',
                status: procStatusEl ? procStatusEl.value : 'Released'
            };

            // Section 10: Signatures
            const signatures = {
                opName: document.getElementById('sign-op-name')?.value || '',
                opSig: document.getElementById('sign-op-sig')?.value || '',
                opDate: document.getElementById('sign-op-date')?.value || '',
                revName: document.getElementById('sign-rev-name')?.value || '',
                revSig: document.getElementById('sign-rev-sig')?.value || '',
                revDate: document.getElementById('sign-rev-date')?.value || '',
                qaName: document.getElementById('sign-qa-name')?.value || '',
                qaSig: document.getElementById('sign-qa-sig')?.value || '',
                qaDate: document.getElementById('sign-qa-date')?.value || ''
            };

            const recordData = {
                sampleID: sampleID,
                patientCode: sopSelectedPatientCode
                    || (sopRecordsList.find(r => r.id === activeEditId) || {}).patientCode
                    || null,
                disease: (document.getElementById('sop-disease-select') || {}).value
                    || (sopRecordsList.find(r => r.id === activeEditId) || {}).disease
                    || null,
                siteCode: custody.siteCode || 'XX',
                diseaseCode: custody.condition || 'RA',
                patientID: custody.patientID || '001',
                sampleType: custody.sampleType || 'Whole Blood',
                operator: custody.operator || 'N/A',
                processingDate: custody.procDate || joToday(),
                createdAt: (activeEditId && sopRecordsList.find(r => r.id === activeEditId)?.createdAt) || joDateTime(Date.now(), true),
                viabilityPct: parseFloat(metrics.viabilityPct) || 0,
                totalCells: metrics.totalYield || '0',
                cryovialCount: parseInt(finalRelease.fullVials) || 0,
                status: finalRelease.status,
                timestamp: Date.now(),
                criticalRules: criticalRules,
                custody: custody,
                readiness: readiness,
                materials: materials,
                stepRecords: stepRecords,
                metrics: metrics,
                cryovials: cryovials,
                qcPoints: qcPoints,
                deviations: deviations,
                finalRelease: finalRelease,
                signatures: signatures,
                formSnapshot: captureSopFormSnapshot()
            };

            if (db) {
                let dbRef;
                let isUpdate = false;

                if (activeEditId && activeEditId.trim() !== '') {
                    dbRef = db.ref('records/' + activeEditId);
                    isUpdate = true;
                } else {
                    dbRef = db.ref('records').push();
                }

                dbRef.set(recordData, function(error) {
                    if (error) {
                        showToast("Failed to save to Firebase: " + error.message, "amber");
                    } else {
                        showToast(isUpdate ? "Record updated in Firebase!" : "New record saved to Firebase!", "emerald");
                        sopEditingRecordId = null;
                        const activeEditInput = document.getElementById('active-edit-id');
                        if (activeEditInput) activeEditInput.value = '';
                        const banner = document.getElementById('edit-mode-banner');
                        if (banner) banner.classList.add('hidden');
                        switchSopTab('historical');
                    }
                });
            } else {
                showToast("Firebase DB unavailable.", "amber");
            }
        }


        // true while a record is open through "View": the form is locked and cannot be saved.
        let sopViewOnly = false;

        function viewSopRecord(id) {
            editRecord(id, { viewOnly: true });
        }

        function switchSopViewToEdit() {
            if (!canDo("sop", "edit")) return;
            if (sopEditingRecordId) editRecord(sopEditingRecordId);
        }

        function editRecord(id, opts) {
            const rec = sopRecordsList.find(r => r.id === id);
            if (!rec) return;
            const canEdit = canDo("sop", "edit");
            // Viewers can only ever view.
            sopViewOnly = !!(opts && opts.viewOnly) || !canEdit;

            sopEditingRecordId = id;
            const activeEditInput = document.getElementById('active-edit-id');
            if (activeEditInput) activeEditInput.value = id;

            // Start from a blank form so values from a previously opened record never leak in.
            if (sopPristineSnapshot) applySopFormSnapshot(sopPristineSnapshot);
            initMaterialsTable();
            initCryovialRows();
            const devBody = document.getElementById('deviation-tbody');
            if (devBody) devBody.innerHTML = '';

            // Section 1: Critical Rules
            if (rec.criticalRules) {
                for (let i = 1; i <= 8; i++) {
                    const el = document.getElementById('rule-' + i);
                    if (el) el.checked = !!rec.criticalRules['rule' + i];
                }
            }

            // Section 2: Chain of Custody
            if (rec.custody) {
                document.getElementById('custody-site-code').value = rec.custody.siteCode || '';
                document.getElementById('custody-condition').value = rec.custody.condition || '';
                document.getElementById('custody-patient-id').value = rec.custody.patientID || '';
                document.getElementById('custody-sample-type').value = rec.custody.sampleType || 'Whole Blood';
                document.getElementById('custody-collection-date').value = rec.custody.collectionDate || '';
                document.getElementById('custody-collection-time').value = rec.custody.collectionTime || '';
                document.getElementById('custody-proc-date').value = rec.custody.procDate || '';
                document.getElementById('custody-proc-time').value = rec.custody.procTime || '';
                document.getElementById('custody-operator').value = rec.custody.operator || '';
                document.getElementById('custody-checker').value = rec.custody.checker || '';
            }

            // Section 3: Reagents & Materials Checklist Restoration
            const matTbody = document.getElementById('materials-tbody');
            if (matTbody && rec.materials) {
                matTbody.innerHTML = '';
                rec.materials.forEach(mat => {
                    const tr = document.createElement('tr');
                    const itemName = mat.name || '';
                    if (mat.isCustom) {
                        tr.innerHTML = '<td class="p-2 font-medium"><input type="text" class="table-input" placeholder="New Item Name" value="' + itemName + '"></td>' +
                            '<td class="p-2">' +
                                '<label class="inline-flex items-center mr-4"><input type="checkbox" class="mr-1" ' + (mat.available ? 'checked' : '') + '> Available</label>' +
                                '<label class="inline-flex items-center"><input type="checkbox" class="mr-1" ' + (mat.acceptable ? 'checked' : '') + '> Acceptable</label>' +
                            '</td>' +
                            '<td class="p-2 text-center no-print">' +
                                '<button onclick="this.closest(\'tr\').remove()" class="text-rose-500 hover:text-rose-700 p-1"><i class="fa-solid fa-trash"></i></button>' +
                            '</td>';
                    } else if (mat.hasInputs) {
                        tr.innerHTML = '<td class="p-2 font-medium">' + itemName + '</td>' +
                            '<td class="p-2 flex gap-4">' +
                                '<input type="text" class="table-input" placeholder="Lot / ID:" value="' + (mat.lotOrId || '') + '">' +
                                '<input type="text" class="table-input" placeholder="Exp / Status:" value="' + (mat.expOrStatus || '') + '">' +
                            '</td>' +
                            '<td class="p-2 text-center no-print">' +
                                '<button onclick="this.closest(\'tr\').remove()" class="text-rose-500 hover:text-rose-700 p-1"><i class="fa-solid fa-trash"></i></button>' +
                            '</td>';
                    } else {
                        tr.innerHTML = '<td class="p-2 font-medium">' + itemName + '</td>' +
                            '<td class="p-2">' +
                                '<label class="inline-flex items-center mr-4"><input type="checkbox" class="mr-1" ' + (mat.available ? 'checked' : '') + '> Available</label>' +
                                '<label class="inline-flex items-center"><input type="checkbox" class="mr-1" ' + (mat.acceptable ? 'checked' : '') + '> Acceptable</label>' +
                            '</td>' +
                            '<td class="p-2 text-center no-print">' +
                                '<button onclick="this.closest(\'tr\').remove()" class="text-rose-500 hover:text-rose-700 p-1"><i class="fa-solid fa-trash"></i></button>' +
                            '</td>';
                    }
                    matTbody.appendChild(tr);
                });
            }

            // Section 4: Readiness Checklist
            if (rec.readiness) {
                document.getElementById('ready-reagent-rt-time').value = rec.readiness.reagentRtTime || '';
                document.getElementById('ready-reagent-rt-init').value = rec.readiness.reagentRtInit || '';
                document.getElementById('ready-blood-rt-time').value = rec.readiness.bloodRtTime || '';
                document.getElementById('ready-blood-rt-init').value = rec.readiness.bloodRtInit || '';
                document.getElementById('ready-bsc-time').value = rec.readiness.bscTime || '';
                document.getElementById('ready-bsc-init').value = rec.readiness.bscInit || '';
                document.getElementById('ready-cent-37-res').value = rec.readiness.cent37Res || '';
                document.getElementById('ready-cent-37-init').value = rec.readiness.cent37Init || '';
                document.getElementById('ready-cent-4-res').value = rec.readiness.cent4Res || '';
                document.getElementById('ready-cent-4-init').value = rec.readiness.cent4Init || '';
                document.getElementById('ready-cryovials-res').value = rec.readiness.cryovialsRes || '';
                document.getElementById('ready-cryovials-init').value = rec.readiness.cryovialsInit || '';
                document.getElementById('ready-freezer-res').value = rec.readiness.freezerRes || '';
                document.getElementById('ready-freezer-init').value = rec.readiness.freezerInit || '';
            }

            // Section 5 Steps Records (Steps 1 to 53)
            if (rec.stepRecords) {
                Object.keys(rec.stepRecords).forEach(stepNum => {
                    const stepData = rec.stepRecords[stepNum];
                    const tr = document.querySelector('[data-step="' + stepNum + '"]');
                    if (tr) {
                        const chk = tr.querySelector('input[type="checkbox"]');
                        if (chk) chk.checked = !!stepData.done;
                        const inputs = tr.querySelectorAll('input:not([type="checkbox"]), select, textarea');
                        if (stepData.fieldValues) {
                            stepData.fieldValues.forEach((val, idx) => {
                                if (inputs[idx]) {
                                    if (inputs[idx].type === 'radio') {
                                        inputs[idx].checked = (inputs[idx].value === val);
                                    } else {
                                        inputs[idx].value = val;
                                    }
                                }
                            });
                        }
                    }
                });
            }

            // Metrics
            if (rec.metrics) {
                document.getElementById('step-4-blood-vol').value = rec.metrics.bloodVol || '';
                document.getElementById('dilution-factor').value = rec.metrics.dilutionFactor || '2';
                document.getElementById('box1-v').value = rec.metrics.box1v || '';
                document.getElementById('box1-nv').value = rec.metrics.box1nv || '';
                document.getElementById('box2-v').value = rec.metrics.box2v || '';
                document.getElementById('box2-nv').value = rec.metrics.box2nv || '';
                document.getElementById('box3-v').value = rec.metrics.box3v || '';
                document.getElementById('box3-nv').value = rec.metrics.box3nv || '';
                calculateFicoll();
                calculateCellMetrics();
            }

            // Section 6: Cryovials Restoration
            const cryoTbody = document.getElementById('cryovial-tbody');
            if (cryoTbody && rec.cryovials) {
                cryoTbody.innerHTML = '';
                rec.cryovials.forEach(c => {
                    const tr = document.createElement('tr');
                    tr.className = "cryo-row";
                    tr.innerHTML = '<td class="p-2 text-center font-bold text-slate-600">' + c.vialNum + '</td>' +
                        '<td class="p-2"><input type="text" class="table-input cryo-id" value="' + (c.id || '') + '"></td>' +
                        '<td class="p-2"><input type="text" class="table-input cryo-vol" value="' + (c.vol || '1.0') + '"></td>' +
                        '<td class="p-2"><input type="text" class="table-input cryo-target" value="' + (c.target || '10,000,000') + '"></td>' +
                        '<td class="p-2"><input type="time" class="table-input cryo-80time" value="' + (c.time80 || '') + '"></td>' +
                        '<td class="p-2"><input type="time" class="table-input cryo-ln2time" value="' + (c.timeLn2 || '') + '"></td>' +
                        '<td class="p-2"><input type="text" class="table-input cryo-loc" value="' + (c.loc || '') + '"></td>' +
                        '<td class="p-2"><input type="text" class="table-input cryo-init" value="' + (c.init || '') + '"></td>' +
                        '<td class="p-2 text-center no-print">' +
                            '<button onclick="this.closest(\'tr\').remove()" class="text-rose-500 hover:text-rose-700 p-1"><i class="fa-solid fa-trash"></i></button>' +
                        '</td>';
                    cryoTbody.appendChild(tr);
                });
            }

            // Section 7: Quality Control Points
            if (rec.qcPoints) {
                const qcRows = document.querySelectorAll('#qc-tbody tr');
                rec.qcPoints.forEach((qc, idx) => {
                    if (qcRows[idx]) {
                        if (qcRows[idx].cells[1]?.querySelector('input')) qcRows[idx].cells[1].querySelector('input').value = qc.obs || '';
                        if (qcRows[idx].cells[2]?.querySelector('select')) qcRows[idx].cells[2].querySelector('select').value = qc.status || 'Pass';
                        if (qcRows[idx].cells[3]?.querySelector('input')) qcRows[idx].cells[3].querySelector('input').value = qc.init || '';
                    }
                });
            }

            // Section 8: Deviations Restoration
            const devTbody = document.getElementById('deviation-tbody');
            if (devTbody && rec.deviations) {
                devTbody.innerHTML = '';
                rec.deviations.forEach(dev => {
                    const tr = document.createElement('tr');
                    tr.innerHTML = '<td class="p-2"><input type="text" class="table-input" value="' + (dev.devID || '') + '"></td>' +
                        '<td class="p-2"><input type="datetime-local" class="table-input" value="' + (dev.dateTime || '') + '"></td>' +
                        '<td class="p-2"><textarea class="table-input" rows="1">' + (dev.desc || '') + '</textarea></td>' +
                        '<td class="p-2"><input type="text" class="table-input" value="' + (dev.sign || '') + '"></td>' +
                        '<td class="p-2 text-center no-print">' +
                            '<button onclick="this.closest(\'tr\').remove()" class="text-rose-500 hover:text-rose-700 p-1"><i class="fa-solid fa-trash"></i></button>' +
                        '</td>';
                    devTbody.appendChild(tr);
                });
            }

            // Section 9: Final Release
            if (rec.finalRelease) {
                document.getElementById('final-sample-id').value = rec.finalRelease.sampleID || rec.sampleID || '';
                document.getElementById('final-start-vol').value = rec.finalRelease.startVol || '';
                document.getElementById('final-total-cells').value = rec.finalRelease.totalCells || '';
                document.getElementById('final-conc').value = rec.finalRelease.conc || '';
                document.getElementById('final-full-vials').value = rec.finalRelease.fullVials || '';
                document.getElementById('final-partial-vials').value = rec.finalRelease.partialVials || '';
                document.getElementById('final-storage-loc').value = rec.finalRelease.storageLoc || '';
                document.getElementById('final-operator').value = rec.finalRelease.operator || '';
                document.getElementById('final-reviewer').value = rec.finalRelease.reviewer || '';

                const rad = document.querySelector('input[name="proc_status"][value="' + rec.finalRelease.status + '"]');
                if (rad) rad.checked = true;
            }

            // Section 10: Signatures
            if (rec.signatures) {
                document.getElementById('sign-op-name').value = rec.signatures.opName || '';
                document.getElementById('sign-op-sig').value = rec.signatures.opSig || '';
                document.getElementById('sign-op-date').value = rec.signatures.opDate || '';
                document.getElementById('sign-rev-name').value = rec.signatures.revName || '';
                document.getElementById('sign-rev-sig').value = rec.signatures.revSig || '';
                document.getElementById('sign-rev-date').value = rec.signatures.revDate || '';
                document.getElementById('sign-qa-name').value = rec.signatures.qaName || '';
                document.getElementById('sign-qa-sig').value = rec.signatures.qaSig || '';
                document.getElementById('sign-qa-date').value = rec.signatures.qaDate || '';
            }

            // Every remaining control (initials, times, checklists, radios...) as saved.
            if (rec.formSnapshot) applySopFormSnapshot(rec.formSnapshot);

            setupCustodyAutoPopulate();
            restoreSopPatientSelection(rec);

            const banner = document.getElementById('edit-mode-banner');
            if (banner) banner.classList.remove('hidden');
            const label = document.getElementById('editing-sample-id-label');
            if (label) label.innerText = rec.sampleID || id;
            const title = document.getElementById('edit-mode-title');
            if (title) title.innerText = sopViewOnly ? "Viewing Record (Read-Only)" : "Editing Existing Record";
            const subtitle = document.getElementById('edit-mode-subtitle');
            if (subtitle) subtitle.innerText = sopViewOnly ? "Nothing can be changed in this view. Record ID:" : "You are currently modifying record ID:";
            const closeBtn = document.getElementById('banner-close-btn');
            if (closeBtn) closeBtn.innerHTML = '<i class="fa-solid fa-xmark mr-1.5"></i> ' + (sopViewOnly ? "Close View" : "Close / Cancel Edit");
            const editBtn = document.getElementById('banner-edit-btn');
            if (editBtn) editBtn.classList.toggle('hidden', !(sopViewOnly && canEdit));

            switchSopTab('entry');
            applySopRolePermissions();
            window.scrollTo({ top: 0, behavior: "smooth" });
            showToast((sopViewOnly ? "Viewing record (read-only): " : "Loaded record for editing: ") + (rec.sampleID || id), sopViewOnly ? "blue" : "emerald");
        }


        function deleteRecord(id) {
            if (!canDo("sop", "delete")) return;
            if (confirm("Are you sure you want to delete this record?")) {
                sopRecordsList = sopRecordsList.filter(r => r.id !== id);
                if (Array.isArray(appState.sopRecords) && appState.sopRecords.some(r => r && r.id === id)) {
                    appState.sopRecords = appState.sopRecords.filter(r => !r || r.id !== id);
                    saveToLocalStorage();
                }
                renderLogsTable(sopRecordsList);
                updateKPICards(sopRecordsList);
                logAudit("SOP Execution", "Delete", "Deleted SOP record " + id, { entity: String(id) });
                showToast("Record deleted successfully.", "amber");
                if (db) {
                    db.ref('records/' + id).remove();
                }
            }
        }


        function renderLogsTable(records) {
            const tbody = document.getElementById('logs-tbody');
            if (!tbody) return;
            tbody.innerHTML = '';

            if (!records || records.length === 0) {
                tbody.innerHTML = '<tr><td colspan="9" class="text-center p-4 text-slate-400">No processing logs found.</td></tr>';
                return;
            }

            records.forEach(function(rec) {
                let badgeClass = "bg-emerald-100 text-emerald-800 border-emerald-200";
                if (rec.status === 'Hold') badgeClass = "bg-amber-100 text-amber-800 border-amber-200";
                if (rec.status === 'Deviation pending') badgeClass = "bg-rose-100 text-rose-800 border-rose-200";

                const createdTime = rec.createdAt || (rec.timestamp ? joDateTime(rec.timestamp, true) : 'N/A');
                const sopCanEdit = canDo("sop", "edit"), sopCanDelete = canDo("sop", "delete");

                const tr = document.createElement('tr');
                tr.className = "hover:bg-slate-50 transition-colors";
                tr.innerHTML = '<td class="p-3 font-semibold text-blue-900">' + (rec.sampleID || 'N/A') + '</td>' +
                    '<td class="p-3">' + (rec.patientID || 'N/A') + '</td>' +
                    '<td class="p-3 text-xs text-slate-500">' + createdTime + '</td>' +
                    '<td class="p-3 font-medium">' + (rec.operator || 'N/A') + '</td>' +
                    '<td class="p-3 font-bold text-slate-700">' + (rec.viabilityPct || 0) + '%</td>' +
                    '<td class="p-3">' + (rec.totalCells || '0') + '</td>' +
                    '<td class="p-3 text-center font-semibold">' + (rec.cryovialCount || 0) + '</td>' +
                    '<td class="p-3"><span class="px-2 py-0.5 text-xs font-semibold rounded border ' + badgeClass + '">' + (rec.status || 'Released') + '</span></td>' +
                    '<td class="p-3 text-center">' +
                        '<div class="inline-flex items-center space-x-1">' +
                            '<button onclick="viewSopRecord(\'' + rec.id + '\')" title="View Record (Read-Only)" class="w-7 h-7 bg-slate-50 text-slate-600 hover:bg-slate-700 hover:text-white rounded flex items-center justify-center transition-colors border border-slate-200 shadow-sm">' +
                                '<i class="fa-solid fa-eye text-xs"></i>' +
                            '</button>' +
                            (sopCanEdit ? '<button onclick="editRecord(\'' + rec.id + '\')" title="Edit Record" class="w-7 h-7 bg-blue-50 text-blue-600 hover:bg-blue-600 hover:text-white rounded flex items-center justify-center transition-colors border border-blue-200 shadow-sm">' +
                                '<i class="fa-solid fa-pen text-xs"></i>' +
                            '</button>' : '') +
                            (sopCanDelete ? '<button onclick="deleteRecord(\'' + rec.id + '\')" title="Delete Record" class="w-7 h-7 bg-rose-50 text-rose-600 hover:bg-rose-600 hover:text-white rounded flex items-center justify-center transition-colors border border-rose-200 shadow-sm">' +
                                '<i class="fa-solid fa-trash text-xs"></i>' +
                            '</button>' : '') +
                        '</div>' +
                    '</td>';
                tbody.appendChild(tr);
            });
        }


        function filterLogsTable() {
            const query = document.getElementById('log-search-input')?.value.toLowerCase() || '';
            const status = document.getElementById('log-status-filter')?.value || 'ALL';

            const filtered = sopRecordsList.filter(function(r) {
                const matchesSearch = (r.sampleID && r.sampleID.toLowerCase().includes(query)) ||
                                      (r.patientID && r.patientID.toLowerCase().includes(query)) ||
                                      (r.diseaseCode && r.diseaseCode.toLowerCase().includes(query)) ||
                                      (r.operator && r.operator.toLowerCase().includes(query));
                const matchesStatus = status === 'ALL' || r.status === status;
                return matchesSearch && matchesStatus;
            });
            renderLogsTable(filtered);
        }


        function exportSopLogsToExcel() {
            if (sopRecordsList.length === 0) {
                showToast("No data available to export.", "amber");
                return;
            }
            const worksheet = XLSX.utils.json_to_sheet(sopRecordsList.map(r => ({
                Sample_ID: r.sampleID,
                Disease: r.diseaseCode,
                Patient_ID: r.patientID,
                Operator: r.operator,
                Processing_Date: r.processingDate,
                Viability_Pct: r.viabilityPct + "%",
                Total_Yield: r.totalCells,
                Cryovials: r.cryovialCount,
                Status: r.status,
                Created_At: r.createdAt
            })));
            
            const workbook = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(workbook, worksheet, "PBMC Logs");
            XLSX.writeFile(workbook, "PBMC_Isolation_Logs_" + joToday() + ".xlsx");
            showToast("Excel sheet generated & exported.", "emerald");
        }


        function clearSopForm(skipConfirm) {
            if (!canAnyWrite("sop") && !skipConfirm) return;
            if (skipConfirm === true || confirm("Are you sure you want to clear the entry form?")) {
                if (sopPristineSnapshot) {
                    // Back to the form's original defaults (e.g. Processing status = Released).
                    applySopFormSnapshot(sopPristineSnapshot);
                } else {
                    document.querySelectorAll('#sop-panel-entry input[type="text"], #sop-panel-entry input[type="number"], #sop-panel-entry input[type="time"], #sop-panel-entry input[type="date"], #sop-panel-entry textarea, #sop-panel-entry input[type="datetime-local"]').forEach(function(i) { if (!['active-edit-id', 'permanent-edit-key'].includes(i.id)) i.value = ''; });
                    document.querySelectorAll('#sop-panel-entry input[type="checkbox"], #sop-panel-entry input[type="radio"]').forEach(function(i) { i.checked = false; });
                }
                initMaterialsTable();
                initCryovialRows();
                document.getElementById('deviation-tbody').innerHTML = '';
                setupCustodyAutoPopulate();
                resetSopPatientSelection();
                showToast("Form cleared.", "emerald");
            }
        }


        function updateKPICards(records) {
            const totalEl = document.getElementById('kpi-total-samples');
            if (totalEl) totalEl.innerText = records.length;
            
            const avgViab = records.length ? (records.reduce(function(acc, curr) { return acc + (curr.viabilityPct || 0); }, 0) / records.length).toFixed(1) : 0;
            const viabEl = document.getElementById('kpi-avg-viability');
            if (viabEl) viabEl.innerText = avgViab + "%";
            
            const totalVials = records.reduce(function(acc, curr) { return acc + (curr.cryovialCount || 0); }, 0);
            const vialsEl = document.getElementById('kpi-total-vials');
            if (vialsEl) vialsEl.innerText = totalVials;
            
            const deviations = records.filter(function(r) { return r.status === 'Deviation pending'; }).length;
            const devEl = document.getElementById('kpi-total-deviations');
            if (devEl) devEl.innerText = deviations;

            let totalYieldSum = 0;
            let countYield = 0;
            records.forEach(function(r) {
                if (r.totalCells || (r.metrics && r.metrics.totalYield)) {
                    const val = r.totalCells || r.metrics.totalYield;
                    const parsed = parseFloat(String(val).replace(/,/g, ''));
                    if (!isNaN(parsed)) {
                        totalYieldSum += parsed;
                        countYield++;
                    }
                }
            });
            const avgYield = countYield > 0 ? (totalYieldSum / countYield / 1e6).toFixed(1) + 'M' : '0M';
            const yieldEl = document.getElementById('kpi-avg-yield');
            if (yieldEl) yieldEl.innerText = avgYield;
        }


        function renderDashboardCharts() {
            Object.keys(sopChartInstances).forEach(function(key) { sopChartInstances[key].destroy(); });

            const diseaseCounts = {};
            sopRecordsList.forEach(function(r) {
                const disease = r.diseaseCode || 'Unknown';
                diseaseCounts[disease] = (diseaseCounts[disease] || 0) + 1;
            });

            const canvasDisease = document.getElementById('chart-disease');
            if (canvasDisease) {
                sopChartInstances.disease = new Chart(canvasDisease.getContext('2d'), {
                    type: 'bar',
                    data: {
                        labels: Object.keys(diseaseCounts),
                        datasets: [{
                            label: 'Samples per Disease',
                            data: Object.values(diseaseCounts),
                            backgroundColor: '#3b82f6',
                            borderRadius: 6
                        }]
                    },
                    options: { responsive: true, maintainAspectRatio: false }
                });
            }

            const dates = sopRecordsList.map(function(r) { return r.processingDate || 'Unknown'; });
            const datesCount = {};
            dates.forEach(function(d) { datesCount[d] = (datesCount[d] || 0) + 1; });

            const canvasTrends = document.getElementById('chart-trends');
            if (canvasTrends) {
                sopChartInstances.trends = new Chart(canvasTrends.getContext('2d'), {
                    type: 'line',
                    data: {
                        labels: Object.keys(datesCount),
                        datasets: [{
                            label: 'Samples Processed',
                            data: Object.values(datesCount),
                            borderColor: '#2563eb',
                            backgroundColor: 'rgba(37, 99, 235, 0.1)',
                            fill: true,
                            tension: 0.3
                        }]
                    },
                    options: { responsive: true, maintainAspectRatio: false }
                });
            }

            const opViab = {};
            sopRecordsList.forEach(function(r) {
                const op = r.operator || 'Unknown';
                if (!opViab[op]) opViab[op] = [];
                opViab[op].push(r.viabilityPct || 0);
            });
            const opAvg = {};
            Object.keys(opViab).forEach(function(op) {
                opAvg[op] = (opViab[op].reduce(function(a,b) { return a+b; }, 0) / opViab[op].length).toFixed(1);
            });

            const canvasOp = document.getElementById('chart-operator');
            if (canvasOp) {
                sopChartInstances.operator = new Chart(canvasOp.getContext('2d'), {
                    type: 'bar',
                    data: {
                        labels: Object.keys(opAvg),
                        datasets: [{
                            label: 'Average Viability (%)',
                            data: Object.values(opAvg),
                            backgroundColor: '#10b981',
                            borderRadius: 6
                        }]
                    },
                    options: { responsive: true, maintainAspectRatio: false, scales: { y: { max: 100 } } }
                });
            }

            const diseaseViab = {};
            sopRecordsList.forEach(function(r) {
                const disease = r.diseaseCode || 'Unknown';
                if (!diseaseViab[disease]) diseaseViab[disease] = [];
                diseaseViab[disease].push(r.viabilityPct || 0);
            });
            const diseaseViabAvg = {};
            Object.keys(diseaseViab).forEach(function(d) {
                diseaseViabAvg[d] = (diseaseViab[d].reduce(function(a, b) { return a + b; }, 0) / diseaseViab[d].length).toFixed(1);
            });

            const canvasDisViab = document.getElementById('chart-disease-viability');
            if (canvasDisViab) {
                sopChartInstances.diseaseViability = new Chart(canvasDisViab.getContext('2d'), {
                    type: 'bar',
                    data: {
                        labels: Object.keys(diseaseViabAvg),
                        datasets: [{
                            label: 'Avg Viability (%)',
                            data: Object.values(diseaseViabAvg),
                            backgroundColor: '#8b5cf6',
                            borderRadius: 6
                        }]
                    },
                    options: { responsive: true, maintainAspectRatio: false, scales: { y: { max: 100 } } }
                });
            }

            const statusCounts = { 'Released': 0, 'Hold': 0, 'Deviation pending': 0 };
            sopRecordsList.forEach(function(r) {
                if (statusCounts[r.status] !== undefined) statusCounts[r.status]++;
            });

            const canvasStatus = document.getElementById('chart-status');
            if (canvasStatus) {
                sopChartInstances.status = new Chart(canvasStatus.getContext('2d'), {
                    type: 'doughnut',
                    data: {
                        labels: Object.keys(statusCounts),
                        datasets: [{
                            data: Object.values(statusCounts),
                            backgroundColor: ['#10b981', '#f59e0b', '#f43f5e']
                        }]
                    },
                    options: { responsive: true, maintainAspectRatio: false }
                });
            }

            const sampleTypeCounts = {};
            sopRecordsList.forEach(function(r) {
                const st = r.sampleType || 'Whole Blood';
                sampleTypeCounts[st] = (sampleTypeCounts[st] || 0) + 1;
            });

            const canvasTypes = document.getElementById('chart-sample-types');
            if (canvasTypes) {
                sopChartInstances.sampleTypes = new Chart(canvasTypes.getContext('2d'), {
                    type: 'pie',
                    data: {
                        labels: Object.keys(sampleTypeCounts),
                        datasets: [{
                            data: Object.values(sampleTypeCounts),
                            backgroundColor: ['#06b6d4', '#f97316', '#84cc16', '#e11d48', '#a855f7']
                        }]
                    },
                    options: { responsive: true, maintainAspectRatio: false }
                });
            }
        }



        function switchSopTab(tab) {
            tab = firstVisibleTab("sop", tab, ["entry", "historical", "analytics"]);
            ["entry", "historical", "analytics"].forEach(t => {
                const panelEl = document.getElementById("sop-panel-" + t);
                if (panelEl) panelEl.classList.toggle("hidden", t !== tab);
                const btn = document.getElementById("sop-tab-" + t);
                if (btn) btn.className = t === tab
                    ? "px-4 py-2 rounded-lg text-xs font-bold bg-blue-600 text-white"
                    : "px-4 py-2 rounded-lg text-xs font-bold bg-slate-100 text-slate-700 hover:bg-slate-200";
            });
            if (tab === "historical") renderLogsTable(sopRecordsList);
            if (tab === "analytics") { updateKPICards(sopRecordsList); renderDashboardCharts(); }
            applySopRolePermissions();
        }

        function applySopRolePermissions() {
            // Locked when the role cannot add (new record) or edit (record open for editing).
            const isViewer = !canDo("sop", sopEditingRecordId ? "edit" : "add");
            const locked = isViewer || (typeof sopViewOnly !== "undefined" && sopViewOnly);
            const panel = document.getElementById("sop-panel-entry");
            if (panel) panel.classList.toggle("sop-readonly", locked);
            document.querySelectorAll("#sop-panel-entry input, #sop-panel-entry select, #sop-panel-entry textarea").forEach(el => {
                if (locked) el.setAttribute("disabled", "true");
                else el.removeAttribute("disabled");
            });
            // The patient code box is only usable once a disease is chosen.
            const codeInput = document.getElementById("sop-patient-code");
            const diseaseSel = document.getElementById("sop-disease-select");
            if (!locked && codeInput && diseaseSel && !diseaseSel.value) codeInput.setAttribute("disabled", "true");
            ["toolbar-clear-btn", "toolbar-save-btn", "add-equipment-btn",
             "add-cryovial-btn", "add-deviation-btn", "footer-action-container", "banner-save-btn"
            ].forEach(id => {
                const el = document.getElementById(id);
                if (el) el.classList.toggle("hidden", locked);
            });
            const newBtn = document.getElementById("toolbar-new-btn");
            if (newBtn) newBtn.classList.toggle("hidden", !canDo("sop", "add"));
            renderLogsTable(sopRecordsList);
        }
