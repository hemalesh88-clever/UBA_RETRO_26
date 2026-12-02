# UBA RETRO'26 Deployment & Rollback Runbook

Production Project: `uba-event`  
Live URL: `https://uba-event.web.app`

---

## 1. Environments & Protection Rules

Configure the following protected environments in **GitHub Repository Settings -> Environments**:
- `production` (used by `.github/workflows/firebase-hosting-merge.yml` for Live Hosting)
  - Enable **Required reviewers** (faculty/organizer maintainers)
  - Restrict deployment branch to `main`
- `production-backend` (used by `.github/workflows/deploy-backend.yml` for Firestore Rules, Indexes, and Cloud Functions)
  - Enable **Required reviewers**
  - Restrict deployment branch to `main`

Required Repository Secrets:
- `FIREBASE_SERVICE_ACCOUNT_UBA_EVENT`
- `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`, `VITE_FIREBASE_MEASUREMENT_ID`

---

## 2. CI & Deployment Workflows

1. **Continuous Integration (`.github/workflows/ci.yml`)**
   - Triggers automatically on every `pull_request` and `push` to `main`.
   - Runs `npm run lint`, `npm run build`, `npm --prefix functions run build`, and full unit + Firebase Emulator (`auth,firestore,functions`) tests (`npm test`).
2. **Pull Request Preview (`.github/workflows/firebase-hosting-pull-request.yml`)**
   - Runs `npm run verify` first, then deploys an ephemeral Firebase Hosting preview URL for reviewer sign-off.
3. **Production Hosting Release (`.github/workflows/firebase-hosting-merge.yml`)**
   - Manual trigger (`workflow_dispatch`) only; never auto-deploys unreviewed pushes.
   - Re-runs full lint, build, and Firebase Emulator security tests before requesting `production` approval and deploying Hosting.
4. **Backend Release (`.github/workflows/deploy-backend.yml`)**
   - Manual trigger (`workflow_dispatch`) with explicit target toggles (`deploy_rules`, `deploy_indexes`, `deploy_functions`).
   - Re-runs full security/emulator verification before requesting `production-backend` approval.
   - Note: `deploy_functions` requires the Firebase project to be on the **Blaze** plan; on **Spark** (free tier), keep `deploy_functions=false` and deploy `deploy_rules` / `deploy_indexes` only.

---

## 3. Manual CLI Deployment Commands

```bash
# 1. Always verify before any deployment
npm run verify
firebase emulators:exec --only auth,firestore,functions --project uba-event "npm test"

# 2. Deploy Hosting only
npx firebase-tools deploy --only hosting --project uba-event

# 3. Deploy Firestore Rules & Indexes
npx firebase-tools deploy --only firestore:rules,firestore:indexes --project uba-event

# 4. Deploy Cloud Functions (Blaze plan only)
npm --prefix functions run build
npx firebase-tools deploy --only functions --project uba-event
```

---

## 4. Rollback Procedures

### A. Rollback Firebase Hosting (Immediate — Under 1 Minute)
1. Open **Firebase Console -> Hosting -> Release history** (`uba-event`) **OR** list recent versions via CLI:
   ```bash
   npx firebase-tools hosting:releases:list --project uba-event
   ```
2. Roll back directly to the previous known-good Hosting release from the Firebase Console (**Release history -> ... -> Rollback**) or promote the previous git commit:
   ```bash
   git checkout <last-good-commit-sha>
   npm ci && npm run build
   npx firebase-tools deploy --only hosting --project uba-event
   ```

### B. Rollback Firestore Security Rules & Indexes
1. Open **Firebase Console -> Firestore Database -> Rules -> Version history**, select the last verified rule revision, and click **Publish**, **OR** deploy from the prior good commit:
   ```bash
   git show <last-good-commit-sha>:firestore.rules > firestore.rules
   npx firebase-tools deploy --only firestore:rules --project uba-event
   ```
2. Verify immediately with the emulator security integration suite before resuming traffic.

### C. Rollback Cloud Functions (Blaze Plan)
1. Check out the previous known-good release tag/SHA:
   ```bash
   git checkout <last-good-commit-sha>
   npm --prefix functions ci && npm --prefix functions run build
   npx firebase-tools deploy --only functions --project uba-event
   ```
2. If an urgent client bypass is needed while reverting server callables, revert `VITE_USE_CLOUD_FUNCTIONS` to `false` in the Hosting build so traffic falls back cleanly to Firestore transactions + `firestore.rules`.
