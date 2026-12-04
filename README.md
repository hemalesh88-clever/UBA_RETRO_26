# RETRO

Independent Event Registration, Sports Discovery, Meal & Goods Pass, and Virtual QR Verification Platform.

**Live Website:** https://uba-event.web.app

---

## Overview

RETRO manages participant registration, priority sport selection, one-time parental consent verification, Veg/Non-Veg meal & limited-stock goods pass allocation, non-shareable SHA-256 signed QR credentials, venue check-in, and administration across **15 official sporting disciplines** (8 Outdoor Sports + 7 Indoor Sports).

### Official Sports Catalogue

- **Outdoor Sports (8):** Cricket, Football, Field Hockey, Volleyball, Basketball, Handball, Throwball, Athletics
- **Indoor Sports (7):** Tennis, Swimming, Chess, Carrom, Badminton, Table Tennis, Yoga

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS 3, Framer Motion, React Router 7, Zustand 5, Recharts
- **Backend & Hosting:** Firebase Authentication, Cloud Firestore (rules & atomic transactions), Firebase Cloud Functions v2, Firebase Hosting, Firebase Emulator Suite
- **Tooling & Testing:** Oxlint, Vitest, jsPDF, SheetJS (`xlsx`), `qr-scanner`, GitHub Actions CI/CD

---

## Key Features

- **Authoritative RETRO Branding & Cinematic Intro:** Centralized RETRO circular crest across loading screens, navigation, passes, and printable PDF reports, with subtle tactile sound feedback.
- **Domain-Independent Access:** Open registration and Google Sign-In supporting any valid email address (Gmail, Outlook, Yahoo, iCloud, Proton, personal, organizational, and institutional domains).
- **One-Time Consent & Goods Lock:** Participants pick a priority sport, submit parent emergency contact details with uploaded signature and event-date opt-in, select limited-stock goods & Veg/Non-Veg meal pass, and unlock a non-shareable QR E-Pass.
- **Administrator Console:** Role-gated admin portal (`/admin`) supporting QR camera & manual check-in scanning, participant & sport management, analytics, and branded CSV/PDF/XLSX exports.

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
- For local server-side database scripts (such as `scripts/populateOfficialSports.mjs --apply`), place your key at `./serviceAccountKey.json` cleanly outside version control.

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
npm run verify
```

### 5. Sync Official Sports Catalogue

```bash
# Local Firestore Emulator
FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 node scripts/populateOfficialSports.mjs --emulator --apply

# Production Firestore
node scripts/populateOfficialSports.mjs --dry-run
node scripts/populateOfficialSports.mjs --apply
```

---

## Deployment & CI/CD

GitHub Actions workflows in `.github/workflows/` build, verify, and deploy to Firebase (`uba-event`):

- **CI (`.github/workflows/ci.yml`):** Runs lint, frontend build, Cloud Functions build, and unit + emulator integration tests.
- **Production Hosting & Backend:** See [DEPLOYMENT.md](./DEPLOYMENT.md) for deployment commands and rollback instructions.
