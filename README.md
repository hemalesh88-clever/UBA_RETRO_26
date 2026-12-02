# UBA RETRO'26

Official Inter-Department Sports Championship Portal for the **Unnat Bharat Abhiyan (UBA) Club** at **Rajalakshmi Institute of Technology (RIT), Chennai**.

**Live Website:** https://uba-event.web.app  
**Repository:** https://github.com/hemalesh88-clever/UBA_RETRO_26

---

## Overview

UBA RETRO'26 manages athlete registration, team formation, leader approvals, non-PII QR gate passes, venue check-in, and championship administration across **14 official sporting disciplines** (7 Outdoor Sports + 7 Indoor Sports), complete with a team-wise ₹25 Lakhs sports equipment pool and complimentary event-day meals.

### Official Sports Catalogue

- **Outdoor Sports (7):** Cricket (11), Football (11), Field Hockey (11), Volleyball (6), Basketball (5), Handball (7), Throwball (7)
- **Indoor Sports (7):** Tennis (2), Swimming (1), Chess (2), Carrom (4), Badminton (2), Table Tennis (2), Yoga (1)

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS 3 (Earth & Heritage theme), Framer Motion, React Router 7, Zustand 5, Recharts
- **Backend & Hosting:** Firebase Authentication, Cloud Firestore (rules & atomic transactions), Firebase Cloud Functions v2, Firebase Hosting, Firebase Emulator Suite
- **Tooling & Testing:** Oxlint, Vitest, jsPDF, SheetJS (`xlsx`), `qr-scanner`, GitHub Actions CI/CD

---

## Key Features

- **Cinematic Golden Emblem Intro & UI Sound Engine:** Responsive golden radial intro sequence across mobile through ultrawide viewports, plus lightweight Web Audio tactile feedback on UI interactions.
- **Interactive Sports Discovery:** Auto-gliding draggable showcase carousel (`HeroSportCarousel` & `SportsTrackCarousel`) with raised detailed sport specification view, category/solo filters, and championship day timeline.
- **Strict College Domain Authorization:** Enforces `@ritchennai.edu.in` (and department subdomains such as `@cse.ritchennai.edu.in`) across Google Sign-In, Email/Password login, session restoration, Firestore Security Rules, and Cloud Functions.
- **Atomic Squad Management & QR Gate Passes:** Server-verified team creation (`UBA-XXXXXX` invite codes), leader join/leave approvals, and non-PII QR credentials unlocked upon roster completion (or immediately for solo events).
- **Administrator Console:** Role-gated admin portal (`/admin/login`) supporting QR gate check-in scanner, participant/team management, sports configuration, analytics, and CSV/PDF/XLSX exports.

---

## Local Development

### Prerequisites

- Node.js 20+
- npm 10+
- Firebase CLI (`npm i -g firebase-tools` or `npx firebase-tools`)

### 1. Install Dependencies

```bash
npm install
npm --prefix functions install
```

### 2. Configure Environment Variables (Keep Secrets Private)

Copy `.env.example` to `.env` and fill in your Firebase Web SDK configuration:

```bash
cp .env.example .env
```

- **Never commit `.env`, `.env.local`, `serviceAccountKey.json`, or `*firebase-adminsdk*.json`.** All credential files are excluded in `.gitignore`.
- For local server-side database scripts (such as `scripts/populateOfficialSports.mjs --apply`), place your downloaded key at `./serviceAccountKey.json` cleanly outside version control.

### 3. Run Locally

```bash
# Start Vite development server
npm run dev

# Or run full Firebase Emulator Suite (Auth, Firestore, Functions)
npx firebase-tools emulators:start --only auth,firestore,functions --project uba-event
```

### 4. Verify Lint, Builds & Security Tests

```bash
npm run lint
npm run build
npm --prefix functions run build
npm test
```

### 5. Sync Official Sports Catalogue

```bash
# Local Firestore Emulator
FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 node scripts/populateOfficialSports.mjs --emulator --apply

# Production Firestore (requires local serviceAccountKey.json or GOOGLE_APPLICATION_CREDENTIALS)
node scripts/populateOfficialSports.mjs --dry-run
node scripts/populateOfficialSports.mjs --apply
```

---

## Deployment & CI/CD

GitHub Actions workflows in `.github/workflows/` automatically build and deploy to Firebase Hosting (`uba-event`):

- **`push` to `main`:** `.github/workflows/firebase-hosting-merge.yml` deploys to the live channel (`https://uba-event.web.app`).
- **`pull_request` targeting `main`:** `.github/workflows/firebase-hosting-pull-request.yml` deploys an ephemeral PR preview channel.

### Required GitHub Repository Secrets

Configure these under **GitHub Repository → Settings → Secrets and variables → Actions**:

- `FIREBASE_SERVICE_ACCOUNT_UBA_EVENT`
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`
- `VITE_FIREBASE_MEASUREMENT_ID`

### Manual Backend Deploy (Rules & Functions)

Whenever `firestore.rules` or `functions/` change, deploy them manually via Firebase CLI:

```bash
npx firebase-tools deploy --project uba-event --only firestore,functions
```
