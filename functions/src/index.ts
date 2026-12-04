import { initializeApp } from 'firebase-admin/app';
import { FieldValue, Timestamp, getFirestore, type DocumentData } from 'firebase-admin/firestore';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import * as crypto from 'crypto';

if (process.env.FIRESTORE_EMULATOR_HOST) {
  const noProxy = [process.env.NO_PROXY, '127.0.0.1', 'localhost'].filter(Boolean).join(',');
  process.env.NO_PROXY = noProxy;
  process.env.no_proxy = noProxy;
  delete process.env.HTTP_PROXY;
  delete process.env.HTTPS_PROXY;
  delete process.env.http_proxy;
  delete process.env.https_proxy;
  delete process.env.grpc_proxy;
  delete process.env.GRPC_PROXY;
}

initializeApp({
  databaseURL:
    process.env.FIREBASE_DATABASE_URL ||
    'https://uba-event-default-rtdb.asia-southeast1.firebasedatabase.app',
});
const db = getFirestore();

function normalizeMobile(mobile: string): string {
  return String(mobile || '').replace(/\D/g, '').slice(-10);
}

function normalizeEmail(email: string): string {
  return String(email || '').trim().toLowerCase();
}

function normalizeRoll(roll: string): string {
  return String(roll || '').replace(/\D/g, '').slice(0, 13);
}

async function assertAdmin(
  uid: string,
  token?: Record<string, unknown>
): Promise<{ uid: string; role: string }> {
  const snap = await db.collection('adminUsers').doc(uid).get();
  if (snap.exists) {
    const data = snap.data();
    if (data?.status === 'active') {
      return { uid, role: String(data?.role || 'admin') };
    }
    throw new HttpsError('permission-denied', 'Administrator privileges revoked or inactive.');
  }
  if (token?.admin === true) {
    return { uid, role: 'admin' };
  }
  throw new HttpsError('permission-denied', 'Administrator privileges required.');
}

async function isActiveAdminUid(
  uid: string,
  token?: Record<string, unknown>
): Promise<boolean> {
  const snap = await db.collection('adminUsers').doc(uid).get();
  if (snap.exists) return snap.data()?.status === 'active';
  return token?.admin === true;
}

async function writeAuditLog(
  actorId: string,
  action: string,
  target: string,
  summary: string
): Promise<void> {
  await db.collection('auditLogs').add({
    actorId,
    action: action.slice(0, 100),
    target: target.slice(0, 200),
    summary: summary.slice(0, 1000),
    timestamp: FieldValue.serverTimestamp(),
  });
}

interface ServerCatalogItem {
  id: string;
  name: string;
  variants: string[];
  maxQuantity: number;
}

const SERVER_GOODS_CATALOG: Record<string, ServerCatalogItem> = {
  'athlete-meal-pass': {
    id: 'athlete-meal-pass',
    name: 'Meal',
    variants: ['Veg', 'Non-Veg'],
    maxQuantity: 1,
  },
};

interface ValidatedServerGood {
  id: string;
  name: string;
  quantity: number;
  variant: string;
}

function validateServerGoodsList(rawItems: unknown): ValidatedServerGood[] {
  if (!Array.isArray(rawItems) || rawItems.length === 0 || rawItems.length > 8) {
    throw new HttpsError('invalid-argument', 'Select between 1 and 8 official goods items.');
  }
  const seen = new Set<string>();
  const validated: ValidatedServerGood[] = [];

  for (const entry of rawItems) {
    const raw = (entry || {}) as Record<string, unknown>;
    const id = String(raw.id || '').trim();
    const spec = SERVER_GOODS_CATALOG[id];
    if (!spec) {
      throw new HttpsError('invalid-argument', `Unsupported goods catalogue item "${id || 'unknown'}".`);
    }
    const qty = Number(raw.quantity);
    if (!Number.isInteger(qty) || qty < 1 || qty > spec.maxQuantity) {
      throw new HttpsError(
        'invalid-argument',
        `Quantity for "${spec.name}" must be between 1 and ${spec.maxQuantity}.`
      );
    }
    const variant = String(raw.variant || spec.variants[0] || 'Standard').trim();
    if (!spec.variants.includes(variant)) {
      throw new HttpsError(
        'invalid-argument',
        `Invalid variant "${variant}" for "${spec.name}".`
      );
    }
    const dedupe = `${spec.id}::${variant}`;
    if (seen.has(dedupe)) {
      throw new HttpsError('invalid-argument', `Duplicate goods item "${spec.name} (${variant})".`);
    }
    seen.add(dedupe);
    validated.push({ id: spec.id, name: spec.name, quantity: qty, variant });
  }

  return validated.sort((a, b) => `${a.id}:${a.variant}`.localeCompare(`${b.id}:${b.variant}`));
}

function computeServerStudentGoodsHash(params: {
  uid: string;
  rollNumber: string;
  email: string;
  selectedSport: string;
  goods: ValidatedServerGood[];
  token: string;
}): string {
  const normalized = [...params.goods]
    .map((g) => ({
      id: g.id,
      name: g.name,
      quantity: g.quantity,
      variant: g.variant,
    }))
    .sort((a, b) => `${a.id}:${a.variant}`.localeCompare(`${b.id}:${b.variant}`));

  const canonical = JSON.stringify({
    uid: params.uid,
    rollNumber: params.rollNumber.trim(),
    email: params.email.trim().toLowerCase(),
    selectedSport: params.selectedSport.trim(),
    goods: normalized,
    token: params.token,
  });
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

function generateTeamCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(6);
  let code = 'RETRO-';
  for (let i = 0; i < 6; i++) {
    code += chars[bytes[i] % chars.length];
  }
  return code;
}

function serializeTeam(id: string, data: DocumentData): Record<string, unknown> {
  const toMs = (val: unknown): number | null => {
    if (!val) return null;
    if (val instanceof Timestamp) return val.toMillis();
    if (typeof (val as { toMillis?: () => number }).toMillis === 'function') {
      return (val as { toMillis: () => number }).toMillis();
    }
    return null;
  };
  return {
    id,
    name: data.name || '',
    code: data.code || '',
    sportId: data.sportId || '',
    leaderId: data.leaderId || '',
    leaderName: data.leaderName || '',
    memberIds: Array.isArray(data.memberIds) ? data.memberIds : [],
    memberCount: Number(data.memberCount || 0),
    capacity: Number(data.capacity || 0),
    status: data.status || 'incomplete',
    qrCredentialId: data.qrCredentialId || null,
    checkedIn: data.checkedIn === true,
    checkedInAtMs: toMs(data.checkedInAt),
    checkedInBy: data.checkedInBy || null,
    createdAtMs: toMs(data.createdAt),
    updatedAtMs: toMs(data.updatedAt),
  };
}

function serializeStudent(id: string, data: DocumentData): Record<string, unknown> {
  const toMs = (val: unknown): number | null => {
    if (!val) return null;
    if (val instanceof Timestamp) return val.toMillis();
    if (typeof (val as { toMillis?: () => number }).toMillis === 'function') {
      return (val as { toMillis: () => number }).toMillis();
    }
    return null;
  };
  return {
    uid: id,
    name: data.name || '',
    mobile: data.mobile || '',
    email: data.email || '',
    className: data.className || '',
    department: data.department || '',
    section: data.section || '',
    rollNumber: data.rollNumber || '',
    selectedSport: data.selectedSport || '',
    teamId: data.teamId || null,
    teamRole: data.teamRole || null,
    status: data.status || 'active',
    extraFields: data.extraFields || {},
    purchasedGoods: Array.isArray(data.purchasedGoods) ? data.purchasedGoods : undefined,
    goodsPurchaseRef: typeof data.goodsPurchaseRef === 'string' ? data.goodsPurchaseRef : undefined,
    goodsLockedAtMs: toMs(data.goodsLockedAt),
    studentQrCredentialId: data.studentQrCredentialId || null,
    studentQrHash: data.studentQrHash || null,
    goodsDelivered: data.goodsDelivered === true,
    goodsDeliveredAtMs: toMs(data.goodsDeliveredAt),
    registrationDateMs: toMs(data.registrationDate),
  };
}

