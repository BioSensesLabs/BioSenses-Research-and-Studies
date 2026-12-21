// Realtime Database data layer. Everything the UI needs lives behind these
// functions so pages don't touch Database calls directly.
//
// Tree shape:
//   config/general                 { nameEn, nameAr, currencySymbol, timezone, dayStartHour }
//   items/{itemId}                 { nameEn, nameAr, price, active }
//   expenseCategories/{catId}      { nameEn, nameAr, active }
//   expenseSubCategories/{subId}   { categoryId, nameEn, nameAr, active }
//   suppliers/{supplierId}         { nameEn, nameAr, active }
//   paymentMethods/{methodId}      { nameEn, nameAr, active, affectsDrawer }
//   users/{uid}                    { name, email, role: 'admin'|'cashier', active, createdAt }
//   days/{YYYY-MM-DD}              { status, openedAt, openedBy, openingFloat,
//                                    closedAt, closedBy, countedCash, expectedCash, variance,
//                                    totals: { salesCash, salesCliq, salesOtherMethods, salesTotal, salesUnpaid,
//                                              expensesTillCash, expensesOutside, expensesTotal, expensesUnpaid,
//                                              byCategory: {catId: amount}, bySubCategory: {subId: amount},
//                                              bySupplier: {supId: amount}, byItem: {itemId: {name, amount}},
//                                              byPaymentMethod: {pmId: {name, amount}} } }
//   dayOrders/{YYYY-MM-DD}/{orderId}    { items: [{itemId,itemName,qty,unitPrice,amount}], amount,
//                                         customerName, description, fulfillment: 'delivery'|'pickup',
//                                         paymentMethodId, paymentMethodName, paid, createdBy, createdAt }
//   dayExpenses/{YYYY-MM-DD}/{expId}    { categoryId, categoryName, subCategoryId, subCategoryName,
//                                         supplierId, supplierName, quantity, description, amount,
//                                         paymentMethodId, paymentMethodName, paid, invoiced, createdBy, createdAt }
//
// Orders/expenses are kept OUT of days/{id} (separate top-level trees) so
// that pulling a range of days for reports never has to download every line
// item — only the small per-day totals object.

import {
  db, ref, get, set, update, remove, push,
  query, orderByChild, orderByKey, startAt, endAt,
  serverTimestamp, runTransaction
} from "./firebase.js";

// ---------- dates ----------

export function todayId(date = new Date()) {
  // Restaurant operates in Asia/Amman; format using that timezone so the
  // "business day" lines up with the till, not the viewer's own clock.
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Amman", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(date);
  const map = {};
  parts.forEach((p) => { map[p.type] = p.value; });
  return `${map.year}-${map.month}-${map.day}`;
}

