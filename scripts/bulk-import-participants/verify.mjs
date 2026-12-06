#!/usr/bin/env node
/**
 * Step 4: Reconcile Firestore records against validated-dataset.json.
 * Checks document counts, sports mapping, team membership, mobile unique locks,
 * and preserves existing live accounts (adminUsers + existing users).
 *
 * Usage:
 *   node scripts/bulk-import-participants/verify.mjs
 *   node scripts/bulk-import-participants/verify.mjs --emulator
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  IMPORT_BATCH_ID,
  PROJECT_ROOT,
  RECONCILIATION_REPORT_PATH,
  VALIDATED_DATASET_PATH,
} from './config.mjs';

const functionsRequire = createRequire(path.join(PROJECT_ROOT, 'functions', 'package.json'));

function initFirestore({ useEmulator = false } = {}) {
  const admin = functionsRequire('firebase-admin');
  const projectId = process.env.FIREBASE_PROJECT_ID || 'uba-event';
  const saPath = path.join(PROJECT_ROOT, 'serviceAccountKey.json');

  if (!admin.apps.length) {
    if (useEmulator) {
      process.env.FIREBASE_AUTH_EMULATOR_HOST =
        process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099';
      process.env.FIRESTORE_EMULATOR_HOST =
        process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
      admin.initializeApp({ projectId });
    } else if (fs.existsSync(saPath)) {
      const sa = JSON.parse(fs.readFileSync(saPath, 'utf8'));
      admin.initializeApp({ credential: admin.credential.cert(sa), projectId: sa.project_id || projectId });
    } else {
      throw new Error('Missing Firebase Admin credentials.');
    }
  }
  return { db: admin.firestore(), auth: admin.auth() };
}

export async function reconcileDatasetWithFirestore({ db, dataset }) {
  const participants = dataset.participants || [];
  const teams = dataset.teams || [];

  const [studentsSnap, teamsSnap, publicTeamsSnap, locksSnap, adminSnap, qrSnap] = await Promise.all([
    db.collection('students').get(),
    db.collection('teams').get(),
    db.collection('publicTeams').get(),
    db.collection('studentUniqueLocks').get(),
    db.collection('adminUsers').get(),
    db.collection('qrCredentials').get(),
  ]);

  const studentById = new Map(studentsSnap.docs.map((d) => [d.id, d.data()]));
  const lockById = new Map(locksSnap.docs.map((d) => [d.id, d.data()]));
  const teamById = new Map(teamsSnap.docs.map((d) => [d.id, d.data()]));
  const publicTeamById = new Map(publicTeamsSnap.docs.map((d) => [d.id, d.data()]));
  const qrById = new Map(qrSnap.docs.map((d) => [d.id, d.data()]));

  const missingParticipants = [];
  const sportMismatches = [];
  const teamMismatches = [];
  const missingMobileLocks = [];
  const qrHashMismatches = [];
  const sportDistribution = {};
  const mealDistribution = { veg: 0, nonVeg: 0, unassigned: 0 };

  for (const doc of studentsSnap.docs) {
    const data = doc.data();
    const sp = data.selectedSport || 'unassigned';
    sportDistribution[sp] = (sportDistribution[sp] || 0) + 1;
    const mealVar = data.purchasedGoods?.[0]?.variant;
    if (mealVar === 'Veg') mealDistribution.veg++;
    else if (mealVar === 'Non-Veg') mealDistribution.nonVeg++;
    else mealDistribution.unassigned++;
  }

  for (const expected of participants) {
    const actual = studentById.get(expected.uid);
    if (!actual) {
      missingParticipants.push(expected.uid);
      continue;
    }
    if (actual.selectedSport !== expected.selectedSport) {
      sportMismatches.push({
        uid: expected.uid,
        expected: expected.selectedSport,
        actual: actual.selectedSport,
      });
    }
    if ((actual.teamId || null) !== (expected.teamId || null)) {
      teamMismatches.push({
        uid: expected.uid,
        expected: expected.teamId,
        actual: actual.teamId,
      });
    }
    if (expected.mobile) {
      const lock = lockById.get(`mobile_${expected.mobile}`);
      if (!lock || lock.uid !== expected.uid) {
        missingMobileLocks.push({ uid: expected.uid, mobile: expected.mobile });
      }
    }
    if (actual.studentQrCredentialId) {
      const cred = qrById.get(actual.studentQrCredentialId);
      if (!cred || cred.studentId !== expected.uid || cred.status !== 'active') {
        qrHashMismatches.push({ uid: expected.uid, issue: 'MISSING_OR_INACTIVE_QR_CRED' });
      } else {
        const canonical = JSON.stringify({
          uid: expected.uid,
          rollNumber: String(actual.rollNumber || '').trim(),
          email: String(actual.email || '').trim().toLowerCase(),
          selectedSport: String(actual.selectedSport || '').trim(),
          goods: actual.purchasedGoods || [],
          token: String(cred.token || ''),
        });
        const expectedDigest = crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
        if (expectedDigest !== cred.goodsHash || actual.studentQrHash !== cred.goodsHash) {
          qrHashMismatches.push({ uid: expected.uid, issue: 'SHA256_HASH_MISMATCH' });
        }
      }
    }
  }

  const missingTeams = [];
  for (const expectedTeam of teams) {
    const actualTeam = teamById.get(expectedTeam.teamId);
    const actualPublic = publicTeamById.get(expectedTeam.teamId);
    if (!actualTeam || !actualPublic) {
      missingTeams.push(expectedTeam.teamId);
    } else if (
      actualTeam.memberCount !== expectedTeam.memberCount ||
      actualTeam.status !== expectedTeam.status
    ) {
      teamMismatches.push({
        teamId: expectedTeam.teamId,
        expectedCount: expectedTeam.memberCount,
        actualCount: actualTeam.memberCount,
      });
    }
  }

  const batchImportedCount = studentsSnap.docs.filter(
    (d) => d.data().extraFields?.importBatch === IMPORT_BATCH_ID
  ).length;

  const passed =
    missingParticipants.length === 0 &&
    sportMismatches.length === 0 &&
    teamMismatches.length === 0 &&
    missingMobileLocks.length === 0 &&
    missingTeams.length === 0 &&
    qrHashMismatches.length === 0;

  return {
    verifiedAt: new Date().toISOString(),
    passed,
    firestoreTotals: {
      studentsTotal: studentsSnap.size,
      batchImportedStudents: batchImportedCount,
      preExistingNonBatchStudents: studentsSnap.size - batchImportedCount,
      teamsTotal: teamsSnap.size,
      publicTeamsTotal: publicTeamsSnap.size,
      uniqueLocksTotal: locksSnap.size,
      qrCredentialsTotal: qrSnap.size,
      adminUsersTotal: adminSnap.size,
      sportDistribution,
      mealDistribution,
    },
    checks: {
      expectedImportedCount: participants.length,
      missingParticipantsCount: missingParticipants.length,
      sportMismatchesCount: sportMismatches.length,
      teamMismatchesCount: teamMismatches.length,
      missingMobileLocksCount: missingMobileLocks.length,
      missingTeamsCount: missingTeams.length,
      qrHashMismatchesCount: qrHashMismatches.length,
    },
    anomalies: {
      missingParticipants,
      sportMismatches,
      teamMismatches,
      missingMobileLocks,
      missingTeams,
      qrHashMismatches,
    },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const useEmulator = process.argv.includes('--emulator');
  (async () => {
    if (!fs.existsSync(VALIDATED_DATASET_PATH)) {
      throw new Error(`Missing validated dataset: ${VALIDATED_DATASET_PATH}`);
    }
    const dataset = JSON.parse(fs.readFileSync(VALIDATED_DATASET_PATH, 'utf8'));
    const { db } = initFirestore({ useEmulator });
    const report = await reconcileDatasetWithFirestore({ db, dataset });

    fs.mkdirSync(path.dirname(RECONCILIATION_REPORT_PATH), { recursive: true });
    fs.writeFileSync(RECONCILIATION_REPORT_PATH, JSON.stringify(report, null, 2), 'utf8');

    console.log('Reconciliation Summary:', JSON.stringify(report.firestoreTotals, null, 2));
    console.log('Checks:', JSON.stringify(report.checks, null, 2));
    if (!report.passed) {
      console.error('Reconciliation FAILED! Anomalies:', JSON.stringify(report.anomalies, null, 2));
      process.exit(1);
    }
    console.log('Reconciliation PASSED cleanly.');
  })().catch((err) => {
    console.error('Verify error:', err.message || err);
    process.exit(1);
  });
}