const OFFICIAL_SPORT_IDS = new Set([
  'cricket',
  'throwball',
  'volleyball',
  'athletics',
  'badminton',
]);

export const registerStudent = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Authentication required.');
  }

  const uid = request.auth.uid;
  const { name, mobile, email, className, department, section, rollNumber, selectedSport, extraFields } =
    request.data as Record<string, unknown>;

  const cleanName = String(name || '').trim() || 'Participant';
  const cleanMobile = mobile ? normalizeMobile(String(mobile)) : '';
  const cleanEmail = normalizeEmail(String(request.auth.token.email || email || ''));
  const cleanDept = String(department || '').trim();
  const cleanRoll = rollNumber ? normalizeRoll(String(rollNumber)) : '';
  const cleanSport = String(selectedSport || '').trim();

  if (cleanName.length < 2) throw new HttpsError('invalid-argument', 'Valid full name is required.');
  if (cleanMobile && !/^[6-9]\d{9}$/.test(cleanMobile)) {
    throw new HttpsError('invalid-argument', 'Valid 10-digit Indian mobile number is required.');
  }
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new HttpsError('invalid-argument', 'Valid email address is required.');
  }
  if (cleanRoll && !/^\d{13}$/.test(cleanRoll)) {
    throw new HttpsError('invalid-argument', 'Exact 13-digit numeric roll number is required.');
  }

  const settingsSnap = await db.collection('eventSettings').doc('main').get();
  const settings = settingsSnap.data() || {};
  if (settings.registrationOpen === false) {
    throw new HttpsError('failed-precondition', 'Registrations are currently closed.');
  }

  const mobileLockRef = cleanMobile ? db.collection('studentUniqueLocks').doc(`mobile_${cleanMobile}`) : null;
  const rollLockRef = cleanRoll ? db.collection('studentUniqueLocks').doc(`roll_${cleanRoll}`) : null;
  const emailLockRef = db.collection('studentUniqueLocks').doc(`email_${cleanEmail}`);
  const studentRef = db.collection('students').doc(uid);
  const sportRef = cleanSport ? db.collection('sports').doc(cleanSport) : null;
  const anySportSnap = sportRef ? await db.collection('sports').limit(1).get() : null;
  const hasSeededSports = anySportSnap ? !anySportSnap.empty : false;

  await db.runTransaction(async (tx) => {
    const [sSnap, mSnap, rSnap, eSnap, sportSnap] = await Promise.all([
      tx.get(studentRef),
      mobileLockRef ? tx.get(mobileLockRef) : Promise.resolve(null),
      rollLockRef ? tx.get(rollLockRef) : Promise.resolve(null),
      tx.get(emailLockRef),
      sportRef ? tx.get(sportRef) : Promise.resolve(null),
    ]);

    if (sSnap.exists) throw new HttpsError('already-exists', 'Participant profile already exists.');
    if (mSnap?.exists) throw new HttpsError('already-exists', 'Mobile number already registered.');
    if (rSnap?.exists) throw new HttpsError('already-exists', 'Roll number already registered.');
    if (eSnap.exists) throw new HttpsError('already-exists', 'Email address already registered.');

    if (cleanSport) {
      if (!OFFICIAL_SPORT_IDS.has(cleanSport)) {
        throw new HttpsError(
          'failed-precondition',
          'Selected sport is not in the active five-sport catalogue.'
        );
      }
      if (sportSnap && sportSnap.exists) {
        if (sportSnap.data()?.active !== true) {
          throw new HttpsError('failed-precondition', 'Selected sport is currently inactive or unavailable.');
        }
      } else if (hasSeededSports) {
        throw new HttpsError('failed-precondition', 'Selected sport does not exist or is unavailable.');
      }
    }

    const now = FieldValue.serverTimestamp();
    if (mobileLockRef) tx.set(mobileLockRef, { uid, type: 'mobile', createdAt: now });
    if (rollLockRef) tx.set(rollLockRef, { uid, type: 'roll', createdAt: now });
    tx.set(emailLockRef, { uid, type: 'email', createdAt: now });
    tx.set(studentRef, {
      uid,
      name: cleanName,
      mobile: cleanMobile,
      email: cleanEmail,
      ...(className ? { className: String(className).trim() } : {}),
      ...(cleanDept ? { department: cleanDept } : {}),
      ...(section ? { section: String(section).trim() } : {}),
      ...(cleanRoll ? { rollNumber: cleanRoll } : {}),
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

    if (!student.selectedSport || !OFFICIAL_SPORT_IDS.has(String(student.selectedSport))) {
      throw new HttpsError('failed-precondition', 'Team creation is only permitted for active official sports.');
    }

    const sportSnap = await tx.get(db.collection('sports').doc(student.selectedSport));
    if (!sportSnap.exists || !sportSnap.data()?.active) {
      throw new HttpsError('failed-precondition', 'Selected sport is unavailable.');
    }

    const capacity = Number(sportSnap.data()!.teamCapacity || 2);
    const teamRef = db.collection('teams').doc();
    const now = FieldValue.serverTimestamp();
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

    const teamStatus = capacity === 1 ? 'full' : 'incomplete';
    tx.set(teamRef, {
      name: teamName,
      code,
      sportId: student.selectedSport,
      leaderId: uid,
      leaderName: student.name,
      memberIds: [uid],
      memberCount: 1,
      capacity,
      status: teamStatus,
      qrCredentialId,
      createdAt: now,
      updatedAt: now,
    });
    tx.set(db.collection('publicTeams').doc(teamRef.id), {
      name: teamName,
      sportId: student.selectedSport,
      leaderId: uid,
      memberCount: 1,
      capacity,
      status: teamStatus,
      createdAt: now,
      updatedAt: now,
    });
    tx.set(db.collection('teamCodes').doc(code), {
      teamId: teamRef.id,
      sportId: student.selectedSport,
      createdAt: now,
    });
    tx.update(studentRef, { teamId: teamRef.id, teamRole: 'leader' });
    return teamRef.id;
  });

  return { success: true, teamId, code };
});

