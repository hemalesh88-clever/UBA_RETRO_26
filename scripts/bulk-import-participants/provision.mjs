#!/usr/bin/env node
/**
 * Step 3: Dry-run or apply idempotent Firestore (+ optional verified-email Auth) provisioning.
 *
 * Usage:
 *   node scripts/bulk-import-participants/provision.mjs --dry-run
 *   node scripts/bulk-import-participants/provision.mjs --apply --confirm
 *   node scripts/bulk-import-participants/provision.mjs --apply --confirm --emulator
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  CHECKPOINT_PATH,
  DRY_RUN_SUMMARY_PATH,
  EXECUTION_LOG_PATH,
  IMPORT_BATCH_ID,
  PROJECT_ROOT,
  VALIDATED_DATASET_PATH,
} from './config.mjs';

const functionsRequire = createRequire(path.join(PROJECT_ROOT, 'functions', 'package.json'));

function initAdminSdk({ useEmulator = false } = {}) {
  const admin = functionsRequire('firebase-admin');
  const projectId = process.env.FIREBASE_PROJECT_ID || 'uba-event';
  const serviceAccountPath = path.join(PROJECT_ROOT, 'serviceAccountKey.json');

  if (!admin.apps.length) {
    if (useEmulator) {
      process.env.FIREBASE_AUTH_EMULATOR_HOST =
        process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099';
      process.env.FIRESTORE_EMULATOR_HOST =
        process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
      admin.initializeApp({ projectId });
    } else if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
      admin.initializeApp({
        credential: admin.credential.applicationDefault(),
        projectId,
      });
    } else if (fs.existsSync(serviceAccountPath)) {
      const serviceAccount = JSON.parse(fs.readFileSync(serviceAccountPath, 'utf8'));
      admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
        projectId: serviceAccount.project_id || projectId,
      });
    } else {
      throw new Error(
        'Missing Firebase Admin credentials (serviceAccountKey.json or GOOGLE_APPLICATION_CREDENTIALS).'
      );
    }
  }

  return {
    admin,
    db: admin.firestore(),
    auth: admin.auth(),
    serverTimestamp: () => admin.firestore.FieldValue.serverTimestamp(),
  };
}

function buildCompactExtraFields(participant) {
  const extra = {
    importBatch: IMPORT_BATCH_ID,
    sourceSection: String(participant.sourceMeta?.section || 'PDF').slice(0, 120),
    reviewStatus: String(participant.validationStatus || 'VALID').slice(0, 40),
  };
  if (participant.sourceNote) {
    extra.sourceNote = String(participant.sourceNote).slice(0, 200);
  }
  if (participant.sportMetaTag) {
    extra.bracket = String(participant.sportMetaTag).slice(0, 40);
  }
  return extra;
}

/**
 * Pure provisioning engine callable against real Firestore, Emulator, or test doubles.
 */
