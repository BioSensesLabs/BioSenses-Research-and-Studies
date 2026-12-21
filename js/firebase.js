// Central Firebase initialization. Every page imports from here so there's
// only ever one primary app instance (plus one secondary instance used only
// for the "create a user without signing the admin out" trick in admin-users).
import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut,
  createUserWithEmailAndPassword, updatePassword, sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  getDatabase, ref, get, set, update, remove, push,
  query, orderByChild, orderByKey, startAt, endAt,
  serverTimestamp, runTransaction
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js";
import { firebaseConfig } from "./firebase-config.js";

export const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getDatabase(app); // Realtime Database instance

// A second, independent app instance — used only so an Admin can create a
// new cashier's Auth account (createUserWithEmailAndPassword) without that
// call signing the Admin's own session out. This is the standard
// client-only workaround for "invite a user" without a Cloud Function.
let secondaryApp = null;
export function getSecondaryAuth() {
  if (!secondaryApp) {
    secondaryApp = initializeApp(firebaseConfig, "secondary");
  }
  return getAuth(secondaryApp);
}

export {
  onAuthStateChanged, signInWithEmailAndPassword, signOut,
  createUserWithEmailAndPassword, updatePassword, sendPasswordResetEmail,
  ref, get, set, update, remove, push,
  query, orderByChild, orderByKey, startAt, endAt,
  serverTimestamp, runTransaction
};
