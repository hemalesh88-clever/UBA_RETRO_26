import { auth, db, functions, useCloudFunctions } from '../lib/firebase';
import {
  extractFirebaseErrorCode,
  formatFirestoreActionError,
  reportClientError,
} from './telemetry';
import { httpsCallable } from 'firebase/functions';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  runTransaction,
  serverTimestamp,
  Timestamp,
  writeBatch,
  onSnapshot,
  type QueryDocumentSnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  DEFAULT_AUTHORIZED_DOMAINS,
  INITIAL_SPORTS,
  type StudentProfile,
  type SportData,
  type TeamData,
  type PublicTeamData,
  type TeamRequestData,
  type EventSettings,
  type AdminUserRecord,
  type AuditLogRecord,
  type ConsentFormRecord,
  type PurchasedGoodItem,
} from '../store/appStore';
import {
  computeStudentGoodsHash,
  formatGoodsSummary,
  normalizePurchasedGoods,
  validatePurchasedGoodsSelection,
} from '../data/officialGoods';
import {
  EVENT_COUNTDOWN_TARGET_IST,
  EVENT_DATE_ISO,
  RETRO_OFFICIAL_IDENTITY,
} from '../data/officialProgramme';
import {
  EXCLUDED_LEGACY_SPORT_IDS,
  OFFICIAL_ACTIVE_SPORT_IDS,
  OFFICIAL_SPORTS,
} from '../data/officialSports';
import {
  nanoid,
  normalizeEmail,
  normalizeMobile,
  normalizeOfficialEventTitle,
  normalizeRollNumber,
} from '../utils/helpers';

// ─── Concurrency, Caching & Transaction Resilience Helpers (1,000+ Users) ────

const TRANSIENT_CODES = new Set([
  'aborted',
  'unavailable',
  'deadline-exceeded',
  'resource-exhausted',
]);

function isTransientFirestoreError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = 'code' in err && typeof err.code === 'string' ? err.code : '';
  return TRANSIENT_CODES.has(code) || code.endsWith('/aborted') || code.endsWith('/unavailable');
}

async function runTxWithRetry<T>(
  updateFn: (tx: import('firebase/firestore').Transaction) => Promise<T>,
  maxAttempts = 4
): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('You appear offline. Reconnect to Wi-Fi or mobile data and retry.');
  }
  let lastErr: unknown;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      return await runTransaction(db, updateFn);
    } catch (err) {
      lastErr = err;
      if (attempt < maxAttempts - 1 && isTransientFirestoreError(err)) {
        const delayMs =
          Math.min(1200, 100 * 2 ** attempt) + Math.floor(Math.random() * 140);
        await new Promise((r) => setTimeout(r, delayMs));
        continue;
      }
      const code = extractFirebaseErrorCode(err);
      if (code) {
        reportClientError('firestore.transaction', err);
        const mapped = new Error(
          formatFirestoreActionError(err, 'Database transaction failed. Please retry.')
        ) as Error & { code?: string };
        mapped.code = code;
        throw mapped;
      }
      throw err;
    }
  }
  throw lastErr;
}

const PUBLIC_TTL_MS = 10 * 60 * 1000;
const TEAM_CACHE_TTL_MS = 30_000;
const ADMIN_CACHE_TTL_MS = 60_000;
const PUBLIC_CACHE_TS_KEY = 'retro_public_cache_ts_v1';
const SETTINGS_STORAGE_KEY = 'retro_settings_cache_v2';
const SPORTS_STORAGE_KEY = 'retro_sports_cache_v2';

let settingsCache: { data: EventSettings; expiresAt: number } | null = null;
let inflightSettingsPromise: Promise<EventSettings> | null = null;

let sportsCache: { data: SportData[]; expiresAt: number } | null = null;
let inflightSportsPromise: Promise<SportData[]> | null = null;

let teamsAllCache: { data: TeamData[]; expiresAt: number } | null = null;
let inflightTeamsAllPromise: Promise<TeamData[]> | null = null;
const teamsBySportCache = new Map<string, { data: TeamData[]; expiresAt: number }>();
const inflightTeamsBySportPromises = new Map<string, Promise<TeamData[]>>();

let publicTeamsAllCache: { data: PublicTeamData[]; expiresAt: number } | null = null;
let inflightPublicTeamsAllPromise: Promise<PublicTeamData[]> | null = null;
const publicTeamsBySportCache = new Map<string, { data: PublicTeamData[]; expiresAt: number }>();
const inflightPublicTeamsBySportPromises = new Map<string, Promise<PublicTeamData[]>>();

let studentsAllCache: {
  pageSize: number;
  docs: QueryDocumentSnapshot[];
  students: StudentProfile[];
  expiresAt: number;
} | null = null;
let inflightStudentsPromise: {
  pageSize: number;
  promise: Promise<{ docs: QueryDocumentSnapshot[]; students: StudentProfile[] }>;
} | null = null;

let auditLogsCache: { max: number; data: AuditLogRecord[]; expiresAt: number } | null = null;
let inflightAuditLogsPromise: { max: number; promise: Promise<AuditLogRecord[]> } | null = null;

function readLocalCacheWithTtl<T>(key: string): T | null {
  try {
    const tsRaw = localStorage.getItem(`${PUBLIC_CACHE_TS_KEY}_${key}`);
    const ts = tsRaw ? Number(tsRaw) : 0;
    if (!ts || Date.now() > ts) return null;
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeLocalCacheTtl<T>(key: string, data: T) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
    localStorage.setItem(`${PUBLIC_CACHE_TS_KEY}_${key}`, String(Date.now() + PUBLIC_TTL_MS));
  } catch {
    // Ignore storage quota errors
  }
}

function invalidatePublicConfigCache() {
  settingsCache = null;
  sportsCache = null;
  try {
    localStorage.removeItem(`${PUBLIC_CACHE_TS_KEY}_${SETTINGS_STORAGE_KEY}`);
    localStorage.removeItem(`${PUBLIC_CACHE_TS_KEY}_${SPORTS_STORAGE_KEY}`);
  } catch {
    // Ignore storage errors
  }
}

function invalidateStudentReadCaches() {
  studentsAllCache = null;
  inflightStudentsPromise = null;
}

function invalidateAuditLogCaches() {
  auditLogsCache = null;
  inflightAuditLogsPromise = null;
}

function invalidateTeamReadCaches() {
  teamsAllCache = null;
  inflightTeamsAllPromise = null;
  teamsBySportCache.clear();
  inflightTeamsBySportPromises.clear();
  publicTeamsAllCache = null;
  inflightPublicTeamsAllPromise = null;
  publicTeamsBySportCache.clear();
  inflightPublicTeamsBySportPromises.clear();
  invalidateStudentReadCaches();
}

// ─── Single-Session Enforcement (Spark-Compatible Multi-Login Guard) ─────────

const LOCAL_SESSION_PREFIX = 'retro_active_session_v1_';

export function getLocalSessionId(uid: string): string | null {
  try {
    return localStorage.getItem(`${LOCAL_SESSION_PREFIX}${uid}`);
  } catch {
    return null;
  }
}

export function clearLocalSessionId(uid?: string | null): void {
  try {
    if (uid) {
      localStorage.removeItem(`${LOCAL_SESSION_PREFIX}${uid}`);
    }
  } catch {
    // Ignore storage access errors
  }
}

