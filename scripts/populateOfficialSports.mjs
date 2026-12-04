#!/usr/bin/env node
/**
 * Idempotent RETRO Official Sports Migration & Validation Script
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
  {
    id: 'cricket',
    name: 'Cricket',
    description: 'Team tournament for full 11-member squads competing under official match conditions.',
    imageUrl: '/sports/cricket.jpg',
    teamCapacity: 11,
    participationModel: 'team',
    category: 'outdoor',
    customFields: [],
    allocation: {
      unitType: 'kit',
      qualifyingSize: 11,
      quantity: 1,
      items: [{ name: 'Cricket Kit', quantity: 1, confirmationRequired: true }],
      summary: '1 kit per 11-member team (kit contents pending confirmation)',
      confirmationRequired: true,
    },
    equipmentRequirements:
      '1 kit per qualifying 11-member team (exact kit contents not specified — confirm before distribution)',
    active: true,
    displayOrder: 1,
  },
  {
    id: 'throwball',
    name: 'Throwball',
    description: 'Team throwball championship for 12-member squads with official court ball and net kit.',
    imageUrl: '/sports/throwball.jpg',
    teamCapacity: 12,
    participationModel: 'team',
    category: 'outdoor',
    customFields: [],
    allocation: {
      unitType: 'kit',
      qualifyingSize: 12,
      quantity: 1,
      items: [
        { name: 'Ball', quantity: 1 },
        { name: 'Net', quantity: 1 },
      ],
      summary: '1 kit (1 ball & 1 net) per 12-member team',
    },
    equipmentRequirements: '1 kit (1 ball & 1 net) per qualifying 12-member team',
    active: true,
    displayOrder: 2,
  },
  {
    id: 'volleyball',
    name: 'Volleyball',
    description: 'Team volleyball competition for 12-member squads with court ball and net kit.',
    imageUrl: '/sports/volleyball.jpg',
    teamCapacity: 12,
    participationModel: 'team',
    category: 'outdoor',
    customFields: [],
    allocation: {
      unitType: 'kit',
      qualifyingSize: 12,
      quantity: 1,
      items: [
        { name: 'Ball', quantity: 1 },
        { name: 'Net', quantity: 1 },
      ],
      summary: '1 kit (1 ball & 1 net) per 12-member team',
    },
    equipmentRequirements: '1 kit (1 ball & 1 net) per qualifying 12-member team',
    active: true,
    displayOrder: 3,
  },
  {
    id: 'athletics',
    name: 'Athletics',
    description: 'Individual track and field event registration for sprint, relay, and distance athletes.',
    imageUrl: '/sports/athletics.jpg',
    teamCapacity: 1,
    participationModel: 'individual',
    category: 'outdoor',
    customFields: [],
    allocation: {
      unitType: 'individual',
      qualifyingSize: 1,
      quantity: 1,
      items: [{ name: 'Shoe', quantity: 1, confirmationRequired: true }],
      summary: '1 shoe per participant (confirm single shoe vs pair)',
      confirmationRequired: true,
    },
    equipmentRequirements:
      '1 shoe per participant (unit ambiguity preserved — confirm 1 pair vs 1 unit with organiser)',
    active: true,
    displayOrder: 4,
  },
  {
    id: 'badminton',
    name: 'Badminton',
    description: 'Individual singles court registration with shuttlecock and racket equipment allocation.',
    imageUrl: '/sports/badminton.jpg',
    teamCapacity: 1,
    participationModel: 'individual',
    category: 'indoor',
    customFields: [],
    allocation: {
      unitType: 'individual',
      qualifyingSize: 1,
      quantity: 2,
      items: [
        { name: 'Shuttlecock', quantity: 1 },
        { name: 'Racket', quantity: 1 },
      ],
      summary: '1 shuttlecock & 1 racket per participant',
    },
    equipmentRequirements: '1 shuttlecock & 1 racket per individual participant',
    active: true,
    displayOrder: 5,
  },
];

const EXCLUDED_LEGACY_IDS = new Set([
  'football',
  'hockey',
  'basketball',
  'handball',
  'tennis',
  'swimming',
  'chess',
  'carrom',
  'table-tennis',
  'yoga',
  'skating',
  'boxing',
]);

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

  console.log(`\nRETRO Sports Population (${useEmulator ? `EMULATOR ${process.env.FIRESTORE_EMULATOR_HOST}` : `PRODUCTION ${PROJECT_ID}`})`);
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
        prev.equipmentRequirements !== payload.equipmentRequirements ||
        JSON.stringify(prev.allocation || null) !== JSON.stringify(payload.allocation || null) ||
        prevImg !== resolvedImageUrl;

      if (needsUpdate) {
        console.log(
          `  [UPDATE] ${id}: ${prev.name}/${prev.category}/#${prev.displayOrder}/active=${prev.active}/cap=${prev.teamCapacity} -> ${payload.name}/${payload.category}/#${payload.displayOrder}/active=true/cap=${payload.teamCapacity}`
        );
        if (!dryRun) {
          batch.update(ref, {
            id,
            name: payload.name,
            description: payload.description,
            imageUrl: resolvedImageUrl,
            teamCapacity: payload.teamCapacity,
            participationModel: payload.participationModel,
            category: payload.category,
            allocation: payload.allocation,
            equipmentRequirements: payload.equipmentRequirements ?? '',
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
    const isExcluded = EXCLUDED_LEGACY_IDS.has(docSnap.id) || !officialIds.has(docSnap.id);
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
