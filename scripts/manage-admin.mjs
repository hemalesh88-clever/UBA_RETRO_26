#!/usr/bin/env node
/**
 * Offline UBA RETRO'26 Admin Allowlist Provisioning CLI (Spark-Safe)
 *
 * Uses local Firebase Admin SDK credentials (`./serviceAccountKey.json` or
 * `GOOGLE_APPLICATION_CREDENTIALS`) to list, grant, or revoke administrator access
 * across Firebase Auth custom claims AND `adminUsers/{uid}` in Firestore.
 *
 * Usage:
 *   node scripts/manage-admin.mjs list
 *   node scripts/manage-admin.mjs grant admin@example.com "Organizer Name"
 *   node scripts/manage-admin.mjs revoke admin@example.com
 *
 * Add `--emulator` to target local Firebase Auth & Firestore emulators.
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const functionsRequire = createRequire(path.join(projectRoot, 'functions', 'package.json'));
const admin = functionsRequire('firebase-admin');

const rawArgs = process.argv.slice(2);
const useEmulator = rawArgs.includes('--emulator');
const positional = rawArgs.filter((a) => !a.startsWith('--'));
const [command, rawEmail, rawDisplayName] = positional;

const PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'uba-event';
const LOCAL_SERVICE_ACCOUNT_PATH = path.join(projectRoot, 'serviceAccountKey.json');

if (useEmulator) {
  process.env.FIREBASE_AUTH_EMULATOR_HOST = process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099';
  process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
  admin.initializeApp({ projectId: PROJECT_ID });
} else if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
  admin.initializeApp({
    credential: admin.credential.applicationDefault(),
    projectId: PROJECT_ID,
  });
} else if (fs.existsSync(LOCAL_SERVICE_ACCOUNT_PATH)) {
  const serviceAccount = JSON.parse(fs.readFileSync(LOCAL_SERVICE_ACCOUNT_PATH, 'utf8'));
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
    projectId: serviceAccount.project_id || PROJECT_ID,
  });
} else {
  console.error(
    'Missing Admin credentials. Place serviceAccountKey.json in project root (gitignored) or set GOOGLE_APPLICATION_CREDENTIALS.'
  );
  process.exit(1);
}

const auth = admin.auth();
const db = admin.firestore();

function printUsage() {
  console.log('Usage: node scripts/manage-admin.mjs <list|grant|revoke> [email] [displayName] [--emulator]');
}

async function listAdmins() {
  const snap = await db.collection('adminUsers').orderBy('createdAt', 'desc').get();
  if (snap.empty) {
    console.log('No adminUsers records found.');
    return;
  }
  console.log(`Found ${snap.size} adminUsers record(s):`);
  for (const docSnap of snap.docs) {
    const data = docSnap.data();
    let providers = [];
    let claims = {};
    try {
      const userRecord = await auth.getUser(docSnap.id);
      providers = userRecord.providerData.map((p) => p.providerId);
      claims = userRecord.customClaims || {};
    } catch {
      providers = ['<missing-auth-user>'];
    }
    console.log(
      `- uid=${docSnap.id} | email=${data.email || ''} | role=${data.role || 'admin'} | status=${data.status || 'active'} | providers=${JSON.stringify(providers)} | claims=${JSON.stringify(claims)}`
    );
  }
}

async function grantAdmin(emailInput, displayNameInput) {
  const cleanEmail = String(emailInput || '').trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    console.error('Valid email address is required for grant.');
    process.exit(1);
  }

  let userRecord;
  try {
    userRecord = await auth.getUserByEmail(cleanEmail);
  } catch (err) {
    if (err && typeof err === 'object' && 'code' in err && err.code === 'auth/user-not-found') {
      userRecord = await auth.createUser({
        email: cleanEmail,
        emailVerified: true,
        displayName: displayNameInput || cleanEmail.split('@')[0],
      });
      console.log(`Created Auth user ${userRecord.uid} for ${cleanEmail}`);
    } else {
      throw err;
    }
  }

  await auth.setCustomUserClaims(userRecord.uid, {
    ...(userRecord.customClaims || {}),
    admin: true,
    role: 'admin',
  });

  await db.collection('adminUsers').doc(userRecord.uid).set(
    {
      email: cleanEmail,
      displayName: displayNameInput || userRecord.displayName || cleanEmail.split('@')[0],
      role: 'admin',
      status: 'active',
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    },
    { merge: true }
  );

  console.log(`Granted admin access to ${cleanEmail} (uid: ${userRecord.uid}).`);
}

async function revokeAdmin(emailInput) {
  const cleanEmail = String(emailInput || '').trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    console.error('Valid email address is required for revoke.');
    process.exit(1);
  }

  const userRecord = await auth.getUserByEmail(cleanEmail);
  const nextClaims = { ...(userRecord.customClaims || {}) };
  delete nextClaims.admin;
  delete nextClaims.role;
  await auth.setCustomUserClaims(userRecord.uid, nextClaims);

  await db.collection('adminUsers').doc(userRecord.uid).set(
    {
      status: 'disabled',
      revokedAt: admin.firestore.FieldValue.serverTimestamp(),
    },
    { merge: true }
  );

  console.log(`Revoked admin access for ${cleanEmail} (uid: ${userRecord.uid}).`);
}

try {
  if (command === 'list') {
    await listAdmins();
  } else if (command === 'grant') {
    await grantAdmin(rawEmail, rawDisplayName);
  } else if (command === 'revoke') {
    await revokeAdmin(rawEmail);
  } else {
    printUsage();
    process.exit(1);
  }
} catch (err) {
  console.error('Admin management command failed:', err instanceof Error ? err.message : err);
  process.exit(1);
}