function generateSessionToken(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${nanoid(24)}-${Date.now()}`;
}

export async function claimSingleSession(uid: string): Promise<string> {
  const nextId = generateSessionToken();
  try {
    localStorage.setItem(`${LOCAL_SESSION_PREFIX}${uid}`, nextId);
  } catch {
    // Ignore storage quota errors
  }
  await setDoc(doc(db, 'userSessions', uid), {
    activeSessionId: nextId,
    updatedAt: serverTimestamp(),
  });
  return nextId;
}

export function subscribeSingleSession(
  uid: string,
  onConflict: () => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'userSessions', uid),
    (snap) => {
      if (!snap.exists()) return;
      const serverSessionId = String(snap.data()?.activeSessionId || '');
      const localSessionId = getLocalSessionId(uid);
      if (serverSessionId && localSessionId && serverSessionId !== localSessionId) {
        onConflict();
      }
    },
    () => {
      // Ignore transient offline listener errors
    }
  );
}

export async function verifySingleSessionOnServer(uid: string): Promise<boolean> {
  const localSessionId = getLocalSessionId(uid);
  if (!localSessionId) return true;
  try {
    const snap = await getDocFromServer(doc(db, 'userSessions', uid));
    if (!snap.exists()) return true;
    const serverSessionId = String(snap.data()?.activeSessionId || '');
    return !serverSessionId || serverSessionId === localSessionId;
  } catch {
    // Keep user active if offline or server unreachable momentarily
    return true;
  }
}

async function callServerFn<TReq, TRes>(name: string, payload: TReq): Promise<TRes> {
  try {
    const callable = httpsCallable<TReq, TRes>(functions, name);
    const res = await callable(payload);
    return res.data;
  } catch (err: unknown) {
    if (err && typeof err === 'object' && 'message' in err && typeof err.message === 'string') {
      throw new Error(err.message.replace(/^Firebase:\s*/i, '').trim() || 'Server operation failed.');
    }
    throw new Error('Server operation failed.');
  }
}

// ─── Unique Student Registry Helpers ─────────────────────────────────────────

function lockId(type: 'mobile' | 'roll' | 'email', raw: string): string {
  const clean =
    type === 'mobile'
      ? normalizeMobile(raw)
      : type === 'roll'
      ? normalizeRollNumber(raw)
      : normalizeEmail(raw);
  return `${type}_${clean}`;
}

export async function checkStudentLockExists(
  type: 'mobile' | 'roll' | 'email',
  value: string
): Promise<boolean> {
  const snap = await getDoc(doc(db, 'studentUniqueLocks', lockId(type, value)));
  return snap.exists();
}

export async function getStudentLockOwnerUid(
  type: 'mobile' | 'roll' | 'email',
  value: string
): Promise<string | null> {
  const ref = doc(db, 'studentUniqueLocks', lockId(type, value));
  try {
    const serverSnap = await getDocFromServer(ref);
    return serverSnap.exists() ? String(serverSnap.data()?.uid || '') || null : null;
  } catch (err: unknown) {
    const code = extractFirebaseErrorCode(err);
    if (code === 'unavailable' || code === 'failed-precondition') {
      const cachedSnap = await getDoc(ref);
      return cachedSnap.exists() ? String(cachedSnap.data()?.uid || '') || null : null;
    }
    throw err;
  }
}

export async function getStudentEmailLockUid(email: string): Promise<string | null> {
  const cleanEmail = normalizeEmail(email);
  if (!cleanEmail) return null;
  return getStudentLockOwnerUid('email', cleanEmail);
}

export async function createStudentProfileAtomically(
  uid: string,
  data: {
    name: string;
    email: string;
    mobile?: string;
    className?: string;
    department?: string;
    section?: string;
    rollNumber?: string;
    selectedSport?: string;
    teamId?: null;
    teamRole?: null;
    extraFields?: Record<string, string>;
  }
): Promise<void> {
  const mobile = normalizeMobile(data.mobile || '');
  const email = normalizeEmail(data.email);
  const rollNumber = data.rollNumber ? normalizeRollNumber(data.rollNumber) : '';
  const cleanName = (data.name || 'Participant').trim().slice(0, 100) || 'Participant';

  if (mobile && !/^[6-9]\d{9}$/.test(mobile)) {
    throw new Error('Mobile number must be a valid 10-digit Indian number.');
  }
  if (rollNumber && !/^\d{13}$/.test(rollNumber)) {
    throw new Error('Roll number must be an exact 13-digit numeric integer (0-9 only).');
  }

  const cleanSport = (data.selectedSport || '').trim();
  const mobileLockRef = mobile ? doc(db, 'studentUniqueLocks', lockId('mobile', mobile)) : null;
  const rollLockRef = rollNumber ? doc(db, 'studentUniqueLocks', lockId('roll', rollNumber)) : null;
  const emailLockRef = doc(db, 'studentUniqueLocks', lockId('email', email));
  const studentRef = doc(db, 'students', uid);
  const sportRef = cleanSport ? doc(db, 'sports', cleanSport) : null;
  const hasSeededSports = sportRef
    ? !(await getDocs(query(collection(db, 'sports'), limit(1)))).empty
    : false;

  let conflictLock: { mobile?: boolean; roll?: boolean; email?: boolean } = {};
  try {
    await runTxWithRetry(async (tx) => {
      const [existingStudent, mSnap, rSnap, eSnap, sportSnap] = await Promise.all([
        tx.get(studentRef),
        mobileLockRef ? tx.get(mobileLockRef) : Promise.resolve(null),
        rollLockRef ? tx.get(rollLockRef) : Promise.resolve(null),
        tx.get(emailLockRef),
        sportRef ? tx.get(sportRef) : Promise.resolve(null),
      ]);

      if (existingStudent.exists()) {
        throw new Error('Participant profile already exists for this account.');
      }

      conflictLock = {
        mobile: Boolean(mSnap && mSnap.exists() && mSnap.data()?.uid !== uid),
        roll: Boolean(rSnap && rSnap.exists() && rSnap.data()?.uid !== uid),
        email: eSnap.exists() && eSnap.data()?.uid !== uid,
      };

      if (cleanSport) {
        if (!OFFICIAL_ACTIVE_SPORT_IDS.has(cleanSport)) {
          throw new Error('Selected sport is not part of the active five-sport catalogue.');
        }
        if (sportSnap && sportSnap.exists()) {
          if (sportSnap.data().active === false) {
            throw new Error(`"${sportSnap.data().name || cleanSport}" is currently inactive or unavailable.`);
          }
        } else if (hasSeededSports) {
          throw new Error('Selected sport does not exist or is currently unavailable.');
        }
      }

      if (mobileLockRef) {
        tx.set(mobileLockRef, { uid, type: 'mobile', createdAt: serverTimestamp() });
      }
      if (rollLockRef) {
        tx.set(rollLockRef, { uid, type: 'roll', createdAt: serverTimestamp() });
      }
      tx.set(emailLockRef, { uid, type: 'email', createdAt: serverTimestamp() });

      const profileDoc: Record<string, unknown> = {
        uid,
        name: cleanName,
        mobile,
        email,
        selectedSport: cleanSport,
        teamId: null,
        teamRole: null,
        status: 'active',
        registrationDate: serverTimestamp(),
      };
      if (rollNumber) profileDoc.rollNumber = rollNumber;
      if (data.className?.trim()) profileDoc.className = data.className.trim().slice(0, 50);
      if (data.department?.trim()) profileDoc.department = data.department.trim().slice(0, 60);
      if (data.section?.trim()) profileDoc.section = data.section.trim().slice(0, 20);
      if (data.extraFields && Object.keys(data.extraFields).length > 0) {
        profileDoc.extraFields = data.extraFields;
      }

      tx.set(studentRef, profileDoc);
    });
  } catch (err: unknown) {
    const code = extractFirebaseErrorCode(err);
    if (code === 'permission-denied') {
      if (conflictLock.email) {
        throw new Error('This email address is already registered.');
      }
      if (conflictLock.roll) {
        throw new Error('This roll number is already registered.');
      }
      if (conflictLock.mobile) {
        throw new Error('This mobile number is already registered.');
      }
    }
    throw err;
  }
  invalidateStudentReadCaches();
}

export async function updateOwnParticipantProfile(
  uid: string,
  updates: { name: string; mobile: string }
): Promise<StudentProfile> {
  const cleanName = updates.name.trim().slice(0, 100);
  const nextMobile = normalizeMobile(updates.mobile || '');

  if (cleanName.length < 2) {
    throw new Error('Full Name must be at least 2 characters.');
  }
  if (!/^[6-9]\d{9}$/.test(nextMobile)) {
    throw new Error('Enter a valid 10-digit Indian mobile number starting with 6–9.');
  }

  let conflictMobile = false;
  try {
    await runTxWithRetry(async (tx) => {
      const studentRef = doc(db, 'students', uid);
      const sSnap = await tx.get(studentRef);
      if (!sSnap.exists()) {
        throw new Error('Participant profile not found.');
      }
      const existing = sSnap.data();
      const prevMobile = normalizeMobile(String(existing.mobile || ''));
      const mobileChanged = nextMobile !== prevMobile;

      const nextMobileLockRef = mobileChanged
        ? doc(db, 'studentUniqueLocks', lockId('mobile', nextMobile))
        : null;
      const prevMobileLockRef =
        mobileChanged && prevMobile.length === 10
          ? doc(db, 'studentUniqueLocks', lockId('mobile', prevMobile))
          : null;

      const [nextLockSnap, prevLockSnap] = await Promise.all([
        nextMobileLockRef ? tx.get(nextMobileLockRef) : Promise.resolve(null),
        prevMobileLockRef ? tx.get(prevMobileLockRef) : Promise.resolve(null),
      ]);

      conflictMobile = Boolean(
        nextLockSnap && nextLockSnap.exists() && nextLockSnap.data()?.uid !== uid
      );

      if (conflictMobile) {
        throw new Error('This phone number is already linked to another participant.');
      }

      if (prevMobileLockRef && prevLockSnap?.exists() && prevLockSnap.data()?.uid === uid) {
        tx.delete(prevMobileLockRef);
      }
      if (nextMobileLockRef) {
        tx.set(nextMobileLockRef, { uid, type: 'mobile', createdAt: serverTimestamp() });
      }

      tx.update(studentRef, {
        name: cleanName,
        mobile: nextMobile,
      });
    });
  } catch (err: unknown) {
    const code = extractFirebaseErrorCode(err);
    if (code === 'permission-denied' && conflictMobile) {
      throw new Error('This phone number is already linked to another participant.');
    }
    throw err;
  }

  invalidateStudentReadCaches();
  const refreshed = await getStudentProfile(uid);
  if (!refreshed) {
    throw new Error('Updated profile could not be reloaded.');
  }
  return refreshed;
}

// ─── Students ────────────────────────────────────────────────────────────────

function mapStudentDoc(id: string, data: Record<string, unknown>): StudentProfile {
  const rawConsent = data.consentForm as Record<string, unknown> | null | undefined;
  const mappedConsent: ConsentFormRecord | null | undefined =
    rawConsent && typeof rawConsent === 'object'
      ? {
          studentName: String(rawConsent.studentName || ''),
          studentMobile: String(rawConsent.studentMobile || ''),
          studentEmail: String(rawConsent.studentEmail || ''),
          rollNumber: String(rawConsent.rollNumber || ''),
          fatherMobile: String(rawConsent.fatherMobile || ''),
          motherMobile: String(rawConsent.motherMobile || ''),
          signatureDataUrl: String(rawConsent.signatureDataUrl || ''),
          eventDateOptIn: rawConsent.eventDateOptIn === true,
          declarationText: String(rawConsent.declarationText || ''),
          submittedAt: (rawConsent.submittedAt as Timestamp)?.toDate?.() || null,
        }
      : undefined;

  return {
    ...data,
    uid: id,
    registrationDate: (data.registrationDate as Timestamp)?.toDate?.() || new Date(),
    goodsLockedAt: (data.goodsLockedAt as Timestamp)?.toDate?.() || null,
    goodsDeliveredAt: (data.goodsDeliveredAt as Timestamp)?.toDate?.() || null,
    goodsDelivered: data.goodsDelivered === true,
    purchasedGoods: Array.isArray(data.purchasedGoods)
      ? (data.purchasedGoods as PurchasedGoodItem[])
      : undefined,
    consentForm: mappedConsent ?? null,
  } as StudentProfile;
}

export async function getStudentProfile(
  uid: string,
  emailHint?: string | null
): Promise<StudentProfile | null> {
  const ref = doc(db, 'students', uid);
  try {
    const serverSnap = await getDocFromServer(ref);
    if (serverSnap.exists()) {
      return mapStudentDoc(serverSnap.id, serverSnap.data());
    }
  } catch (err: unknown) {
    const code = extractFirebaseErrorCode(err);
    if (code === 'unavailable' || code === 'failed-precondition') {
      const cachedSnap = await getDoc(ref);
      if (cachedSnap.exists()) {
        return mapStudentDoc(cachedSnap.id, cachedSnap.data());
      }
    }
    throw err;
  }

  const cleanEmail = normalizeEmail(emailHint || auth.currentUser?.email || '');
  if (cleanEmail) {
    const lockUid = await getStudentEmailLockUid(cleanEmail).catch(() => null);
    if (lockUid && lockUid !== uid) {
      try {
        const lockStudentSnap = await getDocFromServer(doc(db, 'students', lockUid));
        if (lockStudentSnap.exists()) {
          return mapStudentDoc(lockStudentSnap.id, lockStudentSnap.data());
        }
      } catch {
        // Ignore if email is not verified yet or inaccessible
      }
    }

    try {
      const emailSnap = await getDocs(
        query(collection(db, 'students'), where('email', '==', cleanEmail), limit(1))
      );
      if (!emailSnap.empty) {
        return mapStudentDoc(emailSnap.docs[0].id, emailSnap.docs[0].data());
      }
    } catch {
      // Unverified email/password callers cannot list; direct UID lookup still applies
    }
  }

  return null;
}

export function subscribeStudentProfile(
  uid: string,
  cb: (profile: StudentProfile | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'students', uid),
    (snap) => {
      if (!snap.exists()) {
        if (!snap.metadata.fromCache) {
          cb(null);
        }
        return;
      }
      cb(mapStudentDoc(snap.id, snap.data()));
    },
    (error) => {
      console.warn('Student profile listener failed:', error);
      onError?.(error);
    }
  );
}

export interface ConsentFormSubmission {
  studentName: string;
  studentMobile: string;
  studentEmail: string;
  rollNumber?: string;
  fatherMobile: string;
  motherMobile: string;
  signatureDataUrl: string;
  eventDateOptIn: boolean;
  declarationText: string;
}

export async function issueImmutableStudentGoodsQR(
  uid: string,
  rawGoods: PurchasedGoodItem[],
  purchaseRef = '',
  consentForm?: ConsentFormSubmission
): Promise<{ credentialId: string; hash: string }> {
  const goods = validatePurchasedGoodsSelection(rawGoods);
  const cleanRef = purchaseRef.trim().slice(0, 80);

  if (consentForm) {
    const cleanFather = normalizeMobile(consentForm.fatherMobile);
    const cleanMother = normalizeMobile(consentForm.motherMobile);
    if (!/^[6-9]\d{9}$/.test(cleanFather)) {
      throw new Error("Enter a valid 10-digit Father's mobile number starting with 6–9.");
    }
    if (!/^[6-9]\d{9}$/.test(cleanMother)) {
      throw new Error("Enter a valid 10-digit Mother's mobile number starting with 6–9.");
    }
    if (!consentForm.signatureDataUrl?.startsWith('data:image/')) {
      throw new Error('Please upload your signature image in the Consent Form.');
    }
    if (!consentForm.eventDateOptIn) {
      throw new Error('Please tick the Consent confirmation checkbox.');
    }
  }

  const normalizedConsent = consentForm
    ? {
        studentName: consentForm.studentName.trim().slice(0, 100),
        studentMobile: normalizeMobile(consentForm.studentMobile),
        studentEmail: normalizeEmail(consentForm.studentEmail),
        ...(consentForm.rollNumber ? { rollNumber: normalizeRollNumber(consentForm.rollNumber) } : {}),
        fatherMobile: normalizeMobile(consentForm.fatherMobile),
        motherMobile: normalizeMobile(consentForm.motherMobile),
        signatureDataUrl: consentForm.signatureDataUrl.trim(),
        eventDateOptIn: true,
        declarationText: consentForm.declarationText.trim().slice(0, 500),
      }
    : undefined;

  if (useCloudFunctions) {
    const res = await callServerFn<
      {
        goods: PurchasedGoodItem[];
        purchaseRef: string;
        consentForm?: ConsentFormSubmission;
      },
      { credentialId: string; hash: string }
    >('issueStudentGoodsQRServer', {
      goods,
      purchaseRef: cleanRef,
      ...(normalizedConsent ? { consentForm: normalizedConsent } : {}),
    });
    invalidateStudentReadCaches();
    return res;
  }

  await auth.currentUser?.getIdToken().catch(() => null);
  const currentStudent = await getStudentProfile(uid);
  if (!currentStudent) throw new Error('Student profile not found.');
  if (currentStudent.studentQrCredentialId) {
    throw new Error('Your unique Student + Goods QR Pass is already issued and permanently locked.');
  }

  const token = nanoid(32);
  const goodsHash = await computeStudentGoodsHash({
    uid: currentStudent.uid,
    rollNumber: currentStudent.rollNumber || '',
    email: currentStudent.email,
    selectedSport: currentStudent.selectedSport,
    goods,
    token,
  });

  const credId = await runTxWithRetry(async (tx) => {
    const studentRef = doc(db, 'students', currentStudent.uid);
    const sSnap = await tx.get(studentRef);
    if (!sSnap.exists()) throw new Error('Student profile not found.');
    const sData = sSnap.data();
    if (sData.status !== 'active') throw new Error('Your student account is not active.');
    if (sData.studentQrCredentialId) {
      throw new Error('Student QR Pass is already locked and cannot be regenerated or modified.');
    }

    const qrRef = doc(collection(db, 'qrCredentials'));
    tx.set(qrRef, {
      kind: 'student',
      studentId: currentStudent.uid,
      rollNumber: sData.rollNumber || '',
      selectedSport: sData.selectedSport,
      goodsSnapshot: goods,
      goodsHash,
      purchaseRef: cleanRef,
      token,
      status: 'active',
      createdAt: serverTimestamp(),
      revokedAt: null,
      goodsDelivered: false,
    });

    const studentUpdate: Record<string, unknown> = {
      purchasedGoods: goods,
      goodsPurchaseRef: cleanRef,
      goodsLockedAt: serverTimestamp(),
      studentQrCredentialId: qrRef.id,
      studentQrHash: goodsHash,
    };
    if (normalizedConsent) {
      studentUpdate.consentForm = {
        ...normalizedConsent,
        submittedAt: serverTimestamp(),
      };
    }

    tx.update(studentRef, studentUpdate);

    return qrRef.id;
  });

  invalidateStudentReadCaches();
  return { credentialId: credId, hash: goodsHash };
}

export async function adminCorrectStudentGoodsOrder(
  uid: string,
  rawGoods: PurchasedGoodItem[],
  purchaseRef: string,
  reason: string,
  actorId?: string
): Promise<{ previousCredentialId: string | null; credentialId: string; hash: string }> {
  const goods = validatePurchasedGoodsSelection(rawGoods);
  const cleanRef = purchaseRef.trim().slice(0, 80);
  const cleanReason = reason.trim().slice(0, 300);
  if (cleanReason.length < 5) {
    throw new Error('Provide an audit reason of at least 5 characters before correcting goods.');
  }

  if (useCloudFunctions) {
    const res = await callServerFn<
      { uid: string; goods: PurchasedGoodItem[]; purchaseRef: string; reason: string },
      { previousCredentialId: string | null; credentialId: string; hash: string }
    >('adminCorrectStudentGoodsServer', {
      uid,
      goods,
      purchaseRef: cleanRef,
      reason: cleanReason,
    });
    invalidateStudentReadCaches();
    invalidateAuditLogCaches();
    return res;
  }

  const currentStudent = await getStudentProfile(uid);
  if (!currentStudent) throw new Error('Student profile not found.');

  const token = nanoid(32);
  const goodsHash = await computeStudentGoodsHash({
    uid: currentStudent.uid,
    rollNumber: currentStudent.rollNumber || '',
    email: currentStudent.email,
    selectedSport: currentStudent.selectedSport,
    goods,
    token,
  });

  const outcome = await runTxWithRetry(async (tx) => {
    const studentRef = doc(db, 'students', uid);
    const sSnap = await tx.get(studentRef);
    if (!sSnap.exists()) throw new Error('Student profile not found.');
    const sData = sSnap.data();
    const oldCredId = sData.studentQrCredentialId ? String(sData.studentQrCredentialId) : null;
    const oldSnap = oldCredId ? await tx.get(doc(db, 'qrCredentials', oldCredId)) : null;

    if (oldCredId && oldSnap?.exists() && oldSnap.data()?.status === 'active') {
      tx.update(doc(db, 'qrCredentials', oldCredId), {
        status: 'revoked',
        revokedAt: serverTimestamp(),
      });
    }

    const nextQrRef = doc(collection(db, 'qrCredentials'));
    tx.set(nextQrRef, {
      kind: 'student',
      studentId: uid,
      rollNumber: sData.rollNumber || '',
      selectedSport: sData.selectedSport,
      goodsSnapshot: goods,
      goodsHash,
      purchaseRef: cleanRef,
      token,
      status: 'active',
      createdAt: serverTimestamp(),
      revokedAt: null,
      goodsDelivered: false,
    });

    tx.update(studentRef, {
      purchasedGoods: goods,
      goodsPurchaseRef: cleanRef,
      goodsLockedAt: serverTimestamp(),
      studentQrCredentialId: nextQrRef.id,
      studentQrHash: goodsHash,
      goodsDelivered: false,
      goodsDeliveredAt: null,
    });

    return { previousCredentialId: oldCredId, credentialId: nextQrRef.id, hash: goodsHash };
  });

  const resolvedActor = auth.currentUser?.uid || actorId || '';
  if (resolvedActor) {
    await logAudit(
      resolvedActor,
      'CORRECT_STUDENT_GOODS_QR',
      `students/${uid}`,
      `Corrected goods (${currentStudent.rollNumber}) · Revoked ${
        outcome.previousCredentialId || 'none'
      } -> Issued ${outcome.credentialId} · Items: ${formatGoodsSummary(goods)} · Reason: ${cleanReason}`
    );
  }
  invalidateStudentReadCaches();
  return outcome;
}

export async function confirmStudentGoodsDelivery(
  credId: string,
  actorId?: string
): Promise<{ deliveredAt: Date; alreadyDelivered: boolean }> {
  if (useCloudFunctions) {
    const res = await callServerFn<
      { credId: string },
      { deliveredAtMs: number; alreadyDelivered?: boolean }
    >('markStudentGoodsDeliveredServer', { credId });
    invalidateStudentReadCaches();
    invalidateAuditLogCaches();
    return {
      deliveredAt: new Date(res.deliveredAtMs || Date.now()),
      alreadyDelivered: res.alreadyDelivered === true,
    };
  }

  const resolvedActor = auth.currentUser?.uid || actorId || '';
  const outcome = await runTxWithRetry(async (tx) => {
    const credRef = doc(db, 'qrCredentials', credId);
    const credSnap = await tx.get(credRef);
    if (!credSnap.exists()) throw new Error('Student QR credential not found.');
    const cred = credSnap.data();
    if (cred.kind !== 'student') throw new Error('Not a student goods credential.');
    if (cred.status !== 'active') throw new Error('Cannot deliver against a revoked QR credential.');

    if (cred.goodsDelivered === true) {
      const existingDate = (cred.deliveredAt as Timestamp)?.toDate?.() || new Date();
      return {
        studentId: String(cred.studentId),
        alreadyDelivered: true,
        deliveredAt: existingDate,
      };
    }

    const targetStudentId = String(cred.studentId);
    const studentRef = doc(db, 'students', targetStudentId);
    await tx.get(studentRef);

    tx.update(credRef, {
      goodsDelivered: true,
      deliveredAt: serverTimestamp(),
      deliveredBy: resolvedActor,
    });
    tx.update(studentRef, {
      goodsDelivered: true,
      goodsDeliveredAt: serverTimestamp(),
    });
    return {
      studentId: targetStudentId,
      alreadyDelivered: false,
      deliveredAt: new Date(),
    };
  });

  if (!outcome.alreadyDelivered && resolvedActor) {
    await logAudit(
      resolvedActor,
      'DELIVER_STUDENT_GOODS',
      `students/${outcome.studentId}`,
      `Confirmed purchased goods handover for credential ${credId}`
    );
  }
  invalidateStudentReadCaches();
  return { deliveredAt: outcome.deliveredAt, alreadyDelivered: outcome.alreadyDelivered };
}

export async function getAllStudents(
  pageSize = 500,
  lastDoc?: QueryDocumentSnapshot,
  forceRefresh = false
): Promise<{ docs: QueryDocumentSnapshot[]; students: StudentProfile[] }> {
  if (!lastDoc) {
    if (!forceRefresh && studentsAllCache && studentsAllCache.pageSize >= pageSize && Date.now() < studentsAllCache.expiresAt) {
      return {
        docs: studentsAllCache.docs.slice(0, pageSize),
        students: studentsAllCache.students.slice(0, pageSize),
      };
    }
    if (!forceRefresh && inflightStudentsPromise && inflightStudentsPromise.pageSize >= pageSize) {
      const res = await inflightStudentsPromise.promise;
      return {
        docs: res.docs.slice(0, pageSize),
        students: res.students.slice(0, pageSize),
      };
    }
  }

  const runFetch = async (): Promise<{ docs: QueryDocumentSnapshot[]; students: StudentProfile[] }> => {
    // Single bounded query when explicit pagination cursor is provided
    if (lastDoc || pageSize <= 1000) {
      let q = query(
        collection(db, 'students'),
        orderBy('registrationDate', 'desc'),
        limit(pageSize)
      );
      if (lastDoc) {
        q = query(
          collection(db, 'students'),
          orderBy('registrationDate', 'desc'),
          startAfter(lastDoc),
          limit(pageSize)
        );
      }
      const snap = await getDocs(q);
      const res = {
        docs: snap.docs,
        students: snap.docs.map((d) => mapStudentDoc(d.id, d.data())),
      };
      if (!lastDoc) {
        studentsAllCache = { ...res, pageSize, expiresAt: Date.now() + ADMIN_CACHE_TTL_MS };
      }
      return res;
    }

    // Automatic cursor batching for 1,000+ participant datasets
    const allDocs: QueryDocumentSnapshot[] = [];
    let cursor: QueryDocumentSnapshot | undefined;
    while (allDocs.length < pageSize) {
      const batchLimit = Math.min(1000, pageSize - allDocs.length);
      const q = cursor
        ? query(
            collection(db, 'students'),
            orderBy('registrationDate', 'desc'),
            startAfter(cursor),
            limit(batchLimit)
          )
        : query(
            collection(db, 'students'),
            orderBy('registrationDate', 'desc'),
            limit(batchLimit)
          );
      const snap = await getDocs(q);
      if (snap.empty) break;
      allDocs.push(...snap.docs);
      if (snap.docs.length < batchLimit) break;
      cursor = snap.docs[snap.docs.length - 1];
    }

    const res = {
      docs: allDocs,
      students: allDocs.map((d) => mapStudentDoc(d.id, d.data())),
    };
    studentsAllCache = { ...res, pageSize, expiresAt: Date.now() + ADMIN_CACHE_TTL_MS };
    return res;
  };

  if (lastDoc) {
    return runFetch();
  }

  const promise = runFetch().finally(() => {
    if (inflightStudentsPromise?.promise === promise) {
      inflightStudentsPromise = null;
    }
  });
  inflightStudentsPromise = { pageSize, promise };
  return promise;
}

/**
 * Fetches 100% of participant documents across all cursor batches without any fixed upper cap.
 */
export async function getAllStudentsComplete(
  forceRefresh = false
): Promise<{ docs: QueryDocumentSnapshot[]; students: StudentProfile[] }> {
  return getAllStudents(Number.MAX_SAFE_INTEGER, undefined, forceRefresh);
}

export async function adminUpdateStudent(
  uid: string,
  updates: Partial<StudentProfile>,
  actorId: string
): Promise<void> {
  if (useCloudFunctions) {
    await callServerFn('adminUpdateStudentServer', { uid, updates });
    invalidateStudentReadCaches();
    return;
  }

  const changedKeys: string[] = [];
  await runTxWithRetry(async (tx) => {
    const studentRef = doc(db, 'students', uid);
    const studentSnap = await tx.get(studentRef);
    if (!studentSnap.exists()) throw new Error('Student record not found.');
    const existing = studentSnap.data();

    const nextMobile =
      updates.mobile !== undefined ? normalizeMobile(updates.mobile) : undefined;
    const nextRoll =
      updates.rollNumber !== undefined && updates.rollNumber.trim()
        ? normalizeRollNumber(updates.rollNumber)
        : updates.rollNumber !== undefined
        ? ''
        : undefined;

    if (nextMobile !== undefined && nextMobile !== '' && !/^[6-9]\d{9}$/.test(nextMobile)) {
      throw new Error('Valid 10-digit Indian mobile number is required.');
    }
    if (nextRoll !== undefined && nextRoll !== '' && !/^\d{13}$/.test(nextRoll)) {
      throw new Error('Roll number must be an exact 13-digit numeric integer.');
    }

    const mobileChanged = nextMobile !== undefined && nextMobile !== (existing.mobile || '');
    const rollChanged = nextRoll !== undefined && nextRoll !== (existing.rollNumber || '');

    const newMobileLockRef =
      mobileChanged && nextMobile ? doc(db, 'studentUniqueLocks', lockId('mobile', nextMobile)) : null;
    const newRollLockRef =
      rollChanged && nextRoll ? doc(db, 'studentUniqueLocks', lockId('roll', nextRoll)) : null;

    const [mobileLockSnap, rollLockSnap] = await Promise.all([
      newMobileLockRef ? tx.get(newMobileLockRef) : Promise.resolve(null),
      newRollLockRef ? tx.get(newRollLockRef) : Promise.resolve(null),
    ]);

    if (mobileLockSnap?.exists() && mobileLockSnap.data().uid !== uid) {
      throw new Error('Mobile number is already registered to another student.');
    }
    if (rollLockSnap?.exists() && rollLockSnap.data().uid !== uid) {
      throw new Error('Roll number is already registered to another student.');
    }

    const patch: Record<string, unknown> = {};
    if (updates.name !== undefined) {
      const cleanName = updates.name.trim();
      if (cleanName.length < 2 || cleanName.length > 100) {
        throw new Error('Name must be between 2 and 100 characters.');
      }
      patch.name = cleanName;
      changedKeys.push('name');
    }
    if (updates.className !== undefined) {
      patch.className = updates.className.trim().slice(0, 50);
      changedKeys.push('className');
    }
    if (updates.department !== undefined) {
      const dept = updates.department.trim().slice(0, 60);
      if (dept) {
        patch.department = dept;
        changedKeys.push('department');
      }
    }
    if (updates.section !== undefined) {
      patch.section = updates.section.trim().slice(0, 20);
      changedKeys.push('section');
    }
    if (updates.selectedSport !== undefined) {
      const cleanSport = updates.selectedSport.trim();
      if (!cleanSport || cleanSport.includes('/')) {
        throw new Error('Invalid sport selection.');
      }
      patch.selectedSport = cleanSport;
      changedKeys.push('selectedSport');
    }
    if (updates.status !== undefined) {
      if (updates.status !== 'active' && updates.status !== 'inactive') {
        throw new Error('Status must be active or inactive.');
      }
      patch.status = updates.status;
      changedKeys.push('status');
    }

    if (mobileChanged && newMobileLockRef && nextMobile) {
      if (existing.mobile) {
        tx.delete(doc(db, 'studentUniqueLocks', lockId('mobile', String(existing.mobile))));
      }
      tx.set(newMobileLockRef, { uid, type: 'mobile', createdAt: serverTimestamp() });
      patch.mobile = nextMobile;
      changedKeys.push('mobile');
    }

    if (rollChanged && newRollLockRef && nextRoll) {
      if (existing.rollNumber) {
        tx.delete(doc(db, 'studentUniqueLocks', lockId('roll', String(existing.rollNumber))));
      }
      tx.set(newRollLockRef, { uid, type: 'roll', createdAt: serverTimestamp() });
      patch.rollNumber = nextRoll;
      changedKeys.push('rollNumber');
    }

    if (Object.keys(patch).length > 0) {
      tx.update(studentRef, patch);
    }
  });

  const resolvedActor = auth.currentUser?.uid || actorId;
  if (resolvedActor && changedKeys.length > 0) {
    await logAudit(
      resolvedActor,
      'UPDATE_STUDENT',
      `students/${uid}`,
      `Updated student (${changedKeys.join(', ')})`
    );
  }
  invalidateStudentReadCaches();
}

// ─── Sports ──────────────────────────────────────────────────────────────────

const OFFICIAL_SPORTS_BY_ID = new Map(OFFICIAL_SPORTS.map((s) => [s.id, s]));

function normalizeLoadedSportDoc(id: string, raw: Partial<SportData>): SportData {
  const fallback = OFFICIAL_SPORTS_BY_ID.get(id);
  const base = {
    ...raw,
    id,
    category: raw.category ?? fallback?.category,
    disciplines: Array.isArray(raw.disciplines) ? raw.disciplines : fallback?.disciplines,
  } as SportData;

  if (id === 'athletics' && fallback) {
    return {
      ...base,
      allocation: fallback.allocation,
      equipmentRequirements: fallback.equipmentRequirements,
      description:
        !base.description || /await organiser confirmation|1 shoe/i.test(base.description)
          ? fallback.description
          : base.description,
    };
  }
  return base;
}

export async function getAllSports(): Promise<SportData[]> {
  if (sportsCache && Date.now() < sportsCache.expiresAt) {
    return sportsCache.data;
  }
  const persisted = readLocalCacheWithTtl<SportData[]>(SPORTS_STORAGE_KEY);
  if (persisted && persisted.length > 0) {
    const normalized = persisted.map((s) => normalizeLoadedSportDoc(s.id, s));
    sportsCache = { data: normalized, expiresAt: Date.now() + PUBLIC_TTL_MS };
    return normalized;
  }
  if (!inflightSportsPromise) {
    const q = query(collection(db, 'sports'), orderBy('displayOrder'));
    inflightSportsPromise = getDocs(q)
      .then((snap) => {
        const list = snap.docs
          .map((d) => normalizeLoadedSportDoc(d.id, d.data() as Partial<SportData>))
          .filter((s) => s.active !== false);
        sportsCache = { data: list, expiresAt: Date.now() + PUBLIC_TTL_MS };
        writeLocalCacheTtl(SPORTS_STORAGE_KEY, list);
        return list;
      })
      .finally(() => {
        inflightSportsPromise = null;
      });
  }
  return inflightSportsPromise;
}

export async function getAllSportsAdmin(): Promise<SportData[]> {
  const q = query(collection(db, 'sports'), orderBy('displayOrder'));
  const snap = await getDocs(q);
  return snap.docs.map((d) => normalizeLoadedSportDoc(d.id, d.data() as Partial<SportData>));
}

export async function createSport(data: Omit<SportData, 'id'>, actorId?: string): Promise<string> {
  const ref = doc(collection(db, 'sports'));
  await setDoc(ref, { ...data });
  invalidatePublicConfigCache();
  if (actorId) {
    await logAudit(actorId, 'CREATE_SPORT', `sports/${ref.id}`, `Added sport "${data.name}" (capacity: ${data.teamCapacity})`);
  }
  return ref.id;
}

export async function updateSport(
  id: string,
  data: Partial<SportData>,
  actorId?: string
): Promise<void> {
  await updateDoc(doc(db, 'sports', id), data as Record<string, unknown>);
  invalidatePublicConfigCache();
  if (actorId) {
    await logAudit(actorId, 'UPDATE_SPORT', `sports/${id}`, `Updated sport configuration`);
  }
}

export async function deleteSport(id: string, actorId?: string): Promise<void> {
  await deleteDoc(doc(db, 'sports', id));
  invalidatePublicConfigCache();
  if (actorId) {
    await logAudit(actorId, 'DELETE_SPORT', `sports/${id}`, `Deleted sport ${id}`);
  }
}

export async function initializeDefaultSports(
  actorId?: string
): Promise<{ added: number; updated: number; deactivated: number }> {
  const existing = await getDocs(collection(db, 'sports'));
  const existingMap = new Map(existing.docs.map((d) => [d.id, d.data()]));
  const officialNamesLower = new Set(OFFICIAL_SPORTS.map((s) => s.name.trim().toLowerCase()));
  const legacyExcludedSet = new Set<string>(EXCLUDED_LEGACY_SPORT_IDS);

  const batch = writeBatch(db);
  let added = 0;
  let updated = 0;
  let deactivated = 0;

  // 1. Upsert all official active sports (8 Outdoor Sports + 7 Indoor Sports) using stable IDs
  OFFICIAL_SPORTS.forEach(({ id, ...sport }) => {
    const existingDoc = existingMap.get(id);
    const ref = doc(db, 'sports', id);
    if (!existingDoc) {
      batch.set(ref, { ...sport, id });
      added += 1;
    } else {
      const existingImg = typeof existingDoc.imageUrl === 'string' ? existingDoc.imageUrl.trim() : '';
      const resolvedImageUrl =
        !existingImg || existingImg.includes('images.unsplash.com')
          ? sport.imageUrl
          : existingImg;

      const needsSync =
        existingDoc.name !== sport.name ||
        existingDoc.description !== sport.description ||
        existingDoc.category !== sport.category ||
        existingDoc.displayOrder !== sport.displayOrder ||
        existingDoc.active !== true ||
        existingDoc.teamCapacity !== sport.teamCapacity ||
        existingDoc.participationModel !== sport.participationModel ||
        existingDoc.equipmentRequirements !== (sport.equipmentRequirements ?? '') ||
        JSON.stringify(existingDoc.allocation || null) !== JSON.stringify(sport.allocation || null) ||
        existingImg !== resolvedImageUrl;

      if (needsSync) {
        batch.update(ref, {
          id,
          name: sport.name,
          description: sport.description || existingDoc.description,
          imageUrl: resolvedImageUrl,
          teamCapacity: sport.teamCapacity,
          participationModel: sport.participationModel,
          category: sport.category,
          disciplines: Array.isArray(existingDoc.disciplines)
            ? existingDoc.disciplines
            : sport.disciplines || [],
          allocation: sport.allocation || null,
          equipmentRequirements: sport.equipmentRequirements ?? '',
          active: true,
          displayOrder: sport.displayOrder,
        });
        updated += 1;
      }
    }
  });

  // 2. Preserve legacy/retired sport documents non-destructively by setting active: false instead of deleting
  existing.docs.forEach((docSnap) => {
    if (OFFICIAL_ACTIVE_SPORT_IDS.has(docSnap.id)) return;
    const data = docSnap.data();
    const docNameLower = String(data.name || '').trim().toLowerCase();
    const isLegacyExcluded = legacyExcludedSet.has(docSnap.id) || !OFFICIAL_ACTIVE_SPORT_IDS.has(docSnap.id);
    const isDuplicateOfficialName = officialNamesLower.has(docNameLower);

    if ((isLegacyExcluded || isDuplicateOfficialName) && data.active !== false) {
      batch.update(docSnap.ref, { active: false });
      deactivated += 1;
    }
  });

  if (added > 0 || updated > 0 || deactivated > 0) {
    await batch.commit();
    invalidatePublicConfigCache();
    if (actorId) {
      await logAudit(
        actorId,
        'SYNC_OFFICIAL_SPORTS',
        'sports',
        `Synced ${OFFICIAL_SPORTS.length} official sports (${added} added, ${updated} updated, ${deactivated} deactivated)`
      );
    }
  }
  return { added, updated, deactivated };
}

async function cancelPendingJoinRequestsForStudent(
  studentId: string,
  onlyDifferentSportId?: string
): Promise<void> {
  try {
    const q = query(collection(db, 'teamRequests'), where('studentId', '==', studentId));
    const snap = await getDocs(q);
    const stalePending = snap.docs.filter((d) => {
      const data = d.data();
      if (data.status !== 'pending' || data.type !== 'join') return false;
      return onlyDifferentSportId ? data.sportId !== onlyDifferentSportId : true;
    });
    if (stalePending.length > 0) {
      const batch = writeBatch(db);
      stalePending.forEach((d) => {
        batch.update(d.ref, {
          status: 'cancelled',
          resolvedBy: studentId,
          resolvedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
    }
  } catch {
    // Non-critical cleanup if rules or network prevent immediate cancel
  }
}

export async function changeStudentSport(
  uid: string,
  newSportId: string,
  extraFields: Record<string, string> = {}
): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('Your session expired. Please sign in again before updating your sport.');
  }
  await auth.currentUser.getIdToken().catch(() => null);
  const hasSeededSports = !(await getDocs(query(collection(db, 'sports'), limit(1)))).empty;
  await runTxWithRetry(async (tx) => {
    const studentRef = doc(db, 'students', uid);
    const sportRef = doc(db, 'sports', newSportId);
    const [studentSnap, sportSnap] = await Promise.all([tx.get(studentRef), tx.get(sportRef)]);

    if (!studentSnap.exists()) throw new Error('Student profile not found.');
    const student = studentSnap.data();
    if (student.status !== 'active') throw new Error('Student account is not active.');
    if (student.studentQrCredentialId) {
      throw new Error(
        'Your sport cannot be changed because your Unique QR E-Pass is already locked.'
      );
    }
    if (student.teamId) {
      throw new Error(
        'Leave your current group before changing your sport.'
      );
    }

    if (!OFFICIAL_ACTIVE_SPORT_IDS.has(newSportId)) {
      throw new Error('Selected sport is not part of the active five-sport catalogue.');
    }
    if (sportSnap.exists()) {
      if (sportSnap.data().active === false) {
        throw new Error(`"${sportSnap.data().name || newSportId}" is currently unavailable.`);
      }
    } else if (hasSeededSports) {
      throw new Error('Selected sport does not exist or is unavailable.');
    }

    tx.update(studentRef, {
      selectedSport: newSportId,
      extraFields,
    });
  });

  // Cancel any stale pending join requests from previous sport selections cleanly
  await cancelPendingJoinRequestsForStudent(uid, newSportId);
  invalidateStudentReadCaches();
}

// ─── Teams ───────────────────────────────────────────────────────────────────

export async function generateUniqueTeamCode(): Promise<string> {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 8; attempt++) {
    const arr = new Uint8Array(6);
    crypto.getRandomValues(arr);
    let rand = '';
    for (let i = 0; i < 6; i++) rand += alphabet[arr[i] % alphabet.length];
    const code = `RETRO-${rand}`;
    const snap = await getDoc(doc(db, 'teamCodes', code));
    if (!snap.exists()) return code;
  }
  throw new Error('Server busy generating team code. Please tap Create Team again.');
}

function syncPublicTeamInTx(
  tx: import('firebase/firestore').Transaction,
  teamId: string,
  payload: {
    name: string;
    sportId: string;
    leaderId: string;
    memberCount: number;
    capacity: number;
    status: string;
    createdAt?: unknown;
  },
  existingPublicTeamSnap?: import('firebase/firestore').DocumentSnapshot
): void {
  const publicTeamRef = doc(db, 'publicTeams', teamId);
  if (existingPublicTeamSnap?.exists()) {
    tx.update(publicTeamRef, {
      name: payload.name,
      leaderId: payload.leaderId,
      memberCount: payload.memberCount,
      status: payload.status,
      updatedAt: serverTimestamp(),
    });
    return;
  }
  tx.set(publicTeamRef, {
    name: payload.name,
    sportId: payload.sportId,
    leaderId: payload.leaderId,
    memberCount: payload.memberCount,
    capacity: payload.capacity,
    status: payload.status,
    createdAt: payload.createdAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function createTeam(
  leaderId: string,
  name: string,
  sportId: string,
  capacity: number
): Promise<string> {
  const cleanName = name.trim().slice(0, 60);
  if (cleanName.length < 2) {
    throw new Error('Team name must be at least 2 characters.');
  }
  if (!sportId || !OFFICIAL_ACTIVE_SPORT_IDS.has(sportId)) {
    throw new Error('Select one of the active official sports first before creating a team.');
  }

  // Prevent duplicate active team names within the same sport (best-effort)
  try {
    const existing = await getDocs(
      query(collection(db, 'publicTeams'), where('sportId', '==', sportId), limit(600))
    );
    const normTarget = cleanName.toLowerCase();
    const conflict = existing.docs.some((d) => {
      const data = d.data();
      return (
        data.status !== 'disbanded' &&
        String(data.name || '').trim().toLowerCase() === normTarget
      );
    });
    if (conflict) {
      throw new Error('A squad with this name already exists for this sport. Choose another name.');
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('already exists')) {
      throw err;
    }
  }

  const code = await generateUniqueTeamCode();
  const fallbackCapacity = Math.max(1, Math.min(100, Math.trunc(Number(capacity) || 1)));

  const newTeamId = await runTxWithRetry(async (tx) => {
    const studentRef = doc(db, 'students', leaderId);
    const sportRef = doc(db, 'sports', sportId);
    const [studentSnap, sportSnap] = await Promise.all([tx.get(studentRef), tx.get(sportRef)]);

    if (!studentSnap.exists()) throw new Error('Student profile not found.');
    const studentData = studentSnap.data();
    if (studentData.status !== 'active') {
      throw new Error('Your student account is inactive and cannot create a team.');
    }
    if (studentData.teamId) throw new Error('You already belong to a team.');
    if (studentData.selectedSport !== sportId) {
      throw new Error('You can only create a team for your registered sport.');
    }
    let safeCapacity = fallbackCapacity;
    if (sportSnap.exists()) {
      const sportData = sportSnap.data();
      if (sportData.active === false) {
        throw new Error(`Registration for "${sportData.name || sportId}" is currently paused by the administrator.`);
      }
      safeCapacity = Math.max(1, Math.min(100, Math.trunc(Number(sportData.teamCapacity) || fallbackCapacity)));
      if (sportData.participationModel === 'individual' || safeCapacity <= 1) {
        throw new Error(`"${sportData.name || sportId}" is an individual event — no team creation is needed.`);
      }
    } else {
      const defaultSport = INITIAL_SPORTS.find((s) => s.id === sportId);
      if (!defaultSport) {
        throw new Error(
          `Sport "${sportId}" is not available in Firestore yet. Sign in as Admin -> Sports Management and click "Sync Default Sports".`
        );
      }
      safeCapacity = defaultSport.teamCapacity;
      if (defaultSport.participationModel === 'individual' || safeCapacity <= 1) {
        throw new Error(`"${defaultSport.name}" is an individual event — no team creation is needed.`);
      }
    }

    const teamRef = doc(collection(db, 'teams'));
    const isFullImmediately = safeCapacity === 1;
    let qrCredId: string | null = null;

    if (isFullImmediately) {
      const qrRef = doc(collection(db, 'qrCredentials'));
      qrCredId = qrRef.id;
      tx.set(qrRef, {
        teamId: teamRef.id,
        token: nanoid(32),
        status: 'active',
        createdAt: serverTimestamp(),
        revokedAt: null,
      });
    }

    const teamStatus = isFullImmediately ? 'full' : 'incomplete';
    const safeLeaderName = (String(studentData.name || 'Team Leader').trim() || 'Team Leader').slice(0, 100);
    tx.set(teamRef, {
      name: cleanName,
      code,
      sportId,
      leaderId,
      leaderName: safeLeaderName,
      memberIds: [leaderId],
      memberCount: 1,
      capacity: safeCapacity,
      status: teamStatus,
      qrCredentialId: qrCredId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    syncPublicTeamInTx(tx, teamRef.id, {
      name: cleanName,
      sportId,
      leaderId,
      memberCount: 1,
      capacity: safeCapacity,
      status: teamStatus,
    });

    tx.set(doc(db, 'teamCodes', code), {
      teamId: teamRef.id,
      sportId,
      createdAt: serverTimestamp(),
    });

    tx.update(studentRef, { teamId: teamRef.id, teamRole: 'leader' });
    return teamRef.id;
  });

  await cancelPendingJoinRequestsForStudent(leaderId);
  invalidateTeamReadCaches();
  return newTeamId;
}

export function teamRequestDocId(type: 'join' | 'leave', teamId: string, studentId: string): string {
  return `${type}_${teamId}_${studentId}`;
}

function mapTeamRequestSnap(d: QueryDocumentSnapshot): TeamRequestData {
  const data = d.data();
  return {
    ...data,
    id: d.id,
    createdAt: (data.createdAt as Timestamp)?.toDate() || new Date(),
    updatedAt: (data.updatedAt as Timestamp)?.toDate() || new Date(),
    resolvedAt: (data.resolvedAt as Timestamp)?.toDate() || null,
  } as TeamRequestData;
}

export function subscribeTeamRequestsForStudent(
  studentId: string,
  cb: (requests: TeamRequestData[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'teamRequests'), where('studentId', '==', studentId));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map(mapTeamRequestSnap)
        .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
      cb(list);
    },
    (error) => {
      console.warn('Student team requests listener failed:', error);
      onError?.(error);
    }
  );
}

export function subscribeTeamRequestsForLeader(
  leaderId: string,
  cb: (requests: TeamRequestData[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'teamRequests'), where('leaderId', '==', leaderId));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map(mapTeamRequestSnap)
        .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
      cb(list);
    },
    (error) => {
      console.warn('Leader team requests listener failed:', error);
      onError?.(error);
    }
  );
}

function applyMemberRemovalInTx(
  tx: import('firebase/firestore').Transaction,
  teamRef: import('firebase/firestore').DocumentReference,
  team: import('firebase/firestore').DocumentData,
  memberRef: import('firebase/firestore').DocumentReference,
  memberId: string,
  publicTeamSnap?: import('firebase/firestore').DocumentSnapshot
): void {
  const newMembers = (team.memberIds || []).filter((id: string) => id !== memberId);
  const newCount = newMembers.length;
  const newStatus = newCount >= team.capacity ? 'full' : 'incomplete';

  if (team.qrCredentialId) {
    tx.update(doc(db, 'qrCredentials', team.qrCredentialId), {
      status: 'revoked',
      revokedAt: serverTimestamp(),
    });
  }

  tx.update(teamRef, {
    memberIds: newMembers,
    memberCount: newCount,
    status: newStatus,
    qrCredentialId: null,
    updatedAt: serverTimestamp(),
  });

  syncPublicTeamInTx(
    tx,
    teamRef.id,
    {
      name: String(team.name || ''),
      sportId: String(team.sportId || ''),
      leaderId: String(team.leaderId || ''),
      memberCount: newCount,
      capacity: Number(team.capacity || 1),
      status: newStatus,
      createdAt: team.createdAt,
    },
    publicTeamSnap
  );

  tx.update(memberRef, { teamId: null, teamRole: null });
}

function buildTeamRequestPayload(
  type: 'join' | 'leave',
  teamId: string,
  team: import('firebase/firestore').DocumentData,
  studentId: string,
  student: import('firebase/firestore').DocumentData,
  reason: string
) {
  const safeStudentName = (String(student.name || 'Student').trim() || 'Student').slice(0, 100);
  return {
    type,
    teamId,
    teamName: String(team.name || '').slice(0, 60),
    teamCode: String(team.code || '').slice(0, 20),
    sportId: team.sportId,
    leaderId: team.leaderId,
    studentId,
    studentName: safeStudentName,
    studentEmail: String(student.email || '').slice(0, 254),
    studentRollNumber: String(student.rollNumber || '').slice(0, 64),
    studentAcademic: '',
    studentMobile: String(student.mobile || '').slice(0, 20),
    reason: reason.trim().slice(0, 300),
    status: 'pending' as const,
    updatedAt: serverTimestamp(),
    resolvedAt: null,
    resolvedBy: null,
  };
}

export async function requestToJoinTeam(
  studentId: string,
  teamId: string,
  reason = '',
  providedCode = ''
): Promise<{ success: boolean; message: string }> {
  try {
    return await runTxWithRetry(async (tx) => {
      const studentRef = doc(db, 'students', studentId);
      const publicTeamRef = doc(db, 'publicTeams', teamId);
      const reqRef = doc(db, 'teamRequests', teamRequestDocId('join', teamId, studentId));
      const [studentSnap, publicTeamSnap, reqSnap] = await Promise.all([
        tx.get(studentRef),
        tx.get(publicTeamRef),
        tx.get(reqRef),
      ]);

      if (!studentSnap.exists()) return { success: false, message: 'Student profile not found.' };
      const student = studentSnap.data();
      if (student.status !== 'active') return { success: false, message: 'Your student account is inactive.' };
      if (!student.selectedSport) {
        return {
          success: false,
          message: 'Please select your priority sport first before requesting to join a squad.',
        };
      }
      if (student.teamId) {
        return {
          success: false,
          message: 'You already belong to a team. Request your current team leader to approve leaving first.',
        };
      }
      if (!publicTeamSnap.exists()) return { success: false, message: 'Team does not exist.' };

      const team = publicTeamSnap.data();
      if (Number(team.capacity) <= 1) {
        return { success: false, message: 'This is an individual event and does not accept squad join requests.' };
      }
      if (team.leaderId === studentId) {
        return { success: false, message: 'You are already the leader of this squad.' };
      }
      if (team.status === 'disbanded') return { success: false, message: 'This team has been disbanded.' };
      if (team.status === 'closed') return { success: false, message: 'This team is not accepting new members.' };
      if (team.status === 'full' || Number(team.memberCount) >= Number(team.capacity)) {
        return { success: false, message: 'This team is already full.' };
      }
      if (team.sportId !== student.selectedSport) {
        return {
          success: false,
          message: 'Sport mismatch — switch your priority sport or choose a squad for your registered sport.',
        };
      }
      if (reqSnap.exists() && reqSnap.data().status === 'pending') {
        return {
          success: false,
          message: `Your join request to "${team.name}" is already waiting for team leader approval.`,
        };
      }

      const payload = buildTeamRequestPayload(
        'join',
        teamId,
        { ...team, code: providedCode },
        studentId,
        student,
        reason
      );

      if (reqSnap.exists()) {
        tx.update(reqRef, payload);
      } else {
        tx.set(reqRef, { ...payload, createdAt: serverTimestamp() });
      }

      return {
        success: true,
        message: `Join request sent to the team leader of "${team.name}" for approval!`,
      };
    });
  } catch (err: unknown) {
    return {
      success: false,
      message: err instanceof Error ? err.message : 'Unable to submit join request.',
    };
  }
}

export async function requestToJoinTeamByCode(
  studentId: string,
  code: string,
  reason = ''
): Promise<{ success: boolean; message: string }> {
  const cleanCode = code.trim().toUpperCase();
  if (!/^[A-Z0-9-]{4,20}$/.test(cleanCode)) {
    return { success: false, message: 'Invalid team code format.' };
  }

  try {
    const snap = await getDoc(doc(db, 'teamCodes', cleanCode));
    if (!snap.exists()) {
      return { success: false, message: 'Invalid team code. Please check with your captain and try again.' };
    }
    return requestToJoinTeam(studentId, String(snap.data().teamId), reason, cleanCode);
  } catch (err: unknown) {
    return {
      success: false,
      message: err instanceof Error ? err.message : 'Unable to verify team code right now.',
    };
  }
}

export async function requestToLeaveTeam(
  studentId: string,
  teamId: string,
  reason = ''
): Promise<{ success: boolean; message: string }> {
  try {
    return await runTxWithRetry(async (tx) => {
      const studentRef = doc(db, 'students', studentId);
      const teamRef = doc(db, 'teams', teamId);
      const reqRef = doc(db, 'teamRequests', teamRequestDocId('leave', teamId, studentId));
      const [studentSnap, teamSnap, reqSnap] = await Promise.all([
        tx.get(studentRef),
        tx.get(teamRef),
        tx.get(reqRef),
      ]);

      if (!studentSnap.exists()) return { success: false, message: 'Student profile not found.' };
      const student = studentSnap.data();
      if (student.teamId !== teamId) {
        return { success: false, message: 'You are not currently assigned to this team.' };
      }
      if (!teamSnap.exists()) return { success: false, message: 'Team does not exist.' };
      const team = teamSnap.data();
      if (team.leaderId === studentId) {
        return {
          success: false,
          message:
            team.memberCount > 1
              ? 'Team leaders must transfer leadership via Admin or remove members before disbanding.'
              : 'Solo team leaders can disband their team directly.',
        };
      }
      if (!(team.memberIds || []).includes(studentId)) {
        return { success: false, message: 'You are not listed in this team roster.' };
      }
      if (reqSnap.exists() && reqSnap.data().status === 'pending') {
        return {
          success: false,
          message: 'Your leave request is already pending team leader permission.',
        };
      }

      const payload = buildTeamRequestPayload('leave', teamRef.id, team, studentId, student, reason);

      if (reqSnap.exists()) {
        tx.update(reqRef, payload);
      } else {
        tx.set(reqRef, { ...payload, createdAt: serverTimestamp() });
      }

      return {
        success: true,
        message: 'Leave request sent! Your team leader must approve it before you leave.',
      };
    });
  } catch (err: unknown) {
    return {
      success: false,
      message: err instanceof Error ? err.message : 'Unable to send leave request.',
    };
  }
}

export async function cancelTeamRequest(reqId: string, studentId: string): Promise<void> {
  await runTransaction(db, async (tx) => {
    const reqRef = doc(db, 'teamRequests', reqId);
    const reqSnap = await tx.get(reqRef);
    if (!reqSnap.exists()) throw new Error('Request not found.');
    const req = reqSnap.data();
    if (req.studentId !== studentId) throw new Error('Not authorized to cancel this request.');
    if (req.status !== 'pending') throw new Error('Only pending requests can be cancelled.');
    tx.update(reqRef, {
      status: 'cancelled',
      resolvedBy: studentId,
      resolvedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });
}

export async function respondToTeamRequest(
  reqId: string,
  leaderId: string,
  decision: 'approved' | 'rejected'
): Promise<{ success: boolean; message: string }> {
  try {
    if (useCloudFunctions) {
      const res = await callServerFn<
        { reqId: string; decision: 'approved' | 'rejected' },
        { success: boolean; message: string }
      >('respondToTeamRequestServer', { reqId, decision });
      if (res.success && decision === 'approved') {
        invalidateTeamReadCaches();
      }
      return res;
    }

    const actorUid = auth.currentUser?.uid || leaderId;
    const message = await runTxWithRetry(async (tx) => {
      const reqRef = doc(db, 'teamRequests', reqId);
      const reqSnap = await tx.get(reqRef);
      if (!reqSnap.exists()) throw new Error('Team request not found.');
      const reqData = reqSnap.data();
      if (reqData.status !== 'pending') {
        throw new Error(`This request has already been ${reqData.status}.`);
      }

      const teamRef = doc(db, 'teams', String(reqData.teamId));
      const studentRef = doc(db, 'students', String(reqData.studentId));
      const publicTeamRef = doc(db, 'publicTeams', String(reqData.teamId));
      const [teamSnap, studentSnap, publicTeamSnap] = await Promise.all([
        tx.get(teamRef),
        tx.get(studentRef),
        tx.get(publicTeamRef),
      ]);
      if (!teamSnap.exists()) throw new Error('Team no longer exists.');
      const team = teamSnap.data();

      if (decision === 'rejected') {
        tx.update(reqRef, {
          status: 'rejected',
          resolvedAt: serverTimestamp(),
          resolvedBy: actorUid,
          updatedAt: serverTimestamp(),
        });
        return `${reqData.type === 'join' ? 'Join' : 'Leave'} request from ${reqData.studentName} rejected.`;
      }

      if (!studentSnap.exists()) throw new Error('Student record not found.');
      const student = studentSnap.data();
      const members: string[] = Array.isArray(team.memberIds) ? team.memberIds : [];

      if (reqData.type === 'join') {
        if (student.status !== 'active') {
          throw new Error(`${reqData.studentName}'s account is inactive.`);
        }
        if (student.teamId) {
          throw new Error(`${reqData.studentName} already joined another team.`);
        }
        if (student.selectedSport !== team.sportId) {
          throw new Error(`${reqData.studentName} switched sports and is no longer eligible.`);
        }
        if (team.status !== 'incomplete' || members.length >= Number(team.capacity)) {
          throw new Error('Team is already full or closed.');
        }
        if (members.includes(reqData.studentId)) {
          throw new Error('Student is already a member of this team.');
        }

        const newMembers = [...members, reqData.studentId];
        const newCount = newMembers.length;
        const isNowFull = newCount >= Number(team.capacity);
        let qrCredentialId: string | null = team.qrCredentialId ? String(team.qrCredentialId) : null;

        if (isNowFull && !qrCredentialId) {
          const qrRef = doc(collection(db, 'qrCredentials'));
          qrCredentialId = qrRef.id;
          tx.set(qrRef, {
            teamId: teamSnap.id,
            token: nanoid(32),
            status: 'active',
            createdAt: serverTimestamp(),
            revokedAt: null,
          });
        }

        const nextStatus = isNowFull ? 'full' : 'incomplete';
        tx.update(teamRef, {
          memberIds: newMembers,
          memberCount: newCount,
          status: nextStatus,
          qrCredentialId,
          updatedAt: serverTimestamp(),
        });
        syncPublicTeamInTx(
          tx,
          teamSnap.id,
          {
            name: String(team.name || ''),
            sportId: String(team.sportId || ''),
            leaderId: String(team.leaderId || ''),
            memberCount: newCount,
            capacity: Number(team.capacity || 1),
            status: nextStatus,
            createdAt: team.createdAt,
          },
          publicTeamSnap
        );
        tx.update(studentRef, { teamId: teamSnap.id, teamRole: 'member' });
        tx.update(reqRef, {
          status: 'approved',
          resolvedAt: serverTimestamp(),
          resolvedBy: actorUid,
          updatedAt: serverTimestamp(),
        });

        return isNowFull
          ? `${reqData.studentName} approved — team is now full and QR unlocked.`
          : `${reqData.studentName} approved and added to the team.`;
      }

      if (!members.includes(reqData.studentId)) {
        throw new Error('Student is no longer in this team.');
      }
      if (reqData.studentId === team.leaderId) {
        throw new Error('Team leader cannot leave while other members remain.');
      }

      applyMemberRemovalInTx(
        tx,
        teamRef,
        team,
        studentRef,
        String(reqData.studentId),
        publicTeamSnap
      );
      tx.update(reqRef, {
        status: 'approved',
        resolvedAt: serverTimestamp(),
        resolvedBy: actorUid,
        updatedAt: serverTimestamp(),
      });
      return `Approved leave request for ${reqData.studentName}.`;
    });

    if (decision === 'approved') {
      invalidateTeamReadCaches();
    }
    return { success: true, message };
  } catch (err: unknown) {
    return {
      success: false,
      message: err instanceof Error ? err.message : 'Unable to process request.',
    };
  }
}

