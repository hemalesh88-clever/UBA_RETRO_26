import * as admin from 'firebase-admin';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import * as crypto from 'crypto';

admin.initializeApp();
const db = admin.firestore();

function normalizeMobile(mobile: string): string {
  return String(mobile || '').replace(/\D/g, '').slice(-10);
}

function normalizeEmail(email: string): string {
  return String(email || '').trim().toLowerCase();
}

function normalizeRoll(roll: string): string {
  return String(roll || '').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
}

async function assertAdmin(uid: string): Promise<void> {
  const snap = await db.collection('adminUsers').doc(uid).get();
  if (!snap.exists || snap.data()?.status !== 'active') {
    throw new HttpsError('permission-denied', 'Administrator privileges required.');
  }
}

function generateTeamCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(6);
  let code = 'UBA-';
  for (let i = 0; i < 6; i++) {
    code += chars[bytes[i] % chars.length];
  }
  return code;
}

export const registerStudent = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Authentication required.');
  }

  const uid = request.auth.uid;
  const { name, mobile, email, className, section, rollNumber, selectedSport, extraFields } =
    request.data as Record<string, unknown>;

  const cleanName = String(name || '').trim();
  const cleanMobile = normalizeMobile(String(mobile || ''));
  const cleanEmail = normalizeEmail(String(request.auth.token.email || email || ''));
  const cleanRoll = normalizeRoll(String(rollNumber || ''));
  const cleanSport = String(selectedSport || '').trim();

  if (cleanName.length < 2) throw new HttpsError('invalid-argument', 'Valid full name is required.');
  if (!/^[6-9]\d{9}$/.test(cleanMobile)) {
    throw new HttpsError('invalid-argument', 'Valid 10-digit Indian mobile number is required.');
  }
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new HttpsError('invalid-argument', 'Valid email is required.');
  }
  if (!cleanRoll) throw new HttpsError('invalid-argument', 'Valid roll number is required.');
  if (!cleanSport) throw new HttpsError('invalid-argument', 'Priority sport selection is required.');

  const settingsSnap = await db.collection('eventSettings').doc('main').get();
  const settings = settingsSnap.data() || {};
  if (settings.registrationOpen === false) {
    throw new HttpsError('failed-precondition', 'Registrations are currently closed.');
  }

  const allowedDomains: string[] = Array.isArray(settings.authorizedDomains) && settings.authorizedDomains.length
    ? settings.authorizedDomains
    : ['ritchennai.edu.in'];
  const domain = cleanEmail.split('@')[1] || '';
  const isDomainAuthorized = allowedDomains.some((d) => {
    const clean = String(d || '').trim().toLowerCase().replace(/^@/, '');
    return Boolean(clean) && (domain === clean || domain.endsWith(`.${clean}`));
  });
  if (!isDomainAuthorized) {
    throw new HttpsError('permission-denied', `Email domain @${domain} is not authorized.`);
  }

  const mobileLockRef = db.collection('studentUniqueLocks').doc(`mobile_${cleanMobile}`);
  const rollLockRef = db.collection('studentUniqueLocks').doc(`roll_${cleanRoll}`);
  const emailLockRef = db.collection('studentUniqueLocks').doc(`email_${cleanEmail}`);
  const studentRef = db.collection('students').doc(uid);

  await db.runTransaction(async (tx) => {
    const [sSnap, mSnap, rSnap, eSnap] = await Promise.all([
      tx.get(studentRef),
      tx.get(mobileLockRef),
      tx.get(rollLockRef),
      tx.get(emailLockRef),
    ]);

    if (sSnap.exists) throw new HttpsError('already-exists', 'Student profile already exists.');
    if (mSnap.exists) throw new HttpsError('already-exists', 'Mobile number already registered.');
    if (rSnap.exists) throw new HttpsError('already-exists', 'Roll number already registered.');
    if (eSnap.exists) throw new HttpsError('already-exists', 'Email address already registered.');

    const now = admin.firestore.FieldValue.serverTimestamp();
    tx.set(mobileLockRef, { uid, type: 'mobile', createdAt: now });
    tx.set(rollLockRef, { uid, type: 'roll', createdAt: now });
    tx.set(emailLockRef, { uid, type: 'email', createdAt: now });
    tx.set(studentRef, {
      uid,
      name: cleanName,
      mobile: cleanMobile,
      email: cleanEmail,
      className: String(className || '').trim(),
      section: String(section || '').trim(),
      rollNumber: cleanRoll,
      selectedSport: cleanSport,
      teamId: null,
      teamRole: null,
      status: 'active',
      extraFields: typeof extraFields === 'object' && extraFields ? extraFields : {},
      registrationDate: now,
    });
  });

  return { success: true, uid };
});

