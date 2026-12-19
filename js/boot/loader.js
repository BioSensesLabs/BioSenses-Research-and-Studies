/* =====================================================================
   BioSenses R&D Hub - start-up loader
   ---------------------------------------------------------------------
   index.html lists the app's parts in order (window.BS_PARTS):
     ["html", file]  a piece of the page layout (screens, pop-ups)
     ["js",   file]  a code file
     ["css",  file]  a style sheet
   This loader rebuilds the page exactly as the old single index.html:
     1. downloads every part in parallel;
     2. joins neighbouring layout pieces back into one text and inserts it,
        so the browser reads the same layout as before;
     3. runs the code files one after another, in the listed order
        (neighbouring code files download in parallel);
     4. holds the browser's "page ready" signals (DOMContentLoaded / load)
        while it works and releases them, in their original order, once
        every part is in place - exactly when the old page released them.
   If a part cannot be downloaded, it shows a short message with a Reload
   button instead of a half-working app.
   ===================================================================== */
(function () {
    "use strict";
    var VERSION = window.BS_APP_VERSION || "";
    var PARTS = window.BS_PARTS || [];
    function withVersion(path) { return VERSION ? path + "?v=" + VERSION : path; }

    /* ---------- 1. hold the "page ready" signals while starting up ---------- */
    var booting = true;
    var held = [];                       // listeners registered during start-up
    var nativeReady = false, nativeLoad = false;
    var addDoc = document.addEventListener, addWin = window.addEventListener;
    var remDoc = document.removeEventListener, remWin = window.removeEventListener;
    var nativeState = Object.getOwnPropertyDescriptor(Document.prototype, "readyState");
    var phase = "loading";

    addDoc.call(document, "DOMContentLoaded", function () { nativeReady = true; });
    addWin.call(window, "load", function () { nativeLoad = true; });

    function isHeld(type) { return booting && (type === "DOMContentLoaded" || type === "load"); }
    function holdAdd(target, original) {
        return function (type, listener, options) {
            if (isHeld(type) && listener) { held.push({ target: target, type: type, listener: listener, options: options }); return; }
            return original.call(this, type, listener, options);
        };
    }
    function holdRemove(target, original) {
        return function (type, listener, options) {
            if (isHeld(type)) {
                held = held.filter(function (h) { return !(h.target === target && h.type === type && h.listener === listener); });
                return;
            }
            return original.call(this, type, listener, options);
        };
    }
    document.addEventListener = holdAdd(document, addDoc);
    window.addEventListener = holdAdd(window, addWin);
    document.removeEventListener = holdRemove(document, remDoc);
    window.removeEventListener = holdRemove(window, remWin);
    // While starting up the page reports "loading", as the old page did while its code ran.
    Object.defineProperty(document, "readyState", { configurable: true, get: function () { return phase; } });

    function callListener(h, event) {
        try {
            if (typeof h.listener === "function") h.listener.call(h.target, event);
            else if (h.listener && typeof h.listener.handleEvent === "function") h.listener.handleEvent(event);
        } catch (err) {
            // Report the error like the browser would, without stopping the other listeners.
            if (typeof window.reportError === "function") window.reportError(err);
            else setTimeout(function () { throw err; });
        }
    }

    function release() {
        booting = false;
        delete document.addEventListener; delete window.addEventListener;
        delete document.removeEventListener; delete window.removeEventListener;

        var ready = held.filter(function (h) { return h.type === "DOMContentLoaded"; });
        var loads = held.filter(function (h) { return h.type === "load"; });
        // Same order as the browser: listeners on the document first, then on the window.
        var readyOrdered = ready.filter(function (h) { return h.target === document; })
            .concat(ready.filter(function (h) { return h.target === window; }));

        function runReady() {
            phase = "interactive";
            var ev = new Event("DOMContentLoaded", { bubbles: true });
            readyOrdered.forEach(function (h) { callListener(h, ev); });
        }
        function runLoad() {
            phase = "complete";
            var ev = new Event("load");
            loads.forEach(function (h) { callListener(h, ev); });
            delete document.readyState;
        }

        if (nativeReady) runReady();
        else { readyOrdered.forEach(function (h) { addDoc.call(document, "DOMContentLoaded", function (e) { callListener(h, e); }); }); }

        if (nativeLoad) setTimeout(runLoad, 0);
        else {
            // The browser has not finished loading images etc. yet: run them when it does.
            delete document.readyState;
            loads.forEach(function (h) { addWin.call(window, "load", function (e) { callListener(h, e); }); });
        }
    }

    /* ---------- failure message ---------- */
    function fail(what) {
        var box = document.createElement("div");
        box.setAttribute("style", "position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:#f8fafc;z-index:2147483647;font-family:Inter,system-ui,sans-serif");
        box.innerHTML = '<div style="background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:28px 32px;max-width:420px;text-align:center;box-shadow:0 10px 30px rgba(15,23,42,.08)">' +
            '<div style="font-size:18px;font-weight:700;color:#0f172a;margin-bottom:8px">The app could not finish loading</div>' +
            '<div style="font-size:13px;color:#475569;margin-bottom:18px">Please check your connection and reload the page. No data was changed.</div>' +
            '<button onclick="location.reload()" style="background:#0f172a;color:#fff;border:0;border-radius:10px;padding:10px 20px;font-weight:600;cursor:pointer">Reload</button></div>';
        (document.body || document.documentElement).appendChild(box);
        if (window.console) console.error("BioSenses loader: could not load " + what);
    }

    /* ---------- 2. download everything in parallel ---------- */
    function getText(path, tries) {
        return fetch(withVersion(path)).then(function (r) {
            if (!r.ok) throw new Error(path + " (" + r.status + ")");
            return r.text();
        }).catch(function (e) {
            if (tries > 0) return getText(path, tries - 1);
            throw e;
        });
    }
    var htmlText = {};
    var downloads = PARTS.map(function (p) {
        if (p[0] === "html") return getText(p[1], 1).then(function (t) { htmlText[p[1]] = t; });
        return null;
    }).filter(Boolean);
    var bodyReady = new Promise(function (resolve) {
        if (document.body && nativeState.get.call(document) !== "loading") resolve();
        else addDoc.call(document, "DOMContentLoaded", function () { resolve(); });
    });

    /* ---------- 3. put the parts in place, in order ---------- */
    function addElement(tag, attrs) {
        return new Promise(function (resolve, reject) {
            var el = document.createElement(tag);
            Object.keys(attrs).forEach(function (k) { el.setAttribute(k, attrs[k]); });
            // code files added together download in parallel but still run one after another, in order
            if (tag === "script") el.async = false;
            el.onload = function () { el.onload = el.onerror = null; resolve(); };
            el.onerror = function () { el.onload = el.onerror = null; reject(new Error(attrs.src || attrs.href)); };
            document.body.appendChild(el);
        });
    }
    function build() {
        var i = 0;
        function next() {
            if (i >= PARTS.length) return Promise.resolve();
            var kind = PARTS[i][0];
            if (kind === "html") {
                var text = "";
                while (i < PARTS.length && PARTS[i][0] === "html") { text += htmlText[PARTS[i][1]]; i++; }
                document.body.insertAdjacentHTML("beforeend", text);
                return next();
            }
            if (kind === "js") {
                // a run of code files: add them all, then wait until the last one has run
                var run = [];
                while (i < PARTS.length && PARTS[i][0] === "js") { run.push(addElement("script", { src: withVersion(PARTS[i][1]) })); i++; }
                return Promise.all(run).then(next);
            }
            var css = PARTS[i][1]; i++;
            return addElement("link", { rel: "stylesheet", href: withVersion(css) }).then(next);
        }
        return next();
    }

    Promise.all(downloads.concat([bodyReady]))
        .then(build)
        .then(release, function (err) { booting = false; fail(err && err.message ? err.message : "a file"); });
})();