function mapTeamDoc(id: string, data: Record<string, unknown>): TeamData {
  return {
    ...data,
    id,
    checkedIn: data.checkedIn === true,
    checkedInAt: (data.checkedInAt as Timestamp)?.toDate?.() || null,
    checkedInBy: typeof data.checkedInBy === 'string' ? data.checkedInBy : null,
    createdAt: (data.createdAt as Timestamp)?.toDate?.() || new Date(),
    updatedAt: (data.updatedAt as Timestamp)?.toDate?.() || new Date(),
  } as TeamData;
}

export async function getTeam(teamId: string): Promise<TeamData | null> {
  const snap = await getDoc(doc(db, 'teams', teamId));
  if (!snap.exists()) return null;
  return mapTeamDoc(snap.id, snap.data());
}

export function subscribeTeam(
  teamId: string,
  cb: (team: TeamData | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'teams', teamId),
    (snap) => {
      if (!snap.exists()) {
        cb(null);
        return;
      }
      cb(mapTeamDoc(snap.id, snap.data()));
    },
    (error) => {
      console.warn('Team subscription failed:', error);
      onError?.(error);
    }
  );
}

export function subscribeAllTeams(
  cb: (teams: TeamData[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'teams'), orderBy('createdAt', 'desc'), limit(2500));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => mapTeamDoc(d.id, d.data()));
      teamsAllCache = { data: list, expiresAt: Date.now() + TEAM_CACHE_TTL_MS };
      cb(list);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export async function setTeamCheckInStatus(
  teamId: string,
  checkedIn: boolean,
  actorId: string
): Promise<{ checkedIn: boolean; checkedInAt: Date | null }> {
  if (useCloudFunctions) {
    const res = await callServerFn<
      { teamId: string; checkedIn: boolean },
      { checkedIn: boolean; checkedInAtMs: number | null }
    >('setTeamCheckInStatusServer', { teamId, checkedIn });
    invalidateTeamReadCaches();
    return {
      checkedIn: res.checkedIn,
      checkedInAt: res.checkedInAtMs ? new Date(res.checkedInAtMs) : null,
    };
  }

  const resolvedActor = auth.currentUser?.uid || actorId;
  const teamMeta = await runTxWithRetry(async (tx) => {
    const teamRef = doc(db, 'teams', teamId);
    const snap = await tx.get(teamRef);
    if (!snap.exists()) throw new Error('Team not found.');
    const team = snap.data();
    if (team.status === 'disbanded') {
      throw new Error('Disbanded teams cannot be checked in.');
    }
    if (checkedIn && team.status !== 'full') {
      throw new Error('Only full QR-ready teams can be marked as checked in.');
    }
    if (Boolean(team.checkedIn) === checkedIn) {
      return {
        alreadyInDesiredState: true,
        name: String(team.name || ''),
        code: String(team.code || ''),
        existingCheckedInAt: (team.checkedInAt as Timestamp)?.toDate?.() || null,
      };
    }
    tx.update(
      teamRef,
      checkedIn
        ? {
            checkedIn: true,
            checkedInAt: serverTimestamp(),
            checkedInBy: resolvedActor,
            updatedAt: serverTimestamp(),
          }
        : {
            checkedIn: false,
            checkedInAt: null,
            checkedInBy: null,
            updatedAt: serverTimestamp(),
          }
    );
    return {
      alreadyInDesiredState: false,
      name: String(team.name || ''),
      code: String(team.code || ''),
      existingCheckedInAt: null as Date | null,
    };
  });

  if (teamMeta.alreadyInDesiredState) {
    return {
      checkedIn,
      checkedInAt: checkedIn ? teamMeta.existingCheckedInAt || new Date() : null,
    };
  }

  if (resolvedActor) {
    await logAudit(
      resolvedActor,
      checkedIn ? 'CHECK_IN_TEAM' : 'CLEAR_TEAM_CHECK_IN',
      `teams/${teamId}`,
      `${checkedIn ? 'Marked arrived' : 'Cleared check-in'} for team "${teamMeta.name}" (${teamMeta.code})`
    );
  }

  invalidateTeamReadCaches();
  return {
    checkedIn,
    checkedInAt: checkedIn ? new Date() : null,
  };
}

