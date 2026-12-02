# UBA RETRO'26 — Production Strengthening Audit & QA Deliverables Report

**Target Repository:** `https://github.com/hemalesh88-clever/UBA_RETRO_26`  
**Production URL:** `https://uba-event.web.app` (`uba-event`)  
**Baseline Audited Commit:** `2051736` on `main`  

---

## 1. Updated Architecture Report (Phase 1 & Implementation)

### Route Map (`src/App.tsx`)
- **Public Routes**:
  - `/` -> `LandingPage` (with `Navbar`, `IntroOverlay`)
  - `/register` (`PublicOnlyRoute` + `AuthSplitLayout`) -> `RegisterPage`
  - `/login` (`PublicOnlyRoute` + `AuthSplitLayout`) -> `LoginPage`
  - `/access-denied` -> `AccessDenied`
  - `*` -> `NotFound`
- **Student Portal (`ProtectedStudentRoute` + `StudentLayout`)**:
  - `/dashboard` -> `StudentDashboard`
  - `/sports` -> `StudentSports`
  - `/squads`, `/create-team`, `/join-team` -> `SquadHub`
  - `/my-team` -> `MyTeamPage`
  - `/profile` -> `StudentProfilePage` (includes Virtual E-Pass + Official Goods QR + Team Gate Pass QR)
  - `/settings` -> `StudentSettings`
  - `/team-qr` -> `<Navigate to="/profile" replace />`
- **Admin Console (`ProtectedAdminRoute` + `AdminLayout`)**:
  - `/admin` -> `AdminDashboard`
  - `/admin/login` -> `<Navigate to="/login" replace />`
  - `/admin/sports` -> `AdminSports`
  - `/admin/students` -> `AdminStudents`
  - `/admin/teams` -> `AdminTeams`
  - `/admin/scanner` -> `AdminQRScanner`
  - `/admin/reports` (supports `?tab=audit`) -> `AdminReports`
  - `/admin/profile` -> `AdminProfileSettings`
  - `/admin/settings` -> `AdminSettings`

### Data Model & Firebase Collection Map (`firestore.rules`, `src/store/appStore.ts`)
- `adminUsers/{uid}`: Explicit admin allowlist (`uid`, `email`, `role`, `status`, `createdAt`). Client writes completely denied.
- `eventSettings/{docId}` (`main`): Public event metadata, authorized email domains, countdown, registration switches. Admin-write only.
- `sports/{sportId}`: Official sporting disciplines, capacities, category (`outdoor` | `indoor`), `customFields`, `active`. Admin-write only.
- `studentUniqueLocks/{lockId}`: Atomic uniqueness lock documents (`mobile_*`, `roll_*`, `email_*`) bound to `students/{uid}` creation.
- `students/{uid}`: Restricted PII, sport selection, team assignment, and locked goods / personal QR metadata (`purchasedGoods`, `goodsPurchaseRef`, `goodsLockedAt`, `studentQrCredentialId`, `studentQrHash`, `goodsDelivered`, `goodsDeliveredAt`).
- `teams/{teamId}`: Restricted team rosters, invite code, leader, QR reference, and gate check-in state (`checkedIn`, `checkedInAt`, `checkedInBy`).
- `publicTeams/{teamId}`: Minimal public team projection (`name`, `sportId`, `leaderId`, `memberCount`, `capacity`, `status`, `createdAt`, `updatedAt`) hiding codes, member IDs, and PII.
- `teamCodes/{code}`: Exact single-document code lookup mapping `code -> { teamId, sportId, createdAt }` (`allow list: if false`).
- `teamRequests/{reqId}` (`join_*` / `leave_*`): Student join/leave requests resolved atomically by team leaders or admins.
- `qrCredentials/{credId}`: Split credentials (`kind: 'team' | undefined` for squad check-in; `kind: 'student'` for goods issuance/handover).
- `auditLogs/{logId}`: Strictly append-only (`allow update, delete: if false`) admin and verification ledger.
- `userSessions/{uid}`: Single-active-session coordination token (`activeSessionId`, `updatedAt`).

