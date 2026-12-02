#!/usr/bin/env node
/**
 * Idempotent UBA RETRO'26 Official Sports Migration & Validation Script
 *
 * Usage:
 *   # Preview changes against Firestore Emulator (default safe mode):
 *   FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 node scripts/populateOfficialSports.mjs --emulator
 *
 *   # Apply changes against Firestore Emulator:
 *   FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 node scripts/populateOfficialSports.mjs --emulator --apply
 *
 *   # Dry-run against Production (requires GOOGLE_APPLICATION_CREDENTIALS):
 *   node scripts/populateOfficialSports.mjs --dry-run
 *
 *   # Apply against Production (only after explicit approval):
 *   node scripts/populateOfficialSports.mjs --apply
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

const args = new Set(process.argv.slice(2));
const useEmulator = args.has('--emulator') || Boolean(process.env.FIRESTORE_EMULATOR_HOST);
const applyChanges = args.has('--apply');
const dryRun = !applyChanges || args.has('--dry-run');

if (useEmulator && !process.env.FIRESTORE_EMULATOR_HOST) {
  process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';
}

const PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'uba-event';
const DATABASE_URL =
  process.env.FIREBASE_DATABASE_URL ||
  'https://uba-event-default-rtdb.asia-southeast1.firebasedatabase.app';
const LOCAL_SERVICE_ACCOUNT_PATH = path.join(projectRoot, 'serviceAccountKey.json');

const OFFICIAL_SPORTS = [
  // Category A: Outdoor Sports (1..7)
  {
    id: 'cricket',
    name: 'Cricket',
    description: '11-a-side campus knockout championship with full match rules.',
    imageUrl: '/sports/cricket.jpg',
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
    imageUrl: '/sports/football.jpg',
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
    imageUrl: '/sports/volleyball.jpg',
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
  // Category B: Indoor Sports (1..7, displayOrder 8..14)
  {
    id: 'tennis',
    name: 'Tennis',
    description: 'Baseline power and net precision.',
    imageUrl: '/sports/tennis.jpg',
    teamCapacity: 2,
    participationModel: 'team',
    category: 'indoor',
    customFields: [],
    equipmentRequirements: 'Tennis racquet and court shoes',
    active: true,
    displayOrder: 8,
  },
  {
    id: 'swimming',
    name: 'Swimming',
    description: 'Individual lane sprints and stroke competition.',
    imageUrl: '/sports/swimming.jpg',
    teamCapacity: 1,
    participationModel: 'individual',
    category: 'indoor',
    customFields: [],
    equipmentRequirements: 'Swimwear, cap, and goggles required',
    active: true,
    displayOrder: 9,
  },
  {
    id: 'chess',
    name: 'Chess',
    description: 'Pure tactical brilliance — openings, endgames, and clock mastery.',
    imageUrl: '/sports/chess.jpg',
    teamCapacity: 2,
    participationModel: 'team',
    category: 'indoor',
    customFields: [],
    equipmentRequirements: 'Standard tournament boards provided',
    active: true,
    displayOrder: 10,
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
    displayOrder: 11,
  },
  {
    id: 'badminton',
    name: 'Badminton',
    description: 'Sharp reflexes and razor-thin net drops across singles and doubles play.',
    imageUrl: '/sports/badminton.jpg',
    teamCapacity: 2,
    participationModel: 'team',
    category: 'indoor',
    customFields: [],
    equipmentRequirements: 'Personal racquet & non-marking indoor shoes',
    active: true,
    displayOrder: 12,
  },
  {
    id: 'table-tennis',
    name: 'Table Tennis',
    description: 'Spin, speed, and microsecond reactions at the championship table.',
    imageUrl: '/sports/table-tennis.jpg',
    teamCapacity: 2,
    participationModel: 'team',
    category: 'indoor',
    customFields: [],
    equipmentRequirements: 'Personal paddle optional',
    active: true,
    displayOrder: 13,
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
    displayOrder: 14,
  },
];

const EXCLUDED_LEGACY_IDS = new Set(['athletics', 'skating', 'boxing']);

async function main() {
  if (!admin.apps.length) {
    if (!useEmulator && fs.existsSync(LOCAL_SERVICE_ACCOUNT_PATH)) {
      const serviceAccount = JSON.parse(fs.readFileSync(LOCAL_SERVICE_ACCOUNT_PATH, 'utf8'));
      admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
        projectId: PROJECT_ID,
        databaseURL: DATABASE_URL,
      });
    } else {
      admin.initializeApp({
        projectId: PROJECT_ID,
        databaseURL: DATABASE_URL,
      });
    }
  }
  const db = admin.firestore();

  console.log(`\nUBA RETRO'26 Sports Population (${useEmulator ? `EMULATOR ${process.env.FIRESTORE_EMULATOR_HOST}` : `PRODUCTION ${PROJECT_ID}`})`);
  console.log(`Mode: ${dryRun ? 'DRY RUN (no database writes)' : 'APPLY (writing changes)'}\n`);

  const existingSnap = await db.collection('sports').get();
  const existingMap = new Map(existingSnap.docs.map((d) => [d.id, d.data()]));
  const officialIds = new Set(OFFICIAL_SPORTS.map((s) => s.id));
  const officialNamesLower = new Set(OFFICIAL_SPORTS.map((s) => s.name.trim().toLowerCase()));

  const batch = db.batch();
  let added = 0;
  let updated = 0;
  let deactivated = 0;

  for (const sport of OFFICIAL_SPORTS) {
    const { id, ...payload } = sport;
    const prev = existingMap.get(id);
    const ref = db.collection('sports').doc(id);

    if (!prev) {
      console.log(`  [ADD] ${id} (${payload.name} | ${payload.category} | #${payload.displayOrder})`);
      if (!dryRun) batch.set(ref, { ...payload, id });
      added += 1;
    } else {
      const prevImg = typeof prev.imageUrl === 'string' ? prev.imageUrl.trim() : '';
      const resolvedImageUrl =
        !prevImg || prevImg.includes('images.unsplash.com') ? payload.imageUrl : prevImg;

      const needsUpdate =
        prev.name !== payload.name ||
        prev.category !== payload.category ||
        prev.displayOrder !== payload.displayOrder ||
        prev.active !== true ||
        prev.teamCapacity !== payload.teamCapacity ||
        prev.participationModel !== payload.participationModel ||
        prevImg !== resolvedImageUrl;

      if (needsUpdate) {
        console.log(
          `  [UPDATE] ${id}: ${prev.name}/${prev.category}/#${prev.displayOrder}/active=${prev.active} -> ${payload.name}/${payload.category}/#${payload.displayOrder}/active=true`
        );
        if (!dryRun) {
          batch.update(ref, {
            id,
            name: payload.name,
            description: prev.description || payload.description,
            imageUrl: resolvedImageUrl,
            teamCapacity: payload.teamCapacity,
            participationModel: payload.participationModel,
            category: payload.category,
            equipmentRequirements: prev.equipmentRequirements ?? payload.equipmentRequirements ?? '',
            active: true,
            displayOrder: payload.displayOrder,
          });
        }
        updated += 1;
      }
    }
  }

  for (const docSnap of existingSnap.docs) {
    if (officialIds.has(docSnap.id)) continue;
    const data = docSnap.data();
    const lowerName = String(data.name || '').trim().toLowerCase();
    const lowerId = docSnap.id.toLowerCase();
    const isExcluded = EXCLUDED_LEGACY_IDS.has(docSnap.id) || lowerName === 'athletics';
    const isTestArtifact = /^(duo|solo)_/i.test(lowerId) || /\btest\b/i.test(lowerName);
    const isDup = officialNamesLower.has(lowerName);
    if (isTestArtifact) {
      console.log(`  [DELETE-TEST] ${docSnap.id} (${data.name || docSnap.id})`);
      if (!dryRun) batch.delete(docSnap.ref);
      deactivated += 1;
    } else if ((isExcluded || isDup) && data.active !== false) {
      console.log(`  [DEACTIVATE] ${docSnap.id} (${data.name || docSnap.id}) -> active: false (record preserved)`);
      if (!dryRun) batch.update(docSnap.ref, { active: false });
      deactivated += 1;
    }
  }

  if (!dryRun && added + updated + deactivated > 0) {
    await batch.commit();
  }

  // Post-run verification checks
  const verifySnap = await db.collection('sports').orderBy('displayOrder').get();
  const sportsList = verifySnap.docs.map((d) => ({ ...d.data(), id: d.id }));
  const activeSports = sportsList.filter((s) => s.active !== false);
  const outdoorActive = activeSports.filter((s) => s.category === 'outdoor');
  const indoorActive = activeSports.filter((s) => s.category === 'indoor');
  const athleticsDocs = sportsList.filter(
    (s) => s.id === 'athletics' || String(s.name || '').trim().toLowerCase() === 'athletics'
  );
  const nameCounts = new Map();
  for (const s of activeSports) {
    const k = String(s.name || '').trim().toLowerCase();
    nameCounts.set(k, (nameCounts.get(k) || 0) + 1);
  }
  const duplicateActiveNames = [...nameCounts.entries()].filter(([, c]) => c > 1);

  const [studentsSnap, teamsSnap] = await Promise.all([
    db.collection('students').get(),
    db.collection('teams').get(),
  ]);
  const allSportIds = new Set(sportsList.map((s) => s.id));
  const brokenStudentRefs = studentsSnap.docs.filter((d) => {
    const sp = d.data().selectedSport;
    return sp && !allSportIds.has(sp);
  }).length;
  const brokenTeamRefs = teamsSnap.docs.filter((d) => {
    const sp = d.data().sportId;
    return sp && !allSportIds.has(sp);
  }).length;

  console.log('\nSummary:', { added, updated, deactivated, dryRun });
  console.log('Verification:', {
    totalDocs: sportsList.length,
    activeCount: activeSports.length,
    outdoorActiveCount: outdoorActive.length,
    indoorActiveCount: indoorActive.length,
    athleticsActive: athleticsDocs.some((a) => a.active === true),
    duplicateActiveNames,
    brokenStudentRefs,
    brokenTeamRefs,
  });
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
