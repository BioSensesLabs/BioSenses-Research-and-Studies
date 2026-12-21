// Minimal dictionary-based i18n. No build step, no framework — elements
// tagged data-i18n="key" get their text replaced; data-i18n-ph="key" sets
// a placeholder instead. Locale is stored in localStorage so it persists
// across pages and reloads. Numbers always stay in Western digits
// (standard for POS/ledger figures here) — only labels are translated.

export const STRINGS = {
  en: {
    appName: "Qidra wu Fakhara",
    nav_today: "Today",
    nav_reports: "Reports",
    nav_users: "Users",
    nav_settings: "Settings",
    nav_admin: "Admin",
    nav_signout: "Sign out",

    login_title: "Sign in",
    login_subtitle: "Use the account your manager set up for you.",
    login_email: "Email",
    login_password: "Password",
    login_keep_signed_in: "Keep me signed in",
    login_forgot: "Forgot password?",
    login_submit: "Sign in",
    login_error: "That email or password doesn't match our records.",
    login_footer: "Accounts are created by an Admin from Settings → Users. If you don't have a login yet, ask your manager to invite you.",
    login_setup_link: "First time here? Create the admin account",

    setup_title: "Create the admin account",
    setup_subtitle: "This only works once — the moment the first account exists, this page stops working for anyone else.",
    setup_name: "Your name",
    setup_email: "Email",
    setup_password: "Password",
    setup_submit: "Create account & sign in",
    setup_working: "Setting things up…",
    setup_error_exists: "An admin account already exists. Go back and sign in, or ask your admin to invite you from Settings → Users.",
    setup_error_generic: "Couldn't create the account — check the details and try again.",
    setup_back: "Back to sign in",

    day_title: "Today's till",
    day_open_since: "Day open since",
    day_closed: "Day closed",
    day_start_day: "Start the day",
    day_close_day: "Close day",
    day_opening_float: "Opening float",
    day_cash_sales_so_far: "Cash sales so far",
    day_cash_paid_out_so_far: "Cash paid out so far",
    day_expected_in_drawer: "Expected in drawer right now",
    day_sales: "Orders",
    day_expenses: "Expenses",
    day_add_sale: "+ Add order",
    day_add_expense: "+ Add expense",
    day_total_sales: "Total sales",
    day_total_expenses: "Total expenses",
    day_net_so_far: "Net so far",
    day_view_reports: "View full reports",
    day_entries: "entries",
    col_item: "Item",
    col_items: "Items",
    col_qty: "Qty",
    col_amount: "Amount",
    col_paid_via: "Paid via",
    col_category: "Category",
    col_invoiced: "Invoiced",
    col_description: "Description",
    col_paid: "Paid",
    col_customer: "Customer",
    col_fulfillment: "Fulfillment",
    col_subcategory: "Sub-category",
    col_supplier: "Supplier",

    order_add_line: "+ Add item",
    order_remove_line: "Remove",
    order_total: "Order total",
    order_customer: "Customer name (optional)",
    order_description: "Description (optional)",
    order_fulfillment: "Delivery or pick-up",
    fulfillment_pickup: "Pick-up",
    fulfillment_delivery: "Delivery",
    order_paid: "Paid already",
    expense_subcategory: "Sub-category (optional)",
    expense_supplier: "Supplier (optional)",
    expense_quantity: "Quantity (optional)",
    expense_paid: "Paid already",
    common_none: "None",

    startday_title: "Start today's day",
    startday_subtitle: "Count the drawer before the first sale — this becomes the day's opening float.",
    startday_float_label: "Opening float",
    startday_submit: "Open the day",

    close_title: "Close today's day",
    close_back: "Back to today's till",
    close_cancel: "Cancel",
    close_confirm: "Confirm & close day",
    close_opening_float: "Opening float",
    close_plus_cash_sales: "+ Cash sales today",
    close_minus_cash_expenses: "− Cash expenses paid from till",
    close_expected: "= Expected in drawer",
    close_count_label: "Count the drawer — what's actually there?",
    close_balanced: "Balanced — exact match",
    close_short: "Short by",
    close_over: "Over by",
    close_note: "Once closed, today's entries lock — fix mistakes by reopening the day from Admin before tomorrow starts.",

    reports_title: "Reports",
    reports_tab_day: "Day",
    reports_tab_week: "Week",
    reports_tab_month: "Month",
    reports_tab_year: "Year",
    reports_total_sales: "Total sales",
    reports_total_expenses: "Total expenses",
    reports_net: "Net",
    reports_margin: "Profit margin",
    reports_first_period: "First period tracked — comparisons to a prior period will appear once more data comes in.",
    reports_sales_vs_expenses: "Sales vs. expenses",
    reports_payment_mix: "Payment mix",
    reports_top_sellers: "Top sellers",
    reports_expense_breakdown: "Expense breakdown",
    reports_by_category: "by category",
    reports_no_trend_title: "Trend charts need a bit more data",
    reports_no_trend_body: "Switch to Week, Month or Year to see sales and expenses plotted over time — today's numbers are already live in the tiles above.",

    users_title: "Users",
    users_subtitle: "Who can sign in, and what they can touch.",
    users_invite: "+ Invite user",
    users_name: "Name",
    users_email: "Email",
    users_role: "Role",
    users_status: "Status",
    users_last_active: "Last active",
    users_edit: "Edit",
    users_deactivate: "Deactivate",
    users_reactivate: "Reactivate",
    role_admin: "Admin",
    role_cashier: "Cashier",
    status_active: "Active",
    status_invited: "Invited",
    status_deactivated: "Deactivated",

    settings_title: "Settings",
    settings_subtitle: "Menu items, expense categories, payment methods and the basics.",
    settings_tab_items: "Sale items",
    settings_tab_categories: "Expense categories",
    settings_tab_subcategories: "Sub-categories",
    settings_tab_suppliers: "Suppliers",
    settings_tab_payments: "Payment methods",
    settings_tab_info: "Restaurant info",
    settings_add_item: "+ Add item",
    settings_add_category: "+ Add category",
    settings_add_subcategory: "+ Add sub-category",
    settings_add_supplier: "+ Add supplier",
    settings_add_payment: "+ Add payment method",
    settings_parent_category: "Parent category",
    settings_default_price: "Default price",
    settings_restaurant_name: "Restaurant name",
    settings_currency: "Currency",
    settings_timezone: "Timezone",
    settings_day_start: "Business day starts at",

    common_save: "Save",
    common_cancel: "Cancel",
    common_delete: "Delete",
    common_remove: "Remove",
    common_edit: "Edit",
    common_add: "Add",
    common_active: "Active",
    common_inactive: "Hidden",
    common_loading: "Loading…",
    common_name_en: "Name (English)",
    common_name_ar: "Name (Arabic)",
    common_currency_symbol: "JD"
  },

  ar: {
    appName: "قدرة و فخارة",
    nav_today: "اليوم",
    nav_reports: "التقارير",
    nav_users: "المستخدمون",
    nav_settings: "الإعدادات",
    nav_admin: "الإدارة",
    nav_signout: "تسجيل الخروج",

    login_title: "تسجيل الدخول",
    login_subtitle: "استخدم الحساب الذي أنشأه لك المدير.",
    login_email: "البريد الإلكتروني",
    login_password: "كلمة المرور",
    login_keep_signed_in: "إبقني مسجلاً للدخول",
    login_forgot: "نسيت كلمة المرور؟",
    login_submit: "تسجيل الدخول",
    login_error: "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
    login_footer: "يتم إنشاء الحسابات من قبل المدير عبر الإعدادات ← المستخدمون. إذا لم يكن لديك حساب بعد، اطلب من مديرك دعوتك.",
    login_setup_link: "أول مرة هنا؟ أنشئ حساب المدير",

    setup_title: "إنشاء حساب المدير",
    setup_subtitle: "يعمل هذا مرة واحدة فقط — بمجرد إنشاء أول حساب، تتوقف هذه الصفحة عن العمل لأي شخص آخر.",
    setup_name: "اسمك",
    setup_email: "البريد الإلكتروني",
    setup_password: "كلمة المرور",
    setup_submit: "إنشاء الحساب وتسجيل الدخول",
    setup_working: "جارٍ الإعداد…",
    setup_error_exists: "يوجد حساب مدير بالفعل. ارجع وسجّل الدخول، أو اطلب من المدير دعوتك عبر الإعدادات ← المستخدمون.",
    setup_error_generic: "تعذّر إنشاء الحساب — تحقق من البيانات وحاول مجدداً.",
    setup_back: "العودة لتسجيل الدخول",

    day_title: "صندوق اليوم",
    day_open_since: "اليوم مفتوح منذ",
    day_closed: "اليوم مغلق",
    day_start_day: "بدء اليوم",
    day_close_day: "إغلاق اليوم",
    day_opening_float: "عهدة الافتتاح",
    day_cash_sales_so_far: "المبيعات النقدية حتى الآن",
    day_cash_paid_out_so_far: "المصروفات النقدية حتى الآن",
    day_expected_in_drawer: "المتوقع في الصندوق الآن",
    day_sales: "الطلبات",
    day_expenses: "المصروفات",
    day_add_sale: "+ إضافة طلب",
    day_add_expense: "+ إضافة مصروف",
    day_total_sales: "إجمالي المبيعات",
    day_total_expenses: "إجمالي المصروفات",
    day_net_so_far: "الصافي حتى الآن",
    day_view_reports: "عرض كل التقارير",
    day_entries: "عملية",
    col_item: "الصنف",
    col_items: "الأصناف",
    col_qty: "الكمية",
    col_amount: "المبلغ",
    col_paid_via: "طريقة الدفع",
    col_category: "الفئة",
    col_invoiced: "مفوتر",
    col_description: "الوصف",
    col_paid: "مدفوع",
    col_customer: "الزبون",
    col_fulfillment: "طريقة التسليم",
    col_subcategory: "الفئة الفرعية",
    col_supplier: "المورد",

    order_add_line: "+ إضافة صنف",
    order_remove_line: "إزالة",
    order_total: "إجمالي الطلب",
    order_customer: "اسم الزبون (اختياري)",
    order_description: "الوصف (اختياري)",
    order_fulfillment: "توصيل أو استلام",
    fulfillment_pickup: "استلام",
    fulfillment_delivery: "توصيل",
    order_paid: "مدفوع بالفعل",
    expense_subcategory: "الفئة الفرعية (اختياري)",
    expense_supplier: "المورد (اختياري)",
    expense_quantity: "الكمية (اختياري)",
    expense_paid: "مدفوع بالفعل",
    common_none: "بدون",

    startday_title: "بدء يوم جديد",
    startday_subtitle: "عدّ الصندوق قبل أول عملية بيع — سيصبح هذا المبلغ عهدة افتتاح اليوم.",
    startday_float_label: "عهدة الافتتاح",
    startday_submit: "فتح اليوم",

    close_title: "إغلاق يوم اليوم",
    close_back: "العودة إلى صندوق اليوم",
    close_cancel: "إلغاء",
    close_confirm: "تأكيد وإغلاق اليوم",
    close_opening_float: "عهدة الافتتاح",
    close_plus_cash_sales: "+ المبيعات النقدية اليوم",
    close_minus_cash_expenses: "− المصروفات النقدية من الصندوق",
    close_expected: "= المتوقع في الصندوق",
    close_count_label: "عدّ الصندوق — كم المبلغ الفعلي؟",
    close_balanced: "متطابق — بدون فرق",
    close_short: "نقص بمقدار",
    close_over: "زيادة بمقدار",
    close_note: "بعد الإغلاق، تُقفل عمليات اليوم — لتصحيح خطأ، أعد فتح اليوم من الإدارة قبل بدء الغد.",

    reports_title: "التقارير",
    reports_tab_day: "اليوم",
    reports_tab_week: "الأسبوع",
    reports_tab_month: "الشهر",
    reports_tab_year: "السنة",
    reports_total_sales: "إجمالي المبيعات",
    reports_total_expenses: "إجمالي المصروفات",
    reports_net: "الصافي",
    reports_margin: "هامش الربح",
    reports_first_period: "هذه أول فترة متابَعة — ستظهر المقارنات مع فترة سابقة عند توفر بيانات أكثر.",
    reports_sales_vs_expenses: "المبيعات مقابل المصروفات",
    reports_payment_mix: "توزيع طرق الدفع",
    reports_top_sellers: "الأكثر مبيعاً",
    reports_expense_breakdown: "تفاصيل المصروفات",
    reports_by_category: "حسب الفئة",
    reports_no_trend_title: "الرسم البياني يحتاج بيانات أكثر",
    reports_no_trend_body: "انتقل إلى الأسبوع أو الشهر أو السنة لعرض المبيعات والمصروفات عبر الزمن — أرقام اليوم معروضة أعلاه بالفعل.",

    users_title: "المستخدمون",
    users_subtitle: "من يمكنه الدخول، وما الذي يمكنه التحكم به.",
    users_invite: "+ دعوة مستخدم",
    users_name: "الاسم",
    users_email: "البريد الإلكتروني",
    users_role: "الصلاحية",
    users_status: "الحالة",
    users_last_active: "آخر نشاط",
    users_edit: "تعديل",
    users_deactivate: "تعطيل",
    users_reactivate: "إعادة تفعيل",
    role_admin: "مدير",
    role_cashier: "كاشير",
    status_active: "نشط",
    status_invited: "تمت الدعوة",
    status_deactivated: "معطّل",

    settings_title: "الإعدادات",
    settings_subtitle: "أصناف القائمة، فئات المصروفات، طرق الدفع والبيانات الأساسية.",
    settings_tab_items: "أصناف البيع",
    settings_tab_categories: "فئات المصروفات",
    settings_tab_subcategories: "الفئات الفرعية",
    settings_tab_suppliers: "الموردون",
    settings_tab_payments: "طرق الدفع",
    settings_tab_info: "بيانات المطعم",
    settings_add_item: "+ إضافة صنف",
    settings_add_category: "+ إضافة فئة",
    settings_add_subcategory: "+ إضافة فئة فرعية",
    settings_add_supplier: "+ إضافة مورد",
    settings_add_payment: "+ إضافة طريقة دفع",
    settings_parent_category: "الفئة الرئيسية",
    settings_default_price: "السعر الافتراضي",
    settings_restaurant_name: "اسم المطعم",
    settings_currency: "العملة",
    settings_timezone: "المنطقة الزمنية",
    settings_day_start: "يبدأ يوم العمل الساعة",

    common_save: "حفظ",
    common_cancel: "إلغاء",
    common_delete: "حذف",
    common_remove: "إزالة",
    common_edit: "تعديل",
    common_add: "إضافة",
    common_active: "نشط",
    common_inactive: "مخفي",
    common_loading: "جارٍ التحميل…",
    common_name_en: "الاسم (إنجليزي)",
    common_name_ar: "الاسم (عربي)",
    common_currency_symbol: "د.أ"
  }
};