export async function getTeamsByStatus(status?: string, forceRefresh = false): Promise<TeamData[]> {
  if (!forceRefresh && teamsAllCache && Date.now() < teamsAllCache.expiresAt) {
    const cached = teamsAllCache.data;
    return status ? cached.filter((t) => t.status === status) : cached;
  }
  if (!forceRefresh && inflightTeamsAllPromise) {
    const all = await inflightTeamsAllPromise;
    return status ? all.filter((t) => t.status === status) : all;
  }

  const promise = (async () => {
    const q = query(collection(db, 'teams'), orderBy('createdAt', 'desc'), limit(2500));
    const snap = await getDocs(q);
    const all = snap.docs.map((d) => mapTeamDoc(d.id, d.data()));
    teamsAllCache = { data: all, expiresAt: Date.now() + TEAM_CACHE_TTL_MS };
    return all;
  })().finally(() => {
    if (inflightTeamsAllPromise === promise) {
      inflightTeamsAllPromise = null;
    }
  });

  inflightTeamsAllPromise = promise;
  const all = await promise;
  return status ? all.filter((t) => t.status === status) : all;
}

export async function getTeamsBySport(sportId: string, forceRefresh = false): Promise<TeamData[]> {
  const cached = teamsBySportCache.get(sportId);
  if (!forceRefresh && cached && Date.now() < cached.expiresAt) {
    return cached.data;
  }
  const inflight = inflightTeamsBySportPromises.get(sportId);
  if (!forceRefresh && inflight) {
    return inflight;
  }

  const promise = (async () => {
    const q = query(collection(db, 'teams'), where('sportId', '==', sportId), limit(600));
    const snap = await getDocs(q);
    const list = snap.docs
      .map((d) => mapTeamDoc(d.id, d.data()))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    teamsBySportCache.set(sportId, { data: list, expiresAt: Date.now() + TEAM_CACHE_TTL_MS });
    return list;
  })().finally(() => {
    if (inflightTeamsBySportPromises.get(sportId) === promise) {
      inflightTeamsBySportPromises.delete(sportId);
    }
  });

  inflightTeamsBySportPromises.set(sportId, promise);
  return promise;
}

