import { auth, db } from '../lib/firebase';
import {
  collection,
  doc,
  getDoc,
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
  type TeamRequestData,
  type EventSettings,
  type AdminUserRecord,
  type AuditLogRecord,
} from '../store/appStore';
import {
  formatStudentAcademic,
  nanoid,
  normalizeEmail,
  normalizeMobile,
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
  maxAttempts = 3
): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      return await runTransaction(db, updateFn);
    } catch (err) {
      lastErr = err;
      if (attempt < maxAttempts - 1 && isTransientFirestoreError(err)) {
        const delayMs = 90 * (attempt + 1) + Math.floor(Math.random() * 120);
        await new Promise((r) => setTimeout(r, delayMs));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

const PUBLIC_TTL_MS = 45_000;
const TEAM_CACHE_TTL_MS = 15_000;

let settingsCache: { data: EventSettings; expiresAt: number } | null = null;
let inflightSettingsPromise: Promise<EventSettings> | null = null;

let sportsCache: { data: SportData[]; expiresAt: number } | null = null;
let inflightSportsPromise: Promise<SportData[]> | null = null;

let teamsAllCache: { data: TeamData[]; expiresAt: number } | null = null;
const teamsBySportCache = new Map<string, { data: TeamData[]; expiresAt: number }>();

function invalidatePublicConfigCache() {
  settingsCache = null;
  sportsCache = null;
}

function invalidateTeamReadCaches() {
  teamsAllCache = null;
  teamsBySportCache.clear();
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

export async function createStudentProfileAtomically(
  uid: string,
  data: Omit<StudentProfile, 'uid' | 'registrationDate' | 'status'>
): Promise<void> {
  const mobile = normalizeMobile(data.mobile);
  const email = normalizeEmail(data.email);
  const rollNumber = normalizeRollNumber(data.rollNumber);

  if (!/^\d{13}$/.test(rollNumber)) {
    throw new Error('Roll number must be an exact 13-digit numeric integer (0-9 only).');
  }

  const mobileLockRef = doc(db, 'studentUniqueLocks', lockId('mobile', mobile));
  const rollLockRef = doc(db, 'studentUniqueLocks', lockId('roll', rollNumber));
  const emailLockRef = doc(db, 'studentUniqueLocks', lockId('email', email));
  const studentRef = doc(db, 'students', uid);

  await runTxWithRetry(async (tx) => {
    const [existingStudent, mSnap, rSnap, eSnap] = await Promise.all([
      tx.get(studentRef),
      tx.get(mobileLockRef),
      tx.get(rollLockRef),
      tx.get(emailLockRef),
    ]);

    if (existingStudent.exists()) {
      throw new Error('Student profile already exists for this account.');
    }
    if (mSnap.exists()) {
      throw new Error('This mobile number is already registered.');
    }
    if (rSnap.exists()) {
      throw new Error('This roll number is already registered.');
    }
    if (eSnap.exists()) {
      throw new Error('This email address is already registered.');
    }

    tx.set(mobileLockRef, { uid, type: 'mobile', createdAt: serverTimestamp() });
    tx.set(rollLockRef, { uid, type: 'roll', createdAt: serverTimestamp() });
    tx.set(emailLockRef, { uid, type: 'email', createdAt: serverTimestamp() });

    tx.set(studentRef, {
      ...data,
      uid,
      mobile,
      email,
      rollNumber,
      teamId: null,
      teamRole: null,
      status: 'active',
      registrationDate: serverTimestamp(),
    });
  });
}

// ─── Students ────────────────────────────────────────────────────────────────

export async function getStudentProfile(uid: string): Promise<StudentProfile | null> {
  const snap = await getDoc(doc(db, 'students', uid));
  if (!snap.exists()) return null;
  const data = snap.data();
  return {
    ...data,
    uid: snap.id,
    registrationDate: (data.registrationDate as Timestamp)?.toDate() || new Date(),
  } as StudentProfile;
}

export function subscribeStudentProfile(
  uid: string,
  cb: (profile: StudentProfile | null) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'students', uid),
    (snap) => {
      if (!snap.exists()) {
        cb(null);
        return;
      }
      const data = snap.data();
      cb({
        ...data,
        uid: snap.id,
        registrationDate: (data.registrationDate as Timestamp)?.toDate() || new Date(),
      } as StudentProfile);
    },
    (error) => {
      console.warn('Student profile listener failed:', error);
      cb(null);
    }
  );
}

export async function getAllStudents(
  pageSize = 500,
  lastDoc?: QueryDocumentSnapshot
): Promise<{ docs: QueryDocumentSnapshot[]; students: StudentProfile[] }> {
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
    return {
      docs: snap.docs,
      students: snap.docs.map((d) => ({
        ...d.data(),
        uid: d.id,
        registrationDate: (d.data().registrationDate as Timestamp)?.toDate() || new Date(),
      })) as StudentProfile[],
    };
  }

  // Automatic cursor batching for 1,000+ student datasets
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

  return {
    docs: allDocs,
    students: allDocs.map((d) => ({
      ...d.data(),
      uid: d.id,
      registrationDate: (d.data().registrationDate as Timestamp)?.toDate() || new Date(),
    })) as StudentProfile[],
  };
}

export async function adminUpdateStudent(
  uid: string,
  updates: Partial<StudentProfile>,
  actorId: string
): Promise<void> {
  await updateDoc(doc(db, 'students', uid), updates as Record<string, unknown>);
  await logAudit(actorId, 'UPDATE_STUDENT', `students/${uid}`, `Updated student record (${Object.keys(updates).join(', ')})`);
}

// ─── Sports ──────────────────────────────────────────────────────────────────

