    (function () {
        try {
            var KEY = "biosenses_sop_admin_tab";
            var TABS = [
                { key: "users", label: "User Accounts", icon: "fa-users", sec: "admin-sec-users" },
                { key: "roles", label: "Roles & Permissions", icon: "fa-user-shield", sec: "admin-sec-roles" },
                { key: "notify", label: "Notification Rules", icon: "fa-bell", sec: "admin-sec-notify" },
                { key: "config", label: "Configuration", icon: "fa-sliders", sec: "admin-sec-config" },
                { key: "maint", label: "Maintenance", icon: "fa-screwdriver-wrench", sec: "admin-sec-maint", follows: "admin-sec-config" },
                { key: "lookups", label: "Lookup Tables", icon: "fa-table-list", sec: "admin-sec-lookups" },
                { key: "audit", label: "Audit Trail", icon: "fa-clock-rotate-left", sec: "admin-sec-audit" },
                { key: "backup", label: "Backup & Restore", icon: "fa-database", sec: "admin-sec-backup" }
            ];
            function $(id) { return document.getElementById(id); }

            // Move the two maintenance tools (unchanged) out of Configuration into their own section.
            function buildMaintenance() {
                var cfg = $("admin-sec-config");
                if (!cfg || $("admin-sec-maint")) return;
                var seedBtn = cfg.querySelector('button[onclick^="reseedFromExcelData"]');
                var resetBox = cfg.querySelector('button[onclick^="openRepositoryResetModal"]');
                resetBox = resetBox ? resetBox.closest(".border-rose-200") : null;
                if (!seedBtn && !resetBox) return;
                var sec = document.createElement("div");
                sec.id = "admin-sec-maint";
                sec.className = "bg-white rounded-2xl shadow-sm border border-slate-200 p-6 space-y-4";
                sec.innerHTML = '<div class="border-b border-slate-100 pb-3"><h3 class="text-base font-bold text-slate-900">Maintenance</h3>' +
                    '<p class="text-xs text-slate-500">Data tools that change many records at once. Use them with care.</p></div>';
                if (seedBtn) {
                    var box = document.createElement("div"); box.className = "bsa-maint-box";
                    box.innerHTML = '<div class="text-xs font-bold text-slate-900"><i class="fa-solid fa-file-excel mr-1 text-emerald-600"></i>Excel Seed Data</div>';
                    box.appendChild(seedBtn);
                    sec.appendChild(box);
                }
                if (resetBox) sec.appendChild(resetBox);
                cfg.parentNode.insertBefore(sec, cfg.nextSibling);
            }

            function mount() {
                var panel = $("mod-admin");
                if (!panel || $("bsa-bar")) return;
                buildMaintenance();
                var bar = document.createElement("div");
                bar.id = "bsa-bar"; bar.className = "bsa-bar"; bar.setAttribute("role", "tablist");
                bar.innerHTML = TABS.map(function (t) {
                    return '<button type="button" class="bsa-tab" role="tab" data-bsa="' + t.key + '"><i class="fa-solid ' + t.icon + '"></i><span>' + t.label.replace("&", "&amp;") + "</span></button>";
                }).join("");
                panel.insertBefore(bar, panel.firstChild);
                panel.classList.add("bsa-on");

                var active = null;
                try { active = localStorage.getItem(KEY); } catch (e) { }
                // A tab is available when its section is allowed for this role (the app's own "perm-hidden" rule).
                function allowed(t) {
                    var el = $(t.follows || t.sec), own = $(t.sec);
                    return !!(el && own && !el.classList.contains("perm-hidden") && !own.classList.contains("perm-hidden"));
                }
                function apply() {
                    var avail = TABS.filter(allowed);
                    if (!avail.some(function (t) { return t.key === active; })) active = avail.length ? avail[0].key : null;
                    TABS.forEach(function (t) {
                        var btn = bar.querySelector('[data-bsa="' + t.key + '"]'), sec = $(t.sec);
                        var ok = allowed(t);
                        if (btn) {
                            if (btn.classList.contains("bsa-gone") === ok) btn.classList.toggle("bsa-gone", !ok);
                            var on = t.key === active;
                            if (btn.classList.contains("bsa-active") !== on) { btn.classList.toggle("bsa-active", on); btn.setAttribute("aria-selected", on ? "true" : "false"); }
                        }
                        if (sec) { var off = t.key !== active; if (sec.classList.contains("bsa-off") !== off) sec.classList.toggle("bsa-off", off); }
                    });
                }
                bar.addEventListener("click", function (e) {
                    var b = e.target.closest("[data-bsa]"); if (!b) return;
                    active = b.getAttribute("data-bsa");
                    try { localStorage.setItem(KEY, active); } catch (err) { }
                    apply();
                });
                // Follow permission changes (sign-in, role edits) on every section.
                var queued = false;
                var obs = new MutationObserver(function () { if (queued) return; queued = true; requestAnimationFrame(function () { queued = false; apply(); }); });
                TABS.forEach(function (t) { var el = $(t.sec); if (el) obs.observe(el, { attributes: true, attributeFilter: ["class"] }); });
                // The Backup section is created by its own script; watch for it if it is added later.
                if (!$("admin-sec-backup")) {
                    var late = new MutationObserver(function () { var el = $("admin-sec-backup"); if (el) { late.disconnect(); obs.observe(el, { attributes: true, attributeFilter: ["class"] }); apply(); } });
                    late.observe(panel, { childList: true });
                }
                apply();
            }
            if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
        } catch (e) { /* If anything goes wrong, Administration stays as one long page. */ }
    })();