function mapPublicTeamDoc(id: string, data: Record<string, unknown>): PublicTeamData {
  return {
    id,
    name: String(data.name || ''),
    sportId: String(data.sportId || ''),
    leaderId: String(data.leaderId || ''),
    memberCount: Number(data.memberCount || 0),
    capacity: Number(data.capacity || 1),
    status: (data.status as PublicTeamData['status']) || 'incomplete',
    createdAt: (data.createdAt as Timestamp)?.toDate?.() || new Date(),
    updatedAt: (data.updatedAt as Timestamp)?.toDate?.() || new Date(),
  };
}

export async function getPublicTeams(
  sportId?: string,
  forceRefresh = false
): Promise<PublicTeamData[]> {
  if (sportId) {
    const cached = publicTeamsBySportCache.get(sportId);
    if (!forceRefresh && cached && Date.now() < cached.expiresAt) {
      return cached.data;
    }
    const inflight = inflightPublicTeamsBySportPromises.get(sportId);
    if (!forceRefresh && inflight) {
      return inflight;
    }

    const promise = (async () => {
      const q = query(collection(db, 'publicTeams'), where('sportId', '==', sportId), limit(600));
      const snap = await getDocs(q);
      const list = snap.docs
        .map((d) => mapPublicTeamDoc(d.id, d.data()))
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      publicTeamsBySportCache.set(sportId, { data: list, expiresAt: Date.now() + TEAM_CACHE_TTL_MS });
      return list;
    })().finally(() => {
      if (inflightPublicTeamsBySportPromises.get(sportId) === promise) {
        inflightPublicTeamsBySportPromises.delete(sportId);
      }
    });

    inflightPublicTeamsBySportPromises.set(sportId, promise);
    return promise;
  }

  if (!forceRefresh && publicTeamsAllCache && Date.now() < publicTeamsAllCache.expiresAt) {
    return publicTeamsAllCache.data;
  }
  if (!forceRefresh && inflightPublicTeamsAllPromise) {
    return inflightPublicTeamsAllPromise;
  }

  const promise = (async () => {
    const q = query(collection(db, 'publicTeams'), orderBy('createdAt', 'desc'), limit(2500));
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => mapPublicTeamDoc(d.id, d.data()));
    publicTeamsAllCache = { data: list, expiresAt: Date.now() + TEAM_CACHE_TTL_MS };
    return list;
  })().finally(() => {
    if (inflightPublicTeamsAllPromise === promise) {
      inflightPublicTeamsAllPromise = null;
    }
  });

  inflightPublicTeamsAllPromise = promise;
  return promise;
}

