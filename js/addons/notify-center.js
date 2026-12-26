    // ==================== NOTIFICATION CENTER ====================
    // Tells each signed-in person what needs their action, by Company (BioSenses / AXIOM) and role rights.
    // Everything shown is worked out from data the Hub already has (Recruitment, Scheduling, Feasibility);
    // nothing in those modules is changed. Only two things are stored:
    //   users/<key>/company            "BioSenses" | "AXIOM"   (set by the Super Admin in User Accounts)
    //   hubNotify/rules/<id>           { on, owner, right }    (Super Admin: Administration > Notification Rules)
    //   hubNotify/seen/<userKey>       { at, popDay, popSig, popOff }   (what each person has already seen)
    (function () {
        var COMPANIES = ["BioSenses", "AXIOM"];
        var OWNERS = ["BioSenses", "AXIOM", "Both"];
        var OPEN_FZ = function (s) { return ["Cancelled", "Approved", "Rejected"].indexOf(s.status) < 0; };

        // The catalogue. owner = the company that acts on it; right = the role right it also needs.
        var CAT = [
            { id: "rec_bs", kind: "action", group: "Recruitment", label: "Pending BioSenses Review", owner: "BioSenses", right: "recruitment:edit", icon: "fa-microscope", tone: "amber",
              desc: "Cases waiting for the BioSenses review" },
            { id: "rec_ax", kind: "action", group: "Recruitment", label: "Pending AXIOM Review", owner: "AXIOM", right: "recruitment:edit", icon: "fa-building-circle-check", tone: "violet",
              desc: "Cases accepted by BioSenses, waiting for the AXIOM review" },
            { id: "rec_entries", kind: "action", group: "Recruitment", label: "Pending Entries", owner: "BioSenses", right: "recruitment:edit", icon: "fa-pen-to-square", tone: "blue",
              desc: "Records still In-Progress" },
            { id: "rec_sched", kind: "action", group: "Recruitment", label: "Pending Scheduling", owner: "BioSenses", right: "scheduling:edit", icon: "fa-calendar-check", tone: "emerald",
              desc: "Both reviews accepted, visit to be scheduled" },
            { id: "rec_ship", kind: "action", group: "Recruitment", label: "Cryovials pending shipment", owner: "BioSenses", right: "sop:edit", icon: "fa-truck-fast", tone: "sky", on: false,
              desc: "Record Status Pending Shipment" },
            { id: "sch_upd", kind: "action", group: "Scheduling", label: "Visits pending update", owner: "BioSenses", right: "scheduling:edit", icon: "fa-clock", tone: "rose",
              desc: "Visit date passed, still Scheduled / Confirmed" },
            { id: "fz_bs", kind: "action", group: "Feasibility Studies", label: "Feasibility · Pending BS", owner: "BioSenses", right: "feasibility:side_bs", icon: "fa-file-signature", tone: "teal",
              desc: "Waiting for the BioSenses review" },
            { id: "fz_ax", kind: "action", group: "Feasibility Studies", label: "Feasibility · Pending AXIOM", owner: "AXIOM", right: "feasibility:side_ax", icon: "fa-file-signature", tone: "violet",
              desc: "Waiting for the AXIOM review" },
            { id: "fz_answer", kind: "action", group: "Feasibility Studies", label: "Feasibility · comments to answer", owner: "AXIOM", right: "feasibility:side_ax", icon: "fa-comments", tone: "violet",
              desc: "BioSenses comments without AXIOM feedback" },
            { id: "fz_axdec", kind: "action", group: "Feasibility Studies", label: "Feasibility · AXIOM decision needed", owner: "AXIOM", right: "feasibility:side_ax", icon: "fa-scale-balanced", tone: "violet",
              desc: "BioSenses has decided, AXIOM decision missing" },
            { id: "fz_feedback", kind: "update", group: "Feasibility Studies", label: "Feasibility · AXIOM feedback received", owner: "BioSenses", right: "feasibility:side_bs", icon: "fa-comment-dots", tone: "violet" },
            { id: "fz_axdone", kind: "update", group: "Feasibility Studies", label: "Feasibility · AXIOM decision made", owner: "BioSenses", right: "feasibility:side_bs", icon: "fa-gavel", tone: "violet" },
            { id: "fz_bsdone", kind: "update", group: "Feasibility Studies", label: "Feasibility · BioSenses decision made", owner: "AXIOM", right: "feasibility:side_ax", icon: "fa-gavel", tone: "teal" },
            { id: "fz_newver", kind: "update", group: "Feasibility Studies", label: "Feasibility · new document version", owner: "AXIOM", right: "feasibility:side_ax", icon: "fa-file-arrow-up", tone: "teal" }
        ];
        var MOD_OF = { Recruitment: "recruitment", Scheduling: "scheduling", "Feasibility Studies": "feasibility" };

        var HN = { started: false, rules: {}, rulesLoaded: false, seen: {}, seenLoaded: false, fzLoaded: false, items: [], updates: [],
                   tab: "action", open: false, popDone: false, startAt: 0, timer: null, tick: null, refs: [] };
        window.HN_STATE = HN;

        function $(id) { return document.getElementById(id); }
        function esc(s) { return typeof escapeHtml === "function" ? escapeHtml(s == null ? "" : String(s)) : String(s == null ? "" : s); }
        function me() { return (typeof appState !== "undefined" && appState.currentUser) || null; }
        function myKey() { var u = me(); return u ? (u.key || (typeof encodeFirebaseKey === "function" ? encodeFirebaseKey(u.username) : u.username)) : ""; }
        function account(u) { u = u || me(); if (!u) return null; return (appState.users || []).find(function (x) { return u.key ? x.key === u.key : x.username === u.username; }) || null; }
        function superAdmin() { return typeof isSuperAdmin === "function" && isSuperAdmin(); }
        function myCompany() { var a = account(); return (a && a.company) || ""; }
        function today() { var d = new Date(); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
        function list(v) { return v && typeof v === "object" ? Object.keys(v).map(function (k) { return Object.assign({ id: k }, v[k]); }) : []; }

        // ---------- Rules ----------
        function ruleOf(c) {
            var r = HN.rules[c.id] || {};
            return { on: r.on === undefined ? c.on !== false : !!r.on, owner: OWNERS.indexOf(r.owner) >= 0 ? r.owner : c.owner, right: r.right || c.right };
        }
        function hasRight(right) {
            var p = String(right || "").split(":"), mod = p[0], a = p[1] || "view";
            if (typeof canDo !== "function" || !canDo(mod, "view")) return false;
            if (["view", "add", "edit", "delete"].indexOf(a) >= 0) return canDo(mod, a);
            return typeof tabVisible === "function" && tabVisible(mod, a);
        }
        function applies(c) {
            var r = ruleOf(c);
            if (!r.on || !me()) return false;
            if (superAdmin()) return true;                       // the Super Admin sees everything that is switched on
            var co = myCompany();
            if (!co || (r.owner !== "Both" && r.owner !== co)) return false;
            return hasRight(r.right);
        }
        function rightLabel(right) {
            var p = String(right || "").split(":"), mods = typeof permModules === "function" ? permModules() : [];
            var m = mods.find(function (x) { return x.key === p[0]; });
            var name = m ? m.name : p[0];
            var acts = { view: "View", add: "Add", edit: "Edit", "delete": "Delete" };
            if (acts[p[1]]) return name + " · " + acts[p[1]];
            var t = m && (m.tabs || []).find(function (x) { return x[0] === p[1]; });
            return name + " · " + (t ? String(t[1]).replace(/\s*\(.*\)$/, "") : p[1]);
        }
        function rightOptions() {
            var out = [];
            (typeof permModules === "function" ? permModules() : []).forEach(function (m) {
                ["view", "edit"].forEach(function (a) { if ((m.actions || []).indexOf(a) >= 0) out.push(m.key + ":" + a); });
                if (m.key === "feasibility") ["side_bs", "side_ax"].forEach(function (t) { out.push("feasibility:" + t); });
            });
            return out;
        }

        // ---------- Working out the items ----------
        function recCases() {
            var out = [];
            try {
                recruitmentVisibleSheets().forEach(function (k) {
                    ((appState.recruitment.sheets[k] || {}).cases || []).forEach(function (c) { if (c) out.push(c); });
                });
            } catch (e) { }
            return out;
        }
        function fzStudiesAll() {
            if (typeof FZ === "undefined" || !FZ.studies) return [];
            return Object.keys(FZ.studies).map(function (id) { return Object.assign({ id: id }, FZ.studies[id]); }).filter(function (s) { return s && typeof s === "object"; });
        }
        function fzName(s) { return (s.code ? s.code + " · " : "") + (s.name || "Untitled study"); }

        function compute() {
            var items = [], updates = [], seenAt = HN.seen.at || new Date(Date.now() - 7 * 864e5).toISOString();
            var since = new Date(Date.now() - 30 * 864e5).toISOString();
            var meName = (me() || {}).username;
            var on = {}; CAT.forEach(function (c) { on[c.id] = applies(c); });

            if (on.rec_bs || on.rec_ax || on.rec_entries || on.rec_sched || on.rec_ship) {
                var cases = recCases();
                [["rec_bs", "bs"], ["rec_ax", "axiom"], ["rec_entries", "entries"], ["rec_sched", "scheduling"]].forEach(function (p) {
                    if (!on[p[0]] || typeof recruitmentQuickMatch !== "function") return;
                    var n = cases.filter(function (c) { try { return recruitmentQuickMatch(c, p[1]); } catch (e) { return false; } }).length;
                    if (n) items.push({ key: p[0], cat: p[0], count: n, open: function () { openRecruitment(p[1]); } });
                });
                if (on.rec_ship && typeof normalizeRecordStatus === "function") {
                    var ns = cases.filter(function (c) { return normalizeRecordStatus(c.recordStatus) === "Pending Shipment"; }).length;
                    if (ns) items.push({ key: "rec_ship", cat: "rec_ship", count: ns, open: function () { openRecruitment("", "Pending Shipment"); } });
                }
            }
            if (on.sch_upd && typeof schedulingDisplayStatus === "function") {
                var best = null, bestN = 0, total = 0;
                Object.keys(appState.scheduling || {}).forEach(function (m) {
                    if (typeof tabVisible === "function" && !tabVisible("scheduling", m)) return;
                    var n = ((appState.scheduling[m] || {}).rows || []).filter(function (r) { try { return schedulingDisplayStatus(r) === "Pending update"; } catch (e) { return false; } }).length;
                    total += n; if (n > bestN) { bestN = n; best = m; }
                });
                if (total) items.push({ key: "sch_upd", cat: "sch_upd", count: total, open: function () { openScheduling(best); } });
            }
            var studies = fzStudiesAll();
            studies.forEach(function (s) {
                var open = OPEN_FZ(s), d = s.decisions || {}, cs = list(s.comments);
                if (open && on.fz_bs && s.status === "Pending BS")
                    items.push({ key: "fz_bs:" + s.id, cat: "fz_bs", count: 1, title: fzName(s) + " · Pending BS", desc: "Waiting for the BioSenses review", open: openFz(s.id, "document") });
                if (open && on.fz_ax && s.status === "Pending AXIOM")
                    items.push({ key: "fz_ax:" + s.id, cat: "fz_ax", count: 1, title: fzName(s) + " · Pending AXIOM", desc: "Waiting for the AXIOM review", open: openFz(s.id, "axiom") });
                if (open && on.fz_answer) {
                    var na = cs.filter(function (c) { return !c.resolved && !(c.ax && c.ax.resp); }).length;
                    if (na) items.push({ key: "fz_answer:" + s.id, cat: "fz_answer", count: na, title: fzName(s), desc: na + " BioSenses comment" + (na === 1 ? "" : "s") + " to answer", open: openFz(s.id, "axiom") });
                }
                if (open && on.fz_axdec && d.bs && d.bs.decision && !(d.ax && d.ax.decision))
                    items.push({ key: "fz_axdec:" + s.id, cat: "fz_axdec", count: 1, title: "AXIOM decision needed", desc: fzName(s), open: openFz(s.id, "decision") });

                // Updates: things others did, newest first.
                if (on.fz_feedback) {
                    var ans = cs.filter(function (c) { return c.ax && c.ax.resp && c.ax.at && c.ax.at > since && c.ax.by !== meName; });
                    if (ans.length) {
                        var last = ans.reduce(function (a, b) { return a.ax.at > b.ax.at ? a : b; });
                        var unread = ans.filter(function (c) { return c.ax.at > seenAt; }).length;
                        updates.push({ cat: "fz_feedback", at: last.ax.at, by: last.ax.by, unread: unread > 0,
                            title: "AXIOM answered " + (unread || ans.length) + " comment" + ((unread || ans.length) === 1 ? "" : "s"), desc: fzName(s), open: openFz(s.id, "axiom") });
                    }
                }
                if (on.fz_axdone && d.ax && d.ax.decision && d.ax.at > since && d.ax.by !== meName)
                    updates.push({ cat: "fz_axdone", at: d.ax.at, by: d.ax.by, unread: d.ax.at > seenAt, title: "AXIOM " + (d.ax.decision === "Approved" ? "approved" : "rejected") + " " + (s.code || "the study"), desc: s.name || "", open: openFz(s.id, "decision") });
                if (on.fz_bsdone && d.bs && d.bs.decision && d.bs.at > since && d.bs.by !== meName)
                    updates.push({ cat: "fz_bsdone", at: d.bs.at, by: d.bs.by, unread: d.bs.at > seenAt, title: "BioSenses " + (d.bs.decision === "Approved" ? "approved" : "rejected") + " " + (s.code || "the study"), desc: s.name || "", open: openFz(s.id, "decision") });
                if (on.fz_newver) list(s.versions).forEach(function (v) {
                    if (v.uploadedAt && v.uploadedAt > since && v.uploadedBy !== meName && (v.n || 1) > 1)
                        updates.push({ cat: "fz_newver", at: v.uploadedAt, by: v.uploadedBy, unread: v.uploadedAt > seenAt, title: "New version v" + (v.n || "") + " of " + (s.code || "a study"), desc: s.name || "", open: openFz(s.id, "document") });
                });
            });
            updates.sort(function (a, b) { return a.at < b.at ? 1 : -1; });
            HN.items = items; HN.updates = updates.slice(0, 40);
        }

        // ---------- Opening the place where the work is ----------
        function openRecruitment(quick, status) {
            if (typeof openModule !== "function") return;
            openModule("recruitment");
            if (appState.activeModule !== "recruitment") return;
            try {
                if (typeof tabVisible === "function" && tabVisible("recruitment", "__all") && typeof selectRecruitmentAll === "function") selectRecruitmentAll();
                if (quick) { appState.recruitmentQuick = ""; setRecruitmentQuickFilter(quick); }
                else if (status) { var s = $("recruitment-record-status-filter"); if (s) { s.value = status; renderRecruitmentTable(); } }
            } catch (e) { console.warn("Notification: could not apply the filter", e); }
        }
        function openScheduling(month) {
            openModule("scheduling");
            if (appState.activeModule !== "scheduling") return;
            try {
                if (month && appState.schedulingMonth !== month && typeof selectSchedulingMonth === "function") selectSchedulingMonth(month);
                var f = $("scheduling-status-filter"); if (f) { f.value = "Pending update"; renderSchedulingTable(); }
            } catch (e) { console.warn("Notification: could not apply the filter", e); }
        }
        function openFz(id, tab) {
            return function () {
                openModule("feasibility");
                if (appState.activeModule !== "feasibility") return;
                try {
                    if (typeof fzOpen === "function") fzOpen(id);
                    if (tab && typeof FZ !== "undefined" && FZ.openId === id && FZ.tab !== tab && typeof tabVisible === "function" && tabVisible("feasibility", tab)) fzSetTab(tab);
                } catch (e) { console.warn("Notification: could not open the study", e); }
            };
        }

        // ---------- Painting ----------
        function catOf(id) { return CAT.find(function (c) { return c.id === id; }) || {}; }
        function unreadCount() { return HN.updates.filter(function (u) { return u.unread; }).length; }
        function when(iso) {
            var d = new Date(iso); if (isNaN(d)) return "";
            var t = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
            var days = Math.floor((new Date(today() + "T00:00:00") - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
            return days <= 0 ? "today " + t : days === 1 ? "yesterday " + t : d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
        }
        function itemHtml(it, idx, compact) {
            var c = catOf(it.cat);
            return '<button type="button" class="hn-it" data-hn-act="' + idx + '">' +
                '<span class="hn-ic hn-t-' + c.tone + '"><i class="fa-solid ' + c.icon + '"></i></span>' +
                '<span class="hn-tx"><span class="hn-tt">' + esc(it.title || c.label) + '</span>' +
                (compact ? '' : '<span class="hn-dd">' + esc(it.desc || c.desc || "") + '</span>') + '</span>' +
                '<span class="hn-n hn-t-' + c.tone + '">' + it.count + '</span></button>';
        }
        function companyChip(co) {
            if (!co) return "";
            return '<span class="hn-co ' + (co === "AXIOM" ? "hn-co-ax" : co === "Both" ? "hn-co-both" : "hn-co-bs") + '">' + esc(co) + '</span>';
        }
        function paintBell() {
            var bell = $("hn-bell"); if (!bell) return;
            bell.classList.toggle("hidden", !me());
            var n = HN.items.length + unreadCount();
            var b = $("hn-bell-count");
            if (b) { b.textContent = n > 99 ? "99+" : String(n); b.classList.toggle("hidden", !n); }
            bell.setAttribute("title", n ? n + " notification" + (n === 1 ? "" : "s") : "Notifications");
            bell.classList.toggle("hn-has", n > 0);
            var chip = $("hn-user-company");
            if (chip) { var co = superAdmin() ? "" : myCompany(); chip.textContent = co; chip.className = co ? "hn-co " + (co === "AXIOM" ? "hn-co-ax" : "hn-co-bs") : "hidden"; }
        }
        function paintPanel() {
            var p = $("hn-panel"); if (!p) return;
            p.classList.toggle("hidden", !HN.open);
            if (!HN.open) return;
            var nu = unreadCount();
            $("hn-tab-action").innerHTML = "Action needed" + (HN.items.length ? " · " + HN.items.length : "");
            $("hn-tab-updates").innerHTML = "Updates" + (nu ? " · " + nu : "");
            ["action", "updates", "settings"].forEach(function (t) { $("hn-tab-" + t).classList.toggle("hn-on", HN.tab === t); });
            $("hn-markall").classList.toggle("hidden", HN.tab !== "updates" || !nu);
            var body = $("hn-body"), html = "";
            var co = myCompany();
            if (HN.tab === "action") {
                if (!superAdmin() && !co) html = '<div class="hn-empty"><i class="fa-solid fa-building-circle-exclamation"></i>Your company is not set yet, so you get no notifications. Ask the Super Admin to set it in Administration → User Accounts.</div>';
                else if (!HN.items.length) html = '<div class="hn-empty"><i class="fa-solid fa-circle-check"></i>Nothing needs your action right now.</div>';
                else {
                    var last = "";
                    HN.items.forEach(function (it, i) {
                        var g = catOf(it.cat).group;
                        if (g !== last) { html += '<div class="hn-sec">' + esc(g) + '</div>'; last = g; }
                        html += itemHtml(it, i);
                    });
                }
            } else if (HN.tab === "updates") {
                if (!HN.updates.length) html = '<div class="hn-empty"><i class="fa-regular fa-bell"></i>No updates in the last 30 days.</div>';
                else HN.updates.forEach(function (u, i) {
                    var c = catOf(u.cat);
                    html += '<button type="button" class="hn-it' + (u.unread ? " hn-unread" : "") + '" data-hn-upd="' + i + '">' +
                        '<span class="hn-ic hn-t-' + c.tone + '"><i class="fa-solid ' + c.icon + '"></i></span>' +
                        '<span class="hn-tx"><span class="hn-tt">' + esc(u.title) + '</span><span class="hn-dd">' + esc([u.desc, u.by, when(u.at)].filter(Boolean).join(" · ")) + '</span></span></button>';
                });
            } else {
                html = '<div class="hn-set"><div class="hn-set-row"><span>Your company</span>' +
                    (superAdmin() ? '<span class="hn-co hn-co-both">Super Admin · sees all</span>' : (co ? companyChip(co) : '<span class="hn-warn">Not set — ask the Super Admin</span>')) + '</div>' +
                    '<label class="hn-set-row hn-check"><input type="checkbox" id="hn-pop-toggle"' + (HN.seen.popOff ? "" : " checked") + '> <span>Show a summary of what needs my action when I sign in</span></label>' +
                    '<p class="hn-note">You are notified about the items your company acts on and your role can do. ' +
                    (superAdmin() ? 'Choose who gets what in <a href="#" id="hn-open-rules">Administration → Notification Rules</a>.' : 'The Super Admin decides who gets what.') + '</p></div>';
            }
            body.innerHTML = html;
            var tg = $("hn-pop-toggle");
            if (tg) tg.onchange = function () { saveSeen({ popOff: !tg.checked }); };
            var lr = $("hn-open-rules");
            if (lr) lr.onclick = function (e) { e.preventDefault(); closePanel(); openRules(); };
        }
        function paintMenu() {
            var side = $("bs-sidebar"); if (!side) return;
            var per = {};
            HN.items.forEach(function (it) { var m = MOD_OF[catOf(it.cat).group]; if (m) per[m] = (per[m] || 0) + it.count; });
            Array.prototype.forEach.call(side.querySelectorAll("a.bs-item[data-bs-key]"), function (a) {
                var k = a.getAttribute("data-bs-key"), n = per[k] || 0, b = a.querySelector(".hn-mb");
                if (!n) { if (b) b.remove(); return; }
                if (!b) { b = document.createElement("span"); b.className = "hn-mb"; a.appendChild(b); }
                var txt = n > 99 ? "99+" : String(n);
                if (b.textContent !== txt) b.textContent = txt;
                b.title = n + " waiting for your action";
            });
        }
        function paint() { paintBell(); paintPanel(); paintMenu(); }

        // ---------- Sign-in summary ----------
        function sig() { return HN.items.map(function (i) { return i.key + "=" + i.count; }).join("|"); }
        function hasNew(oldSig) {
            var old = {}; String(oldSig || "").split("|").forEach(function (p) { var kv = p.split("="); if (kv[0]) old[kv[0]] = +kv[1] || 0; });
            return HN.items.some(function (i) { return !(i.key in old) || i.count > old[i.key]; });
        }
        function maybePopup() {
            if (HN.popDone || !me()) return;
            var waited = Date.now() - HN.startAt;
            var needFz = CAT.some(function (c) { return c.id.indexOf("fz_") === 0 && applies(c); });
            if (!HN.rulesLoaded || !HN.seenLoaded || waited < 2500) return;
            if (needFz && !HN.fzLoaded && waited < 8000) return;
            HN.popDone = true;
            if (HN.seen.popOff || !HN.items.length) return;
            if (HN.seen.popDay === today() && !hasNew(HN.seen.popSig)) return;
            showPopup();
        }
        function showPopup() {
            var m = $("hn-pop"); if (!m) return;
            var u = me(), h = new Date().getHours();
            var greet = h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
            $("hn-pop-title").innerHTML = esc(greet + ", " + u.username) + " " + companyChip(superAdmin() ? "" : myCompany());
            var n = HN.items.length;
            $("hn-pop-sub").textContent = n + " thing" + (n === 1 ? "" : "s") + " need" + (n === 1 ? "s" : "") + " your action";
            $("hn-pop-list").innerHTML = HN.items.slice(0, 8).map(function (it, i) {
                var c = catOf(it.cat);
                return '<div class="hn-pop-row"><span class="hn-ic hn-t-' + c.tone + '"><i class="fa-solid ' + c.icon + '"></i></span>' +
                    '<span class="hn-tx"><span class="hn-tt">' + esc(it.title || c.label) + '</span><span class="hn-dd">' + esc(it.title ? (it.desc || c.group) : c.group) + '</span></span>' +
                    '<span class="hn-n hn-t-' + c.tone + '">' + it.count + '</span>' +
                    '<button type="button" class="hn-btn" data-hn-pop="' + i + '">Open</button></div>';
            }).join("") + (n > 8 ? '<div class="hn-more">and ' + (n - 8) + ' more in the Notification Center</div>' : "");
            m.classList.remove("hidden");
        }
        function closePopup(remember) {
            var m = $("hn-pop"); if (m) m.classList.add("hidden");
            if (remember) saveSeen({ popDay: today(), popSig: sig() });
        }

        // ---------- Saving what was seen ----------
        function saveSeen(patch) {
            Object.assign(HN.seen, patch);
            var k = myKey();
            if (typeof db !== "undefined" && db && k) db.ref("hubNotify/seen/" + k).update(patch).catch(function (e) { console.warn("Could not save notification state", e); });
            paint();
        }
        function markAllRead() { saveSeen({ at: new Date().toISOString() }); refreshNow(); }

        // ---------- Panel ----------
        function togglePanel() { HN.open = !HN.open; if (HN.open) refreshNow(); paint(); }
        function closePanel() {
            if (!HN.open) return;
            HN.open = false;
            if (HN.tab === "updates" && unreadCount()) markAllRead();   // leaving Updates marks them read
            paint();
        }
        function openRules() {
            if (!superAdmin()) return;
            openModule("admin");
            var t = document.querySelector('[data-bsa="notify"]'); if (t) t.click();
            var sec = $("admin-sec-notify"); if (sec && sec.scrollIntoView) sec.scrollIntoView({ block: "start" });
        }

        // ---------- Life cycle ----------
        function refreshNow() { if (!me()) return; try { compute(); } catch (e) { console.warn("Notifications failed", e); } paint(); maybePopup(); }
        function refresh() { if (!HN.started) return; clearTimeout(HN.timer); HN.timer = setTimeout(refreshNow, 250); }
        function on(path, cb) {
            if (typeof db === "undefined" || !db) return;
            var r = db.ref(path);
            r.on("value", cb, function (e) { console.warn("Notifications read failed (" + path + ")", e); if (path.indexOf("rules") > 0) HN.rulesLoaded = true; else HN.seenLoaded = true; refresh(); });
            HN.refs.push(r);
        }
        function start() {
            if (HN.started || !me()) return;
            HN.started = true; HN.startAt = Date.now(); HN.popDone = false; HN.rulesLoaded = HN.seenLoaded = false; HN.seen = {}; HN.tab = "action";
            if (typeof db === "undefined" || !db) { HN.rulesLoaded = HN.seenLoaded = true; }
            on("hubNotify/rules", function (s) { HN.rules = (s && s.val()) || {}; HN.rulesLoaded = true; refresh(); if (appState.activeModule === "admin") renderRules(); });
            on("hubNotify/seen/" + myKey(), function (s) { HN.seen = (s && s.val()) || {}; HN.seenLoaded = true; refresh(); });
            if (typeof fzAttach === "function" && typeof canDo === "function" && canDo("feasibility", "view")) { try { fzAttach(); } catch (e) { } }
            HN.tick = setInterval(refresh, 60000);
            // Data arrives a moment after sign-in: look again a few times, and show the summary once it is ready.
            HN.poll = setInterval(function () {
                refresh();
                if (HN.popDone && Date.now() - HN.startAt > 9000) { clearInterval(HN.poll); HN.poll = null; }
            }, 700);
            refresh();
        }
        function stop() {
            HN.refs.forEach(function (r) { try { r.off(); } catch (e) { } });
            HN.refs = []; clearInterval(HN.tick); clearInterval(HN.poll); clearTimeout(HN.timer); HN.started = false; HN.popDone = true;
            var pop = $("hn-pop"); if (pop) pop.classList.add("hidden"); HN.items = []; HN.updates = []; HN.open = false; paint();
        }

        // ---------- Administration: Company per user, and Notification Rules ----------
        function companyCell(u, idx) {
            if (u.role === (typeof SUPER_ADMIN_ROLE !== "undefined" ? SUPER_ADMIN_ROLE : "Super Admin"))
                return '<span class="hn-co hn-co-both" title="The Super Admin sees all notifications">Both · sees all</span>';
            if (superAdmin())
                return '<select onchange="hubSetUserCompany(' + idx + ', this.value)" class="table-input text-xs py-1 hn-co-select' + (u.company ? "" : " hn-unset") + '">' +
                    '<option value="">— not set —</option>' + COMPANIES.map(function (c) { return '<option' + (u.company === c ? " selected" : "") + '>' + c + '</option>'; }).join("") + '</select>';
            return u.company ? companyChip(u.company) : '<span class="text-slate-400">not set</span>';
        }
        function setUserCompany(idx, value) {
            var u = (appState.users || [])[idx];
            if (!u || !superAdmin() || typeof db === "undefined" || !db) { if (typeof renderAdminUsers === "function") renderAdminUsers(); return; }
            var v = COMPANIES.indexOf(value) >= 0 ? value : "";
            var old = u.company || "";
            if (v === old) return;
            db.ref("users/" + u.key + "/company").set(v || null).then(function () {
                u.company = v;
                if (typeof renderAdminUsers === "function") renderAdminUsers();
                logAudit("Administration", "Update", "Set the company of " + u.username + " from " + (old || "not set") + " to " + (v || "not set"), { entity: u.username });
                showToast(u.username + (v ? " now belongs to " + v + "." : " has no company."), "emerald");
            }).catch(function (err) { showToast("Could not save the company: " + ((err && err.message) || err), "rose"); renderAdminUsers(); });
        }
        function renderRules() {
            var tb = $("hn-rules-tbody"); if (!tb) return;
            var sup = superAdmin(), opts = rightOptions();
            tb.innerHTML = CAT.map(function (c) {
                var r = ruleOf(c);
                var rOpts = opts.indexOf(r.right) < 0 ? [r.right].concat(opts) : opts;
                return '<tr' + (r.on ? "" : ' class="hn-off"') + '>' +
                    '<td class="px-3 py-2"><div class="font-semibold text-slate-900">' + esc(c.label) + '</div><div class="text-[11px] text-slate-500">' + (c.kind === "update" ? "Update (once, when it happens)" : "Action needed (until done)") + '</div></td>' +
                    '<td class="px-3 py-2">' + (sup ? '<select class="table-input text-xs py-1" onchange="hubSetRule(\'' + c.id + '\',\'owner\',this.value)">' +
                        OWNERS.map(function (o) { return '<option value="' + o + '"' + (r.owner === o ? " selected" : "") + '>' + (o === "Both" ? "Both companies" : o) + '</option>'; }).join("") + '</select>' : companyChip(r.owner)) + '</td>' +
                    '<td class="px-3 py-2">' + (sup ? '<select class="table-input text-xs py-1" onchange="hubSetRule(\'' + c.id + '\',\'right\',this.value)">' +
                        rOpts.map(function (o) { return '<option value="' + esc(o) + '"' + (r.right === o ? " selected" : "") + '>' + esc(rightLabel(o)) + '</option>'; }).join("") + '</select>' : esc(rightLabel(r.right))) + '</td>' +
                    '<td class="px-3 py-2 text-center"><input type="checkbox"' + (r.on ? " checked" : "") + (sup ? "" : " disabled") + ' onchange="hubSetRule(\'' + c.id + '\',\'on\',this.checked)" class="hn-switch" title="On / off"></td></tr>';
            }).join("");
            var miss = (appState.users || []).filter(function (u) { return u.role !== "Super Admin" && !u.company; });
            var box = $("hn-rules-missing");
            if (box) {
                box.className = "text-[11px] font-semibold rounded-lg px-3 py-2 border " + (miss.length ? "bg-amber-50 border-amber-200 text-amber-800" : "bg-emerald-50 border-emerald-200 text-emerald-800");
                box.innerHTML = miss.length
                    ? '<i class="fa-solid fa-building-circle-exclamation mr-1"></i>' + miss.length + ' account' + (miss.length === 1 ? " has" : "s have") + ' no company and get no notifications: ' + esc(miss.map(function (u) { return u.username; }).join(", ")) + '. Set it in User Accounts.'
                    : '<i class="fa-solid fa-circle-check mr-1"></i>Every account has a company.';
            }
        }
        function setRule(id, field, value) {
            if (!superAdmin() || typeof db === "undefined" || !db) return;
            var c = catOf(id); if (!c.id) return;
            var r = ruleOf(c), before = rightLabel(r.right) + " / " + r.owner + " / " + (r.on ? "on" : "off");
            r[field] = field === "on" ? !!value : value;
            db.ref("hubNotify/rules/" + id).set(r).then(function () {
                logAudit("Administration", "Update", "Notification rule \"" + c.label + "\": " + before + " → " + rightLabel(r.right) + " / " + r.owner + " / " + (r.on ? "on" : "off"), { entity: c.label });
                showToast("Notification rule saved.", "emerald");
            }).catch(function (err) { showToast("Could not save the rule: " + ((err && err.message) || err), "rose"); renderRules(); });
        }
        function resetRules() {
            if (!superAdmin()) return;
            askConfirm("Put every notification rule back to its default (company, right and on/off)?", function () {
                db.ref("hubNotify/rules").remove().then(function () {
                    logAudit("Administration", "Update", "Notification rules reset to defaults", { entity: "Notification Rules" });
                    showToast("Notification rules reset to defaults.", "emerald");
                }).catch(function (err) { showToast("Could not reset: " + ((err && err.message) || err), "rose"); });
            }, { title: "Reset notification rules", okLabel: "Reset" });
        }

        // ---------- Wiring ----------
        function wire() {
            var bell = $("hn-bell");
            if (bell && !bell.__hn) { bell.__hn = 1; bell.addEventListener("click", function (e) { e.stopPropagation(); togglePanel(); }); }
            var p = $("hn-panel");
            if (p && !p.__hn) {
                p.__hn = 1;
                p.addEventListener("click", function (e) {
                    e.stopPropagation();
                    var t = e.target.closest("[data-hn-tab]");
                    if (t) { var prev = HN.tab; HN.tab = t.getAttribute("data-hn-tab"); if (prev === "updates" && HN.tab !== "updates" && unreadCount()) markAllRead(); paint(); return; }
                    if (e.target.closest("#hn-markall")) { markAllRead(); return; }
                    var a = e.target.closest("[data-hn-act]");
                    if (a) { var it = HN.items[+a.getAttribute("data-hn-act")]; closePanel(); if (it) it.open(); return; }
                    var u = e.target.closest("[data-hn-upd]");
                    if (u) { var up = HN.updates[+u.getAttribute("data-hn-upd")]; closePanel(); markAllRead(); if (up) up.open(); }
                });
            }
            document.addEventListener("click", function (e) { if (HN.open && !e.target.closest("#hn-panel") && !e.target.closest("#hn-bell")) closePanel(); });
            document.addEventListener("keydown", function (e) { if (e.key === "Escape") { closePanel(); } });
            var pop = $("hn-pop");
            if (pop && !pop.__hn) {
                pop.__hn = 1;
                pop.addEventListener("click", function (e) {
                    e.stopPropagation();
                    var b = e.target.closest("[data-hn-pop]");
                    if (b) { var it = HN.items[+b.getAttribute("data-hn-pop")]; closePopup(true); if (it) it.open(); return; }
                    if (e.target.closest("#hn-pop-later")) { closePopup(false); return; }
                    if (e.target.closest("#hn-pop-center")) { closePopup(true); HN.tab = "action"; HN.open = true; paint(); return; }
                });
            }
            var side = $("bs-sidebar");
            if (side && window.MutationObserver) {
                var q = false;
                new MutationObserver(function () { if (q) return; q = true; requestAnimationFrame(function () { q = false; paintMenu(); }); }).observe(side, { childList: true });
            }
        }
        if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wire); else wire();

        window.hubNotifyStart = start;
        window.hubNotifyStop = stop;
        window.hubNotifyRefresh = function (src) { if (src === "fz") HN.fzLoaded = true; refresh(); };
        window.hubCompanyCell = companyCell;
        window.hubSetUserCompany = setUserCompany;
        window.renderHubNotifyRules = renderRules;
        window.hubSetRule = setRule;
        window.hubResetRules = resetRules;
        window.hubOpenNotifications = function () { HN.open = true; refreshNow(); };
    })();