export const createTeamServer = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Authentication required.');
  const uid = request.auth.uid;
  const teamName = String((request.data as Record<string, unknown>)?.teamName || '').trim();
  if (teamName.length < 2 || teamName.length > 60) {
    throw new HttpsError('invalid-argument', 'Team name must be between 2 and 60 characters.');
  }

  let code = generateTeamCode();
  for (let i = 0; i < 5; i++) {
    const dup = await db.collection('teams').where('code', '==', code).limit(1).get();
    if (dup.empty) break;
    code = generateTeamCode();
  }

  const teamId = await db.runTransaction(async (tx) => {
    const studentRef = db.collection('students').doc(uid);
    const studentSnap = await tx.get(studentRef);
    if (!studentSnap.exists) throw new HttpsError('not-found', 'Student profile not found.');
    const student = studentSnap.data()!;
    if (student.teamId) throw new HttpsError('failed-precondition', 'You already belong to a team.');

    const sportSnap = await tx.get(db.collection('sports').doc(student.selectedSport));
    if (!sportSnap.exists || !sportSnap.data()?.active) {
      throw new HttpsError('failed-precondition', 'Selected sport is unavailable.');
    }

    const capacity = Number(sportSnap.data()!.teamCapacity || 2);
    const teamRef = db.collection('teams').doc();
    const now = admin.firestore.FieldValue.serverTimestamp();
    let qrCredentialId: string | null = null;

    if (capacity === 1) {
      const qrRef = db.collection('qrCredentials').doc();
      qrCredentialId = qrRef.id;
      tx.set(qrRef, {
        teamId: teamRef.id,
        token: crypto.randomBytes(24).toString('hex'),
        status: 'active',
        createdAt: now,
        revokedAt: null,
      });
    }

    tx.set(teamRef, {
      name: teamName,
      code,
      sportId: student.selectedSport,
      leaderId: uid,
      leaderName: student.name,
      memberIds: [uid],
      memberCount: 1,
      capacity,
      status: capacity === 1 ? 'full' : 'incomplete',
      qrCredentialId,
      createdAt: now,
      updatedAt: now,
    });
    tx.update(studentRef, { teamId: teamRef.id, teamRole: 'leader' });
    return teamRef.id;
  });

  return { success: true, teamId, code };
});

export const verifyTeamQRServer = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Authentication required.');
  await assertAdmin(request.auth.uid);

  const credId = String((request.data as Record<string, unknown>)?.credId || '').trim();
  if (!credId) throw new HttpsError('invalid-argument', 'Credential ID required.');

  const credSnap = await db.collection('qrCredentials').doc(credId).get();
  if (!credSnap.exists) {
    return { valid: false, statusType: 'invalid', message: 'QR credential does not exist.' };
  }
  const cred = credSnap.data()!;
  const teamSnap = await db.collection('teams').doc(cred.teamId).get();
  if (!teamSnap.exists) {
    return { valid: false, statusType: 'invalid', message: 'Associated team not found.' };
  }
  const team = { id: teamSnap.id, ...teamSnap.data()! } as Record<string, unknown>;

  if (cred.status !== 'active' || team.status !== 'full' || team.qrCredentialId !== credId) {
    return {
      valid: false,
      statusType: 'revoked',
      team,
      message: 'QR credential is revoked or team is no longer complete.',
    };
  }

  const memberIds = (team.memberIds as string[]) || [];
  const memberSnaps = await Promise.all(memberIds.map((id) => db.collection('students').doc(id).get()));
  const members = memberSnaps.filter((s) => s.exists).map((s) => s.data());

  await db.collection('auditLogs').add({
    actorId: request.auth.uid,
    action: 'VERIFY_TEAM_QR',
    target: `teams/${teamSnap.id}`,
    summary: `Server-verified QR ${credId} for team ${team.name}`,
    timestamp: admin.firestore.FieldValue.serverTimestamp(),
  });

  return { valid: true, statusType: 'valid', team, members, message: 'Verified complete team.' };
});
