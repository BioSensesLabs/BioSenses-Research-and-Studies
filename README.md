# Qidra wu Fakhara — restaurant till & reports

Plain HTML/JS, no build step. Firebase Auth + Realtime Database for data,
deployable as static files to GitHub Pages (or any static host).

## 1. One-time Firebase setup

1. **Enable Email/Password sign-in**: Firebase Console → your `qf-transactions`
   project → Build → Authentication → Sign-in method → enable **Email/Password**.
2. **Realtime Database** — already created, and its URL
   (`https://qf-transactions-default-rtdb.firebaseio.com`) is already set in
   `js/firebase-config.js`. Nothing to do here unless you ever recreate the
   database under a different project/region.
3. **Deploy the security rules** (`database.rules.json` in this repo):
   ```
   npm install -g firebase-tools
   firebase login
   firebase deploy --only database
   ```
   (This repo's `.firebaserc` already points at the `qf-transactions` project.)
   If you'd rather not use a terminal: Console → Realtime Database → **Rules**
   tab → select all → paste the contents of `database.rules.json` → **Publish**.

## 2. Create the first Admin account

There's a chicken-and-egg problem on day one: the app can only create new
users once an Admin is signed in, so the very first Admin is created with a
small script that uses a Firebase **service account** (full access, bypasses
the app's security rules — only ever run this yourself, never ship the key).

1. Firebase Console → Project settings (gear icon) → Service accounts →
   **Generate new private key**. Save the downloaded file as
   `scripts/serviceAccountKey.json` (this path is already git-ignored).
2. Install dependencies and run the seed script once (pass the same
   Realtime Database URL from step 1.2 above):
   ```
   cd scripts
   npm install
   node seed.mjs --email you@example.com --name "Your Name" --password "ChangeMe123!" --db-url "https://qf-transactions-default-rtdb.firebaseio.com"
   ```
   This creates your Admin login **and** seeds the starting menu, the 21
   expense categories from your original workbook, and the Cash/Cliq
   payment methods, so the app isn't empty on first run.
3. Sign in with that email/password, then immediately use **Forgot
   password?** on the login screen (or change it from your email client)
   if you want to set your own.

From then on, every other user (Admin or Cashier) is created from inside
the app at **Settings → Users → Invite user** — no more script needed.

## 3. Run it locally

Any static file server works, e.g.:
```
npx serve .
```
Then open the printed `http://localhost:…` address. Firebase's web SDK
works fine over `http://localhost`.

## 4. Deploy to GitHub Pages

```
git init
git add .
git commit -m "Initial commit"
git remote add origin <your empty GitHub repo URL>
git push -u origin main
```
Then: repo **Settings → Pages → Build and deployment → Source: Deploy from
a branch → Branch: main, folder: / (root)**. GitHub gives you a URL like
`https://<you>.github.io/<repo>/` within a minute or two.

One extra step for Firebase Auth: Firebase Console → Authentication →
Settings → **Authorized domains** → add your `github.io` domain (and your
own domain later, if you put one in front of it).

## How the day works

- **Open a day** (`day.html`) by counting the drawer — that becomes the
  day's opening float (its Realtime Database key is the date, e.g.
  `2026-12-21`, computed in `Asia/Amman` time so it lines up with the
  actual till, not whatever timezone a browser happens to be in).
- Sales and expenses are logged under `daySales/{day}` and
  `dayExpenses/{day}` (kept separate from `days/{day}` on purpose) while
  `days/{day}` keeps a running **rollup** (cash vs. other payment methods,
  by category, by item) so Reports only ever reads that small totals object
  per day, never every line item.
- **Close the day** (`day-close.html`) by counting the drawer again — the
  app computes what *should* be there (opening float + cash sales − cash
  expenses) and shows the variance. Closing locks that day's entries;
  re-opening a closed day is Admin-only.
- **Reports** (`reports.html`) aggregates `days/{day}` rollups over the
  selected range (Day/Week/Month/Year) client-side — no Cloud Functions
  needed for this MVP. Insights (largest cost category, margin, payment mix
  leader) are computed from the real numbers, not canned text.

## Known limitations (fine for one restaurant, worth knowing about)

- **Rollups are updated client-side** via a Realtime Database transaction
  on `days/{day}/totals` on every sale/expense write. This is safe against
  the common case (one or two cashiers) but isn't as bullet-proof as moving
  that logic server-side (a Cloud Function) — worth doing if you add more
  branches or heavier concurrent use.
- **Deactivating a user** (Settings → Users) stops them from using the app
  (checked on every login) but doesn't delete their underlying Firebase
  Auth account — that needs the Admin SDK (a Cloud Function or another
  script), since the browser SDK can't delete other users' accounts.
- **Bilingual fields**: items, categories and payment methods store both
  `nameEn` and `nameAr`; the interface swaps between them based on the
  language toggle in the sidebar. Everything else (labels, buttons, nav)
  is fully translated via `js/i18n.js`.
- Single location for now. The data model (everything keyed by day/date)
  would extend to multiple branches by adding a `branchId` alongside each
  path — ask when you're ready for that.

## Project layout

```
index.html              Login
day.html                Today's till — open day, log sales & expenses
day-close.html          Close day — count drawer, see variance
reports.html            Day/Week/Month/Year dashboards
admin-users.html        Invite/deactivate users, assign roles
admin-settings.html     Menu items, expense categories, payment methods, restaurant info
css/styles.css          Shared styles (palette/type match the approved mockups)
js/firebase.js          Firebase app/auth/Realtime Database init
js/i18n.js              EN/AR dictionary + RTL switching
js/db.js                All Realtime Database reads/writes
js/auth-guard.js        Per-page "must be signed in" (+ optional admin-only) check
js/ui.js                Toast + money formatting helpers
database.rules.json     Security rules (Admin vs. Cashier, day lock on close)
scripts/seed.mjs        One-time: create first Admin + seed starting config
```