export const verifyTeamQRServer = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Authentication required.');
  await assertAdmin(request.auth.uid, request.auth.token);

  const rawInput = String((request.data as Record<string, unknown>)?.rawInput || '').trim();
  if (!rawInput) throw new HttpsError('invalid-argument', 'QR payload, credential ID, or team code required.');

  let credId = rawInput;
  let payloadTeamId: string | null = null;
  try {
    const parsed = JSON.parse(rawInput) as { credId?: unknown; teamId?: unknown };
    if (parsed && typeof parsed.credId === 'string') {
      credId = parsed.credId.trim();
    }
    if (parsed && typeof parsed.teamId === 'string') {
      payloadTeamId = parsed.teamId.trim();
    }
  } catch {
    // Allow direct credential ID or team code fallback
  }

  if (
    credId.toUpperCase().startsWith('UBA-') ||
    /^RETRO-(?!ORD-)[A-Z0-9]{4,12}$/i.test(credId)
  ) {
    const teamCode = credId.toUpperCase();
    const tSnap = await db.collection('teams').where('code', '==', teamCode).limit(1).get();
    if (tSnap.empty) {
      return { valid: false, statusType: 'invalid', message: `No team found with code ${teamCode}.` };
    }
    const tDoc = tSnap.docs[0];
    const tData = tDoc.data();
    if (!tData.qrCredentialId) {
      return {
        valid: false,
        statusType: 'invalid',
        team: serializeTeam(tDoc.id, tData),
        message: `Team "${tData.name}" is ${tData.status} (${tData.memberCount}/${tData.capacity}) and has no active QR credential.`,
      };
    }
    credId = String(tData.qrCredentialId);
  }

  if (!credId || credId.includes('/')) {
    return { valid: false, statusType: 'invalid', message: 'Malformed QR credential identifier.' };
  }

  const credSnap = await db.collection('qrCredentials').doc(credId).get();
  if (!credSnap.exists) {
    return { valid: false, statusType: 'invalid', message: 'QR credential does not exist.' };
  }
  const cred = credSnap.data()!;
  if (payloadTeamId && payloadTeamId !== cred.teamId) {
    return { valid: false, statusType: 'invalid', message: 'QR payload team mismatch.' };
  }

  const teamRef = db.collection('teams').doc(String(cred.teamId));
  const teamSnap = await teamRef.get();
  if (!teamSnap.exists) {
    return { valid: false, statusType: 'invalid', message: 'Associated team not found.' };
  }
  const teamData = teamSnap.data()!;

  if (cred.status !== 'active' || teamData.status !== 'full' || teamData.qrCredentialId !== credId) {
    return {
      valid: false,
      statusType: 'revoked',
      credentialId: credId,
      team: serializeTeam(teamSnap.id, teamData),
      message:
        cred.status !== 'active'
          ? 'QR credential has been revoked because team membership changed.'
          : teamData.qrCredentialId !== credId
          ? 'Outdated QR credential — a newer credential was issued for this team.'
          : `Team is currently "${teamData.status}" (${teamData.memberCount}/${teamData.capacity}) and not eligible.`,
    };
  }

  // Atomically mark attendance if not already checked in (replay protection)
  const checkInResult = await db.runTransaction(async (tx) => {
    const freshSnap = await tx.get(teamRef);
    if (!freshSnap.exists) {
      throw new HttpsError('not-found', 'Team record vanished during check-in.');
    }
    const freshData = freshSnap.data()!;
    if (freshData.checkedIn === true) {
      const existingAt =
        freshData.checkedInAt instanceof Timestamp
          ? freshData.checkedInAt.toMillis()
          : Date.now();
      return { alreadyCheckedIn: true, checkedInAtMs: existingAt, teamData: freshData };
    }
    const now = FieldValue.serverTimestamp();
    tx.update(teamRef, {
      checkedIn: true,
      checkedInAt: now,
      checkedInBy: request.auth!.uid,
      updatedAt: now,
    });
    return {
      alreadyCheckedIn: false,
      checkedInAtMs: Date.now(),
      teamData: { ...freshData, checkedIn: true, checkedInBy: request.auth!.uid },
    };
  });

  const memberIds = (teamData.memberIds as string[]) || [];
  const memberSnaps = await Promise.all(memberIds.map((id) => db.collection('students').doc(id).get()));
  const members = memberSnaps.filter((s) => s.exists).map((s) => serializeStudent(s.id, s.data()!));

  await db.collection('auditLogs').add({
    actorId: request.auth.uid,
    action: 'VERIFY_TEAM_QR',
    target: `teams/${teamSnap.id}`,
    summary: `Server-verified QR ${credId} for team "${teamData.name}" (${teamData.code}) — ${
      checkInResult.alreadyCheckedIn ? 'repeat scan (already checked in)' : 'check-in recorded'
    }`,
    timestamp: FieldValue.serverTimestamp(),
  });

  const issuedAtMs =
    cred.createdAt instanceof Timestamp ? cred.createdAt.toMillis() : Date.now();

  const serializedTeam = serializeTeam(teamSnap.id, checkInResult.teamData);
  serializedTeam.checkedInAtMs = checkInResult.checkedInAtMs;

  return {
    valid: true,
    statusType: 'valid',
    credentialId: credId,
    issuedAtMs,
    alreadyCheckedIn: checkInResult.alreadyCheckedIn,
    checkedInAtMs: checkInResult.checkedInAtMs,
    team: serializedTeam,
    members,
    message: checkInResult.alreadyCheckedIn
      ? 'Verified complete team — already checked in earlier (not double-counted).'
      : 'Verified complete team — gate check-in recorded.',
  };
});

export const setTeamCheckInStatusServer = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Authentication required.');
  await assertAdmin(request.auth.uid, request.auth.token);

  const { teamId, checkedIn } = (request.data || {}) as { teamId?: unknown; checkedIn?: unknown };
  const cleanTeamId = String(teamId || '').trim();
  if (!cleanTeamId || cleanTeamId.includes('/')) {
    throw new HttpsError('invalid-argument', 'Valid team ID is required.');
  }
  const nextCheckedIn = Boolean(checkedIn);

  const res = await db.runTransaction(async (tx) => {
    const teamRef = db.collection('teams').doc(cleanTeamId);
    const snap = await tx.get(teamRef);
    if (!snap.exists) throw new HttpsError('not-found', 'Team not found.');
    const team = snap.data()!;

    if (team.status === 'disbanded') {
      throw new HttpsError('failed-precondition', 'Disbanded teams cannot be checked in.');
    }
    if (nextCheckedIn && team.status !== 'full') {
      throw new HttpsError('failed-precondition', 'Only full QR-ready teams can be marked as checked in.');
    }

    const now = FieldValue.serverTimestamp();
    if (nextCheckedIn) {
      tx.update(teamRef, {
        checkedIn: true,
        checkedInAt: now,
        checkedInBy: request.auth!.uid,
        updatedAt: now,
      });
    } else {
      tx.update(teamRef, {
        checkedIn: false,
        checkedInAt: null,
        checkedInBy: null,
        updatedAt: now,
      });
    }

    return { name: String(team.name || ''), code: String(team.code || '') };
  });

  await db.collection('auditLogs').add({
    actorId: request.auth.uid,
    action: nextCheckedIn ? 'CHECK_IN_TEAM' : 'CLEAR_TEAM_CHECK_IN',
    target: `teams/${cleanTeamId}`,
    summary: `${nextCheckedIn ? 'Marked arrived' : 'Cleared check-in'} for team "${res.name}" (${res.code})`,
    timestamp: FieldValue.serverTimestamp(),
  });

  return {
    checkedIn: nextCheckedIn,
    checkedInAtMs: nextCheckedIn ? Date.now() : null,
  };
});

