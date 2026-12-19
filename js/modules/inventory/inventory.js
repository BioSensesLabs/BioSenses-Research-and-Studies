        // ==================== INVENTORY MODULE ====================
        const INVENTORY_TABS = [
            { key: "dashboard", label: "Dashboard" },
            { key: "suppliers", label: "Suppliers Directory" },
            { key: "items", label: "Inventory Items" }
        ];
        let inventoryTab = "dashboard";

        function invData() {
            if (!appState.inventory || typeof appState.inventory !== "object") appState.inventory = {};
            if (!Array.isArray(appState.inventory.suppliers)) appState.inventory.suppliers = [];
            if (!Array.isArray(appState.inventory.items)) appState.inventory.items = [];
            return appState.inventory;
        }

        function invId(prefix) {
            return prefix + "-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6);
        }

        function supplierNameById(id) {
            const s = invData().suppliers.find(x => x.id === id);
            return s ? s.name : "";
        }

        // An item is low when its current quantity has reached the minimum threshold.
        function isLowStock(item) {
            const qty = Number(item && item.qty);
            const min = Number(item && item.minQty);
            if (!isFinite(qty) || !isFinite(min)) return false;
            return qty <= min;
        }

        function inventoryItemSuppliers(item) {
            const ids = Array.isArray(item && item.supplierIds) ? item.supplierIds : [];
            return ids.map(supplierNameById).filter(Boolean);
        }

        function switchInventoryTab(tab) {
            tab = firstVisibleTab("inventory", tab, ["dashboard", "suppliers", "items"]);
            inventoryTab = tab;
            ["dashboard", "suppliers", "items"].forEach(t => {
                const panel = document.getElementById("inventory-panel-" + t);
                if (panel) panel.classList.toggle("hidden", t !== tab);
                const btn = document.getElementById("inventory-tab-" + t);
                if (btn) btn.className = t === tab
                    ? "px-4 py-2 rounded-lg text-xs font-bold bg-teal-600 text-white"
                    : "px-4 py-2 rounded-lg text-xs font-bold bg-slate-100 text-slate-700 hover:bg-slate-200";
            });
            const addSupplier = document.getElementById("inventory-add-supplier-btn");
            const addItem = document.getElementById("inventory-add-item-btn");
            if (addSupplier) addSupplier.classList.toggle("hidden", tab === "items");
            if (addItem) addItem.classList.toggle("hidden", tab === "suppliers");
            applyRolePermissions();
            renderInventoryCurrentTab();
        }

        function renderInventoryTabs() {
            const box = document.getElementById("inventory-tabs");
            if (!box) return;
            box.innerHTML = INVENTORY_TABS.map(t =>
                `<button id="inventory-tab-${t.key}" onclick="switchInventoryTab('${t.key}')">${t.label}</button>`
            ).join("");
            switchInventoryTab(inventoryTab);
        }

        function renderInventoryCurrentTab() {
            if (!document.getElementById("mod-inventory")) return;
            const q = ((document.getElementById("inventory-search") || {}).value || "").trim().toLowerCase();
            if (inventoryTab === "dashboard") renderInventoryDashboard();
            else if (inventoryTab === "suppliers") renderSuppliersTable(q);
            else renderInventoryItemsTable(q);
        }

        function renderSuppliersTable(q) {
            const tbody = document.getElementById("supplier-tbody");
            if (!tbody) return;
            const term = (q || "").trim().toLowerCase();
            const suppliers = invData().suppliers.filter(s => !term ||
                [s.name, s.pocName, s.pocMobile].some(v => String(v || "").toLowerCase().includes(term)));
            if (!suppliers.length) {
                tbody.innerHTML = `<tr><td colspan="5" class="px-3 py-8 text-center text-slate-500">${term ? "No suppliers match your search." : "No suppliers yet. Add your first supplier."}</td></tr>`;
                return;
            }
            tbody.innerHTML = suppliers.map(s => {
                const itemCount = invData().items.filter(i => (i.supplierIds || []).includes(s.id)).length;
                return `<tr>
                    <td class="px-3 py-2 font-semibold text-slate-900">${escapeHtml(s.name)}</td>
                    <td class="px-3 py-2">${escapeHtml(s.pocName || "")}</td>
                    <td class="px-3 py-2 font-mono">${escapeHtml(s.pocMobile || "")}</td>
                    <td class="px-3 py-2 text-right font-bold text-teal-700">${itemCount}</td>
                    <td class="px-3 py-2">
                        <div class="flex items-center gap-2">
                            <button onclick="openSupplierModal('${escapeAttr(s.id)}')" class="btn-write${pv("inventory", "edit")} text-blue-600 hover:text-blue-800" title="Edit"><i class="fa-solid fa-pen"></i></button>
                            <button onclick="deleteSupplier('${escapeAttr(s.id)}')" class="btn-write${pv("inventory", "delete")} text-rose-600 hover:text-rose-800" title="Delete"><i class="fa-solid fa-trash"></i></button>
                        </div>
                    </td>
                </tr>`;
            }).join("");
        }

        function renderInventoryItemsTable(q) {
            const tbody = document.getElementById("inventory-item-tbody");
            if (!tbody) return;
            const term = (q || "").trim().toLowerCase();
            const items = invData().items.filter(i => !term ||
                [i.name, i.uom].some(v => String(v || "").toLowerCase().includes(term)) ||
                inventoryItemSuppliers(i).some(n => n.toLowerCase().includes(term)));
            if (!items.length) {
                tbody.innerHTML = `<tr><td colspan="7" class="px-3 py-8 text-center text-slate-500">${term ? "No items match your search." : "No inventory items yet. Add your first item."}</td></tr>`;
                return;
            }
            tbody.innerHTML = items.map(i => {
                const low = isLowStock(i);
                const suppliers = inventoryItemSuppliers(i);
                return `<tr class="${low ? "bg-rose-50/60" : ""}">
                    <td class="px-3 py-2 font-semibold text-slate-900">${escapeHtml(i.name)}</td>
                    <td class="px-3 py-2">${escapeHtml(i.uom || "")}</td>
                    <td class="px-3 py-2 text-right font-mono font-bold ${low ? "text-rose-600" : "text-slate-900"}">${escapeHtml(String(i.qty))}</td>
                    <td class="px-3 py-2 text-right font-mono text-slate-600">${escapeHtml(String(i.minQty))}</td>
                    <td class="px-3 py-2">${suppliers.length ? suppliers.map(n => `<span class="inline-block bg-teal-50 text-teal-800 border border-teal-200 rounded px-1.5 py-0.5 mr-1 mb-1 text-[10px] font-semibold">${escapeHtml(n)}</span>`).join("") : `<span class="text-slate-400">—</span>`}</td>
                    <td class="px-3 py-2">${low
                        ? `<span class="inline-flex items-center gap-1 bg-rose-100 text-rose-700 border border-rose-200 rounded-full px-2 py-0.5 text-[10px] font-bold"><i class="fa-solid fa-triangle-exclamation"></i> Low</span>`
                        : `<span class="inline-flex items-center gap-1 bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-full px-2 py-0.5 text-[10px] font-bold"><i class="fa-solid fa-check"></i> OK</span>`}</td>
                    <td class="px-3 py-2">
                        <div class="flex items-center gap-2">
                            <button onclick="openInventoryItemModal('${escapeAttr(i.id)}')" class="btn-write${pv("inventory", "edit")} text-blue-600 hover:text-blue-800" title="Edit"><i class="fa-solid fa-pen"></i></button>
                            <button onclick="deleteInventoryItem('${escapeAttr(i.id)}')" class="btn-write${pv("inventory", "delete")} text-rose-600 hover:text-rose-800" title="Delete"><i class="fa-solid fa-trash"></i></button>
                        </div>
                    </td>
                </tr>`;
            }).join("");
        }

        function renderInventoryDashboard() {
            const data = invData();
            const items = data.items;
            const suppliers = data.suppliers;
            const low = items.filter(isLowStock);
            const totalUnits = items.reduce((a, i) => a + (Number(i.qty) || 0), 0);

            const cards = document.getElementById("inventory-stats-cards");
            if (cards) {
                cards.innerHTML = `
                    <div class="bg-white rounded-xl border border-slate-200 p-4">
                        <div class="text-xs text-slate-500">Inventory Items</div>
                        <div class="text-2xl font-extrabold text-slate-900 mt-1">${items.length}</div>
                    </div>
                    <div class="bg-white rounded-xl border border-slate-200 p-4">
                        <div class="text-xs text-slate-500">Suppliers</div>
                        <div class="text-2xl font-extrabold text-teal-600 mt-1">${suppliers.length}</div>
                    </div>
                    <div class="bg-white rounded-xl border ${low.length ? "border-rose-200" : "border-slate-200"} p-4">
                        <div class="text-xs text-slate-500">Low / At Minimum</div>
                        <div class="text-2xl font-extrabold ${low.length ? "text-rose-600" : "text-slate-900"} mt-1">${low.length}</div>
                    </div>
                    <div class="bg-white rounded-xl border border-slate-200 p-4">
                        <div class="text-xs text-slate-500">Stock Healthy</div>
                        <div class="text-2xl font-extrabold text-emerald-600 mt-1">${items.length - low.length}</div>
                    </div>
                    <div class="bg-white rounded-xl border border-slate-200 p-4">
                        <div class="text-xs text-slate-500">Total Units on Hand</div>
                        <div class="text-2xl font-extrabold text-slate-900 mt-1">${totalUnits.toLocaleString()}</div>
                    </div>`;
            }

            const badge = document.getElementById("inventory-low-count-badge");
            if (badge) badge.textContent = low.length + (low.length === 1 ? " item" : " items");

            const lowBody = document.getElementById("inventory-low-tbody");
            if (lowBody) {
                if (!low.length) {
                    lowBody.innerHTML = `<tr><td colspan="6" class="px-3 py-8 text-center text-emerald-700 font-semibold">Every item is above its minimum quantity.</td></tr>`;
                } else {
                    lowBody.innerHTML = low.map(i => {
                        const shortfall = (Number(i.minQty) || 0) - (Number(i.qty) || 0);
                        const names = inventoryItemSuppliers(i);
                        return `<tr class="bg-rose-50/60">
                            <td class="px-3 py-2 font-semibold text-slate-900">${escapeHtml(i.name)}</td>
                            <td class="px-3 py-2">${escapeHtml(i.uom || "")}</td>
                            <td class="px-3 py-2 text-right font-mono font-bold text-rose-600">${escapeHtml(String(i.qty))}</td>
                            <td class="px-3 py-2 text-right font-mono text-slate-600">${escapeHtml(String(i.minQty))}</td>
                            <td class="px-3 py-2 text-right font-mono font-bold text-rose-700">${shortfall > 0 ? escapeHtml(String(shortfall)) : "0"}</td>
                            <td class="px-3 py-2 text-slate-600">${names.length ? names.map(escapeHtml).join(", ") : "—"}</td>
                        </tr>`;
                    }).join("");
                }
            }

            if (typeof Chart === "undefined") return;

            destroyChart("invHealth");
            const healthCanvas = document.getElementById("chart-inventory-health");
            if (healthCanvas) {
                charts.invHealth = new Chart(healthCanvas.getContext("2d"), {
                    type: "doughnut",
                    data: {
                        labels: ["Healthy", "Low / At Minimum"],
                        datasets: [{ data: [items.length - low.length, low.length], backgroundColor: ["#10b981", "#f43f5e"], borderWidth: 0 }]
                    },
                    options: { responsive: true, maintainAspectRatio: false, cutout: "62%" }
                });
            }

            destroyChart("invSuppliers");
            const supCanvas = document.getElementById("chart-inventory-suppliers");
            if (supCanvas) {
                const counts = suppliers.map(s => ({ name: s.name, n: items.filter(i => (i.supplierIds || []).includes(s.id)).length }));
                counts.sort((a, b) => b.n - a.n);
                charts.invSuppliers = new Chart(supCanvas.getContext("2d"), {
                    type: "bar",
                    data: {
                        labels: counts.slice(0, 8).map(c => c.name),
                        datasets: [{ label: "Items", data: counts.slice(0, 8).map(c => c.n), backgroundColor: "#0d9488" }]
                    },
                    options: { responsive: true, maintainAspectRatio: false, indexAxis: "y", plugins: { legend: { display: false } } }
                });
            }

            destroyChart("invUom");
            const uomCanvas = document.getElementById("chart-inventory-uom");
            if (uomCanvas) {
                const byUom = {};
                items.forEach(i => {
                    const k = String(i.uom || "Unspecified");
                    byUom[k] = (byUom[k] || 0) + 1;
                });
                const palette = ["#0ea5e9", "#8b5cf6", "#f59e0b", "#14b8a6", "#ec4899", "#64748b"];
                charts.invUom = new Chart(uomCanvas.getContext("2d"), {
                    type: "pie",
                    data: {
                        labels: Object.keys(byUom),
                        datasets: [{ data: Object.values(byUom), backgroundColor: Object.keys(byUom).map((_, i) => palette[i % palette.length]), borderWidth: 0 }]
                    },
                    options: { responsive: true, maintainAspectRatio: false }
                });
            }

            destroyChart("invCoverage");
            const coverCanvas = document.getElementById("chart-inventory-coverage");
            if (coverCanvas) {
                charts.invCoverage = new Chart(coverCanvas.getContext("2d"), {
                    type: "bar",
                    data: {
                        labels: suppliers.map(s => s.name),
                        datasets: [
                            { label: "Items supplied", data: suppliers.map(s => items.filter(i => (i.supplierIds || []).includes(s.id)).length), backgroundColor: "#0d9488" },
                            { label: "Low stock items", data: suppliers.map(s => items.filter(i => (i.supplierIds || []).includes(s.id) && isLowStock(i)).length), backgroundColor: "#f43f5e" }
                        ]
                    },
                    options: { responsive: true, maintainAspectRatio: false }
                });
            }
        }

        // ---- supplier CRUD ----
        function openSupplierModal(id) {
            if (!(canDo("inventory", id ? "edit" : "add"))) { showToast("Your role cannot edit inventory.", "amber"); return; }
            const s = id ? invData().suppliers.find(x => x.id === id) : null;
            document.getElementById("supplier-modal-title").innerText = s ? "Edit Supplier" : "Add Supplier";
            document.getElementById("supplier-id").value = s ? s.id : "";
            document.getElementById("supplier-name").value = s ? s.name : "";
            document.getElementById("supplier-poc-name").value = s ? (s.pocName || "") : "";
            document.getElementById("supplier-poc-mobile").value = s ? (s.pocMobile || "") : "";
            document.getElementById("supplier-modal").classList.remove("hidden");
            document.getElementById("supplier-name").focus();
        }

        function closeSupplierModal() {
            document.getElementById("supplier-modal").classList.add("hidden");
        }

        function saveSupplier(event) {
            if (event) event.preventDefault();
            if (!(canAnyWrite("inventory"))) { showToast("Your role cannot edit inventory.", "amber"); return; }
            const data = invData();
            const id = document.getElementById("supplier-id").value;
            const name = document.getElementById("supplier-name").value.trim();
            const pocName = document.getElementById("supplier-poc-name").value.trim();
            const pocMobile = document.getElementById("supplier-poc-mobile").value.trim();

            if (!name) { showToast("Supplier name is required.", "amber"); return; }
            if (!pocName) { showToast("POC name is required.", "amber"); return; }
            if (!pocMobile) { showToast("POC mobile number is required.", "amber"); return; }
            const dup = data.suppliers.find(s => normText(s.name) === normText(name) && s.id !== id);
            if (dup) { showToast("A supplier with this name already exists.", "amber"); return; }

            if (id) {
                const s = data.suppliers.find(x => x.id === id);
                if (!s) return;
                Object.assign(s, { name: name, pocName: pocName, pocMobile: pocMobile });
                logAudit("Inventory", "Update", "Supplier edited: " + name, { entity: name });
                showToast("Supplier updated.", "emerald");
            } else {
                data.suppliers.push({ id: invId("sup"), name: name, pocName: pocName, pocMobile: pocMobile });
                logAudit("Inventory", "Create", "Supplier added: " + name, { entity: name });
                showToast("Supplier added.", "emerald");
            }
            saveToLocalStorage();
            closeSupplierModal();
            renderInventoryCurrentTab();
        }

        function deleteSupplier(id) {
            if (!(canDo("inventory", "delete"))) { showToast("Your role cannot edit inventory.", "amber"); return; }
            const s = invData().suppliers.find(x => x.id === id);
            if (!s) return;
            const linked = invData().items.filter(i => (i.supplierIds || []).includes(id));
            const msg = linked.length
                ? `"${s.name}" supplies ${linked.length} inventory item${linked.length === 1 ? "" : "s"}. Deleting will unlink it from those items. Continue?`
                : `Delete supplier "${s.name}"?`;
            askConfirm(msg, function () {
                const data = invData();
                data.suppliers = data.suppliers.filter(x => x.id !== id);
                data.items.forEach(i => { if (Array.isArray(i.supplierIds)) i.supplierIds = i.supplierIds.filter(x => x !== id); });
                logAudit("Inventory", "Delete", "Supplier deleted: " + s.name, { entity: s.name });
                saveToLocalStorage();
                showToast("Supplier deleted.", "emerald");
                renderInventoryCurrentTab();
            });
        }

        // ---- inventory item CRUD ----
        function openInventoryItemModal(id) {
            if (!(canDo("inventory", id ? "edit" : "add"))) { showToast("Your role cannot edit inventory.", "amber"); return; }
            const data = invData();
            const item = id ? data.items.find(x => x.id === id) : null;
            document.getElementById("inventory-item-modal-title").innerText = item ? "Edit Inventory Item" : "Add Inventory Item";
            document.getElementById("inventory-item-id").value = item ? item.id : "";
            document.getElementById("inventory-item-name").value = item ? item.name : "";
            document.getElementById("inventory-item-uom").value = item ? (item.uom || "") : "";
            document.getElementById("inventory-item-qty").value = item ? item.qty : "";
            document.getElementById("inventory-item-min").value = item ? item.minQty : "";

            const uomList = document.getElementById("inventory-uom-options");
            if (uomList) {
                const uoms = Array.from(new Set(data.items.map(i => String(i.uom || "").trim()).filter(Boolean)));
                uomList.innerHTML = uoms.map(u => `<option value="${escapeAttr(u)}"></option>`).join("");
            }

            const box = document.getElementById("inventory-item-suppliers");
            if (box) {
                if (!data.suppliers.length) {
                    box.innerHTML = `<div class="text-slate-500 col-span-2 p-1">No suppliers yet — add one in the Suppliers Directory first.</div>`;
                } else {
                    box.innerHTML = data.suppliers.map(s => `
                        <label class="flex items-center gap-2 px-1.5 py-1 rounded hover:bg-slate-50 cursor-pointer">
                            <input type="checkbox" class="inv-supplier-check" value="${escapeAttr(s.id)}" ${item && (item.supplierIds || []).includes(s.id) ? "checked" : ""}>
                            <span class="text-slate-700">${escapeHtml(s.name)}</span>
                        </label>`).join("");
                }
            }
            const warn = document.getElementById("inventory-item-warning");
            if (warn) warn.classList.add("hidden");
            document.getElementById("inventory-item-modal").classList.remove("hidden");
            document.getElementById("inventory-item-name").focus();
            updateInventoryItemWarning();
            ["inventory-item-qty", "inventory-item-min"].forEach(fid => {
                const el = document.getElementById(fid);
                if (el && !el.__lowBound) {
                    el.__lowBound = true;
                    el.addEventListener("input", updateInventoryItemWarning);
                }
            });
        }

        // Mirrors the table rule so the user sees it before saving.
        function updateInventoryItemWarning() {
            const warn = document.getElementById("inventory-item-warning");
            if (!warn) return;
            const qtyRaw = document.getElementById("inventory-item-qty").value;
            const minRaw = document.getElementById("inventory-item-min").value;
            if (qtyRaw === "" || minRaw === "") { warn.classList.add("hidden"); return; }
            const qty = Number(qtyRaw);
            const min = Number(minRaw);
            if (isFinite(qty) && isFinite(min) && qty <= min) {
                warn.classList.remove("hidden");
                warn.innerHTML = `<i class="fa-solid fa-triangle-exclamation mr-1"></i>Current quantity (${qty}) is at or below the minimum (${min}) — this item will be flagged as low stock.`;
            } else {
                warn.classList.add("hidden");
            }
        }

        function closeInventoryItemModal() {
            document.getElementById("inventory-item-modal").classList.add("hidden");
        }

        function saveInventoryItem(event) {
            if (event) event.preventDefault();
            if (!(canAnyWrite("inventory"))) { showToast("Your role cannot edit inventory.", "amber"); return; }
            const data = invData();
            const id = document.getElementById("inventory-item-id").value;
            const name = document.getElementById("inventory-item-name").value.trim();
            const uom = document.getElementById("inventory-item-uom").value.trim();
            const qtyRaw = document.getElementById("inventory-item-qty").value;
            const minRaw = document.getElementById("inventory-item-min").value;

            if (!name) { showToast("Item name is required.", "amber"); return; }
            if (!uom) { showToast("UOM is required.", "amber"); return; }
            if (qtyRaw === "" || !isFinite(Number(qtyRaw))) { showToast("Current quantity must be a number.", "amber"); return; }
            if (minRaw === "" || !isFinite(Number(minRaw))) { showToast("Minimum quantity must be a number.", "amber"); return; }
            const dup = data.items.find(i => normText(i.name) === normText(name) && i.id !== id);
            if (dup) { showToast("An inventory item with this name already exists.", "amber"); return; }

            const supplierIds = Array.from(document.querySelectorAll(".inv-supplier-check:checked")).map(cb => cb.value);

            if (id) {
                const item = data.items.find(x => x.id === id);
                if (!item) return;
                Object.assign(item, { name: name, uom: uom, qty: Number(qtyRaw), minQty: Number(minRaw), supplierIds: supplierIds });
                logAudit("Inventory", "Update", "Inventory item edited: " + name, { entity: name });
                showToast(isLowStock(item) ? "Item updated — flagged as low stock." : "Item updated.", isLowStock(item) ? "amber" : "emerald");
            } else {
                const item = { id: invId("item"), name: name, uom: uom, qty: Number(qtyRaw), minQty: Number(minRaw), supplierIds: supplierIds, createdAt: new Date().toISOString() };
                data.items.push(item);
                logAudit("Inventory", "Create", "Inventory item added: " + name, { entity: name });
                showToast(isLowStock(item) ? "Item added — flagged as low stock." : "Item added.", isLowStock(item) ? "amber" : "emerald");
            }
            saveToLocalStorage();
            closeInventoryItemModal();
            renderInventoryCurrentTab();
        }

        function deleteInventoryItem(id) {
            if (!(canDo("inventory", "delete"))) { showToast("Your role cannot edit inventory.", "amber"); return; }
            const data = invData();
            const item = data.items.find(x => x.id === id);
            if (!item) return;
            askConfirm(`Delete inventory item "${item.name}"?`, function () {
                data.items = data.items.filter(x => x.id !== id);
                logAudit("Inventory", "Delete", "Inventory item deleted: " + item.name, { entity: item.name });
                saveToLocalStorage();
                showToast("Inventory item deleted.", "emerald");
                renderInventoryCurrentTab();
            });
        }