### Cloud Function Inventory (`functions/src/index.ts` — 12 Callables)
1. `registerStudent` — Atomic student creation + domain allowlist + uniqueness locks.
2. `createTeamServer` — Atomic squad creation, code allocation, solo QR issuance, and `publicTeams` sync.
3. `verifyTeamQRServer` — Admin team QR verification + atomic first-scan gate check-in + `VERIFY_TEAM_QR` audit log.
4. `setTeamCheckInStatusServer` — Admin manual team arrival toggle + audit log.
5. `adminUpdateStudentServer` — Admin student edit with mobile/roll lock rotation + `UPDATE_STUDENT` audit log.
6. `adminManageTeamServer` — Admin rename, status transitions, member add/remove, leader transfer + audit logs.
7. `respondToTeamRequestServer` — Leader/admin atomic join/leave resolution (`publicTeams` + QR unlock/revoke).
8. `issueStudentGoodsQRServer` *(New)* — Server-authoritative goods catalogue/quantity/variant validation + SHA-256 hash + immutable credential lock.
9. `verifyStudentGoodsQRServer` *(New)* — Admin-only cross-match verification (QR payload, credential ID, or 13-digit roll number) + `VERIFY_STUDENT_GOODS_QR` audit log.
10. `markStudentGoodsDeliveredServer` *(New)* — Admin-only idempotent goods handover confirmation + `DELIVER_STUDENT_GOODS` audit log.
11. `adminCorrectStudentGoodsServer` *(New)* — Controlled admin override requiring >=5-character reason, revoking old QR, minting replacement pass, and emitting `CORRECT_STUDENT_GOODS_QR`.
12. `generateReportBatchServer` *(New)* — Admin-only server-filtered, cursor-paginated dataset endpoint (`students`, `teams`, `auditLogs`).

---

## 2. Security Review (Phase 2)

- **Centralized Admin Authorization**:
  - `functions/src/index.ts`: Consolidated admin verification into `assertAdmin(uid, token)` and `isActiveAdminUid(uid, token)`, removing inline `adminUsers` duplication in `respondToTeamRequestServer`. Explicit `adminUsers/{uid}` `status !== 'active'` takes precedence and blocks immediately even if a stale custom claim exists.
  - `src/lib/firestore.ts`: `isAdminUser(uid, true)` now uses `getDocFromServer(doc(db, 'adminUsers', uid))` and refuses cached claims if the server verification check fails.
- **Hardened `firestore.rules` Goods Catalogue Validation**:
  - Previously, `isValidPurchasedGoodsList` validated only `items[0]` with arbitrary IDs up to 64 chars and `quantity <= 10`.
  - Updated `isValidPurchasedGoodMap` + `isValidPurchasedGoodsList` to validate indices `0..7` across the entire array against exact official IDs (`uba-jersey` strictly `quantity == 1`, `sport-kit-pack` `1..2`, `athlete-meal-pass` `1..2`, `lanyard-wristband` `1..3`, `track-shorts` `1..3`) and exact allowed variant sets.
- **Dual-Mode Architecture Compatibility**:
  - Production deploys on Firebase Spark default cleanly to hardened `firestore.rules` + atomic client transactions while Blaze deployments route seamlessly through the 12 Cloud Functions (`VITE_USE_CLOUD_FUNCTIONS=true`).

---

## 3. Feature-by-Feature QA Report (Phases 4, 5 & 9)

| Area | Status in Automated Tests / Inspection | Key Hardening / Verification |
| :--- | :--- | :--- |
| Loading Screen & Intro Audio | Verified in source & build | Removed progress bar line in `LoadingScreen.tsx`; unified `playLoadingScreenSound()` + `attachSilentAudioWarmup()` |
| Auth & Session Guard | Verified in source & build | Session persistence + `userSessions/{uid}` single-device lock + sticky headers (`overflow-x-clip`) + `ScrollToTopOnRouteChange` |
| Squad Hub (`/squads`) & Teams | Verified in source, rules & build | Live `subscribePublicTeams`, accurate open squad counts, atomic `syncPublicTeamInTx`, stale request cleanup |
| Student Profile & E-Pass | Verified in source & build | Unified `/profile` + concise `StudentEPassCard` on both `/dashboard` and `/profile`; profile-only header icon; no student QR scanner UI |
| Admin Students & Correction | Verified in emulator & build | Confirmation on deactivation + controlled audited goods correction UI in `AdminStudents.tsx` |
| Admin QR Scanner | Verified in emulator & build | Structured `Participant Identity` + `Ordered Goods Breakdown` table + idempotent handover |
| Admin Audit Trail & Reports | Verified in emulator & unit tests | Added `Level 4: Audit Trail` in `AdminReports.tsx` + Recent Audit feed in `AdminDashboard.tsx` |
| Responsive / Browser Live QA | **Pending Chrome Remote Debugging** | Temporary preview blocked on local `DevToolsActivePort ENOENT`; manual/CI browser check recommended once Chrome remote debugging is active |