export const adminUpdateStudentServer = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Authentication required.');
  await assertAdmin(request.auth.uid, request.auth.token);

  const { uid, updates } = (request.data || {}) as {
    uid?: unknown;
    updates?: Record<string, unknown>;
  };
  const targetUid = String(uid || '').trim();
  if (!targetUid || targetUid.includes('/') || !updates || typeof updates !== 'object') {
    throw new HttpsError('invalid-argument', 'Valid student UID and updates payload required.');
  }

  const changedKeys: string[] = [];

  await db.runTransaction(async (tx) => {
    const studentRef = db.collection('students').doc(targetUid);
    const studentSnap = await tx.get(studentRef);
    if (!studentSnap.exists) throw new HttpsError('not-found', 'Student record not found.');
    const existing = studentSnap.data()!;

    const patch: Record<string, unknown> = {};

    if (updates.name !== undefined) {
      const clean = String(updates.name).trim();
      if (clean.length < 2 || clean.length > 100) {
        throw new HttpsError('invalid-argument', 'Name must be between 2 and 100 characters.');
      }
      patch.name = clean;
      changedKeys.push('name');
    }

    if (updates.className !== undefined) {
      patch.className = String(updates.className).trim().slice(0, 50);
      changedKeys.push('className');
    }

    if (updates.department !== undefined) {
      const dept = String(updates.department).trim().slice(0, 60);
      if (dept) {
        patch.department = dept;
        changedKeys.push('department');
      }
    }

    if (updates.section !== undefined) {
      patch.section = String(updates.section).trim().slice(0, 20);
      changedKeys.push('section');
    }

    if (updates.selectedSport !== undefined) {
      const sportId = String(updates.selectedSport).trim();
      if (!sportId || sportId.includes('/')) {
        throw new HttpsError('invalid-argument', 'Invalid sport selection.');
      }
      patch.selectedSport = sportId;
      changedKeys.push('selectedSport');
    }

    if (updates.status !== undefined) {
      const st = String(updates.status);
      if (st !== 'active' && st !== 'inactive') {
        throw new HttpsError('invalid-argument', 'Status must be active or inactive.');
      }
      patch.status = st;
      changedKeys.push('status');
    }

    if (updates.mobile !== undefined) {
      const nextMobile = normalizeMobile(String(updates.mobile));
      if (!/^[6-9]\d{9}$/.test(nextMobile)) {
        throw new HttpsError('invalid-argument', 'Valid 10-digit Indian mobile number is required.');
      }
      if (nextMobile !== existing.mobile) {
        const newLockRef = db.collection('studentUniqueLocks').doc(`mobile_${nextMobile}`);
        const newLockSnap = await tx.get(newLockRef);
        if (newLockSnap.exists && newLockSnap.data()?.uid !== targetUid) {
          throw new HttpsError('already-exists', 'Mobile number is already registered to another student.');
        }
        if (existing.mobile) {
          tx.delete(db.collection('studentUniqueLocks').doc(`mobile_${existing.mobile}`));
        }
        tx.set(newLockRef, {
          uid: targetUid,
          type: 'mobile',
          createdAt: FieldValue.serverTimestamp(),
        });
        patch.mobile = nextMobile;
        changedKeys.push('mobile');
      }
    }

    if (updates.rollNumber !== undefined) {
      const nextRoll = normalizeRoll(String(updates.rollNumber));
      if (!/^\d{13}$/.test(nextRoll)) {
        throw new HttpsError('invalid-argument', 'Roll number must be an exact 13-digit numeric value.');
      }
      if (nextRoll !== existing.rollNumber) {
        const newLockRef = db.collection('studentUniqueLocks').doc(`roll_${nextRoll}`);
        const newLockSnap = await tx.get(newLockRef);
        if (newLockSnap.exists && newLockSnap.data()?.uid !== targetUid) {
          throw new HttpsError('already-exists', 'Roll number is already registered to another student.');
        }
        if (existing.rollNumber) {
          tx.delete(db.collection('studentUniqueLocks').doc(`roll_${existing.rollNumber}`));
        }
        tx.set(newLockRef, {
          uid: targetUid,
          type: 'roll',
          createdAt: FieldValue.serverTimestamp(),
        });
        patch.rollNumber = nextRoll;
        changedKeys.push('rollNumber');
      }
    }

    if (Object.keys(patch).length > 0) {
      tx.update(studentRef, patch);
    }
  });

  await db.collection('auditLogs').add({
    actorId: request.auth.uid,
    action: 'UPDATE_STUDENT',
    target: `students/${targetUid}`,
    summary: `Server-updated student (${changedKeys.join(', ') || 'no-op'})`,
    timestamp: FieldValue.serverTimestamp(),
  });

  return { success: true };
});

