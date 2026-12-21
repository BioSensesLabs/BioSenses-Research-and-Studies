// Drop this import at the top of every protected page's script.
// requireAuth() resolves once we know who's signed in (and their Firestore
// profile/role), or redirects to the login page if nobody is.
import { auth, onAuthStateChanged, signOut } from "./firebase.js";
import { getUser } from "./db.js";
import { t } from "./i18n.js";

export function requireAuth({ role = "any" } = {}) {
  return new Promise((resolve) => {
    onAuthStateChanged(auth, async (user) => {
      if (!user) {
        window.location.href = "index.html";
        return;
      }
      const profile = await getUser(user.uid);
      if (!profile || profile.active === false) {
        await signOut(auth);
        window.location.href = "index.html";
        return;
      }
      if (role === "admin" && profile.role !== "admin") {
        window.location.href = "day.html";
        return;
      }
      document.querySelectorAll("[data-user-name]").forEach((el) => { el.textContent = profile.name || user.email; });
      document.querySelectorAll("[data-user-initials]").forEach((el) => {
        el.textContent = (profile.name || user.email || "?").trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
      });
      document.querySelectorAll("[data-user-role]").forEach((el) => {
        el.setAttribute("data-i18n", profile.role === "admin" ? "role_admin" : "role_cashier");
        el.textContent = t(profile.role === "admin" ? "role_admin" : "role_cashier");
      });
      if (profile.role !== "admin") {
        document.querySelectorAll("[data-admin-only]").forEach((el) => el.remove());
      }
      document.querySelectorAll("[data-signout]").forEach((el) => {
        el.addEventListener("click", async (e) => {
          e.preventDefault();
          await signOut(auth);
          window.location.href = "index.html";
        });
      });
      resolve({ user, profile });
    });
  });
}