---

## 4. QR & Goods Validation Report (Phase 3)

- **Catalogue Validation (`src/data/officialGoods.ts`, `functions/src/index.ts`, `firestore.rules`)**:
  - `validatePurchasedGoodsSelection` enforces exact item IDs, allowed variants, deduplicated `id::variant` entries, and strict `maxQuantity` caps (`uba-jersey` locked to `1`).
- **SHA-256 Cross-Match & Replay/Tamper Defense**:
  - Canonical SHA-256 over `{ uid, rollNumber, email, selectedSport, goods, token }`; `verifyStudentGoodsQRServer` and Spark `verifyQRToken` verify `profileMatch`, `hashMatch`, `goodsMatch`, and active credential status.
- **Controlled Audited Correction**:
  - `adminCorrectStudentGoodsServer` / `adminCorrectStudentGoodsOrder` requires an active admin + >=5-character reason, atomically revokes prior `qrCredentials`, resets `goodsDelivered`, issues a new credential, and appends an immutable `CORRECT_STUDENT_GOODS_QR` record to `auditLogs`.
- **Verified in Emulator**: Confirmed `uba-jersey` qty=2 rejected (`400`), unknown ID rejected (`400`), client REST bypass rejected (`403`), valid issuance (`200`), duplicate issuance rejected (`409`), handover idempotency (`200`), audited correction revoking old QR (`statusType: 'revoked'`) & activating replacement QR (`valid: true`).

---

## 5. Performance & Bundle Comparison (Phase 7)

Measured directly from Vite 8 production build (`dist/assets/*`):
- **Core Entry Bundle**: `index-*.js` = `438.67 kB` (`132.30 kB` gzip)
- **Vendor Splits**:
  - `vendor-firebase-*.js`: `694.03 kB` (`207.91 kB` gzip)
  - `vendor-motion-*.js`: `153.16 kB` (`52.12 kB` gzip)
  - `vendor-icons-*.js`: `24.79 kB` (`8.43 kB` gzip)
- **Route & Heavy Dependency Lazy Chunks** (loaded only on demand):
  - `vendor-charts` (`recharts`): `438.90 kB` (lazy on `AdminDashboard`)
  - `vendor-xlsx` (`xlsx`): `420.35 kB` (lazy on Excel export)
  - `vendor-pdf` (`jspdf`): `400.63 kB` (lazy on PDF export)
  - `vendor-canvas` (`html2canvas`): `199.23 kB` (lazy on QR PNG export)
  - `AdminQRScanner`: `51.17 kB` + `qr-scanner-worker.min`: `43.95 kB`
  - `AdminReports`: `27.99 kB` | `Dashboard`: `29.17 kB` | `SquadHub`: `24.21 kB` | `StudentEPassCard`: `7.04 kB`
- **Query & Listener Discipline**:
  - Admin student and audit trail tables use cursor pagination (`getStudentsPage` 500/page, `getAuditLogsPage` 100/page) and TTL caches.
  - `PortalStage3D` runs GPU-only backdrop styling (`showCanvas={false}`) with `prefers-reduced-motion` guards.

---

## 6. Report Export Verification (Phase 6)

- **Unit Tests Verified (`src/lib/reportExports.test.ts`)**:
  - Landscape A4 (`297 x 210 mm`) multi-page vector PDF when >6 columns, repeated headers, progress callback reaching `100%`, valid `%PDF-` signature.
  - Portrait A4 (`210 x 297 mm`) when <=6 columns.
  - XLSX workbook generation with sheet name sanitization (`[\\/?*[\]:]`), column auto-width hints (`!cols`), and empty-sheet fallback.
  - **Formula-Injection Protection**: Neutralizes `=`, `+`, `-`, `@`, `\t`, `\r`, `\n`, and leading whitespace + operator prefixes across CSV cells, XLSX cell values, AND XLSX object keys/headers (`neutralizeSpreadsheetValue`).

