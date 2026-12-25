    (function () {
        try {
            // Small line icons drawn in the page itself, so they always show.
            var P = {
                home: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
                patientDashboard: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="11" r="2.5"/><path d="M5.5 17c.7-2 2-3 3.5-3s2.8 1 3.5 3"/><path d="M15 10h3M15 14h3"/>',
                sourcing: '<path d="M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2z"/><circle cx="12" cy="10" r="2.5"/><path d="M8.5 16c.6-1.6 1.9-2.5 3.5-2.5s2.9.9 3.5 2.5"/>',
                pipeline: '<circle cx="9" cy="8" r="3"/><path d="M3 20c.8-3.4 3.2-5 6-5s5.2 1.6 6 5"/><circle cx="17" cy="9" r="2.3"/><path d="M17 14c2 .2 3.4 1.6 4 4"/>',
                repository: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M3 10h18"/>',
                recruitment: '<circle cx="10" cy="8" r="3.2"/><path d="M3.5 20c.8-3.6 3.4-5.3 6.5-5.3 1.4 0 2.6.3 3.6 1"/><path d="M18 13v6M15 16h6"/>',
                scheduling: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/><path d="M9 15l2 2 4-4"/>',
                surveys: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1"/><path d="M8.5 10h7M8.5 14h7M8.5 18h4"/>',
                icf: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M8 17c1.2-1.5 2-1.5 2.6 0s1.4 1.5 2.6 0 2-1.5 2.8 0"/>',
                sop: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3"/><path d="M7.5 15h9"/>',
                inventory: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>',
                financial: '<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6"/><path d="M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6"/>',
                contracting: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 12h6M9 16h4"/>',
                risks: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18h.01"/>',
                patientBenefits: '<rect x="3" y="9" width="18" height="12" rx="2"/><path d="M12 9v12M3 13h18"/><path d="M12 9c-1.5-3-5-3.5-5-1.2C7 9 9.5 9 12 9zM12 9c1.5-3 5-3.5 5-1.2C17 9 14.5 9 12 9z"/>',
                fieldServices: '<path d="M3 17V7a1 1 0 0 1 1-1h10v11"/><path d="M14 10h4l3 3v4h-7"/><circle cx="7.5" cy="17.5" r="1.8"/><circle cx="17.5" cy="17.5" r="1.8"/><path d="M7 9.5h4M9 7.5v4"/>',
                feasibility: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M8.5 15.5l2 2 4-4.5"/>',
                reports: '<path d="M4 20V4M4 20h16"/><path d="M7 15l4-4 3 3 5-6"/>',
                admin: '<path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z"/><circle cx="12" cy="10" r="2.3"/><path d="M8.5 16c.7-1.5 2-2.3 3.5-2.3s2.8.8 3.5 2.3"/>',
                help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7"/><path d="M12 17h.01"/>',
                logout: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 8l-4 4 4 4M6 12h10"/>',
                menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
                other: '<rect x="4" y="4" width="16" height="16" rx="3"/>'
            };
            function svg(k) { return '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (P[k] || P.other) + '</svg>'; }
            var GROUPS = [
                ['Patients', ['patientDashboard', 'sourcing', 'pipeline', 'repository', 'recruitment', 'scheduling', 'patientBenefits']],
                ['Documents Center', ['feasibility', 'surveys', 'icf']],
                ['Operations', ['sop', 'inventory', 'financial', 'fieldServices', 'contracting', 'risks', 'reports']],
                ['Settings', ['admin', 'help']]
            ];
            function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

            function build() {
                var side = document.getElementById('bs-sidebar');
                var home = document.getElementById('home-view');
                if (!side || !home) return;
                // Collect the Home cards (the real module buttons).
                var cards = {};
                Array.prototype.forEach.call(home.querySelectorAll('button[onclick]'), function (b) {
                    var on = b.getAttribute('onclick') || '';
                    var m = on.match(/^openModule\('([^']+)'\)$/);
                    var key = m ? m[1] : (on.indexOf('openHelp(') === 0 ? 'help' : null);
                    if (!key || cards[key]) return;
                    var h = b.querySelector('h3');
                    cards[key] = { el: b, title: h ? h.textContent.trim() : key };
                });

                var html = '<div class="bs-brand"><span class="bs-logo" role="img" aria-label="BioSenses logo"></span>' +
                    '<span><b>BioSenses</b><small>R&D Hub</small></span></div><nav class="bs-nav">' +
                    '<a href="#" data-bs-home="1" class="bs-item"><span class="bs-ico">' + svg('home') + '</span><span class="bs-txt">Home</span></a>';
                var used = {};
                GROUPS.forEach(function (g) {
                    var items = g[1].filter(function (k) { return cards[k]; });
                    if (!items.length) return;
                    html += '<div class="bs-label" data-bs-group="' + esc(g[0]) + '">' + esc(g[0]) + '</div>';
                    items.forEach(function (k) {
                        used[k] = 1;
                        html += '<a href="#" class="bs-item" data-bs-key="' + esc(k) + '" data-bs-in="' + esc(g[0]) + '"><span class="bs-ico">' + svg(k) + '</span><span class="bs-txt">' + esc(cards[k].title) + '</span></a>';
                    });
                });
                // Any module card not in the groups above (for example, added later) still gets a menu item.
                Object.keys(cards).forEach(function (k) {
                    if (used[k]) return;
                    html += '<a href="#" class="bs-item" data-bs-key="' + esc(k) + '"><span class="bs-ico">' + svg(k) + '</span><span class="bs-txt">' + esc(cards[k].title) + '</span></a>';
                });
                html += '</nav><div class="bs-user"><span class="bs-avatar" id="bs-avatar">?</span><span class="bs-who"><b id="bs-user-name">Guest</b><small id="bs-user-role"></small></span>' +
                    '<button type="button" class="bs-out" id="bs-signout" title="Logout">' + svg('logout') + '</button></div>';
                side.innerHTML = html;

                function closeMobile() { document.body.classList.remove('bs-side-open'); }
                side.addEventListener('click', function (e) {
                    var a = e.target.closest('a.bs-item');
                    if (a) {
                        e.preventDefault();
                        if (a.getAttribute('data-bs-home')) { if (typeof window.goHome === 'function') window.goHome(); }
                        else { var c = cards[a.getAttribute('data-bs-key')]; if (c) c.el.click(); }
                        closeMobile(); return;
                    }
                    if (e.target.closest('#bs-signout')) {
                        var out = document.querySelector('body > header button[onclick="logout()"]');
                        if (out) out.click(); closeMobile();
                    }
                });
                document.getElementById('bs-side-backdrop').addEventListener('click', closeMobile);

                // Menu button for phones and small screens, placed in the existing top bar.
                var bar = document.querySelector('body > header .flex.items-center.space-x-3');
                if (bar && !document.getElementById('bs-menu-btn')) {
                    var mb = document.createElement('button');
                    mb.type = 'button'; mb.id = 'bs-menu-btn'; mb.title = 'Menu';
                    mb.innerHTML = svg('menu');
                    mb.addEventListener('click', function () { document.body.classList.toggle('bs-side-open'); });
                    bar.insertBefore(mb, bar.firstChild);
                }

                // Keep the menu in step with the page: visible modules, active module, signed-in user.
                function sync() {
                    Object.keys(cards).forEach(function (k) {
                        var a = side.querySelector('[data-bs-key="' + k + '"]');
                        if (a) a.classList.toggle('bs-off', cards[k].el.classList.contains('hidden'));
                    });
                    Array.prototype.forEach.call(side.querySelectorAll('.bs-label'), function (l) {
                        var g = l.getAttribute('data-bs-group');
                        var any = side.querySelector('[data-bs-in="' + g + '"]:not(.bs-off)');
                        l.classList.toggle('bs-off', !any);
                    });
                    var mv = document.getElementById('module-view');
                    var onHome = !mv || mv.classList.contains('hidden');
                    var t = (document.getElementById('module-title') || {}).textContent || '';
                    Array.prototype.forEach.call(side.querySelectorAll('a.bs-item'), function (a) {
                        var k = a.getAttribute('data-bs-key');
                        a.classList.toggle('bs-active', a.getAttribute('data-bs-home') ? onHome : (!onHome && cards[k] && cards[k].title === t.trim()));
                    });
                    var name = ((document.getElementById('current-user-label') || {}).textContent || 'Guest').trim();
                    var role = ((document.getElementById('current-role-pill') || {}).textContent || '').trim();
                    document.getElementById('bs-user-name').textContent = name;
                    document.getElementById('bs-user-role').textContent = role;
                    document.getElementById('bs-avatar').textContent = (name.charAt(0) || '?').toUpperCase();
                }
                var queued = false;
                function later() { if (queued) return; queued = true; requestAnimationFrame(function () { queued = false; try { sync(); } catch (e) {} }); }
                var obs = new MutationObserver(later);
                Object.keys(cards).forEach(function (k) { obs.observe(cards[k].el, { attributes: true, attributeFilter: ['class'] }); });
                ['module-view', 'home-view'].forEach(function (id) { var el = document.getElementById(id); if (el) obs.observe(el, { attributes: true, attributeFilter: ['class'] }); });
                ['module-title', 'current-user-label', 'current-role-pill'].forEach(function (id) { var el = document.getElementById(id); if (el) obs.observe(el, { childList: true, characterData: true, subtree: true }); });
                document.body.classList.add('bs-has-side');
                sync();
            }
            if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
        } catch (e) { /* If anything goes wrong, the app simply keeps its original layout. */ }
    })();