const LOCALE_KEY = "qf_locale";

export function getLocale() {
  return localStorage.getItem(LOCALE_KEY) || "en";
}

export function t(key) {
  const locale = getLocale();
  return (STRINGS[locale] && STRINGS[locale][key]) || STRINGS.en[key] || key;
}

// Pick whichever bilingual field matches the current locale, e.g.
// pickLocalized(item, "name") reads item.nameEn / item.nameAr.
export function pickLocalized(obj, baseKey) {
  const locale = getLocale();
  const field = baseKey + (locale === "ar" ? "Ar" : "En");
  return (obj && (obj[field] || obj[baseKey + "En"])) || "";
}

export function applyLocale(locale) {
  localStorage.setItem(LOCALE_KEY, locale);
  document.documentElement.lang = locale;
  document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    el.textContent = t(el.getAttribute("data-i18n"));
  });
  document.querySelectorAll("[data-i18n-ph]").forEach((el) => {
    el.setAttribute("placeholder", t(el.getAttribute("data-i18n-ph")));
  });
  document.querySelectorAll("[data-lang-toggle]").forEach((el) => {
    el.textContent = locale === "ar" ? "EN" : "AR";
  });
  document.dispatchEvent(new CustomEvent("localechange", { detail: { locale } }));
}

export function initI18n() {
  applyLocale(getLocale());
  document.querySelectorAll("[data-lang-toggle]").forEach((btn) => {
    btn.addEventListener("click", () => {
      applyLocale(getLocale() === "ar" ? "en" : "ar");
    });
  });
}