export const adminManageTeamServer = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Authentication required.');
  await assertAdmin(request.auth.uid, request.auth.token);

  const data = (request.data || {}) as Record<string, unknown>;
  const action = String(data.action || '');
  const teamId = String(data.teamId || '').trim();
  if (!teamId || teamId.includes('/')) {
    throw new HttpsError('invalid-argument', 'Valid team ID is required.');
  }

  let auditAction = 'UPDATE_TEAM';
  let auditSummary = `Updated team ${teamId}`;

  await db.runTransaction(async (tx) => {
    const teamRef = db.collection('teams').doc(teamId);
    const teamSnap = await tx.get(teamRef);
    if (!teamSnap.exists) throw new HttpsError('not-found', 'Team not found.');
    const team = teamSnap.data()!;
    const now = FieldValue.serverTimestamp();

    const syncPublicTeam = (patch: {
      name?: string;
      leaderId?: string;
      memberCount?: number;
      status?: string;
    }) => {
      tx.set(
        db.collection('publicTeams').doc(teamId),
        {
          name: patch.name ?? team.name,
          sportId: team.sportId,
          leaderId: patch.leaderId ?? team.leaderId,
          memberCount: patch.memberCount ?? Number(team.memberCount ?? 0),
          capacity: Number(team.capacity ?? 1),
          status: patch.status ?? team.status,
          createdAt: team.createdAt || now,
          updatedAt: now,
        },
        { merge: true }
      );
    };

    if (action === 'rename') {
      const name = String(data.name || '').trim();
      if (name.length < 2 || name.length > 60) {
        throw new HttpsError('invalid-argument', 'Team name must be between 2 and 60 characters.');
      }
      tx.update(teamRef, { name, updatedAt: now });
      syncPublicTeam({ name });
      auditSummary = `Renamed team to "${name}"`;
      return;
    }

    if (action === 'set_status') {
      const status = String(data.status || '');
      if (!['closed', 'incomplete', 'disbanded'].includes(status)) {
        throw new HttpsError('invalid-argument', 'Unsupported team status transition.');
      }
      if (status === 'disbanded') {
        if (team.qrCredentialId) {
          tx.update(db.collection('qrCredentials').doc(String(team.qrCredentialId)), {
            status: 'revoked',
            revokedAt: now,
          });
        }
        for (const memberId of (team.memberIds as string[]) || []) {
          tx.update(db.collection('students').doc(memberId), { teamId: null, teamRole: null });
        }
        tx.update(teamRef, {
          memberIds: [],
          memberCount: 0,
          qrCredentialId: null,
          status: 'disbanded',
          updatedAt: now,
        });
        syncPublicTeam({ memberCount: 0, status: 'disbanded' });
      } else if (status === 'closed') {
        tx.update(teamRef, { status: 'closed', updatedAt: now });
        syncPublicTeam({ status: 'closed' });
      } else {
        const reopenedStatus = Number(team.memberCount) >= Number(team.capacity) ? 'full' : 'incomplete';
        tx.update(teamRef, { status: reopenedStatus, updatedAt: now });
        syncPublicTeam({ status: reopenedStatus });
      }
      auditSummary = `Changed team status to ${status}`;
      return;
    }

    if (action === 'assign_member') {
      const studentId = String(data.studentId || '').trim();
      if (!studentId || studentId.includes('/')) {
        throw new HttpsError('invalid-argument', 'Valid student ID is required.');
      }
      const studentRef = db.collection('students').doc(studentId);
      const studentSnap = await tx.get(studentRef);
      if (!studentSnap.exists) throw new HttpsError('not-found', 'Student not found.');
      const student = studentSnap.data()!;
      if (student.teamId) throw new HttpsError('failed-precondition', 'Student is already in a team.');
      const members = (team.memberIds as string[]) || [];
      if (members.length >= Number(team.capacity)) {
        throw new HttpsError('failed-precondition', 'Team is already at capacity.');
      }
      const newMembers = [...members, studentId];
      const newCount = newMembers.length;
      const newStatus = newCount >= Number(team.capacity) ? 'full' : 'incomplete';
      let qrCredId: string | null = team.qrCredentialId ? String(team.qrCredentialId) : null;
      if (newStatus === 'full' && !qrCredId) {
        const qrRef = db.collection('qrCredentials').doc();
        qrCredId = qrRef.id;
        tx.set(qrRef, {
          teamId,
          token: crypto.randomBytes(24).toString('hex'),
          status: 'active',
          createdAt: now,
          revokedAt: null,
        });
      }
      tx.update(teamRef, {
        memberIds: newMembers,
        memberCount: newCount,
        status: newStatus,
        qrCredentialId: qrCredId,
        updatedAt: now,
      });
      syncPublicTeam({ memberCount: newCount, status: newStatus });
      tx.update(studentRef, { teamId, teamRole: 'member' });
      auditAction = 'ADMIN_ADD_MEMBER';
      auditSummary = `Assigned student ${studentId} to team ${teamId}`;
      return;
    }

    if (action === 'remove_member') {
      const memberId = String(data.memberId || '').trim();
      if (!memberId || memberId.includes('/')) {
        throw new HttpsError('invalid-argument', 'Valid member ID is required.');
      }
      if (team.leaderId === memberId) {
        throw new HttpsError('failed-precondition', 'Cannot remove team leader. Change leader first.');
      }
      const members = ((team.memberIds as string[]) || []).filter((id) => id !== memberId);
      if (team.qrCredentialId) {
        tx.update(db.collection('qrCredentials').doc(String(team.qrCredentialId)), {
          status: 'revoked',
          revokedAt: now,
        });
      }
      tx.update(teamRef, {
        memberIds: members,
        memberCount: members.length,
        status: 'incomplete',
        qrCredentialId: null,
        updatedAt: now,
      });
      syncPublicTeam({ memberCount: members.length, status: 'incomplete' });
      tx.update(db.collection('students').doc(memberId), { teamId: null, teamRole: null });
      auditAction = 'ADMIN_REMOVE_MEMBER';
      auditSummary = `Removed member ${memberId} from team ${teamId}`;
      return;
    }

    if (action === 'change_leader') {
      const newLeaderId = String(data.newLeaderId || '').trim();
      if (!newLeaderId || newLeaderId.includes('/')) {
        throw new HttpsError('invalid-argument', 'Valid new leader ID is required.');
      }
      const members = (team.memberIds as string[]) || [];
      if (!members.includes(newLeaderId)) {
        throw new HttpsError('failed-precondition', 'New leader must belong to the team.');
      }
      const newLeaderRef = db.collection('students').doc(newLeaderId);
      const newLeaderSnap = await tx.get(newLeaderRef);
      if (!newLeaderSnap.exists) throw new HttpsError('not-found', 'New leader profile not found.');

      const oldLeaderId = String(team.leaderId || '');
      if (oldLeaderId && oldLeaderId !== newLeaderId) {
        tx.update(db.collection('students').doc(oldLeaderId), { teamRole: 'member' });
      }
      tx.update(newLeaderRef, { teamRole: 'leader' });
      tx.update(teamRef, {
        leaderId: newLeaderId,
        leaderName: newLeaderSnap.data()!.name || 'Team Leader',
        updatedAt: now,
      });
      syncPublicTeam({ leaderId: newLeaderId });
      auditAction = 'CHANGE_TEAM_LEADER';
      auditSummary = `Changed team leader to ${newLeaderId}`;
      return;
    }

    throw new HttpsError('invalid-argument', 'Unknown team management action.');
  });

  await db.collection('auditLogs').add({
    actorId: request.auth.uid,
    action: auditAction,
    target: `teams/${teamId}`,
    summary: auditSummary,
    timestamp: FieldValue.serverTimestamp(),
  });

  return { success: true };
});

export const respondToTeamRequestServer = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Authentication required.');
  const actorUid = request.auth.uid;

  const { reqId, decision } = (request.data || {}) as { reqId?: unknown; decision?: unknown };
  const cleanReqId = String(reqId || '').trim();
  if (!cleanReqId || cleanReqId.includes('/')) {
    throw new HttpsError('invalid-argument', 'Valid request ID is required.');
  }
  if (decision !== 'approved' && decision !== 'rejected') {
    throw new HttpsError('invalid-argument', 'Decision must be approved or rejected.');
  }

  const isAdminActor = await isActiveAdminUid(actorUid, request.auth.token);

  const resultMessage = await db.runTransaction(async (tx) => {
    const reqRef = db.collection('teamRequests').doc(cleanReqId);
    const reqSnap = await tx.get(reqRef);
    if (!reqSnap.exists) throw new HttpsError('not-found', 'Team request not found.');
    const reqData = reqSnap.data()!;
    if (reqData.status !== 'pending') {
      throw new HttpsError('failed-precondition', `This request has already been ${reqData.status}.`);
    }

    const teamRef = db.collection('teams').doc(String(reqData.teamId));
    const studentRef = db.collection('students').doc(String(reqData.studentId));
    const [teamSnap, studentSnap] = await Promise.all([tx.get(teamRef), tx.get(studentRef)]);
    if (!teamSnap.exists) throw new HttpsError('not-found', 'Team no longer exists.');
    const team = teamSnap.data()!;

    if (team.leaderId !== actorUid && !isAdminActor) {
      throw new HttpsError('permission-denied', 'Only the team leader can respond to team requests.');
    }

    const now = FieldValue.serverTimestamp();

    if (decision === 'rejected') {
      tx.update(reqRef, {
        status: 'rejected',
        resolvedAt: now,
        resolvedBy: actorUid,
        updatedAt: now,
      });
      return `${reqData.type === 'join' ? 'Join' : 'Leave'} request from ${reqData.studentName} rejected.`;
    }

    if (!studentSnap.exists) throw new HttpsError('not-found', 'Student record not found.');
    const student = studentSnap.data()!;
    const members = (team.memberIds as string[]) || [];

    if (reqData.type === 'join') {
      if (student.teamId) {
        throw new HttpsError('failed-precondition', `${reqData.studentName} already joined another team.`);
      }
      if (student.selectedSport !== team.sportId) {
        throw new HttpsError('failed-precondition', `${reqData.studentName} switched sports and is no longer eligible.`);
      }
      if (team.status !== 'incomplete' || members.length >= Number(team.capacity)) {
        throw new HttpsError('failed-precondition', 'Team is already full or closed.');
      }
      if (members.includes(reqData.studentId)) {
        throw new HttpsError('already-exists', 'Student is already a member of this team.');
      }

      const newMembers = [...members, reqData.studentId];
      const newCount = newMembers.length;
      const isNowFull = newCount >= Number(team.capacity);
      let qrCredentialId: string | null = team.qrCredentialId ? String(team.qrCredentialId) : null;

      if (isNowFull && !qrCredentialId) {
        const qrRef = db.collection('qrCredentials').doc();
        qrCredentialId = qrRef.id;
        tx.set(qrRef, {
          teamId: teamSnap.id,
          token: crypto.randomBytes(24).toString('hex'),
          status: 'active',
          createdAt: now,
          revokedAt: null,
        });
      }

      const nextStatus = isNowFull ? 'full' : 'incomplete';
      tx.update(teamRef, {
        memberIds: newMembers,
        memberCount: newCount,
        status: nextStatus,
        qrCredentialId,
        updatedAt: now,
      });
      tx.set(
        db.collection('publicTeams').doc(teamSnap.id),
        {
          name: team.name,
          sportId: team.sportId,
          leaderId: team.leaderId,
          memberCount: newCount,
          capacity: Number(team.capacity || 1),
          status: nextStatus,
          createdAt: team.createdAt || now,
          updatedAt: now,
        },
        { merge: true }
      );
      tx.update(studentRef, { teamId: teamSnap.id, teamRole: 'member' });
      tx.update(reqRef, {
        status: 'approved',
        resolvedAt: now,
        resolvedBy: actorUid,
        updatedAt: now,
      });

      return isNowFull
        ? `${reqData.studentName} approved — team is now full and QR unlocked.`
        : `${reqData.studentName} approved and added to the team.`;
    }

    // Leave approval
    if (!members.includes(reqData.studentId)) {
      throw new HttpsError('failed-precondition', 'Student is no longer in this team.');
    }
    if (reqData.studentId === team.leaderId) {
      throw new HttpsError('failed-precondition', 'Team leader cannot leave while other members remain.');
    }

    const updatedMembers = members.filter((id) => id !== reqData.studentId);
    if (team.qrCredentialId) {
      tx.update(db.collection('qrCredentials').doc(String(team.qrCredentialId)), {
        status: 'revoked',
        revokedAt: now,
      });
    }

    tx.update(teamRef, {
      memberIds: updatedMembers,
      memberCount: updatedMembers.length,
      status: 'incomplete',
      qrCredentialId: null,
      updatedAt: now,
    });
    tx.set(
      db.collection('publicTeams').doc(teamSnap.id),
      {
        name: team.name,
        sportId: team.sportId,
        leaderId: team.leaderId,
        memberCount: updatedMembers.length,
        capacity: Number(team.capacity || 1),
        status: 'incomplete',
        createdAt: team.createdAt || now,
        updatedAt: now,
      },
      { merge: true }
    );
    tx.update(studentRef, { teamId: null, teamRole: null });
    tx.update(reqRef, {
      status: 'approved',
      resolvedAt: now,
      resolvedBy: actorUid,
      updatedAt: now,
    });

    return `Approved leave request for ${reqData.studentName}.`;
  });

  return { success: true, message: resultMessage };
});