export function subscribePublicTeams(
  cb: (teams: PublicTeamData[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'publicTeams'), orderBy('createdAt', 'desc'), limit(2500));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => mapPublicTeamDoc(d.id, d.data()));
      publicTeamsAllCache = { data: list, expiresAt: Date.now() + TEAM_CACHE_TTL_MS };
      cb(list);
    },
    (error) => {
      console.warn('Public teams listener failed:', error);
      onError?.(error);
    }
  );
}

export async function removeMemberFromTeam(
  teamId: string,
  memberId: string,
  actorId: string,
  isAdminActor = false
): Promise<void> {
  if (isAdminActor && useCloudFunctions) {
    await callServerFn('adminManageTeamServer', {
      action: 'remove_member',
      teamId,
      memberId,
    });
    invalidateTeamReadCaches();
    return;
  }

  await runTxWithRetry(async (tx) => {
    const teamRef = doc(db, 'teams', teamId);
    const memberRef = doc(db, 'students', memberId);
    const publicTeamRef = doc(db, 'publicTeams', teamId);
    const [teamSnap, , publicTeamSnap] = await Promise.all([
      tx.get(teamRef),
      tx.get(memberRef),
      tx.get(publicTeamRef),
    ]);

    if (!teamSnap.exists()) throw new Error('Team not found.');
    const team = teamSnap.data();
    const isLeader = team.leaderId === actorId;

    if (!isLeader && !isAdminActor) {
      throw new Error('Only the team leader or an administrator can remove a member.');
    }
    if (memberId === team.leaderId) {
      throw new Error('Cannot remove the team leader directly. Transfer leadership or disband the team.');
    }

    applyMemberRemovalInTx(tx, teamRef, team, memberRef, memberId, publicTeamSnap);
  });

  if (isAdminActor) {
    const resolvedActor = auth.currentUser?.uid || actorId;
    if (resolvedActor) {
      await logAudit(
        resolvedActor,
        'ADMIN_REMOVE_MEMBER',
        `teams/${teamId}`,
        `Removed member ${memberId} from team ${teamId}`
      );
    }
  }
  invalidateTeamReadCaches();
}

export async function leaveTeam(studentId: string): Promise<void> {
  const studentSnap = await getDoc(doc(db, 'students', studentId));
  if (!studentSnap.exists()) throw new Error('Student not found.');
  const student = studentSnap.data();
  if (!student.teamId) throw new Error('Not in a team.');

  const teamSnap = await getDoc(doc(db, 'teams', student.teamId));
  if (!teamSnap.exists()) throw new Error('Team not found.');
  const team = teamSnap.data();

  if (team.leaderId === studentId) {
    if (team.memberCount > 1) {
      throw new Error('Leaders must remove other members before disbanding/leaving the team.');
    }
    await disbandSoloTeam(student.teamId, studentId);
    return;
  }

  const res = await requestToLeaveTeam(studentId, student.teamId);
  if (!res.success) {
    throw new Error(res.message);
  }
}