export async function provisionValidatedDataset({
  db,
  auth = null,
  serverTimestamp = () => new Date(),
  dataset,
  dryRun = true,
  confirmApply = false,
  provisionAuthForVerifiedEmails = false,
  batchSize = 150,
  resumeCommittedIds = new Set(),
  onCheckpoint = null,
}) {
  if (!dryRun && !confirmApply) {
    throw new Error('Refusing live apply without explicit --confirm flag. Use --dry-run to preview.');
  }

  const participants = Array.isArray(dataset?.participants) ? dataset.participants : [];
  const teams = Array.isArray(dataset?.teams) ? dataset.teams : [];
  const safeBatchSize = Math.max(1, Math.min(200, Number(batchSize) || 150));

  // Pre-read existing documents by batched lookup so idempotency & lock collision detection
  // never overwrite live self-registered participants or purchase/attendance state.
  const existingStudentsMap = new Map();
  const existingMobileLocks = new Map();
  const existingTeamsMap = new Map();

  for (let i = 0; i < participants.length; i += 100) {
    const slice = participants.slice(i, i + 100);
    const refs = slice.map((p) => db.collection('students').doc(p.uid));
    const snaps = refs.length ? await db.getAll(...refs) : [];
    snaps.forEach((snap) => {
      if (snap.exists) existingStudentsMap.set(snap.id, snap.data());
    });

    const lockRefs = slice
      .filter((p) => p.mobile)
      .map((p) => db.collection('studentUniqueLocks').doc(`mobile_${p.mobile}`));
    const lockSnaps = lockRefs.length ? await db.getAll(...lockRefs) : [];
    lockSnaps.forEach((snap) => {
      if (snap.exists) existingMobileLocks.set(snap.id, snap.data());
    });
  }

  if (teams.length) {
    const teamRefs = teams.map((t) => db.collection('teams').doc(t.teamId));
    const teamSnaps = await db.getAll(...teamRefs);
    teamSnaps.forEach((snap) => {
      if (snap.exists) existingTeamsMap.set(snap.id, snap.data());
    });
  }

  const actions = [];
  const conflicts = [];
  const resumedSkipped = [];
  const authDecisions = [];

  for (const p of participants) {
    if (resumeCommittedIds.has(p.uid)) {
      resumedSkipped.push(p.uid);
      continue;
    }

    if (p.mobile) {
      const existingLock = existingMobileLocks.get(`mobile_${p.mobile}`);
      if (existingLock && existingLock.uid !== p.uid) {
        conflicts.push({
          uid: p.uid,
          name: p.name,
          mobile: p.mobile,
          reason: `MOBILE_LOCK_OWNED_BY_${existingLock.uid}`,
        });
        continue;
      }
    }

    const existing = existingStudentsMap.get(p.uid);
    const baseDoc = {
      uid: p.uid,
      name: p.name,
      mobile: p.mobile || '',
      email: p.email || '',
      selectedSport: p.selectedSport,
      teamId: p.teamId || null,
      teamRole: p.teamRole || null,
      status: p.status || 'active',
      extraFields: buildCompactExtraFields(p),
    };

    if (existing) {
      // Idempotent non-destructive merge: preserve registrationDate, goods, attendance, consent
      actions.push({
        kind: 'update_participant',
        uid: p.uid,
        name: p.name,
        mobile: p.mobile,
        teamId: p.teamId,
        payload: baseDoc,
        createLock: Boolean(p.mobile && !existingMobileLocks.has(`mobile_${p.mobile}`)),
      });
    } else {
      actions.push({
        kind: 'create_participant',
        uid: p.uid,
        name: p.name,
        mobile: p.mobile,
        teamId: p.teamId,
        payload: {
          ...baseDoc,
          registrationDate: serverTimestamp(),
          purchasedGoods: [],
          goodsPurchaseRef: '',
          goodsLockedAt: null,
          studentQrCredentialId: null,
          studentQrHash: null,
          goodsDelivered: false,
          goodsDeliveredAt: null,
          consentForm: null,
        },
        createLock: Boolean(p.mobile),
      });
    }

    if (p.email) {
      if (provisionAuthForVerifiedEmails && auth && !dryRun) {
        try {
          await auth.getUserByEmail(p.email);
          authDecisions.push({ uid: p.uid, email: p.email, status: 'existing_auth_linked' });
        } catch {
          await auth.createUser({ uid: p.uid, email: p.email, displayName: p.name });
          authDecisions.push({ uid: p.uid, email: p.email, status: 'created_email_auth' });
        }
      } else {
        authDecisions.push({ uid: p.uid, email: p.email, status: 'email_present_auth_deferred' });
      }
    } else {
      authDecisions.push({
        uid: p.uid,
        email: '',
        status: 'skipped_no_email_never_fabricated',
      });
    }
  }

  const teamActions = teams.map((team) => {
    const existingTeam = existingTeamsMap.get(team.teamId);
    return {
      kind: existingTeam ? 'update_team' : 'create_team',
      teamId: team.teamId,
      team,
      existingTeam,
    };
  });

  const summary = {
    mode: dryRun ? 'dry-run' : 'production-apply',
    generatedAt: new Date().toISOString(),
    totals: {
      inputParticipants: participants.length,
      resumedSkipped: resumedSkipped.length,
      createParticipants: actions.filter((a) => a.kind === 'create_participant').length,
      updateParticipants: actions.filter((a) => a.kind === 'update_participant').length,
      mobileLocksToEnsure: actions.filter((a) => a.createLock).length,
      createTeams: teamActions.filter((t) => t.kind === 'create_team').length,
      updateTeams: teamActions.filter((t) => t.kind === 'update_team').length,
      liveConflictsSkipped: conflicts.length,
      authAccountsCreated: authDecisions.filter((a) => a.status === 'created_email_auth').length,
      authAccountsSkippedNoEmail: authDecisions.filter((a) => a.status === 'skipped_no_email_never_fabricated').length,
    },
    conflicts,
    teams: teams.map((t) => ({
      teamId: t.teamId,
      name: t.name,
      code: t.code,
      sportId: t.sportId,
      memberCount: t.memberCount,
      capacity: t.capacity,
      status: t.status,
      leaderName: t.leaderName,
    })),
  };

  if (dryRun) {
    return { summary, committedIds: [], batchCount: 0, conflicts };
  }

  // Execute chunked atomic batches cleanly within Firestore's 500-write batch limit
  const committedIds = [...resumeCommittedIds];
  let batchCount = 0;

  for (let i = 0; i < actions.length; i += safeBatchSize) {
    const chunk = actions.slice(i, i + safeBatchSize);
    const batch = db.batch();

    for (const act of chunk) {
      const studentRef = db.collection('students').doc(act.uid);
      if (act.kind === 'create_participant') {
        batch.set(studentRef, act.payload);
      } else {
        batch.set(studentRef, act.payload, { merge: true });
      }
      if (act.createLock && act.mobile) {
        const lockRef = db.collection('studentUniqueLocks').doc(`mobile_${act.mobile}`);
        batch.set(lockRef, {
          uid: act.uid,
          type: 'mobile',
          createdAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
    batchCount++;
    for (const act of chunk) {
      committedIds.push(act.uid);
    }
    if (onCheckpoint) {
      onCheckpoint({ committedIds, lastBatchIndex: batchCount, totalPlanned: actions.length });
    }
  }

  if (teamActions.length > 0) {
    const teamBatch = db.batch();
    for (const ta of teamActions) {
      const { team, existingTeam } = ta;
      const nowTs = serverTimestamp();
      const teamRef = db.collection('teams').doc(team.teamId);
      const publicTeamRef = db.collection('publicTeams').doc(team.teamId);
      const teamCodeRef = db.collection('teamCodes').doc(team.code);

      const teamPayload = {
        name: team.name,
        code: team.code,
        sportId: team.sportId,
        leaderId: team.leaderId,
        leaderName: team.leaderName,
        memberIds: team.memberIds,
        memberCount: team.memberCount,
        capacity: team.capacity,
        status: team.status,
        qrCredentialId: existingTeam?.qrCredentialId ?? null,
        checkedIn: existingTeam?.checkedIn === true,
        checkedInAt: existingTeam?.checkedInAt ?? null,
        checkedInBy: existingTeam?.checkedInBy ?? null,
        updatedAt: nowTs,
        ...(existingTeam ? {} : { createdAt: nowTs }),
      };

      const publicTeamPayload = {
        name: team.name,
        sportId: team.sportId,
        leaderId: team.leaderId,
        memberCount: team.memberCount,
        capacity: team.capacity,
        status: team.status,
        updatedAt: nowTs,
        ...(existingTeam ? {} : { createdAt: nowTs }),
      };

      teamBatch.set(teamRef, teamPayload, { merge: true });
      teamBatch.set(publicTeamRef, publicTeamPayload, { merge: true });
      if (!existingTeam) {
        teamBatch.set(teamCodeRef, {
          teamId: team.teamId,
          sportId: team.sportId,
          createdAt: nowTs,
        });
      }
    }

    const auditRef = db.collection('auditLogs').doc();
    teamBatch.set(auditRef, {
      actorId: 'bulk-import-cli',
      action: 'BULK_IMPORT_PARTICIPANTS',
      target: `batch/${IMPORT_BATCH_ID}`,
      details: `Provisioned ${actions.length} participants (${summary.totals.createParticipants} new, ${summary.totals.updateParticipants} updated) and ${teamActions.length} teams`,
      timestamp: serverTimestamp(),
    });

    await teamBatch.commit();
    batchCount++;
  } else if (actions.length > 0) {
    await db.collection('auditLogs').add({
      actorId: 'bulk-import-cli',
      action: 'BULK_IMPORT_PARTICIPANTS',
      target: `batch/${IMPORT_BATCH_ID}`,
      details: `Provisioned ${actions.length} participants (${summary.totals.createParticipants} new, ${summary.totals.updateParticipants} updated)`,
      timestamp: serverTimestamp(),
    });
  }

  return { summary, committedIds, batchCount, conflicts };
}

function parseCliArgs(argv) {
  const apply = argv.includes('--apply');
  const confirm = argv.includes('--confirm') || argv.includes('--yes');
  const dryRun = argv.includes('--dry-run') || !apply;
  const emulator = argv.includes('--emulator');
  const resume = argv.includes('--resume');
  const provisionAuth = argv.includes('--provision-auth');
  let inPath = VALIDATED_DATASET_PATH;
  let batchSize = 150;

  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--in' && argv[i + 1]) {
      inPath = path.resolve(argv[i + 1]);
      i++;
    } else if (argv[i] === '--batch-size' && argv[i + 1]) {
      batchSize = Number(argv[i + 1]) || 150;
      i++;
    }
  }

  return { dryRun, apply, confirm, emulator, resume, provisionAuth, inPath, batchSize };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const opts = parseCliArgs(process.argv.slice(2));
  (async () => {
    if (!fs.existsSync(opts.inPath)) {
      throw new Error(`Missing validated dataset: ${opts.inPath}. Run import:validate first.`);
    }
    const dataset = JSON.parse(fs.readFileSync(opts.inPath, 'utf8'));
    const { db, auth, serverTimestamp } = initAdminSdk({ useEmulator: opts.emulator });

    let resumeIds = new Set();
    if (opts.resume && fs.existsSync(CHECKPOINT_PATH)) {
      const cp = JSON.parse(fs.readFileSync(CHECKPOINT_PATH, 'utf8'));
      resumeIds = new Set(Array.isArray(cp.committedIds) ? cp.committedIds : []);
    }

    const res = await provisionValidatedDataset({
      db,
      auth,
      serverTimestamp,
      dataset,
      dryRun: opts.dryRun,
      confirmApply: opts.confirm,
      provisionAuthForVerifiedEmails: opts.provisionAuth,
      batchSize: opts.batchSize,
      resumeCommittedIds: resumeIds,
      onCheckpoint: (cp) => {
        fs.mkdirSync(path.dirname(CHECKPOINT_PATH), { recursive: true });
        fs.writeFileSync(CHECKPOINT_PATH, JSON.stringify(cp, null, 2), 'utf8');
      },
    });

    const outTarget = opts.dryRun ? DRY_RUN_SUMMARY_PATH : EXECUTION_LOG_PATH;
    fs.mkdirSync(path.dirname(outTarget), { recursive: true });
    fs.writeFileSync(outTarget, JSON.stringify(res.summary, null, 2), 'utf8');

    console.log(opts.dryRun ? 'DRY RUN COMPLETE (no database writes executed):' : 'PRODUCTION IMPORT COMPLETE:');
    console.log(JSON.stringify(res.summary.totals, null, 2));
    if (res.conflicts.length) {
      console.warn('Conflicts flagged:', res.conflicts);
    }
    console.log(`Report written to: ${path.relative(process.cwd(), outTarget)}`);
  })().catch((err) => {
    console.error('Provisioning error:', err.message || err);
    process.exit(1);
  });
}