export const issueStudentGoodsQRServer = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Authentication required.');
  const uid = request.auth.uid;
  const { goods: rawGoods, purchaseRef, consentForm: rawConsent } = (request.data || {}) as {
    goods?: unknown;
    purchaseRef?: unknown;
    consentForm?: unknown;
  };

  const validatedGoods = validateServerGoodsList(rawGoods);
  const cleanRef = String(purchaseRef || '').trim().slice(0, 80);

  let validatedConsent: Record<string, unknown> | null = null;
  if (rawConsent && typeof rawConsent === 'object') {
    const c = rawConsent as Record<string, unknown>;
    const studentName = String(c.studentName || '').trim().slice(0, 100);
    const studentMobile = normalizeMobile(String(c.studentMobile || ''));
    const studentEmail = normalizeEmail(String(c.studentEmail || ''));
    const rollNumber = normalizeRoll(String(c.rollNumber || ''));
    const fatherMobile = normalizeMobile(String(c.fatherMobile || ''));
    const motherMobile = normalizeMobile(String(c.motherMobile || ''));
    const signatureDataUrl = String(c.signatureDataUrl || '').trim();
    const declarationText = String(c.declarationText || '').trim().slice(0, 500);
    const eventDateOptIn = c.eventDateOptIn === true;

    if (
      !studentName ||
      !/^[6-9]\d{9}$/.test(studentMobile) ||
      !/^[6-9]\d{9}$/.test(fatherMobile) ||
      !/^[6-9]\d{9}$/.test(motherMobile) ||
      !studentEmail ||
      !eventDateOptIn ||
      declarationText.length < 10 ||
      !/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(signatureDataUrl) ||
      signatureDataUrl.length > 220000
    ) {
      throw new HttpsError(
        'invalid-argument',
        'Complete the Consent Form with valid parent contacts, uploaded signature, and consent confirmation checkbox.'
      );
    }

    validatedConsent = {
      studentName,
      studentMobile,
      studentEmail,
      ...(rollNumber ? { rollNumber } : {}),
      fatherMobile,
      motherMobile,
      signatureDataUrl,
      eventDateOptIn: true,
      declarationText,
      submittedAt: FieldValue.serverTimestamp(),
    };
  }

  const result = await db.runTransaction(async (tx) => {
    const studentRef = db.collection('students').doc(uid);
    const sSnap = await tx.get(studentRef);
    if (!sSnap.exists) throw new HttpsError('not-found', 'Student profile not found.');
    const s = sSnap.data()!;
    if (s.status !== 'active') {
      throw new HttpsError('failed-precondition', 'Your student account is inactive.');
    }
    if (s.studentQrCredentialId) {
      throw new HttpsError(
        'already-exists',
        'Your Student & Goods QR Pass has already been issued and is locked.'
      );
    }

    const token = crypto.randomBytes(24).toString('hex');
    const goodsHash = computeServerStudentGoodsHash({
      uid,
      rollNumber: String(s.rollNumber || ''),
      email: String(s.email || ''),
      selectedSport: String(s.selectedSport || ''),
      goods: validatedGoods,
      token,
    });

    const qrRef = db.collection('qrCredentials').doc();
    const now = FieldValue.serverTimestamp();
    tx.set(qrRef, {
      kind: 'student',
      studentId: uid,
      rollNumber: String(s.rollNumber || ''),
      selectedSport: String(s.selectedSport || ''),
      goodsSnapshot: validatedGoods,
      goodsHash,
      purchaseRef: cleanRef,
      token,
      status: 'active',
      createdAt: now,
      revokedAt: null,
      goodsDelivered: false,
    });
    const studentUpdate: Record<string, unknown> = {
      purchasedGoods: validatedGoods,
      goodsPurchaseRef: cleanRef,
      goodsLockedAt: now,
      studentQrCredentialId: qrRef.id,
      studentQrHash: goodsHash,
    };
    if (validatedConsent) {
      studentUpdate.consentForm = validatedConsent;
    }
    tx.update(studentRef, studentUpdate);

    return { credentialId: qrRef.id, hash: goodsHash };
  });

  return result;
});