export async function getAllSports(): Promise<SportData[]> {
  if (sportsCache && Date.now() < sportsCache.expiresAt) {
    return sportsCache.data;
  }
  if (!inflightSportsPromise) {
    const q = query(collection(db, 'sports'), orderBy('displayOrder'));
    inflightSportsPromise = getDocs(q)
      .then((snap) => {
        const list = snap.docs
          .map((d) => ({ ...d.data(), id: d.id } as SportData))
          .filter((s) => s.active !== false);
        sportsCache = { data: list, expiresAt: Date.now() + PUBLIC_TTL_MS };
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
  return snap.docs.map((d) => ({ ...d.data(), id: d.id } as SportData));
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

export async function initializeDefaultSports(): Promise<{ added: number; updated: number }> {
  const existing = await getDocs(collection(db, 'sports'));
  const existingMap = new Map(existing.docs.map((d) => [d.id, d.data()]));

  const defaults: SportData[] = [
    {
      id: 'cricket',
      name: 'Cricket',
      description: '11-a-side campus knockout championship with full match rules.',
      imageUrl: 'https://images.unsplash.com/photo-1540747913346-19e32dc3e97e?w=1200&q=80',
      teamCapacity: 11,
      participationModel: 'team',
      category: 'outdoor',
      customFields: [],
      equipmentRequirements: 'Team whites / jersey and personal protective kit recommended',
      active: true,
      displayOrder: 1,
    },
    {
      id: 'football',
      name: 'Football',
      description: 'High-intensity turf battle requiring stamina, tactics, and squad synergy.',
      imageUrl: 'https://images.unsplash.com/photo-1575361204480-aadea25e6e68?w=1200&q=80',
      teamCapacity: 11,
      participationModel: 'team',
      category: 'outdoor',
      customFields: [],
      equipmentRequirements: 'Football studs / turf boots and shin guards',
      active: true,
      displayOrder: 2,
    },
    {
      id: 'hockey',
      name: 'Field Hockey',
      description: 'Speed, stick skills, and disciplined field positioning.',
      imageUrl: '/sports/hockey.jpg',
      teamCapacity: 11,
      participationModel: 'team',
      category: 'outdoor',
      customFields: [],
      equipmentRequirements: 'Hockey stick, shin pads, mouthguard',
      active: true,
      displayOrder: 3,
    },
    {
      id: 'volleyball',
      name: 'Volleyball',
      description: 'Six-player rotation showdown — precision sets and explosive spikes.',
      imageUrl: 'https://images.unsplash.com/photo-1612872087720-bb876e2e67d1?w=1200&q=80',
      teamCapacity: 6,
      participationModel: 'team',
      category: 'outdoor',
      customFields: [],
      equipmentRequirements: 'Non-marking court shoes',
      active: true,
      displayOrder: 4,
    },
    {
      id: 'basketball',
      name: 'Basketball',
      description: 'Full-court 5v5 fast-break action under the floodlights.',
      imageUrl: '/sports/basketball.jpg',
      teamCapacity: 5,
      participationModel: 'team',
      category: 'outdoor',
      customFields: [],
      equipmentRequirements: 'Basketball court shoes',
      active: true,
      displayOrder: 5,
    },
    {
      id: 'handball',
      name: 'Handball',
      description: 'Fast-paced 7-a-side court attack, quick passes, and goalkeeping.',
      imageUrl: '/sports/handball.jpg',
      teamCapacity: 7,
      participationModel: 'team',
      category: 'outdoor',
      customFields: [],
      equipmentRequirements: 'Non-marking court shoes',
      active: true,
      displayOrder: 6,
    },
    {
      id: 'throwball',
      name: 'Throwball',
      description: 'Seven-player net court precision, reflexes, and coordination.',
      imageUrl: '/sports/throwball.jpg',
      teamCapacity: 7,
      participationModel: 'team',
      category: 'outdoor',
      customFields: [],
      equipmentRequirements: 'Court shoes and sports jersey',
      active: true,
      displayOrder: 7,
    },
    {
      id: 'athletics',
      name: 'Athletics',
      description: 'Solo track & field championship — Sprints, Jumps, and Throws.',
      imageUrl: 'https://images.unsplash.com/photo-1552674605-db6ffd4facb5?w=1200&q=80',
      teamCapacity: 1,
      participationModel: 'individual',
      category: 'outdoor',
      customFields: [
        {
          id: 'athleticsDiscipline',
          label: 'Athletics Discipline',
          type: 'select',
          required: true,
          options: ['Sprints', 'Jumps', 'Throws', 'Distance'],
        },
        {
          id: 'shoeSize',
          label: 'Shoe Size (UK/India)',
          type: 'select',
          required: true,
          options: ['UK 5', 'UK 6', 'UK 7', 'UK 8', 'UK 9', 'UK 10', 'UK 11', 'UK 12'],
        },
      ],
      equipmentRequirements: 'Running shoes / track spikes required',
      active: true,
      displayOrder: 8,
    },
    {
      id: 'tennis',
      name: 'Tennis',
      description: 'Baseline power and net precision on the hard court.',
      imageUrl: 'https://images.unsplash.com/photo-1595435934249-5df7ed86e1c0?w=1200&q=80',
      teamCapacity: 2,
      participationModel: 'team',
      category: 'outdoor',
      customFields: [],
      equipmentRequirements: 'Tennis racquet and court shoes',
      active: true,
      displayOrder: 9,
    },
    {
      id: 'swimming',
      name: 'Swimming',
      description: 'Individual lane sprints and stroke competition.',
      imageUrl: '/sports/swimming.jpg',
      teamCapacity: 1,
      participationModel: 'individual',
      category: 'outdoor',
      customFields: [],
      equipmentRequirements: 'Swimwear, cap, and goggles required',
      active: true,
      displayOrder: 10,
    },
    {
      id: 'skating',
      name: 'Skating',
      description: 'Solo speed, balance, and sharp turns on the rink.',
      imageUrl: '/sports/skating.jpg',
      teamCapacity: 1,
      participationModel: 'individual',
      category: 'outdoor',
      customFields: [
        {
          id: 'skateSize',
          label: 'Skate Size (UK/EU)',
          type: 'text',
          required: true,
          placeholder: 'e.g. UK 8 / EU 42',
        },
      ],
      equipmentRequirements: 'Helmet and safety pads mandatory',
      active: true,
      displayOrder: 11,
    },
    {
      id: 'chess',
      name: 'Chess',
      description: 'Pure tactical brilliance — openings, endgames, and clock mastery.',
      imageUrl: 'https://images.unsplash.com/photo-1529699211952-734e80c4d42b?w=1200&q=80',
      teamCapacity: 2,
      participationModel: 'team',
      category: 'indoor',
      customFields: [],
      equipmentRequirements: 'Standard tournament boards provided',
      active: true,
      displayOrder: 12,
    },
    {
      id: 'carrom',
      name: 'Carrom',
      description: 'Tactical board precision and clean pocketing under pressure.',
      imageUrl: '/sports/carrom.jpg',
      teamCapacity: 4,
      participationModel: 'team',
      category: 'indoor',
      customFields: [],
      equipmentRequirements: 'Strikers provided at venue',
      active: true,
      displayOrder: 13,
    },
    {
      id: 'badminton',
      name: 'Badminton',
      description: 'Sharp reflexes and razor-thin net drops across singles and doubles play.',
      imageUrl: 'https://images.unsplash.com/photo-1626224583764-f87db24ac4ea?w=1200&q=80',
      teamCapacity: 2,
      participationModel: 'team',
      category: 'indoor',
      customFields: [],
      equipmentRequirements: 'Personal racquet & non-marking indoor shoes',
      active: true,
      displayOrder: 14,
    },
    {
      id: 'table-tennis',
      name: 'Table Tennis',
      description: 'Spin, speed, and microsecond reactions at the championship table.',
      imageUrl: 'https://images.unsplash.com/photo-1534158914592-062992fbe900?w=1200&q=80',
      teamCapacity: 2,
      participationModel: 'team',
      category: 'indoor',
      customFields: [],
      equipmentRequirements: 'Personal paddle optional',
      active: true,
      displayOrder: 15,
    },
    {
      id: 'yoga',
      name: 'Yoga',
      description: 'Individual asana mastery, flexibility, balance, and breath discipline.',
      imageUrl: '/sports/yoga.jpg',
      teamCapacity: 1,
      participationModel: 'individual',
      category: 'indoor',
      customFields: [],
      equipmentRequirements: 'Yoga mat recommended',
      active: true,
      displayOrder: 16,
    },
    {
      id: 'boxing',
      name: 'Boxing',
      description: 'Discipline, footwork, and ring craft across weight categories.',
      imageUrl: '/sports/boxing.jpg',
      teamCapacity: 2,
      participationModel: 'team',
      category: 'indoor',
      customFields: [
        {
          id: 'gloveSize',
          label: 'Glove Size (oz)',
          type: 'select',
          required: true,
          options: ['10 oz', '12 oz', '14 oz', '16 oz'],
        },
      ],
      equipmentRequirements: 'Hand wraps and mouthguard mandatory',
      active: true,
      displayOrder: 17,
    },
  ];

  const batch = writeBatch(db);
  let added = 0;
  let updated = 0;
  defaults.forEach(({ id, ...sport }) => {
    const existingDoc = existingMap.get(id);
    const ref = doc(db, 'sports', id);
    if (!existingDoc) {
      batch.set(ref, sport);
      added += 1;
    } else if (
      ((id === 'athletics' || id === 'skating') &&
        (existingDoc.teamCapacity !== 1 || existingDoc.participationModel !== 'individual')) ||
      (id === 'hockey' && existingDoc.name !== 'Field Hockey') ||
      existingDoc.displayOrder !== sport.displayOrder ||
      existingDoc.category !== sport.category
    ) {
      batch.update(ref, {
        name: sport.name,
        description: sport.description,
        teamCapacity: sport.teamCapacity,
        participationModel: sport.participationModel,
        category: sport.category,
        displayOrder: sport.displayOrder,
      });
      updated += 1;
    }
  });
  if (added > 0 || updated > 0) {
    await batch.commit();
    invalidatePublicConfigCache();
  }
  return { added, updated };
}

export async function changeStudentSport(
  uid: string,
  newSportId: string,
  extraFields: Record<string, string> = {}
): Promise<void> {
  await runTransaction(db, async (tx) => {
    const studentRef = doc(db, 'students', uid);
    const sportRef = doc(db, 'sports', newSportId);
    const [studentSnap, sportSnap] = await Promise.all([tx.get(studentRef), tx.get(sportRef)]);

    if (!studentSnap.exists()) throw new Error('Student profile not found.');
    const student = studentSnap.data();
    if (student.status !== 'active') throw new Error('Student account is not active.');
    if (student.teamId) {
      throw new Error(
        'Leave your current team (with team leader approval) before changing your sport.'
      );
    }

    if (sportSnap.exists() && sportSnap.data().active === false) {
      throw new Error(`"${sportSnap.data().name || newSportId}" is currently unavailable.`);
    }

    tx.update(studentRef, {
      selectedSport: newSportId,
      extraFields,
    });
  });

  // Cancel any stale pending join requests from previous sport selections cleanly
  try {
    const q = query(collection(db, 'teamRequests'), where('studentId', '==', uid));
    const snap = await getDocs(q);
    const stalePending = snap.docs.filter((d) => {
      const data = d.data();
      return data.status === 'pending' && data.type === 'join' && data.sportId !== newSportId;
    });
    if (stalePending.length > 0) {
      const batch = writeBatch(db);
      stalePending.forEach((d) => {
        batch.update(d.ref, {
          status: 'cancelled',
          resolvedBy: uid,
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

// ─── Teams ───────────────────────────────────────────────────────────────────

export async function generateUniqueTeamCode(): Promise<string> {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 8; attempt++) {
    const arr = new Uint8Array(6);
    crypto.getRandomValues(arr);
    let rand = '';
    for (let i = 0; i < 6; i++) rand += alphabet[arr[i] % alphabet.length];
    const code = `UBA-${rand}`;
    const q = query(collection(db, 'teams'), where('code', '==', code), limit(1));
    const snap = await getDocs(q);
    if (snap.empty) return code;
  }
  throw new Error('Server busy generating team code. Please tap Create Team again.');
}

export async function createTeam(
  leaderId: string,
  name: string,
  sportId: string,
  capacity: number
): Promise<string> {
  const code = await generateUniqueTeamCode();
  const fallbackCapacity = Math.max(1, capacity);

  const newTeamId = await runTxWithRetry(async (tx) => {
    const studentRef = doc(db, 'students', leaderId);
    const sportRef = doc(db, 'sports', sportId);
    const [studentSnap, sportSnap] = await Promise.all([tx.get(studentRef), tx.get(sportRef)]);

    if (!studentSnap.exists()) throw new Error('Student profile not found.');
    const studentData = studentSnap.data();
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
      safeCapacity = Math.max(1, Number(sportData.teamCapacity) || fallbackCapacity);
    } else {
      const defaultSport = INITIAL_SPORTS.find((s) => s.id === sportId);
      if (!defaultSport) {
        throw new Error(
          `Sport "${sportId}" is not available in Firestore yet. Sign in as Admin -> Sports Management and click "Sync Default Sports".`
        );
      }
      safeCapacity = defaultSport.teamCapacity;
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

    tx.set(teamRef, {
      name: name.trim(),
      code,
      sportId,
      leaderId,
      leaderName: studentData.name || 'Team Leader',
      memberIds: [leaderId],
      memberCount: 1,
      capacity: safeCapacity,
      status: isFullImmediately ? 'full' : 'incomplete',
      qrCredentialId: qrCredId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    tx.update(studentRef, { teamId: teamRef.id, teamRole: 'leader' });
    return teamRef.id;
  });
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
  cb: (requests: TeamRequestData[]) => void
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
      cb([]);
    }
  );
}

export function subscribeTeamRequestsForLeader(
  leaderId: string,
  cb: (requests: TeamRequestData[]) => void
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
      cb([]);
    }
  );
}

function applyMemberRemovalInTx(
  tx: import('firebase/firestore').Transaction,
  teamRef: import('firebase/firestore').DocumentReference,
  team: import('firebase/firestore').DocumentData,
  memberRef: import('firebase/firestore').DocumentReference,
  memberId: string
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
  return {
    type,
    teamId,
    teamName: String(team.name || '').slice(0, 60),
    teamCode: String(team.code || '').slice(0, 20),
    sportId: team.sportId,
    leaderId: team.leaderId,
    studentId,
    studentName: String(student.name || 'Student').slice(0, 100),
    studentEmail: String(student.email || '').slice(0, 254),
    studentRollNumber: String(student.rollNumber || '').slice(0, 64),
    studentAcademic: formatStudentAcademic(student as StudentProfile).slice(0, 100),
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
  reason = ''
): Promise<{ success: boolean; message: string }> {
  try {
    return await runTxWithRetry(async (tx) => {
      const studentRef = doc(db, 'students', studentId);
      const teamRef = doc(db, 'teams', teamId);
      const reqRef = doc(db, 'teamRequests', teamRequestDocId('join', teamId, studentId));
      const [studentSnap, teamSnap, reqSnap] = await Promise.all([
        tx.get(studentRef),
        tx.get(teamRef),
        tx.get(reqRef),
      ]);

      if (!studentSnap.exists()) return { success: false, message: 'Student profile not found.' };
      const student = studentSnap.data();
      if (student.status !== 'active') return { success: false, message: 'Your student account is inactive.' };
      if (student.teamId) {
        return {
          success: false,
          message: 'You already belong to a team. Request your current team leader to approve leaving first.',
        };
      }
      if (!teamSnap.exists()) return { success: false, message: 'Team does not exist.' };

      const team = teamSnap.data();
      if (team.status === 'disbanded') return { success: false, message: 'This team has been disbanded.' };
      if (team.status === 'closed') return { success: false, message: 'This team is not accepting new members.' };
      if (team.status === 'full' || team.memberCount >= team.capacity) {
        return { success: false, message: 'This team is already full.' };
      }
      if (team.sportId !== student.selectedSport) {
        return {
          success: false,
          message: 'Sport mismatch — change your sport on Dashboard or choose a matching team.',
        };
      }
      if ((team.memberIds || []).includes(studentId)) {
        return { success: false, message: 'You are already a member of this team.' };
      }
      if (reqSnap.exists() && reqSnap.data().status === 'pending') {
        return {
          success: false,
          message: `Your join request to "${team.name}" is already waiting for team leader approval.`,
        };
      }

      const payload = buildTeamRequestPayload('join', teamRef.id, team, studentId, student, reason);

      if (reqSnap.exists()) {
        tx.update(reqRef, payload);
      } else {
        tx.set(reqRef, { ...payload, createdAt: serverTimestamp() });
      }

      return {
        success: true,
        message: `Join request sent to ${team.leaderName || 'the team leader'} of "${team.name}" for approval!`,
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
  if (!cleanCode) return { success: false, message: 'Please enter a team code.' };

  const q = query(collection(db, 'teams'), where('code', '==', cleanCode), limit(1));
  const snap = await getDocs(q);
  if (snap.empty) {
    return { success: false, message: 'Invalid team code. Please check and try again.' };
  }
  return requestToJoinTeam(studentId, snap.docs[0].id, reason);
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
    const res = await runTxWithRetry(async (tx) => {
      const reqRef = doc(db, 'teamRequests', reqId);
      const reqSnap = await tx.get(reqRef);
      if (!reqSnap.exists()) return { success: false, message: 'Request no longer exists.' };

      const req = reqSnap.data();
      if (req.status !== 'pending') {
        return { success: false, message: `This request was already ${req.status}.` };
      }

      const teamRef = doc(db, 'teams', req.teamId);
      const studentRef = doc(db, 'students', req.studentId);
      const [teamSnap, studentSnap] = await Promise.all([tx.get(teamRef), tx.get(studentRef)]);

      if (!teamSnap.exists()) return { success: false, message: 'Team does not exist.' };
      const team = teamSnap.data();
      if (team.leaderId !== leaderId) {
        return { success: false, message: 'Only the team leader can respond to this request.' };
      }

      if (decision === 'rejected') {
        tx.update(reqRef, {
          status: 'rejected',
          resolvedBy: leaderId,
          resolvedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return {
          success: true,
          message:
            req.type === 'join'
              ? `Declined join request from ${req.studentName}.`
              : `Declined leave request from ${req.studentName}.`,
        };
      }

      if (!studentSnap.exists()) {
        return { success: false, message: 'Student profile not found.' };
      }
      const student = studentSnap.data();

      if (req.type === 'join') {
        if (team.status !== 'incomplete' || team.memberCount >= team.capacity) {
          return { success: false, message: 'Team is full or closed and cannot add another member.' };
        }
        if (student.status !== 'active') {
          return { success: false, message: 'Student account is not active.' };
        }
        if (student.teamId) {
          return {
            success: false,
            message: `${req.studentName} has already joined another team.`,
          };
        }
        if (student.selectedSport !== team.sportId) {
          return {
            success: false,
            message: `${req.studentName} switched their sport and no longer matches this team.`,
          };
        }
        if ((team.memberIds || []).includes(req.studentId)) {
          return { success: false, message: 'Student is already on the team roster.' };
        }

        const newMembers = [...(team.memberIds || []), req.studentId];
        const newCount = newMembers.length;
        const newStatus = newCount >= team.capacity ? 'full' : 'incomplete';
        let qrCredId: string | null = team.qrCredentialId || null;

        if (newStatus === 'full') {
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

        tx.update(teamRef, {
          memberIds: newMembers,
          memberCount: newCount,
          status: newStatus,
          qrCredentialId: qrCredId,
          updatedAt: serverTimestamp(),
        });
        tx.update(studentRef, { teamId: teamRef.id, teamRole: 'member' });
        tx.update(reqRef, {
          status: 'approved',
          resolvedBy: leaderId,
          resolvedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        return {
          success: true,
          message:
            newStatus === 'full'
              ? `Accepted ${req.studentName}! Your team is now full and QR Pass is unlocked.`
              : `Accepted ${req.studentName} into the team!`,
        };
      }

      // req.type === 'leave'
      if (req.studentId === team.leaderId) {
        return { success: false, message: 'Leader cannot approve a leave request for themselves.' };
      }
      if (!(team.memberIds || []).includes(req.studentId) || student.teamId !== req.teamId) {
        return { success: false, message: 'Student is no longer on this team roster.' };
      }

      applyMemberRemovalInTx(tx, teamRef, team, studentRef, req.studentId);
      tx.update(reqRef, {
        status: 'approved',
        resolvedBy: leaderId,
        resolvedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      return {
        success: true,
        message: `Approved leave request for ${req.studentName}. Any active team QR has been revoked until roster is full.`,
      };
    });
    if (res.success && decision === 'approved') {
      invalidateTeamReadCaches();
    }
    return res;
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

export function subscribeTeam(teamId: string, cb: (team: TeamData | null) => void): Unsubscribe {
  return onSnapshot(doc(db, 'teams', teamId), (snap) => {
    if (!snap.exists()) {
      cb(null);
      return;
    }
    cb(mapTeamDoc(snap.id, snap.data()));
  });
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
  const res = await runTxWithRetry(async (tx) => {
    const teamRef = doc(db, 'teams', teamId);
    const snap = await tx.get(teamRef);
    if (!snap.exists()) throw new Error('Team not found.');
    const data = snap.data();
    if (data.status === 'disbanded') {
      throw new Error('Cannot change check-in status for a disbanded team.');
    }

    if (checkedIn) {
      if (data.status !== 'full') {
        throw new Error(
          `Team "${data.name}" is ${data.status} (${data.memberCount}/${data.capacity}) and is not QR-ready yet.`
        );
      }
      if (data.checkedIn === true) {
        return {
          checkedIn: true,
          checkedInAt: (data.checkedInAt as Timestamp)?.toDate?.() || new Date(),
          teamName: String(data.name || ''),
          teamCode: String(data.code || ''),
          changed: false,
        };
      }
      tx.update(teamRef, {
        checkedIn: true,
        checkedInAt: serverTimestamp(),
        checkedInBy: actorId,
        updatedAt: serverTimestamp(),
      });
      return {
        checkedIn: true,
        checkedInAt: new Date(),
        teamName: String(data.name || ''),
        teamCode: String(data.code || ''),
        changed: true,
      };
    }

    tx.update(teamRef, {
      checkedIn: false,
      checkedInAt: null,
      checkedInBy: null,
      updatedAt: serverTimestamp(),
    });
    return {
      checkedIn: false,
      checkedInAt: null,
      teamName: String(data.name || ''),
      teamCode: String(data.code || ''),
      changed: data.checkedIn === true,
    };
  });

  invalidateTeamReadCaches();

  if (res.changed) {
    await logAudit(
      actorId,
      checkedIn ? 'CHECKIN_TEAM' : 'UNDO_CHECKIN_TEAM',
      `teams/${teamId}`,
      `${checkedIn ? 'Marked team checked in' : 'Cleared team check-in'}: "${res.teamName}" (${res.teamCode})`
    ).catch(() => {});
  }

  return { checkedIn: res.checkedIn, checkedInAt: res.checkedInAt };
}

export async function getTeamsByStatus(status?: string, forceRefresh = false): Promise<TeamData[]> {
  if (!forceRefresh && teamsAllCache && Date.now() < teamsAllCache.expiresAt) {
    const cached = teamsAllCache.data;
    return status ? cached.filter((t) => t.status === status) : cached;
  }
  const q = query(collection(db, 'teams'), orderBy('createdAt', 'desc'), limit(2500));
  const snap = await getDocs(q);
  const all = snap.docs.map((d) => mapTeamDoc(d.id, d.data()));
  teamsAllCache = { data: all, expiresAt: Date.now() + TEAM_CACHE_TTL_MS };
  return status ? all.filter((t) => t.status === status) : all;
}

export async function getTeamsBySport(sportId: string, forceRefresh = false): Promise<TeamData[]> {
  const cached = teamsBySportCache.get(sportId);
  if (!forceRefresh && cached && Date.now() < cached.expiresAt) {
    return cached.data;
  }
  const q = query(collection(db, 'teams'), where('sportId', '==', sportId), limit(600));
  const snap = await getDocs(q);
  const list = snap.docs
    .map((d) => mapTeamDoc(d.id, d.data()))
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  teamsBySportCache.set(sportId, { data: list, expiresAt: Date.now() + TEAM_CACHE_TTL_MS });
  return list;
}

export async function removeMemberFromTeam(
  teamId: string,
  memberId: string,
  actorId: string,
  isAdminActor = false
): Promise<void> {
  await runTxWithRetry(async (tx) => {
    const teamRef = doc(db, 'teams', teamId);
    const memberRef = doc(db, 'students', memberId);
    const [teamSnap] = await Promise.all([tx.get(teamRef), tx.get(memberRef)]);

    if (!teamSnap.exists()) throw new Error('Team not found.');
    const team = teamSnap.data();
    const isLeader = team.leaderId === actorId;

    if (!isAdminActor && !isLeader) {
      throw new Error('Only the team leader or an administrator can remove a member.');
    }
    if (memberId === team.leaderId) {
      throw new Error('Cannot remove the team leader directly. Transfer leadership or disband the team.');
    }

    applyMemberRemovalInTx(tx, teamRef, team, memberRef, memberId);
  });
  invalidateTeamReadCaches();

  if (isAdminActor) {
    await logAudit(actorId, 'REMOVE_TEAM_MEMBER', `teams/${teamId}`, `Removed student ${memberId} from team`);
  }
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

export async function disbandSoloTeam(teamId: string, leaderId: string): Promise<void> {
  await runTxWithRetry(async (tx) => {
    const teamRef = doc(db, 'teams', teamId);
    const studentRef = doc(db, 'students', leaderId);
    const teamSnap = await tx.get(teamRef);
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
    tx.update(studentRef, { teamId: null, teamRole: null });
  });
  invalidateTeamReadCaches();
}

// ─── Admin Team Controls ─────────────────────────────────────────────────────

export async function adminAssignStudentToTeam(
  teamId: string,
  studentId: string,
  actorId: string
): Promise<void> {
  await runTransaction(db, async (tx) => {
    const teamRef = doc(db, 'teams', teamId);
    const studentRef = doc(db, 'students', studentId);
    const [teamSnap, studentSnap] = await Promise.all([tx.get(teamRef), tx.get(studentRef)]);

    if (!teamSnap.exists()) throw new Error('Team not found.');
    if (!studentSnap.exists()) throw new Error('Student not found.');
    const team = teamSnap.data();
    const student = studentSnap.data();

    if (student.teamId) throw new Error('Student is already assigned to another team.');
    if (team.memberCount >= team.capacity) throw new Error('Team is already at maximum capacity.');

    const newMembers = [...(team.memberIds || []), studentId];
    const newCount = newMembers.length;
    const newStatus = newCount >= team.capacity ? 'full' : 'incomplete';
    let qrCredId: string | null = team.qrCredentialId || null;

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
    tx.update(studentRef, { teamId, teamRole: 'member' });
  });
  invalidateTeamReadCaches();

  await logAudit(actorId, 'ADMIN_ADD_MEMBER', `teams/${teamId}`, `Assigned student ${studentId} to team`);
}

export async function adminChangeTeamLeader(
  teamId: string,
  newLeaderId: string,
  actorId: string
): Promise<void> {
  await runTransaction(db, async (tx) => {
    const teamRef = doc(db, 'teams', teamId);
    const newLeaderRef = doc(db, 'students', newLeaderId);
    const [teamSnap, newLeaderSnap] = await Promise.all([tx.get(teamRef), tx.get(newLeaderRef)]);

    if (!teamSnap.exists()) throw new Error('Team not found.');
    if (!newLeaderSnap.exists()) throw new Error('New leader profile not found.');

    const team = teamSnap.data();
    if (!(team.memberIds || []).includes(newLeaderId)) {
      throw new Error('New leader must be a member of the team.');
    }

    const oldLeaderId = team.leaderId as string;
    if (oldLeaderId && oldLeaderId !== newLeaderId) {
      tx.update(doc(db, 'students', oldLeaderId), { teamRole: 'member' });
    }
    tx.update(newLeaderRef, { teamRole: 'leader' });
    tx.update(teamRef, {
      leaderId: newLeaderId,
      leaderName: newLeaderSnap.data().name || 'Team Leader',
      updatedAt: serverTimestamp(),
    });
  });
  invalidateTeamReadCaches();

  await logAudit(actorId, 'CHANGE_TEAM_LEADER', `teams/${teamId}`, `Changed team leader to ${newLeaderId}`);
}

export async function adminUpdateTeamDetails(
  teamId: string,
  updates: Partial<Pick<TeamData, 'name' | 'status'>>,
  actorId: string
): Promise<void> {
  await runTransaction(db, async (tx) => {
    const teamRef = doc(db, 'teams', teamId);
    const teamSnap = await tx.get(teamRef);
    if (!teamSnap.exists()) throw new Error('Team not found.');
    const team = teamSnap.data();

    const nextPayload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.name !== undefined) nextPayload.name = updates.name.trim();

    if (updates.status !== undefined) {
      if (updates.status === 'disbanded') {
        if (team.qrCredentialId) {
          tx.update(doc(db, 'qrCredentials', team.qrCredentialId), {
            status: 'revoked',
            revokedAt: serverTimestamp(),
          });
        }
        for (const memberId of team.memberIds || []) {
          tx.update(doc(db, 'students', memberId), { teamId: null, teamRole: null });
        }
        nextPayload.memberIds = [];
        nextPayload.memberCount = 0;
        nextPayload.qrCredentialId = null;
        nextPayload.status = 'disbanded';
      } else if (updates.status === 'closed') {
        nextPayload.status = 'closed';
      } else if (updates.status === 'incomplete') {
        // Reopen team cleanly based on actual capacity
        const reopenedStatus = team.memberCount >= team.capacity ? 'full' : 'incomplete';
        nextPayload.status = reopenedStatus;
      } else {
        nextPayload.status = updates.status;
      }
    }

    tx.update(teamRef, nextPayload);
  });
  invalidateTeamReadCaches();

  await logAudit(
    actorId,
    'UPDATE_TEAM',
    `teams/${teamId}`,
    `Updated team (${Object.keys(updates).join(', ')})`
  );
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

export async function verifyQRToken(
  rawInput: string,
  actorId?: string
): Promise<{
  valid: boolean;
  statusType: 'valid' | 'revoked' | 'invalid';
  team?: TeamData;
  members?: StudentProfile[];
  credentialId?: string;
  issuedAt?: Date;
  alreadyCheckedIn?: boolean;
  checkedInAt?: Date | null;
  message: string;
}> {
  const trimmed = rawInput.trim();
  let credId = trimmed;
  try {
    const parsed = JSON.parse(trimmed);
    if (parsed && typeof parsed.credId === 'string') {
      credId = parsed.credId;
    }
  } catch {
    // Allow direct credential ID or team code fallback
  }

  // If admin typed a team code (UBA-XXXXXX), resolve its active qrCredentialId
  if (credId.toUpperCase().startsWith('UBA-')) {
    const tq = query(collection(db, 'teams'), where('code', '==', credId.toUpperCase()), limit(1));
    const tSnap = await getDocs(tq);
    if (tSnap.empty) {
      return {
        valid: false,
        statusType: 'invalid',
        message: `No team found with code ${credId.toUpperCase()}.`,
      };
    }
    const tData = tSnap.docs[0].data();
    if (!tData.qrCredentialId) {
      return {
        valid: false,
        statusType: 'invalid',
        team: mapTeamDoc(tSnap.docs[0].id, tData),
        message: `Team "${tData.name}" is ${tData.status} (${tData.memberCount}/${tData.capacity}) and has no active QR credential.`,
      };
    }
    credId = tData.qrCredentialId;
  }

  const credSnap = await getDoc(doc(db, 'qrCredentials', credId));
  if (!credSnap.exists()) {
    return {
      valid: false,
      statusType: 'invalid',
      message: 'QR credential not found or unrecognized.',
    };
  }

  const cred = credSnap.data();
  const team = await getTeam(cred.teamId);

  if (cred.status !== 'active') {
    return {
      valid: false,
      statusType: 'revoked',
      team: team || undefined,
      credentialId: credId,
      message: 'This QR credential has been revoked because team membership changed.',
    };
  }

  if (!team) {
    return { valid: false, statusType: 'invalid', message: 'Associated team record not found.' };
  }
  if (team.status !== 'full') {
    return {
      valid: false,
      statusType: 'revoked',
      team,
      credentialId: credId,
      message: `Team is currently "${team.status}" (${team.memberCount}/${team.capacity}) and not eligible.`,
    };
  }
  if (team.qrCredentialId !== credId) {
    return {
      valid: false,
      statusType: 'revoked',
      team,
      credentialId: credId,
      message: 'Outdated QR credential — a newer credential was issued for this team.',
    };
  }

  const memberDocs = await Promise.all(team.memberIds.map((uid) => getStudentProfile(uid)));
  const members = memberDocs.filter((m): m is StudentProfile => Boolean(m));

  let alreadyCheckedIn = Boolean(team.checkedIn);
  let checkedInAt: Date | null = team.checkedInAt || null;

  if (actorId) {
    const checkInRes = await runTxWithRetry(async (tx) => {
      const teamRef = doc(db, 'teams', team.id);
      const snap = await tx.get(teamRef);
      if (!snap.exists()) {
        return { alreadyCheckedIn: false, checkedInAt: new Date() };
      }
      const data = snap.data();
      if (data.checkedIn === true) {
        return {
          alreadyCheckedIn: true,
          checkedInAt: (data.checkedInAt as Timestamp)?.toDate?.() || new Date(),
        };
      }
      tx.update(teamRef, {
        checkedIn: true,
        checkedInAt: serverTimestamp(),
        checkedInBy: actorId,
        updatedAt: serverTimestamp(),
      });
      return { alreadyCheckedIn: false, checkedInAt: new Date() };
    });

    alreadyCheckedIn = checkInRes.alreadyCheckedIn;
    checkedInAt = checkInRes.checkedInAt;
    team.checkedIn = true;
    team.checkedInAt = checkedInAt;
    if (!alreadyCheckedIn) {
      team.checkedInBy = actorId;
      invalidateTeamReadCaches();
    }

    await logAudit(
      actorId,
      'VERIFY_TEAM_QR',
      `teams/${team.id}`,
      `Verified valid QR (${credId}) for team "${team.name}" (${team.code}) — ${
        alreadyCheckedIn ? 'repeat scan (already arrived)' : 'check-in recorded'
      }`
    ).catch(() => {});
  }

  return {
    valid: true,
    statusType: 'valid',
    team,
    members,
    credentialId: credId,
    issuedAt: (cred.createdAt as Timestamp)?.toDate() || new Date(),
    alreadyCheckedIn,
    checkedInAt,
    message: alreadyCheckedIn
      ? 'Verified complete team — already checked in earlier (not double-counted).'
      : 'Verified complete team — gate check-in recorded.',
  };
}

// ─── Event Settings ──────────────────────────────────────────────────────────

const SETTINGS_DOC = 'main';

export const DEFAULT_EVENT_SETTINGS: EventSettings = {
  tempEventName: 'UBA EVENT',
  officialEventTitle: '',
  officialTitlePublished: false,
  eventDescription:
    'A college-wide championship organized by the UBA Club. Register your squad, complete your roster, and compete across 17 official outdoor and indoor sporting disciplines.',
  eventDate: '2026-12-06',
  countdownTarget: '2026-12-06T08:00:00+05:30',
  clubInfo: 'UBA Club — Rajalakshmi Institute of Technology, Chennai',
  collegeName: 'Rajalakshmi Institute of Technology',
  contactEmail: 'uba@ritchennai.edu.in',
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
  if (!inflightSettingsPromise) {
    inflightSettingsPromise = getDoc(doc(db, 'eventSettings', SETTINGS_DOC))
      .then((snap) => {
        const merged = !snap.exists()
          ? DEFAULT_EVENT_SETTINGS
          : { ...DEFAULT_EVENT_SETTINGS, ...(snap.data() as Partial<EventSettings>) };
        settingsCache = { data: merged, expiresAt: Date.now() + PUBLIC_TTL_MS };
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

export async function isAdminUser(uid: string, forceRefreshToken = false): Promise<boolean> {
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
    const snap = await getDoc(doc(db, 'adminUsers', uid));
    if (snap.exists() && snap.data().status === 'active') {
      return true;
    }
    if (!snap.exists() && hasAdminClaim && current?.email) {
      await setDoc(doc(db, 'adminUsers', uid), {
        uid,
        email: normalizeEmail(current.email),
        role: 'admin',
        status: 'active',
        createdAt: serverTimestamp(),
      }).catch(() => {});
      return true;
    }
  } catch {
    if (hasAdminClaim) return true;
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

export async function upsertAdminUser(
  uid: string,
  email: string,
  role = 'admin',
  status: 'active' | 'inactive' = 'active',
  actorId?: string
): Promise<void> {
  const cleanUid = uid.trim();
  const ref = doc(db, 'adminUsers', cleanUid);
  const existing = await getDoc(ref);
  if (existing.exists()) {
    await updateDoc(ref, {
      email: normalizeEmail(email),
      role,
      status,
    });
  } else {
    await setDoc(ref, {
      uid: cleanUid,
      email: normalizeEmail(email),
      role,
      status,
      createdAt: serverTimestamp(),
    });
  }
  if (actorId) {
    await logAudit(actorId, 'UPSERT_ADMIN_USER', `adminUsers/${cleanUid}`, `Set admin ${email} (${status})`);
  }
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
}

export async function getAuditLogs(max = 50): Promise<AuditLogRecord[]> {
  const q = query(collection(db, 'auditLogs'), orderBy('timestamp', 'desc'), limit(max));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({
    ...d.data(),
    id: d.id,
    timestamp: (d.data().timestamp as Timestamp)?.toDate() || new Date(),
  })) as AuditLogRecord[];
}

// ─── Reports & Queries ───────────────────────────────────────────────────────

export async function getStudentsByTeamId(teamId: string): Promise<StudentProfile[]> {
  const q = query(collection(db, 'students'), where('teamId', '==', teamId));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({
    ...d.data(),
    uid: d.id,
    registrationDate: (d.data().registrationDate as Timestamp)?.toDate() || new Date(),
  })) as StudentProfile[];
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
  return snap.docs.map((d) => ({
    ...d.data(),
    uid: d.id,
    registrationDate: (d.data().registrationDate as Timestamp)?.toDate() || new Date(),
  })) as StudentProfile[];
}

export async function getStudentsBySport(sportId: string): Promise<StudentProfile[]> {
  const q = query(collection(db, 'students'), where('selectedSport', '==', sportId));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({
    ...d.data(),
    uid: d.id,
    registrationDate: (d.data().registrationDate as Timestamp)?.toDate() || new Date(),
  })) as StudentProfile[];
}