export function idToDate(id) {
  const [y, m, d] = id.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function startOfWeekId(id) {
  const date = idToDate(id);
  const day = date.getUTCDay(); // 0 = Sunday
  date.setUTCDate(date.getUTCDate() - day);
  return todayId(date);
}

export function startOfMonthId(id) {
  const [y, m] = id.split("-");
  return `${y}-${m}-01`;
}

export function startOfYearId(id) {
  const [y] = id.split("-");
  return `${y}-01-01`;
}

export function shiftDays(id, n) {
  const date = idToDate(id);
  date.setUTCDate(date.getUTCDate() + n);
  return todayId(date);
}

export function daySpan(startId, endId) {
  return Math.round((idToDate(endId) - idToDate(startId)) / 86400000) + 1;
}

// ---------- helpers ----------

// Realtime Database keys can't contain . # $ [ ] /  — sanitize anything
// used as a map key that didn't come from push() (e.g. a name fallback).
function safeKey(s) {
  return String(s).replace(/[.#$\[\]/]/g, "_");
}

function snapToArray(snap) {
  const rows = [];
  snap.forEach((child) => {
    rows.push({ id: child.key, ...child.val() });
  });
  return rows;
}

// ---------- config: general ----------

export async function getGeneralConfig() {
  const snap = await get(ref(db, "config/general"));
  return snap.exists() ? snap.val() : {
    nameEn: "Qidra wu Fakhara", nameAr: "قدرة و فخارة",
    currencySymbol: "JD", timezone: "Asia/Amman", dayStartHour: 8
  };
}

export async function saveGeneralConfig(data) {
  await update(ref(db, "config/general"), data);
}

// ---------- config: items / categories / sub-categories / suppliers / payment methods ----------

function collectionHelpers(name) {
  return {
    async list(includeInactive = true) {
      const snap = await get(ref(db, name));
      const rows = snapToArray(snap);
      return includeInactive ? rows : rows.filter((r) => r.active !== false);
    },
    async add(data) {
      const newRef = push(ref(db, name));
      await set(newRef, { active: true, ...data, createdAt: serverTimestamp() });
      return newRef.key;
    },
    async update(id, data) {
      await update(ref(db, `${name}/${id}`), data);
    },
    async remove(id) {
      await remove(ref(db, `${name}/${id}`));
    }
  };
}

export const Items = collectionHelpers("items");
export const Categories = collectionHelpers("expenseCategories");
export const SubCategories = collectionHelpers("expenseSubCategories"); // { categoryId, nameEn, nameAr, active }
export const Suppliers = collectionHelpers("suppliers");
export const PaymentMethods = collectionHelpers("paymentMethods");

// ---------- users ----------

export async function listUsers() {
  const snap = await get(ref(db, "users"));
  return snapToArray(snap);
}

export async function getUser(uid) {
  const snap = await get(ref(db, `users/${uid}`));
  return snap.exists() ? { id: uid, ...snap.val() } : null;
}

export async function createUserDoc(uid, data) {
  await set(ref(db, `users/${uid}`), { active: true, createdAt: serverTimestamp(), ...data });
}

export async function updateUserDoc(uid, data) {
  await update(ref(db, `users/${uid}`), data);
}

// ---------- days ----------

const emptyTotals = () => ({
  salesCash: 0, salesCliq: 0, salesOtherMethods: 0, salesTotal: 0, salesUnpaid: 0,
  expensesTillCash: 0, expensesOutside: 0, expensesTotal: 0, expensesUnpaid: 0,
  byCategory: {}, bySubCategory: {}, bySupplier: {}, byItem: {}, byPaymentMethod: {}
});

export async function getDay(dayId) {
  const snap = await get(ref(db, `days/${dayId}`));
  return snap.exists() ? { id: dayId, ...snap.val() } : null;
}

export async function openDay(dayId, { openingFloat, uid }) {
  await set(ref(db, `days/${dayId}`), {
    status: "open",
    openedAt: serverTimestamp(),
    openedBy: uid,
    openingFloat: Number(openingFloat) || 0,
    totals: emptyTotals()
  });
}

export async function closeDay(dayId, { countedCash, uid }) {
  const snap = await get(ref(db, `days/${dayId}`));
  const data = snap.val() || {};
  const totals = data.totals || emptyTotals();
  const expected = (data.openingFloat || 0) + (totals.salesCash || 0) - (totals.expensesTillCash || 0);
  const counted = Number(countedCash) || 0;
  await update(ref(db, `days/${dayId}`), {
    status: "closed",
    closedAt: serverTimestamp(),
    closedBy: uid,
    countedCash: counted,
    expectedCash: expected,
    variance: counted - expected
  });
}

export async function reopenDay(dayId) {
  await update(ref(db, `days/${dayId}`), { status: "open" });
}

// ---------- orders (replaces the old single-line "sales") ----------

export async function listOrders(dayId) {
  const snap = await get(query(ref(db, `dayOrders/${dayId}`), orderByChild("createdAt")));
  return snapToArray(snap).reverse(); // newest first
}

export async function addOrder(dayId, order) {
  const statusSnap = await get(ref(db, `days/${dayId}/status`));
  if (statusSnap.val() !== "open") throw new Error("day-not-open");

  const lines = (order.items || []).map((l) => ({
    itemId: l.itemId || null,
    itemName: l.itemName || "",
    qty: Number(l.qty) || 0,
    unitPrice: Number(l.unitPrice) || 0,
    amount: Number(l.amount) || 0
  }));
  const amount = lines.reduce((sum, l) => sum + l.amount, 0);

  const orderRef = push(ref(db, `dayOrders/${dayId}`));
  await set(orderRef, {
    items: lines,
    amount,
    customerName: order.customerName || "",
    description: order.description || "",
    fulfillment: order.fulfillment || "pickup",
    paymentMethodId: order.paymentMethodId || null,
    paymentMethodName: order.paymentMethodName || "",
    paid: order.paid !== false,
    createdBy: order.createdBy || null,
    createdAt: serverTimestamp()
  });

  await runTransaction(ref(db, `days/${dayId}/totals`), (totals) => {
    totals = totals || emptyTotals();
    if (!totals.byPaymentMethod) totals.byPaymentMethod = {};
    if (!totals.byItem) totals.byItem = {};

    totals.salesTotal = (totals.salesTotal || 0) + amount;

    if (order.paid !== false) {
      if (order.paymentMethodId === "cash") totals.salesCash = (totals.salesCash || 0) + amount;
      else if (order.paymentMethodId === "cliq") totals.salesCliq = (totals.salesCliq || 0) + amount;
      else totals.salesOtherMethods = (totals.salesOtherMethods || 0) + amount;

      const pmKey = safeKey(order.paymentMethodId || order.paymentMethodName || "other");
      const pmExisting = totals.byPaymentMethod[pmKey] || { name: order.paymentMethodName || "", amount: 0 };
      pmExisting.amount += amount;
      pmExisting.name = order.paymentMethodName || pmExisting.name;
      totals.byPaymentMethod[pmKey] = pmExisting;
    } else {
      totals.salesUnpaid = (totals.salesUnpaid || 0) + amount;
    }

    lines.forEach((l) => {
      const itemKey = safeKey(l.itemId || l.itemName || "item");
      const existing = totals.byItem[itemKey] || { name: l.itemName || "", amount: 0 };
      existing.amount += l.amount;
      existing.name = l.itemName || existing.name;
      totals.byItem[itemKey] = existing;
    });

    return totals;
  });

  return orderRef.key;
}

// ---------- expenses ----------

export async function listExpenses(dayId) {
  const snap = await get(query(ref(db, `dayExpenses/${dayId}`), orderByChild("createdAt")));
  return snapToArray(snap).reverse(); // newest first
}

export async function addExpense(dayId, expense) {
  const statusSnap = await get(ref(db, `days/${dayId}/status`));
  if (statusSnap.val() !== "open") throw new Error("day-not-open");

  const amount = Number(expense.amount) || 0;
  const expRef = push(ref(db, `dayExpenses/${dayId}`));
  await set(expRef, {
    categoryId: expense.categoryId || null,
    categoryName: expense.categoryName || "",
    subCategoryId: expense.subCategoryId || null,
    subCategoryName: expense.subCategoryName || "",
    supplierId: expense.supplierId || null,
    supplierName: expense.supplierName || "",
    quantity: expense.quantity != null && expense.quantity !== "" ? Number(expense.quantity) : null,
    description: expense.description || "",
    amount,
    paymentMethodId: expense.paymentMethodId || null,
    paymentMethodName: expense.paymentMethodName || "",
    paid: expense.paid !== false,
    invoiced: !!expense.invoiced,
    createdBy: expense.createdBy || null,
    createdAt: serverTimestamp()
  });

  await runTransaction(ref(db, `days/${dayId}/totals`), (totals) => {
    totals = totals || emptyTotals();
    if (!totals.byCategory) totals.byCategory = {};
    if (!totals.bySubCategory) totals.bySubCategory = {};
    if (!totals.bySupplier) totals.bySupplier = {};

    totals.expensesTotal = (totals.expensesTotal || 0) + amount;

    if (expense.paid !== false) {
      if (expense.paymentMethodId === "cash") totals.expensesTillCash = (totals.expensesTillCash || 0) + amount;
      else totals.expensesOutside = (totals.expensesOutside || 0) + amount;
    } else {
      totals.expensesUnpaid = (totals.expensesUnpaid || 0) + amount;
    }

    const catKey = safeKey(expense.categoryId || expense.categoryName || "other");
    totals.byCategory[catKey] = (totals.byCategory[catKey] || 0) + amount;

    if (expense.subCategoryId || expense.subCategoryName) {
      const subKey = safeKey(expense.subCategoryId || expense.subCategoryName);
      totals.bySubCategory[subKey] = (totals.bySubCategory[subKey] || 0) + amount;
    }

    if (expense.supplierId || expense.supplierName) {
      const supKey = safeKey(expense.supplierId || expense.supplierName);
      totals.bySupplier[supKey] = (totals.bySupplier[supKey] || 0) + amount;
    }

    return totals;
  });

  return expRef.key;
}

// ---------- reporting ----------

export async function getDaysInRange(startId, endId) {
  const snap = await get(query(ref(db, "days"), orderByKey(), startAt(startId), endAt(endId)));
  const rows = [];
  snap.forEach((child) => {
    rows.push({ id: child.key, ...child.val() });
  });
  return rows;
}

export function aggregateDays(days) {
  const agg = {
    salesTotal: 0, expensesTotal: 0, salesCash: 0, salesCliq: 0, salesUnpaid: 0, expensesUnpaid: 0,
    byCategory: {}, bySubCategory: {}, bySupplier: {}, byItem: {}, byPaymentMethod: {}, byDay: []
  };
  days.forEach((d) => {
    const t = d.totals || emptyTotals();
    agg.salesTotal += t.salesTotal || 0;
    agg.expensesTotal += t.expensesTotal || 0;
    agg.salesCash += t.salesCash || 0;
    agg.salesCliq += t.salesCliq || 0;
    agg.salesUnpaid += t.salesUnpaid || 0;
    agg.expensesUnpaid += t.expensesUnpaid || 0;
    Object.entries(t.byCategory || {}).forEach(([k, v]) => {
      agg.byCategory[k] = (agg.byCategory[k] || 0) + v;
    });
    Object.entries(t.bySubCategory || {}).forEach(([k, v]) => {
      agg.bySubCategory[k] = (agg.bySubCategory[k] || 0) + v;
    });
    Object.entries(t.bySupplier || {}).forEach(([k, v]) => {
      agg.bySupplier[k] = (agg.bySupplier[k] || 0) + v;
    });
    Object.entries(t.byItem || {}).forEach(([k, v]) => {
      const existing = agg.byItem[k] || { name: v.name, amount: 0 };
      existing.amount += v.amount;
      existing.name = v.name;
      agg.byItem[k] = existing;
    });
    Object.entries(t.byPaymentMethod || {}).forEach(([k, v]) => {
      const existing = agg.byPaymentMethod[k] || { name: v.name, amount: 0 };
      existing.amount += v.amount;
      existing.name = v.name;
      agg.byPaymentMethod[k] = existing;
    });
    agg.byDay.push({ id: d.id, sales: t.salesTotal || 0, expenses: t.expensesTotal || 0 });
  });
  return agg;
}