export const verifyStudentGoodsQRServer = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Authentication required.');
  await assertAdmin(request.auth.uid, request.auth.token);

  const rawInput = String((request.data as Record<string, unknown>)?.rawInput || '').trim();
  if (!rawInput) {
    throw new HttpsError('invalid-argument', 'QR payload, credential ID, or roll number required.');
  }

  let credId = rawInput;
  let payloadUid: string | null = null;
  let payloadHash: string | null = null;

  try {
    const parsed = JSON.parse(rawInput) as Record<string, unknown>;
    if (typeof parsed.credId === 'string') credId = parsed.credId.trim();
    if (typeof parsed.uid === 'string') payloadUid = parsed.uid.trim();
    if (typeof parsed.hash === 'string') payloadHash = parsed.hash.trim();
  } catch {
    // Allow direct credential ID, mobile number, email, or 13-digit roll number
  }

  const normalizedDigits = credId.replace(/\D/g, '').slice(-10);
  const isRollLookup = /^\d{13}$/.test(credId);
  const isMobileLookup = !isRollLookup && /^(?:\+?91[\s-]?)?[6-9]\d{9}$/.test(credId) && /^[6-9]\d{9}$/.test(normalizedDigits);
  const isEmailLookup = !credId.startsWith('{') && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(credId);

  if (isRollLookup || isMobileLookup || isEmailLookup) {
    let rSnap;
    let label = credId;
    if (isRollLookup) {
      rSnap = await db.collection('students').where('rollNumber', '==', credId).limit(1).get();
      label = `roll number ${credId}`;
    } else if (isMobileLookup) {
      rSnap = await db.collection('students').where('mobile', '==', normalizedDigits).limit(1).get();
      label = `mobile number ${normalizedDigits}`;
    } else {
      const cleanEmail = credId.trim().toLowerCase();
      rSnap = await db.collection('students').where('email', '==', cleanEmail).limit(1).get();
      label = `email ${cleanEmail}`;
    }

    if (rSnap.empty) {
      return { valid: false, verificationKind: 'student', statusType: 'invalid', message: `No participant found with ${label}.` };
    }
    const sDoc = rSnap.docs[0];
    const sData = sDoc.data();
    if (!sData.studentQrCredentialId) {
      return {
        valid: false,
        verificationKind: 'student',
        statusType: 'invalid',
        student: serializeStudent(sDoc.id, sData),
        purchasedGoods: Array.isArray(sData.purchasedGoods) ? sData.purchasedGoods : [],
        message: `${sData.name} (${sData.mobile || sData.email}) has not generated a Virtual E-Pass QR yet.`,
      };
    }
    credId = String(sData.studentQrCredentialId);
  }

  if (!credId || credId.includes('/')) {
    return { valid: false, verificationKind: 'student', statusType: 'invalid', message: 'Malformed student QR credential ID.' };
  }

  const credSnap = await db.collection('qrCredentials').doc(credId).get();
  if (!credSnap.exists) {
    return { valid: false, verificationKind: 'student', statusType: 'invalid', message: 'QR credential does not exist.' };
  }
  const cred = credSnap.data()!;
  if (cred.kind !== 'student') {
    throw new HttpsError('invalid-argument', 'Credential is not a student goods QR pass.');
  }

  const targetUid = String(cred.studentId || payloadUid || '');
  const studentSnap = targetUid ? await db.collection('students').doc(targetUid).get() : null;
  if (!studentSnap || !studentSnap.exists) {
    return { valid: false, verificationKind: 'student', statusType: 'invalid', message: 'Associated student profile not found.' };
  }
  const studentData = studentSnap.data()!;
  const teamSnap = studentData.teamId
    ? await db.collection('teams').doc(String(studentData.teamId)).get()
    : null;

  const credGoods = Array.isArray(cred.goodsSnapshot)
    ? (cred.goodsSnapshot as ValidatedServerGood[])
    : [];
  const profileGoods = Array.isArray(studentData.purchasedGoods)
    ? (studentData.purchasedGoods as ValidatedServerGood[])
    : [];

  const expectedHash = computeServerStudentGoodsHash({
    uid: studentSnap.id,
    rollNumber: String(studentData.rollNumber || ''),
    email: String(studentData.email || ''),
    selectedSport: String(studentData.selectedSport || ''),
    goods: credGoods,
    token: String(cred.token || ''),
  });

  const profileMatch =
    (!payloadUid || payloadUid === studentSnap.id) &&
    cred.studentId === studentSnap.id &&
    studentData.studentQrCredentialId === credId &&
    cred.rollNumber === studentData.rollNumber &&
    cred.selectedSport === studentData.selectedSport &&
    studentData.status === 'active';

  const hashMatch =
    expectedHash === cred.goodsHash &&
    studentData.studentQrHash === cred.goodsHash &&
    (!payloadHash || payloadHash === cred.goodsHash);

  const goodsMatch =
    credGoods.length > 0 &&
    JSON.stringify([...credGoods].sort((a, b) => `${a.id}:${a.variant}`.localeCompare(`${b.id}:${b.variant}`))) ===
      JSON.stringify([...profileGoods].sort((a, b) => `${a.id}:${a.variant}`.localeCompare(`${b.id}:${b.variant}`)));

  const isCredentialActive = cred.status === 'active';
  const allMatched = profileMatch && hashMatch && goodsMatch && isCredentialActive;
  const delivered = cred.goodsDelivered === true;
  const deliveredAtMs =
    cred.deliveredAt instanceof Timestamp ? cred.deliveredAt.toMillis() : null;
  const issuedAtMs =
    cred.createdAt instanceof Timestamp ? cred.createdAt.toMillis() : Date.now();

  if (!allMatched) {
    return {
      valid: false,
      verificationKind: 'student',
      statusType: !isCredentialActive ? 'revoked' : 'invalid',
      credentialId: credId,
      student: serializeStudent(studentSnap.id, studentData),
      team: teamSnap?.exists ? serializeTeam(teamSnap.id, teamSnap.data()!) : undefined,
      purchasedGoods: credGoods,
      purchaseRef: String(cred.purchaseRef || studentData.goodsPurchaseRef || ''),
      goodsDelivered: delivered,
      deliveredAtMs,
      crossMatch: { profileMatch, hashMatch, goodsMatch },
      message: !isCredentialActive
        ? 'Student QR credential is revoked.'
        : 'Cross-match integrity failure: QR payload does not match saved student profile or goods.',
    };
  }

  await writeAuditLog(
    request.auth.uid,
    'VERIFY_STUDENT_GOODS_QR',
    `students/${studentSnap.id}`,
    `Server-verified student QR ${credId} (${studentData.rollNumber}) · ${credGoods.length} goods item(s)`
  );

  return {
    valid: true,
    verificationKind: 'student',
    statusType: 'valid',
    credentialId: credId,
    issuedAtMs,
    student: serializeStudent(studentSnap.id, studentData),
    team: teamSnap?.exists ? serializeTeam(teamSnap.id, teamSnap.data()!) : undefined,
    purchasedGoods: credGoods,
    purchaseRef: String(cred.purchaseRef || studentData.goodsPurchaseRef || ''),
    goodsDelivered: delivered,
    deliveredAtMs,
    crossMatch: { profileMatch, hashMatch, goodsMatch },
    alreadyCheckedIn: delivered,
    checkedInAtMs: deliveredAtMs,
    message: delivered
      ? `Cross-match verified for ${studentData.name} — goods already handed over earlier.`
      : `Cross-match verified: profile, cryptographic hash & ${credGoods.length} purchased item(s) match.`,
  };
});

export const markStudentGoodsDeliveredServer = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Authentication required.');
  await assertAdmin(request.auth.uid, request.auth.token);

  const credId = String((request.data as Record<string, unknown>)?.credId || '').trim();
  if (!credId || credId.includes('/')) {
    throw new HttpsError('invalid-argument', 'Valid student QR credential ID required.');
  }

  const out = await db.runTransaction(async (tx) => {
    const credRef = db.collection('qrCredentials').doc(credId);
    const credSnap = await tx.get(credRef);
    if (!credSnap.exists) throw new HttpsError('not-found', 'Student QR credential not found.');
    const cred = credSnap.data()!;
    if (cred.kind !== 'student') {
      throw new HttpsError('invalid-argument', 'Not a student goods credential.');
    }
    if (cred.status !== 'active') {
      throw new HttpsError('failed-precondition', 'Cannot deliver against a revoked QR credential.');
    }
    if (cred.goodsDelivered === true) {
      const existingAt =
        cred.deliveredAt instanceof Timestamp ? cred.deliveredAt.toMillis() : Date.now();
      return { studentId: String(cred.studentId), alreadyDelivered: true, deliveredAtMs: existingAt };
    }

    const studentRef = db.collection('students').doc(String(cred.studentId));
    const sSnap = await tx.get(studentRef);
    if (!sSnap.exists) throw new HttpsError('not-found', 'Student profile missing.');

    const now = FieldValue.serverTimestamp();
    tx.update(credRef, {
      goodsDelivered: true,
      deliveredAt: now,
      deliveredBy: request.auth!.uid,
    });
    tx.update(studentRef, {
      goodsDelivered: true,
      goodsDeliveredAt: now,
    });
    return { studentId: String(cred.studentId), alreadyDelivered: false, deliveredAtMs: Date.now() };
  });

  if (!out.alreadyDelivered) {
    await writeAuditLog(
      request.auth.uid,
      'DELIVER_STUDENT_GOODS',
      `students/${out.studentId}`,
      `Server-confirmed purchased goods handover for credential ${credId}`
    );
  }

  return out;
});

