        // ==================== SIGN-IN (Firebase Authentication) ====================
        // Everyone signs in with email + password through Firebase Authentication. An account that has not
        // switched yet signs in once with its old username + password; the app then asks for an email and a
        // password of at least 6 characters, creates the Firebase account, links it, and deletes the stored
        // plain-text password. users/<key>: { username, role, email, uid }   authIndex/<uid>: <key>
        const MIN_PASSWORD = 6;

        function normEmail(e) { return String(e || "").trim().toLowerCase(); }
        function looksLikeEmail(e) { return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(e || "").trim()); }

        function loginError(msg) {
            const errEl = document.getElementById("login-error");
            errEl.innerText = msg || "Incorrect email or password.";
            errEl.classList.remove("hidden");
        }

        function setLoginBusy(on) {
            const b = document.getElementById("login-submit-btn");
            if (b) { b.disabled = !!on; b.classList.toggle("opacity-60", !!on); }
        }

        function withTimeout(p, ms) {
            return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(Object.assign(new Error("timeout"), { code: "timeout" })), ms || 15000))]);
        }

        function readAccounts() {
            return withTimeout(db.ref("users").once("value")).then(snap => {
                const val = snap.val();
                return val && typeof val === "object"
                    ? Object.keys(val).filter(k => val[k] && val[k].username).map(k => Object.assign({ key: k }, val[k]))
                    : [];
            });
        }

        function handleLogin(event) {
            event.preventDefault();
            const id = document.getElementById("login-username").value.trim();
            const p = document.getElementById("login-password").value;
            document.getElementById("login-error").classList.add("hidden");
            if (!db) { loginError("Cannot reach the cloud database. Check the connection and reload."); return; }
            setLoginBusy(true);
            const done = () => setLoginBusy(false);
            if (looksLikeEmail(id) && fbAuth) signInWithEmail(normEmail(id), p).then(done, done);
            else legacyUsernameLogin(id, p).then(done, done);
        }

        function signInWithEmail(email, password) {
            return withTimeout(fbAuth.signInWithEmailAndPassword(email, password)).then(cred => {
                onFirebaseSignedIn();
                return findAccountForAuthUser(cred.user).then(acc => {
                    if (!acc) {
                        fbAuth.signOut();
                        loginError("This email has no account in the app. Ask the Super Admin to add it.");
                        return;
                    }
                    const fixes = [];
                    if (acc.uid !== cred.user.uid) fixes.push(db.ref("users/" + acc.key + "/uid").set(cred.user.uid));
                    if (normEmail(acc.email) !== email) fixes.push(db.ref("users/" + acc.key + "/email").set(email));
                    return Promise.all(fixes).then(() => db.ref("authIndex/" + cred.user.uid).set(acc.key)).catch(() => {}).then(() => {
                        document.getElementById("login-password").value = "";
                        completeLoginUser({ username: acc.username, role: acc.role, key: acc.key, email: email, uid: cred.user.uid });
                        readAccounts().then(list => offerSuperAdminClaim(list, appState.currentUser)).catch(() => {});
                    });
                });
            }).catch(err => {
                const code = err && err.code;
                if (code === "auth/user-not-found" || code === "auth/invalid-credential" || code === "auth/invalid-login-credentials" || code === "auth/wrong-password") {
                    // Not switched yet but the Super Admin already filled in this email: accept the old password once.
                    return readAccounts().then(list => {
                        const acc = list.find(a => normEmail(a.email) === email && !a.uid && a.password !== undefined && String(a.password).trim() === String(password).trim());
                        if (acc) { openSecureAccountModal(acc, password, list); return; }
                        loginError("Incorrect email or password.");
                    }).catch(() => loginError("Incorrect email or password."));
                }
                if (code === "auth/too-many-requests") return loginError("Too many attempts. Wait a few minutes, or use “Forgot password?”.");
                if (code === "auth/network-request-failed" || code === "timeout") return loginError("Cannot reach the sign-in service. Check the connection and try again.");
                loginError("Sign-in failed: " + ((err && err.message) || code || "unknown error"));
            });
        }

        // Old username + password, only for accounts that have not switched to email yet.
        function legacyUsernameLogin(u, p) {
            return readAccounts().then(accounts => {
                if (!accounts.length && BOOTSTRAP_USERS.length) {
                    // Brand-new database only: publish the starter accounts so they can be managed.
                    accounts = BOOTSTRAP_USERS.slice().map(a => Object.assign({ key: encodeFirebaseKey(a.username) }, a));
                    BOOTSTRAP_USERS.forEach(acc => db.ref("users").child(encodeFirebaseKey(acc.username)).set(acc).catch(() => {}));
                }
                const byName = accounts.filter(a => String(a.username).toLowerCase() === u.toLowerCase());
                const matched = byName.find(a => a.password !== undefined && String(a.password).trim() === String(p).trim());
                if (matched) {
                    if (!fbAuth) { // Sign-in service unavailable: keep the old behaviour rather than lock everyone out.
                        completeLoginUser({ username: matched.username, role: matched.role, key: matched.key });
                        return;
                    }
                    openSecureAccountModal(matched, p, accounts);
                    return;
                }
                if (byName.some(a => a.uid)) { loginError("This account now signs in with its email address. Enter your email instead of your username."); return; }
                loginError("Incorrect username or password.");
            }).catch(err => {
                // Once the database is locked, usernames cannot be checked any more.
                if (err && /permission/i.test(String(err.code || err.message))) loginError("Sign in with your email address.");
                else loginError("Cannot reach the cloud database. Check the connection and try again.");
            });
        }

        // ---------- One-time switch to email sign-in ----------
        let secureCtx = null;

        function openSecureAccountModal(acc, oldPassword, accounts) {
            secureCtx = { acc: acc, oldPassword: String(oldPassword), accounts: accounts || [] };
            document.getElementById("secure-user").innerText = acc.username;
            const email = document.getElementById("secure-email");
            email.value = acc.email || "";
            const keep = String(oldPassword).length >= MIN_PASSWORD;
            document.getElementById("secure-keep-row").classList.toggle("hidden", !keep);
            document.getElementById("secure-keep").checked = keep;
            document.getElementById("secure-pw-hint").innerText = keep
                ? "You can keep your current password, or untick the box to choose a new one."
                : "Your current password is shorter than " + MIN_PASSWORD + " characters, so choose a new one.";
            onSecureKeepChange();
            document.getElementById("secure-pw1").value = "";
            document.getElementById("secure-pw2").value = "";
            document.getElementById("secure-error").classList.add("hidden");
            document.getElementById("secure-account-modal").classList.remove("hidden");
            setTimeout(() => (email.value ? document.getElementById("secure-pw1") : email).focus(), 50);
        }

        function onSecureKeepChange() {
            const keep = document.getElementById("secure-keep").checked && !document.getElementById("secure-keep-row").classList.contains("hidden");
            document.getElementById("secure-new-pw").classList.toggle("hidden", keep);
        }

        function closeSecureAccountModal() {
            document.getElementById("secure-account-modal").classList.add("hidden");
            secureCtx = null;
            document.getElementById("login-password").value = "";
        }

        function submitSecureAccount(event) {
            event.preventDefault();
            if (!secureCtx) return;
            const err = document.getElementById("secure-error");
            const fail = msg => { err.innerText = msg; err.classList.remove("hidden"); };
            err.classList.add("hidden");
            const email = normEmail(document.getElementById("secure-email").value);
            const keepRow = !document.getElementById("secure-keep-row").classList.contains("hidden");
            const keep = keepRow && document.getElementById("secure-keep").checked;
            const pw = keep ? secureCtx.oldPassword : document.getElementById("secure-pw1").value;
            if (!looksLikeEmail(email)) return fail("Enter a valid email address.");
            if (!keep) {
                if (pw.length < MIN_PASSWORD) return fail("Use at least " + MIN_PASSWORD + " characters.");
                if (pw !== document.getElementById("secure-pw2").value) return fail("The two passwords do not match.");
            }
            const clash = secureCtx.accounts.find(a => a.key !== secureCtx.acc.key && normEmail(a.email) === email);
            if (clash) return fail("Another account (" + clash.username + ") already uses this email.");
            const btn = document.getElementById("secure-submit");
            btn.disabled = true;
            const acc = secureCtx.acc;
            fbAuth.createUserWithEmailAndPassword(email, pw).catch(e => {
                // A Firebase account may already exist for this email (e.g. an earlier attempt): use it if the password fits.
                if (e && e.code === "auth/email-already-in-use") return fbAuth.signInWithEmailAndPassword(email, pw);
                throw e;
            }).then(cred => {
                onFirebaseSignedIn();
                const uid = cred.user.uid;
                // Email first: the locked rules check the email before the index entry is accepted.
                return db.ref("users/" + acc.key + "/email").set(email)
                    .then(() => db.ref("users/" + acc.key + "/uid").set(uid))
                    .then(() => db.ref("authIndex/" + uid).set(acc.key))
                    .then(() => db.ref("users/" + acc.key + "/password").remove())
                    .then(() => {
                        const accounts = secureCtx ? secureCtx.accounts : [];
                        document.getElementById("secure-account-modal").classList.add("hidden");
                        secureCtx = null;
                        document.getElementById("login-password").value = "";
                        completeLoginUser({ username: acc.username, role: acc.role, key: acc.key, email: email, uid: uid });
                        logAudit("Administration", "Update", acc.username + " switched to email sign-in", { entity: acc.username });
                        showToast("Your account is secured. From now on, sign in with " + email + ".", "emerald");
                        offerSuperAdminClaim(accounts, appState.currentUser);
                    });
            }).catch(e => {
                const code = e && e.code;
                if (code === "auth/invalid-credential" || code === "auth/wrong-password" || code === "auth/invalid-login-credentials")
                    fail("This email already has an account with a different password. Use “Forgot password?” on the sign-in screen, or ask the Super Admin.");
                else if (code === "auth/invalid-email") fail("Enter a valid email address.");
                else if (code === "auth/weak-password") fail("Choose a stronger password (at least " + MIN_PASSWORD + " characters).");
                else fail("Could not secure the account: " + ((e && e.message) || code || "unknown error"));
            }).then(() => { btn.disabled = false; });
        }

        function forgotPassword() {
            const id = document.getElementById("login-username").value.trim();
            if (!looksLikeEmail(id)) { loginError("Type your email address in the first box, then click “Forgot password?” again."); return; }
            if (!fbAuth) return;
            fbAuth.sendPasswordResetEmail(normEmail(id)).catch(() => {}).then(() => {
                const errEl = document.getElementById("login-error");
                errEl.classList.add("hidden");
                showToast("If " + normEmail(id) + " has an account, a password reset link is on its way. Check the inbox and spam folder.", "blue");
            });
        }

        function findAccountForAuthUser(user) {
            return db.ref("authIndex/" + user.uid).once("value").then(s => {
                const key = s.val();
                if (key) return db.ref("users/" + key).once("value").then(us => { const v = us.val(); return v && v.username ? Object.assign({ key: key }, v) : null; });
                return null;
            }).catch(() => null).then(acc => acc || readAccounts().then(list =>
                list.find(a => a.uid === user.uid) || list.find(a => normEmail(a.email) === normEmail(user.email)) || null));
        }

        // Live account list for Administration: usernames, roles, emails and sign-in status (never passwords).
        function attachUsersListener() {
            if (!db || window.__usersListenerAttached) return;
            window.__usersListenerAttached = true;
            db.ref("users").on("value", (snap) => {
                const val = snap.val();
                appState.users = val && typeof val === "object"
                    ? Object.keys(val).filter(k => val[k] && val[k].username).map(k => ({ username: val[k].username, role: val[k].role, key: k,
                        email: val[k].email || "", uid: val[k].uid || "", company: val[k].company || "", legacy: val[k].password !== undefined && !val[k].uid }))
                        .sort((a, b) => String(a.username).localeCompare(String(b.username)))
                    : [];
                // The signed-in account follows changes made by the Super Admin straight away.
                const me = appState.currentUser;
                if (me) {
                    // Match on the account's own key: "Admin" and "admin" can be two different accounts.
                    const mine = appState.users.find(u => me.key ? u.key === me.key : u.username === me.username);
                    if (!mine && val) { showToast("Your account was removed. You have been signed out.", "rose"); logout(); return; }
                    if (mine && mine.role !== me.role) {
                        me.role = mine.role;
                        const pill = document.getElementById("current-role-pill");
                        if (pill) pill.innerText = mine.role;
                        showToast("Your role is now " + mine.role + ".", "blue");
                        refreshPermissionsEverywhere();
                    }
                }
                if (appState.activeModule === "admin") { try { renderAdminUsers(); renderRolesManager(); } catch (e) {} }
                if (typeof hubNotifyRefresh === "function") hubNotifyRefresh();
            }, (err) => { window.__usersListenerAttached = false; console.warn("Users read failed:", err); });
        }

        function completeLoginUser(matched, errEl) {
            if (errEl) errEl.classList.add("hidden");
            document.getElementById("login-error").classList.add("hidden");
            appState.currentUser = matched;
            attachUsersListener();
            attachRolesListener();
            document.getElementById("login-overlay").classList.add("hidden");
            document.getElementById("user-badge").classList.remove("hidden");
            document.getElementById("current-user-label").innerText = matched.username;
            document.getElementById("current-role-pill").innerText = matched.role;
            applyRolePermissions();
            updateHomeSummaryCounts();
            goHome();
            logAudit("System", "Login", "Signed in as " + matched.username + " (" + matched.role + ")" + (matched.uid ? " with email" : ""),
                { user: matched.username, role: matched.role });
            saveToLocalStorage();
            showToast("Signed in as " + matched.username + " (" + matched.role + ")", "emerald");
            if (typeof hubNotifyStart === "function") { try { hubNotifyStart(); } catch (e) { console.warn("Notifications could not start:", e); } }
        }

        function logout() {
            appState.currentUser = null;
            if (typeof hubNotifyStop === "function") { try { hubNotifyStop(); } catch (e) {} }
            // Detach every listener before signing out so the database is not asked for data after sign-out.
            try { if (db) ["axiomDocs", "axiomHub", "records", "roles", "users", "axiomReports"].forEach(k => db.ref(k).off()); } catch (e) {}
            if (fbAuth) fbAuth.signOut().catch(() => {}).then(() => { try { window.location.reload(); } catch (e) {} });
            document.getElementById("login-username").value = "";
            document.getElementById("login-password").value = "";
            document.getElementById("user-badge").classList.add("hidden");
            document.getElementById("login-overlay").classList.remove("hidden");
            showToast("Logged out.", "amber");
        }