---

## 7. CI/CD & Deployment Changes (Phase 8)

- `.github/workflows/ci.yml`: Runs lint, frontend build, functions build, and Firebase Emulator security + unit tests on PRs and pushes to `main`.
- `.github/workflows/firebase-hosting-pull-request.yml`: Gates PR preview deployment on passing `npm run verify`.
- `.github/workflows/firebase-hosting-merge.yml`: Converted from auto-deploy-on-push to protected `workflow_dispatch` requiring passing CI/emulator checks and `production` environment reviewer approval.
- `.github/workflows/deploy-backend.yml`: Added explicit workflow (`workflow_dispatch`, `environment: production-backend`) to deploy `firestore:rules`, `firestore:indexes`, and optionally `functions` after emulator security verification.
- `DEPLOYMENT.md`: Added complete runbook covering environment setup, Spark vs Blaze toggles, and rollback commands for Hosting, Rules, and Cloud Functions.

---

## 8. Executed Test Evidence

| Command | Scope | Observed Result |
| :--- | :--- | :--- |
| `npm run lint` (`oxlint`) | All 76 source/test files (116 rules) | **Passed** — `0` warnings, `0` errors |
| `npm run build` (`tsc -b && vite build`) | Frontend TypeScript + production bundle | **Passed** — `3614 modules transformed`, built in `2.41s` |
| `npm --prefix functions run build` (`tsc`) | All 12 Firebase Cloud Functions | **Passed** — exit code `0` |
| `npm test` under `firebase-tools emulators:exec --only auth,firestore,functions --project uba-event` | `6` unit suites (`23` tests) + live Firebase Auth/Firestore/Functions emulator integration suite (`2` multi-step E2E security & workflow suites) | **Passed** — `7` test files, `25` tests passed (`0` skipped, `0` failed) |
| Live Browser DevTools QA (`http://localhost:4173`) | Cross-viewport (`320px`, `768px`, `1440px`, `3440px`) inspection | **Blocked externally** — `DevToolsActivePort` ENOENT (Chrome remote debugging not enabled on host) |

---

## 9. Modified & Created Files (Master Strengthening Scope)

- `src/data/officialGoods.ts`, `src/data/officialGoods.test.ts`
- `firestore.rules`, `firestore.indexes.json`
- `functions/src/index.ts`
- `src/lib/firestore.ts`, `src/lib/reportExports.ts`, `src/lib/reportExports.test.ts`, `src/lib/emulatorSecurity.integration.test.ts`
- `src/pages/admin/AdminStudents.tsx`, `src/pages/admin/AdminReports.tsx`, `src/pages/admin/AdminDashboard.tsx`
- `.github/workflows/firebase-hosting-pull-request.yml`, `.github/workflows/firebase-hosting-merge.yml`, `.github/workflows/deploy-backend.yml`
- `package.json`, `DEPLOYMENT.md`, `PRODUCTION_STRENGTHENING_REPORT.md`

---

## 10. Remaining Risks & Recommended Next Operational Actions

1. **Firebase Spark vs Blaze Production Mode**: The repository includes full server-authoritative Cloud Functions (`functions/src/index.ts`), while live Spark production uses hardened `firestore.rules` + atomic client transactions. Upgrade to Blaze when deploying `functions` and set `VITE_USE_CLOUD_FUNCTIONS=true`.
2. **GitHub Protected Environments**: Ensure `production` and `production-backend` environments are created in GitHub Repository Settings with required reviewers so manual approvals enforce the gated release workflows.
3. **Firebase App Check Enforcement**: Configure `VITE_RECAPTCHA_SITE_KEY` and enforce App Check in Firebase Console to harden against automated abuse.
4. **Live Browser Multi-Viewport Audit**: Re-run the `320px–3440px` responsive and interactive accessibility check once Chrome remote debugging is enabled (`chrome://inspect/#remote-debugging`), or review via the PR Preview workflow.
5. **Pending Production Deploy**: Per release governance (`Never deploy unreviewed changes to production automatically`), these strengthened rules, indexes, functions, and admin features have **not** been auto-deployed to production yet. Review and approve via CI/workflow or explicit deploy command.