async function rejectPendingRequestsForDisbandedTeam(
  teamId: string,
  actorUid: string
): Promise<void> {
  try {
    const snap = await getDocs(
      query(collection(db, 'teamRequests'), where('teamId', '==', teamId), where('status', '==', 'pending'))
    );
    if (snap.empty) return;
    const batch = writeBatch(db);
    snap.docs.forEach((d) => {
      batch.update(d.ref, {
        status: 'rejected',
        resolvedBy: actorUid,
        resolvedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch {
    // Non-critical cleanup if network/rules prevent immediate batch resolution
  }
}

export async function disbandSoloTeam(teamId: string, leaderId: string): Promise<void> {
  await runTxWithRetry(async (tx) => {
    const teamRef = doc(db, 'teams', teamId);
    const studentRef = doc(db, 'students', leaderId);
    const publicTeamRef = doc(db, 'publicTeams', teamId);
    const [teamSnap, publicTeamSnap] = await Promise.all([
      tx.get(teamRef),
      tx.get(publicTeamRef),
    ]);
    if (!teamSnap.exists()) throw new Error('Team not found.');
    const team = teamSnap.data();

    if (team.leaderId !== leaderId) throw new Error('Only the team leader can disband.');
    if (team.memberCount > 1) throw new Error('Remove all other members before disbanding.');

    if (team.qrCredentialId) {
      tx.update(doc(db, 'qrCredentials', team.qrCredentialId), {
        status: 'revoked',
        revokedAt: serverTimestamp(),
      });
    }

    tx.update(teamRef, {
      memberIds: [],
      memberCount: 0,
      status: 'disbanded',
      qrCredentialId: null,
      updatedAt: serverTimestamp(),
    });
    syncPublicTeamInTx(
      tx,
      teamRef.id,
      {
        name: String(team.name || ''),
        sportId: String(team.sportId || ''),
        leaderId: String(team.leaderId || ''),
        memberCount: 0,
        capacity: Number(team.capacity || 1),
        status: 'disbanded',
        createdAt: team.createdAt,
      },
      publicTeamSnap
    );
    tx.update(studentRef, { teamId: null, teamRole: null });
  });
  await rejectPendingRequestsForDisbandedTeam(teamId, auth.currentUser?.uid || leaderId);
  invalidateTeamReadCaches();
}

// ─── Admin Team Controls ─────────────────────────────────────────────────────

export async function adminAssignStudentToTeam(
  teamId: string,
  studentId: string,
  actorId: string
): Promise<void> {
  if (useCloudFunctions) {
    await callServerFn('adminManageTeamServer', {
      action: 'assign_member',
      teamId,
      studentId,
    });
    invalidateTeamReadCaches();
    return;
  }

  await runTxWithRetry(async (tx) => {
    const teamRef = doc(db, 'teams', teamId);
    const studentRef = doc(db, 'students', studentId);
    const publicTeamRef = doc(db, 'publicTeams', teamId);
    const [teamSnap, studentSnap, publicTeamSnap] = await Promise.all([
      tx.get(teamRef),
      tx.get(studentRef),
      tx.get(publicTeamRef),
    ]);
    if (!teamSnap.exists()) throw new Error('Team not found.');
    if (!studentSnap.exists()) throw new Error('Student not found.');
    const team = teamSnap.data();
    const student = studentSnap.data();
    if (student.teamId) throw new Error('Student is already in a team.');
    const members: string[] = Array.isArray(team.memberIds) ? team.memberIds : [];
    if (members.length >= Number(team.capacity)) {
      throw new Error('Team is already at capacity.');
    }
    const newMembers = [...members, studentId];
    const newCount = newMembers.length;
    const newStatus = newCount >= Number(team.capacity) ? 'full' : 'incomplete';
    let qrCredId: string | null = team.qrCredentialId ? String(team.qrCredentialId) : null;
    if (newStatus === 'full' && !qrCredId) {
      const qrRef = doc(collection(db, 'qrCredentials'));
      qrCredId = qrRef.id;
      tx.set(qrRef, {
        teamId,
        token: nanoid(32),
        status: 'active',
        createdAt: serverTimestamp(),
        revokedAt: null,
      });
    }
    tx.update(teamRef, {
      memberIds: newMembers,
      memberCount: newCount,
      status: newStatus,
      qrCredentialId: qrCredId,
      updatedAt: serverTimestamp(),
    });
    syncPublicTeamInTx(
      tx,
      teamRef.id,
      {
        name: String(team.name || ''),
        sportId: String(team.sportId || ''),
        leaderId: String(team.leaderId || ''),
        memberCount: newCount,
        capacity: Number(team.capacity || 1),
        status: newStatus,
        createdAt: team.createdAt,
      },
      publicTeamSnap
    );
    tx.update(studentRef, { teamId, teamRole: 'member' });
  });

  const resolvedActor = auth.currentUser?.uid || actorId;
  if (resolvedActor) {
    await logAudit(
      resolvedActor,
      'ADMIN_ADD_MEMBER',
      `teams/${teamId}`,
      `Assigned student ${studentId} to team ${teamId}`
    );
  }
  invalidateTeamReadCaches();
}

export async function adminChangeTeamLeader(
  teamId: string,
  newLeaderId: string,
  actorId: string
): Promise<void> {
  if (useCloudFunctions) {
    await callServerFn('adminManageTeamServer', {
      action: 'change_leader',
      teamId,
      newLeaderId,
    });
    invalidateTeamReadCaches();
    return;
  }

  await runTxWithRetry(async (tx) => {
    const teamRef = doc(db, 'teams', teamId);
    const newLeaderRef = doc(db, 'students', newLeaderId);
    const publicTeamRef = doc(db, 'publicTeams', teamId);
    const [teamSnap, newLeaderSnap, publicTeamSnap] = await Promise.all([
      tx.get(teamRef),
      tx.get(newLeaderRef),
      tx.get(publicTeamRef),
    ]);
    if (!teamSnap.exists()) throw new Error('Team not found.');
    if (!newLeaderSnap.exists()) throw new Error('New leader profile not found.');
    const team = teamSnap.data();
    const members: string[] = Array.isArray(team.memberIds) ? team.memberIds : [];
    if (!members.includes(newLeaderId)) {
      throw new Error('New leader must belong to the team.');
    }
    const oldLeaderId = String(team.leaderId || '');
    if (oldLeaderId && oldLeaderId !== newLeaderId) {
      tx.update(doc(db, 'students', oldLeaderId), { teamRole: 'member' });
    }
    tx.update(newLeaderRef, { teamRole: 'leader' });
    tx.update(teamRef, {
      leaderId: newLeaderId,
      leaderName: newLeaderSnap.data().name || 'Team Leader',
      updatedAt: serverTimestamp(),
    });
    syncPublicTeamInTx(
      tx,
      teamRef.id,
      {
        name: String(team.name || ''),
        sportId: String(team.sportId || ''),
        leaderId: newLeaderId,
        memberCount: Number(team.memberCount ?? members.length),
        capacity: Number(team.capacity || 1),
        status: String(team.status || 'incomplete'),
        createdAt: team.createdAt,
      },
      publicTeamSnap
    );
  });

  const resolvedActor = auth.currentUser?.uid || actorId;
  if (resolvedActor) {
    await logAudit(
      resolvedActor,
      'CHANGE_TEAM_LEADER',
      `teams/${teamId}`,
      `Changed team leader to ${newLeaderId}`
    );
  }
  invalidateTeamReadCaches();
}

export async function adminUpdateTeamDetails(
  teamId: string,
  updates: Partial<Pick<TeamData, 'name' | 'status'>>,
  actorId: string
): Promise<void> {
  if (useCloudFunctions) {
    if (updates.name !== undefined) {
      await callServerFn('adminManageTeamServer', {
        action: 'rename',
        teamId,
        name: updates.name.trim(),
      });
    }
    if (updates.status !== undefined) {
      await callServerFn('adminManageTeamServer', {
        action: 'set_status',
        teamId,
        status: updates.status,
      });
    }
    invalidateTeamReadCaches();
    return;
  }

  const summaries: string[] = [];
  await runTxWithRetry(async (tx) => {
    const teamRef = doc(db, 'teams', teamId);
    const publicTeamRef = doc(db, 'publicTeams', teamId);
    const [snap, publicTeamSnap] = await Promise.all([tx.get(teamRef), tx.get(publicTeamRef)]);
    if (!snap.exists()) throw new Error('Team not found.');
    const team = snap.data();

    let nextName = String(team.name || '');
    let nextStatus = String(team.status || 'incomplete');
    let nextMemberCount = Number(team.memberCount || 0);

    if (updates.name !== undefined) {
      const cleanName = updates.name.trim();
      if (cleanName.length < 2 || cleanName.length > 60) {
        throw new Error('Team name must be between 2 and 60 characters.');
      }
      nextName = cleanName;
      tx.update(teamRef, { name: cleanName, updatedAt: serverTimestamp() });
      summaries.push(`Renamed team to "${cleanName}"`);
    }

    if (updates.status !== undefined) {
      if (updates.status === 'disbanded') {
        if (team.qrCredentialId) {
          tx.update(doc(db, 'qrCredentials', String(team.qrCredentialId)), {
            status: 'revoked',
            revokedAt: serverTimestamp(),
          });
        }
        for (const memberId of (team.memberIds as string[]) || []) {
          tx.update(doc(db, 'students', memberId), { teamId: null, teamRole: null });
        }
        nextStatus = 'disbanded';
        nextMemberCount = 0;
        tx.update(teamRef, {
          memberIds: [],
          memberCount: 0,
          qrCredentialId: null,
          status: 'disbanded',
          updatedAt: serverTimestamp(),
        });
      } else if (updates.status === 'closed') {
        nextStatus = 'closed';
        tx.update(teamRef, { status: 'closed', updatedAt: serverTimestamp() });
      } else {
        const reopened =
          Number(team.memberCount) >= Number(team.capacity) ? 'full' : 'incomplete';
        nextStatus = reopened;
        tx.update(teamRef, { status: reopened, updatedAt: serverTimestamp() });
      }
      summaries.push(`Changed team status to ${updates.status}`);
    }

    syncPublicTeamInTx(
      tx,
      teamRef.id,
      {
        name: nextName,
        sportId: String(team.sportId || ''),
        leaderId: String(team.leaderId || ''),
        memberCount: nextMemberCount,
        capacity: Number(team.capacity || 1),
        status: nextStatus,
        createdAt: team.createdAt,
      },
      publicTeamSnap
    );
  });

  const resolvedActor = auth.currentUser?.uid || actorId;
  if (updates.status === 'disbanded' && resolvedActor) {
    await rejectPendingRequestsForDisbandedTeam(teamId, resolvedActor);
  }
  if (resolvedActor && summaries.length > 0) {
    await logAudit(resolvedActor, 'UPDATE_TEAM', `teams/${teamId}`, summaries.join('; '));
  }
  invalidateTeamReadCaches();
}

// ─── QR Credentials ──────────────────────────────────────────────────────────

export async function getQRCredential(credId: string) {
  const snap = await getDoc(doc(db, 'qrCredentials', credId));
  if (!snap.exists()) return null;
  const data = snap.data();
  return {
    ...data,
    id: snap.id,
    createdAt: (data.createdAt as Timestamp)?.toDate() || new Date(),
    revokedAt: (data.revokedAt as Timestamp)?.toDate() || null,
  };
}

interface SerializedServerTeam {
  id: string;
  name: string;
  code: string;
  sportId: string;
  leaderId: string;
  leaderName?: string;
  memberIds: string[];
  memberCount: number;
  capacity: number;
  status: TeamData['status'];
  qrCredentialId: string | null;
  checkedIn?: boolean;
  checkedInAtMs?: number | null;
  checkedInBy?: string | null;
  createdAtMs?: number | null;
  updatedAtMs?: number | null;
}

interface SerializedServerStudent {
  uid: string;
  name: string;
  mobile: string;
  email: string;
  className: string;
  department?: string;
  section: string;
  rollNumber: string;
  selectedSport: string;
  teamId: string | null;
  teamRole: 'leader' | 'member' | null;
  status: 'active' | 'inactive';
  extraFields?: Record<string, string>;
  purchasedGoods?: PurchasedGoodItem[];
  goodsPurchaseRef?: string;
  goodsLockedAtMs?: number | null;
  studentQrCredentialId?: string | null;
  studentQrHash?: string | null;
  goodsDelivered?: boolean;
  goodsDeliveredAtMs?: number | null;
  registrationDateMs?: number | null;
}

function deserializeServerTeam(raw: SerializedServerTeam): TeamData {
  return {
    id: raw.id,
    name: raw.name,
    code: raw.code,
    sportId: raw.sportId,
    leaderId: raw.leaderId,
    leaderName: raw.leaderName,
    memberIds: raw.memberIds || [],
    memberCount: raw.memberCount,
    capacity: raw.capacity,
    status: raw.status,
    qrCredentialId: raw.qrCredentialId,
    checkedIn: raw.checkedIn === true,
    checkedInAt: raw.checkedInAtMs ? new Date(raw.checkedInAtMs) : null,
    checkedInBy: raw.checkedInBy ?? null,
    createdAt: raw.createdAtMs ? new Date(raw.createdAtMs) : new Date(),
    updatedAt: raw.updatedAtMs ? new Date(raw.updatedAtMs) : new Date(),
  };
}

function deserializeServerStudent(raw: SerializedServerStudent): StudentProfile {
  return {
    uid: raw.uid,
    name: raw.name,
    mobile: raw.mobile,
    email: raw.email,
    className: raw.className,
    department: raw.department,
    section: raw.section,
    rollNumber: raw.rollNumber,
    selectedSport: raw.selectedSport,
    teamId: raw.teamId,
    teamRole: raw.teamRole,
    status: raw.status,
    extraFields: raw.extraFields,
    purchasedGoods: raw.purchasedGoods,
    goodsPurchaseRef: raw.goodsPurchaseRef,
    goodsLockedAt: raw.goodsLockedAtMs ? new Date(raw.goodsLockedAtMs) : null,
    studentQrCredentialId: raw.studentQrCredentialId ?? null,
    studentQrHash: raw.studentQrHash ?? null,
    goodsDelivered: raw.goodsDelivered === true,
    goodsDeliveredAt: raw.goodsDeliveredAtMs ? new Date(raw.goodsDeliveredAtMs) : null,
    registrationDate: raw.registrationDateMs ? new Date(raw.registrationDateMs) : new Date(),
  };
}

export async function verifyQRToken(
  rawInput: string,
  actorId?: string
): Promise<{
  valid: boolean;
  verificationKind?: 'team' | 'student';
  statusType: 'valid' | 'revoked' | 'invalid';
  team?: TeamData;
  members?: StudentProfile[];
  student?: StudentProfile;
  purchasedGoods?: PurchasedGoodItem[];
  purchaseRef?: string;
  goodsDelivered?: boolean;
  deliveredAt?: Date | null;
  crossMatch?: {
    profileMatch: boolean;
    hashMatch: boolean;
    goodsMatch: boolean;
  };
  credentialId?: string;
  issuedAt?: Date;
  alreadyCheckedIn?: boolean;
  checkedInAt?: Date | null;
  message: string;
}> {
  const resolvedActor = auth.currentUser?.uid || actorId || '';
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) {
    return {
      valid: false,
      statusType: 'invalid',
      message: 'QR payload, credential ID, team code, mobile number, email, or roll number required.',
    };
  }

  let credId = trimmed;
  let payloadTeamId: string | null = null;
  let payloadUid: string | null = null;
  let payloadHash: string | null = null;
  let payloadKind: 'team' | 'student' | null = null;

  try {
    const parsed = JSON.parse(trimmed) as {
      credId?: unknown;
      teamId?: unknown;
      uid?: unknown;
      hash?: unknown;
      kind?: unknown;
    };
    if (parsed && typeof parsed.credId === 'string') credId = parsed.credId.trim();
    if (parsed && typeof parsed.teamId === 'string') payloadTeamId = parsed.teamId.trim();
    if (parsed && typeof parsed.uid === 'string') payloadUid = parsed.uid.trim();
    if (parsed && typeof parsed.hash === 'string') payloadHash = parsed.hash.trim();
    if (parsed && (parsed.kind === 'student' || parsed.kind === 'team')) payloadKind = parsed.kind;
  } catch {
    // Allow direct credential ID, RETRO-XXXXXX team code, mobile number, email, or 13-digit roll number
  }

  const normalizedDigits = normalizeMobile(credId);
  const isMobileLookup = /^[6-9]\d{9}$/.test(normalizedDigits) && !/^\d{13}$/.test(credId);
  const isEmailLookup = !credId.startsWith('{') && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(credId);
  const isRollLookup = /^\d{13}$/.test(credId);
  const isDirectStudentLookup = isRollLookup || isMobileLookup || isEmailLookup;

  if (useCloudFunctions && (payloadKind === 'student' || isDirectStudentLookup)) {
    const res = await callServerFn<
      { rawInput: string },
      {
        valid: boolean;
        verificationKind: 'student';
        statusType: 'valid' | 'revoked' | 'invalid';
        credentialId?: string;
        issuedAtMs?: number;
        student?: SerializedServerStudent;
        team?: SerializedServerTeam;
        purchasedGoods?: PurchasedGoodItem[];
        purchaseRef?: string;
        goodsDelivered?: boolean;
        deliveredAtMs?: number | null;
        crossMatch?: { profileMatch: boolean; hashMatch: boolean; goodsMatch: boolean };
        alreadyCheckedIn?: boolean;
        checkedInAtMs?: number | null;
        message: string;
      }
    >('verifyStudentGoodsQRServer', { rawInput: trimmed });

    if (res.valid) invalidateAuditLogCaches();

    return {
      valid: res.valid,
      verificationKind: 'student',
      statusType: res.statusType,
      credentialId: res.credentialId,
      issuedAt: res.issuedAtMs ? new Date(res.issuedAtMs) : undefined,
      student: res.student ? deserializeServerStudent(res.student) : undefined,
      team: res.team ? deserializeServerTeam(res.team) : undefined,
      purchasedGoods: res.purchasedGoods,
      purchaseRef: res.purchaseRef,
      goodsDelivered: res.goodsDelivered,
      deliveredAt: res.deliveredAtMs ? new Date(res.deliveredAtMs) : null,
      crossMatch: res.crossMatch,
      alreadyCheckedIn: res.alreadyCheckedIn,
      checkedInAt: res.checkedInAtMs ? new Date(res.checkedInAtMs) : null,
      message: res.message,
    };
  }

  if (isDirectStudentLookup) {
    let lookupSnap;
    let lookupLabel = credId;
    if (isRollLookup) {
      lookupSnap = await getDocs(
        query(collection(db, 'students'), where('rollNumber', '==', credId), limit(1))
      );
      lookupLabel = `roll number ${credId}`;
    } else if (isMobileLookup) {
      lookupSnap = await getDocs(
        query(collection(db, 'students'), where('mobile', '==', normalizedDigits), limit(1))
      );
      lookupLabel = `mobile number ${normalizedDigits}`;
    } else {
      const cleanEmail = normalizeEmail(credId);
      lookupSnap = await getDocs(
        query(collection(db, 'students'), where('email', '==', cleanEmail), limit(1))
      );
      lookupLabel = `email ${cleanEmail}`;
    }

    if (lookupSnap.empty) {
      return { valid: false, statusType: 'invalid', message: `No participant found with ${lookupLabel}.` };
    }
    const foundStudent = mapStudentDoc(lookupSnap.docs[0].id, lookupSnap.docs[0].data());
    if (!foundStudent.studentQrCredentialId) {
      return {
        valid: false,
        verificationKind: 'student',
        statusType: 'invalid',
        student: foundStudent,
        purchasedGoods: foundStudent.purchasedGoods,
        message: `${foundStudent.name} (${foundStudent.mobile || foundStudent.email}) has not generated a Virtual E-Pass QR yet.`,
      };
    }
    credId = foundStudent.studentQrCredentialId;
    payloadKind = 'student';
  }

  const isTeamCodeLookup =
    credId.toUpperCase().startsWith('UBA-') ||
    /^RETRO-(?!ORD-)[A-Z0-9]{4,12}$/i.test(credId);

  if (
    useCloudFunctions &&
    payloadKind !== 'student' &&
    !isDirectStudentLookup &&
    (isTeamCodeLookup || Boolean(payloadTeamId))
  ) {
    const res = await callServerFn<
      { rawInput: string },
      {
        valid: boolean;
        statusType: 'valid' | 'revoked' | 'invalid';
        team?: SerializedServerTeam;
        members?: SerializedServerStudent[];
        credentialId?: string;
        issuedAtMs?: number;
        alreadyCheckedIn?: boolean;
        checkedInAtMs?: number | null;
        message: string;
      }
    >('verifyTeamQRServer', { rawInput });

    if (res.valid && !res.alreadyCheckedIn) {
      invalidateTeamReadCaches();
    }

    return {
      valid: res.valid,
      verificationKind: 'team',
      statusType: res.statusType,
      team: res.team ? deserializeServerTeam(res.team) : undefined,
      members: res.members ? res.members.map(deserializeServerStudent) : undefined,
      credentialId: res.credentialId,
      issuedAt: res.issuedAtMs ? new Date(res.issuedAtMs) : undefined,
      alreadyCheckedIn: res.alreadyCheckedIn,
      checkedInAt: res.checkedInAtMs ? new Date(res.checkedInAtMs) : null,
      message: res.message,
    };
  }

  if (isTeamCodeLookup) {
    const teamCode = credId.toUpperCase();
    const tSnap = await getDocs(query(collection(db, 'teams'), where('code', '==', teamCode), limit(1)));
    if (tSnap.empty) {
      return { valid: false, statusType: 'invalid', message: `No team found with code ${teamCode}.` };
    }
    const tDoc = tSnap.docs[0];
    const tTeam = mapTeamDoc(tDoc.id, tDoc.data());
    if (!tTeam.qrCredentialId) {
      return {
        valid: false,
        verificationKind: 'team',
        statusType: 'invalid',
        team: tTeam,
        message: `Team "${tTeam.name}" is ${tTeam.status} (${tTeam.memberCount}/${tTeam.capacity}) and has no active QR credential.`,
      };
    }
    credId = tTeam.qrCredentialId;
  }

  if (!credId || credId.includes('/')) {
    return { valid: false, statusType: 'invalid', message: 'Malformed QR credential identifier.' };
  }

  const credSnap = await getDoc(doc(db, 'qrCredentials', credId));
  if (!credSnap.exists()) {
    return { valid: false, statusType: 'invalid', message: 'QR credential does not exist.' };
  }
  const cred = credSnap.data();

  // ── Student Profile + Purchased Goods Cross-Match Verification ──────────────
  if (cred.kind === 'student' || payloadKind === 'student') {
    const targetStudentId = String(cred.studentId || payloadUid || '');
    if (!targetStudentId) {
      return { valid: false, verificationKind: 'student', statusType: 'invalid', message: 'Malformed student credential.' };
    }
    const student = await getStudentProfile(targetStudentId);
    if (!student) {
      return { valid: false, verificationKind: 'student', statusType: 'invalid', message: 'Associated student profile not found.' };
    }

    const credGoods = normalizePurchasedGoods(
      Array.isArray(cred.goodsSnapshot) ? (cred.goodsSnapshot as PurchasedGoodItem[]) : []
    );
    const profileGoods = normalizePurchasedGoods(student.purchasedGoods || []);
    const expectedHash = await computeStudentGoodsHash({
      uid: student.uid,
      rollNumber: student.rollNumber || '',
      email: student.email,
      selectedSport: student.selectedSport,
      goods: credGoods,
      token: String(cred.token || ''),
    });

    const profileMatch =
      (!payloadUid || payloadUid === student.uid) &&
      cred.studentId === student.uid &&
      student.studentQrCredentialId === credId &&
      String(cred.rollNumber || '') === String(student.rollNumber || '') &&
      cred.selectedSport === student.selectedSport &&
      student.status === 'active';

    const hashMatch =
      expectedHash === cred.goodsHash &&
      student.studentQrHash === cred.goodsHash &&
      (!payloadHash || payloadHash === cred.goodsHash);

    const studentTeam = student.teamId ? await getTeam(student.teamId).catch(() => null) : null;
    const goodsMatch = JSON.stringify(credGoods) === JSON.stringify(profileGoods) && credGoods.length > 0;
    const isCredentialActive = cred.status === 'active';
    const allMatched = profileMatch && hashMatch && goodsMatch && isCredentialActive;

    if (!allMatched) {
      return {
        valid: false,
        verificationKind: 'student',
        statusType: !isCredentialActive ? 'revoked' : 'invalid',
        credentialId: credId,
        student,
        team: studentTeam || undefined,
        purchasedGoods: credGoods,
        purchaseRef: String(cred.purchaseRef || student.goodsPurchaseRef || ''),
        goodsDelivered: cred.goodsDelivered === true,
        deliveredAt: (cred.deliveredAt as Timestamp)?.toDate?.() || null,
        crossMatch: { profileMatch, hashMatch, goodsMatch },
        message: !isCredentialActive
          ? 'Student QR credential is revoked.'
          : 'Cross-match integrity failure: QR payload does not match saved student profile or purchased goods.',
      };
    }

    if (resolvedActor) {
      await logAudit(
        resolvedActor,
        'VERIFY_STUDENT_GOODS_QR',
        `students/${student.uid}`,
        `Cross-matched student QR ${credId} (${student.rollNumber}) · ${credGoods.length} goods item(s)`
      );
    }

    const delivered = cred.goodsDelivered === true;
    return {
      valid: true,
      verificationKind: 'student',
      statusType: 'valid',
      credentialId: credId,
      issuedAt: (cred.createdAt as Timestamp)?.toDate?.() || new Date(),
      student,
      team: studentTeam || undefined,
      purchasedGoods: credGoods,
      purchaseRef: String(cred.purchaseRef || student.goodsPurchaseRef || ''),
      goodsDelivered: delivered,
      deliveredAt: (cred.deliveredAt as Timestamp)?.toDate?.() || null,
      crossMatch: { profileMatch, hashMatch, goodsMatch },
      alreadyCheckedIn: delivered,
      checkedInAt: (cred.deliveredAt as Timestamp)?.toDate?.() || null,
      message: delivered
        ? `Cross-match verified for ${student.name} — goods already handed over earlier.`
        : `Cross-match verified: profile, cryptographic hash & ${credGoods.length} purchased item(s) match.`,
    };
  }

  // ── Full Team Pass Verification ───────────────────────────────────────────
  if (payloadTeamId && payloadTeamId !== cred.teamId) {
    return { valid: false, verificationKind: 'team', statusType: 'invalid', message: 'QR payload team mismatch.' };
  }

  const txOutcome = await runTxWithRetry(async (tx) => {
    const teamRef = doc(db, 'teams', String(cred.teamId));
    const teamSnap = await tx.get(teamRef);
    if (!teamSnap.exists()) {
      return { kind: 'missing' as const };
    }
    const rawTeam = teamSnap.data();
    const mappedTeam = mapTeamDoc(teamSnap.id, rawTeam);

    if (cred.status !== 'active' || mappedTeam.status !== 'full' || mappedTeam.qrCredentialId !== credId) {
      return { kind: 'revoked' as const, team: mappedTeam };
    }

    if (mappedTeam.checkedIn === true) {
      return { kind: 'already' as const, team: mappedTeam };
    }

    tx.update(teamRef, {
      checkedIn: true,
      checkedInAt: serverTimestamp(),
      checkedInBy: resolvedActor,
      updatedAt: serverTimestamp(),
    });
    return {
      kind: 'checked_in' as const,
      team: { ...mappedTeam, checkedIn: true, checkedInAt: new Date(), checkedInBy: resolvedActor },
    };
  });

  if (txOutcome.kind === 'missing') {
    return { valid: false, verificationKind: 'team', statusType: 'invalid', message: 'Associated team not found.' };
  }

  if (txOutcome.kind === 'revoked') {
    return {
      valid: false,
      verificationKind: 'team',
      statusType: 'revoked',
      credentialId: credId,
      team: txOutcome.team,
      message:
        cred.status !== 'active'
          ? 'QR credential has been revoked because team membership changed.'
          : txOutcome.team.qrCredentialId !== credId
          ? 'Outdated QR credential — a newer credential was issued for this team.'
          : `Team is currently "${txOutcome.team.status}" (${txOutcome.team.memberCount}/${txOutcome.team.capacity}) and not eligible.`,
    };
  }

  const members = await getTeamMembersByIds(txOutcome.team.memberIds || []);
  const alreadyCheckedIn = txOutcome.kind === 'already';

  if (resolvedActor) {
    await logAudit(
      resolvedActor,
      'VERIFY_TEAM_QR',
      `teams/${txOutcome.team.id}`,
      `Verified QR ${credId} for team "${txOutcome.team.name}" (${txOutcome.team.code}) — ${
        alreadyCheckedIn ? 'repeat scan (already checked in)' : 'check-in recorded'
      }`
    );
  }

  if (!alreadyCheckedIn) {
    invalidateTeamReadCaches();
  }

  return {
    valid: true,
    verificationKind: 'team',
    statusType: 'valid',
    credentialId: credId,
    issuedAt: (cred.createdAt as Timestamp)?.toDate?.() || new Date(),
    alreadyCheckedIn,
    checkedInAt: txOutcome.team.checkedInAt || new Date(),
    team: txOutcome.team,
    members,
    message: alreadyCheckedIn
      ? 'Verified complete team — already checked in earlier (not double-counted).'
      : 'Verified complete team — gate check-in recorded.',
  };
}

// ─── Event Settings ──────────────────────────────────────────────────────────

const SETTINGS_DOC = 'main';

export const DEFAULT_EVENT_SETTINGS: EventSettings = {
  tempEventName: RETRO_OFFICIAL_IDENTITY.primaryBrand,
  officialEventTitle: RETRO_OFFICIAL_IDENTITY.officialEventTitle,
  officialTitlePublished: true,
  eventDescription:
    `${RETRO_OFFICIAL_IDENTITY.primaryBrand} — ${RETRO_OFFICIAL_IDENTITY.officialEventTitle} featuring Cricket, Throwball, Volleyball, Athletics, and Badminton alongside the official festival programme and Virtual QR E-Pass verification.`,
  eventDate: EVENT_DATE_ISO,
  countdownTarget: EVENT_COUNTDOWN_TARGET_IST,
  clubInfo: RETRO_OFFICIAL_IDENTITY.organisingAssociation,
  collegeName: '',
  contactEmail: '',
  contactPhone: '',
  whatsappLink: '',
  authorizedDomains: [...DEFAULT_AUTHORIZED_DOMAINS],
  registrationOpen: true,
  sportRegistrationOpen: true,
  emailPasswordAuthEnabled: true,
};

export async function getEventSettings(forceRefresh = false): Promise<EventSettings> {
  if (!forceRefresh && settingsCache && Date.now() < settingsCache.expiresAt) {
    return settingsCache.data;
  }
  if (!forceRefresh) {
    const persisted = readLocalCacheWithTtl<EventSettings>(SETTINGS_STORAGE_KEY);
    if (persisted) {
      const normalized: EventSettings = {
        ...persisted,
        officialEventTitle: normalizeOfficialEventTitle(persisted.officialEventTitle),
        eventDate: persisted.eventDate?.trim() || EVENT_DATE_ISO,
        countdownTarget: persisted.countdownTarget?.trim() || EVENT_COUNTDOWN_TARGET_IST,
      };
      settingsCache = { data: normalized, expiresAt: Date.now() + PUBLIC_TTL_MS };
      return normalized;
    }
  }
  if (!inflightSettingsPromise) {
    inflightSettingsPromise = getDoc(doc(db, 'eventSettings', SETTINGS_DOC))
      .then((snap) => {
        const raw = !snap.exists()
          ? DEFAULT_EVENT_SETTINGS
          : { ...DEFAULT_EVENT_SETTINGS, ...(snap.data() as Partial<EventSettings>) };
        const merged: EventSettings = {
          ...raw,
          officialEventTitle: normalizeOfficialEventTitle(raw.officialEventTitle),
          eventDate: raw.eventDate?.trim() || EVENT_DATE_ISO,
          countdownTarget: raw.countdownTarget?.trim() || EVENT_COUNTDOWN_TARGET_IST,
        };
        settingsCache = { data: merged, expiresAt: Date.now() + PUBLIC_TTL_MS };
        writeLocalCacheTtl(SETTINGS_STORAGE_KEY, merged);
        return merged;
      })
      .finally(() => {
        inflightSettingsPromise = null;
      });
  }
  return inflightSettingsPromise;
}

export async function updateEventSettings(
  data: Partial<EventSettings>,
  actorId?: string
): Promise<void> {
  await setDoc(doc(db, 'eventSettings', SETTINGS_DOC), data, { merge: true });
  invalidatePublicConfigCache();
  if (actorId) {
    await logAudit(
      actorId,
      'UPDATE_EVENT_SETTINGS',
      `eventSettings/${SETTINGS_DOC}`,
      `Updated settings (${Object.keys(data).join(', ')})`
    );
  }
}

// ─── Admin & Audit Logs ──────────────────────────────────────────────────────

export async function isAdminUser(
  uid: string,
  forceRefreshToken = false,
  emailHint?: string | null
): Promise<boolean> {
  const current = auth.currentUser;
  let hasAdminClaim = false;
  if (current && current.uid === uid) {
    try {
      const tokenRes = await current.getIdTokenResult(forceRefreshToken);
      hasAdminClaim = tokenRes.claims?.admin === true;
    } catch {
      // Ignore token claim read errors
    }
  }

  try {
    const adminRef = doc(db, 'adminUsers', uid);
    const snap = forceRefreshToken ? await getDocFromServer(adminRef) : await getDoc(adminRef);
    if (snap.exists()) {
      return snap.data().status === 'active';
    }
  } catch {
    if (!forceRefreshToken && hasAdminClaim) return true;
  }

  const cleanEmail = normalizeEmail(emailHint || current?.email || '');
  if (cleanEmail) {
    try {
      const emailDocRef = doc(db, 'adminUsers', cleanEmail);
      const emailDocSnap = forceRefreshToken
        ? await getDocFromServer(emailDocRef)
        : await getDoc(emailDocRef);
      if (emailDocSnap.exists()) {
        return emailDocSnap.data().status === 'active';
      }
    } catch {
      // Ignore missing or unpermitted direct email-keyed admin lookup
    }

    try {
      const q = query(collection(db, 'adminUsers'), where('email', '==', cleanEmail), limit(3));
      const snap = await getDocs(q);
      const activeMatch = snap.docs.find((d) => d.data().status === 'active');
      if (activeMatch) return true;
    } catch {
      // Unverified callers cannot query adminUsers by email
    }
  }

  return hasAdminClaim;
}

export async function getAdminUsers(): Promise<AdminUserRecord[]> {
  const snap = await getDocs(collection(db, 'adminUsers'));
  return snap.docs.map((d) => ({
    ...d.data(),
    uid: d.id,
    createdAt: (d.data().createdAt as Timestamp)?.toDate(),
  })) as AdminUserRecord[];
}

export async function logAudit(
  actorId: string,
  action: string,
  target: string,
  summary: string
): Promise<void> {
  const ref = doc(collection(db, 'auditLogs'));
  await setDoc(ref, {
    actorId,
    action,
    target,
    summary,
    timestamp: serverTimestamp(),
  });
  invalidateAuditLogCaches();
}

export async function getAuditLogs(max = 50, forceRefresh = false): Promise<AuditLogRecord[]> {
  if (!forceRefresh && auditLogsCache && auditLogsCache.max >= max && Date.now() < auditLogsCache.expiresAt) {
    return auditLogsCache.data.slice(0, max);
  }
  if (!forceRefresh && inflightAuditLogsPromise && inflightAuditLogsPromise.max >= max) {
    const res = await inflightAuditLogsPromise.promise;
    return res.slice(0, max);
  }

  const promise = (async () => {
    const q = query(collection(db, 'auditLogs'), orderBy('timestamp', 'desc'), limit(max));
    const snap = await getDocs(q);
    const data = snap.docs.map((d) => ({
      ...d.data(),
      id: d.id,
      timestamp: (d.data().timestamp as Timestamp)?.toDate() || new Date(),
    })) as AuditLogRecord[];
    auditLogsCache = { max, data, expiresAt: Date.now() + ADMIN_CACHE_TTL_MS };
    return data;
  })().finally(() => {
    if (inflightAuditLogsPromise?.promise === promise) {
      inflightAuditLogsPromise = null;
    }
  });

  inflightAuditLogsPromise = { max, promise };
  return promise;
}

export async function getAuditLogsPage(
  pageSize = 50,
  lastDoc?: QueryDocumentSnapshot,
  actionFilter?: string
): Promise<{ docs: QueryDocumentSnapshot[]; logs: AuditLogRecord[]; hasMore: boolean }> {
  const cleanAction = actionFilter && actionFilter !== 'all' ? actionFilter.trim() : '';
  const constraints: import('firebase/firestore').QueryConstraint[] = [];
  if (cleanAction) constraints.push(where('action', '==', cleanAction));
  constraints.push(orderBy('timestamp', 'desc'));
  if (lastDoc) constraints.push(startAfter(lastDoc));
  constraints.push(limit(pageSize + 1));

  const snap = await getDocs(query(collection(db, 'auditLogs'), ...constraints));
  const hasMore = snap.docs.length > pageSize;
  const pageDocs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
  const logs = pageDocs.map((d) => ({
    ...d.data(),
    id: d.id,
    timestamp: (d.data().timestamp as Timestamp)?.toDate() || new Date(),
  })) as AuditLogRecord[];
  return { docs: pageDocs, logs, hasMore };
}

export async function getStudentsPage(params: {
  pageSize?: number;
  lastDoc?: QueryDocumentSnapshot;
  sportId?: string;
  status?: string;
}): Promise<{
  docs: QueryDocumentSnapshot[];
  students: StudentProfile[];
  hasMore: boolean;
}> {
  const safeLimit = Math.min(500, Math.max(10, params.pageSize || 100));
  const constraints: import('firebase/firestore').QueryConstraint[] = [];
  if (params.sportId && params.sportId !== 'all') {
    constraints.push(where('selectedSport', '==', params.sportId));
  } else if (params.status && params.status !== 'all') {
    constraints.push(where('status', '==', params.status));
  }
  constraints.push(orderBy('registrationDate', 'desc'));
  if (params.lastDoc) constraints.push(startAfter(params.lastDoc));
  constraints.push(limit(safeLimit + 1));

  const snap = await getDocs(query(collection(db, 'students'), ...constraints));
  const hasMore = snap.docs.length > safeLimit;
  const pageDocs = hasMore ? snap.docs.slice(0, safeLimit) : snap.docs;
  return {
    docs: pageDocs,
    students: pageDocs.map((d) => mapStudentDoc(d.id, d.data())),
    hasMore,
  };
}

// ─── Reports & Queries ───────────────────────────────────────────────────────

export async function getStudentsByTeamId(teamId: string): Promise<StudentProfile[]> {
  const q = query(collection(db, 'students'), where('teamId', '==', teamId));
  const snap = await getDocs(q);
  return snap.docs.map((d) => mapStudentDoc(d.id, d.data()));
}

export async function getTeamMembersByIds(memberIds: string[]): Promise<StudentProfile[]> {
  const uniqueIds = Array.from(new Set(memberIds.filter(Boolean)));
  if (!uniqueIds.length) return [];
  const results = await Promise.all(uniqueIds.map((uid) => getStudentProfile(uid)));
  return results.filter((m): m is StudentProfile => Boolean(m));
}

export async function getUnassignedStudents(): Promise<StudentProfile[]> {
  const q = query(collection(db, 'students'), where('teamId', '==', null));
  const snap = await getDocs(q);
  return snap.docs.map((d) => mapStudentDoc(d.id, d.data()));
}

export async function getStudentsBySport(sportId: string): Promise<StudentProfile[]> {
  const q = query(collection(db, 'students'), where('selectedSport', '==', sportId));
  const snap = await getDocs(q);
  return snap.docs.map((d) => mapStudentDoc(d.id, d.data()));
}