export const adminCorrectStudentGoodsServer = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Authentication required.');
  await assertAdmin(request.auth.uid, request.auth.token);

  const { uid, goods: rawGoods, purchaseRef, reason } = (request.data || {}) as {
    uid?: unknown;
    goods?: unknown;
    purchaseRef?: unknown;
    reason?: unknown;
  };
  const targetUid = String(uid || '').trim();
  const cleanReason = String(reason || '').trim().slice(0, 300);
  if (!targetUid || targetUid.includes('/')) {
    throw new HttpsError('invalid-argument', 'Valid student UID is required.');
  }
  if (cleanReason.length < 5) {
    throw new HttpsError(
      'invalid-argument',
      'A clear audit reason (minimum 5 characters) is required for goods correction.'
    );
  }

  const validatedGoods = validateServerGoodsList(rawGoods);
  const cleanRef = String(purchaseRef || '').trim().slice(0, 80);

  const outcome = await db.runTransaction(async (tx) => {
    const studentRef = db.collection('students').doc(targetUid);
    const sSnap = await tx.get(studentRef);
    if (!sSnap.exists) throw new HttpsError('not-found', 'Student record not found.');
    const s = sSnap.data()!;
    const oldCredId = s.studentQrCredentialId ? String(s.studentQrCredentialId) : null;
    const oldSnap = oldCredId ? await tx.get(db.collection('qrCredentials').doc(oldCredId)) : null;

    const now = FieldValue.serverTimestamp();
    if (oldCredId && oldSnap?.exists && oldSnap.data()?.status === 'active') {
      tx.update(db.collection('qrCredentials').doc(oldCredId), {
        status: 'revoked',
        revokedAt: now,
      });
    }

    const token = crypto.randomBytes(24).toString('hex');
    const goodsHash = computeServerStudentGoodsHash({
      uid: targetUid,
      rollNumber: String(s.rollNumber || ''),
      email: String(s.email || ''),
      selectedSport: String(s.selectedSport || ''),
      goods: validatedGoods,
      token,
    });

    const nextQrRef = db.collection('qrCredentials').doc();
    tx.set(nextQrRef, {
      kind: 'student',
      studentId: targetUid,
      rollNumber: String(s.rollNumber || ''),
      selectedSport: String(s.selectedSport || ''),
      goodsSnapshot: validatedGoods,
      goodsHash,
      purchaseRef: cleanRef,
      token,
      status: 'active',
      createdAt: now,
      revokedAt: null,
      goodsDelivered: false,
    });

    tx.update(studentRef, {
      purchasedGoods: validatedGoods,
      goodsPurchaseRef: cleanRef,
      goodsLockedAt: now,
      studentQrCredentialId: nextQrRef.id,
      studentQrHash: goodsHash,
      goodsDelivered: false,
      goodsDeliveredAt: null,
    });

    return {
      previousCredentialId: oldCredId,
      credentialId: nextQrRef.id,
      hash: goodsHash,
      rollNumber: String(s.rollNumber || ''),
    };
  });

  await writeAuditLog(
    request.auth.uid,
    'CORRECT_STUDENT_GOODS_QR',
    `students/${targetUid}`,
    `Corrected goods order (${outcome.rollNumber}) · Revoked ${
      outcome.previousCredentialId || 'none'
    } -> Issued ${outcome.credentialId} · Items: ${validatedGoods
      .map((g) => `${g.id}(${g.variant})x${g.quantity}`)
      .join(', ')} · Reason: ${cleanReason}`
  );

  return outcome;
});

export const generateReportBatchServer = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Authentication required.');
  await assertAdmin(request.auth.uid, request.auth.token);

  const { collectionName, pageSize, cursorId, sportId, status, action } = (request.data || {}) as {
    collectionName?: unknown;
    pageSize?: unknown;
    cursorId?: unknown;
    sportId?: unknown;
    status?: unknown;
    action?: unknown;
  };

  const target = String(collectionName || 'students');
  if (target !== 'students' && target !== 'teams' && target !== 'auditLogs') {
    throw new HttpsError('invalid-argument', 'Unsupported report collection requested.');
  }

  const safeLimit = Math.min(500, Math.max(10, Math.trunc(Number(pageSize) || 250)));
  const cleanSport = typeof sportId === 'string' && sportId !== 'all' ? sportId.trim() : '';
  const cleanStatus = typeof status === 'string' && status !== 'all' ? status.trim() : '';
  const cleanAction = typeof action === 'string' && action !== 'all' ? action.trim() : '';
  const cleanCursor = typeof cursorId === 'string' && cursorId && !cursorId.includes('/') ? cursorId.trim() : '';

  const baseCol = db.collection(target);
  let queryRef: FirebaseFirestore.Query = baseCol;

  if (target === 'students') {
    if (cleanSport) queryRef = queryRef.where('selectedSport', '==', cleanSport);
    if (cleanStatus) queryRef = queryRef.where('status', '==', cleanStatus);
    queryRef = queryRef.orderBy('registrationDate', 'desc');
  } else if (target === 'teams') {
    if (cleanSport) queryRef = queryRef.where('sportId', '==', cleanSport);
    if (cleanStatus) queryRef = queryRef.where('status', '==', cleanStatus);
    queryRef = queryRef.orderBy('createdAt', 'desc');
  } else {
    if (cleanAction) queryRef = queryRef.where('action', '==', cleanAction);
    queryRef = queryRef.orderBy('timestamp', 'desc');
  }

  if (cleanCursor) {
    const cursorSnap = await baseCol.doc(cleanCursor).get();
    if (cursorSnap.exists) {
      queryRef = queryRef.startAfter(cursorSnap);
    }
  }

  const snap = await queryRef.limit(safeLimit + 1).get();
  const hasMore = snap.docs.length > safeLimit;
  const pageDocs = hasMore ? snap.docs.slice(0, safeLimit) : snap.docs;
  const nextCursorId = hasMore && pageDocs.length > 0 ? pageDocs[pageDocs.length - 1].id : null;

  const records = pageDocs.map((d) => {
    const data = d.data();
    if (target === 'students') return serializeStudent(d.id, data);
    if (target === 'teams') return serializeTeam(d.id, data);
    const ts = data.timestamp instanceof Timestamp ? data.timestamp.toMillis() : Date.now();
    return {
      id: d.id,
      actorId: String(data.actorId || ''),
      action: String(data.action || ''),
      target: String(data.target || ''),
      summary: String(data.summary || ''),
      timestampMs: ts,
    };
  });

  return { records, nextCursorId, hasMore };
});
