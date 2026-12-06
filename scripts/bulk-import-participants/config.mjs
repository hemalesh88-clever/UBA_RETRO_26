import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const PROJECT_ROOT = path.resolve(__dirname, '..', '..');
export const PIPELINE_DIR = __dirname;
export const DEFAULT_SOURCE_DIR = path.join(PROJECT_ROOT, 'data-sources');
export const OUTPUT_DIR = path.join(PIPELINE_DIR, 'output');

export const EXTRACTED_RAW_PATH = path.join(OUTPUT_DIR, 'extracted-raw.json');
export const VALIDATED_DATASET_PATH = path.join(OUTPUT_DIR, 'validated-dataset.json');
export const DUPLICATES_REPORT_PATH = path.join(OUTPUT_DIR, 'duplicates-report.json');
export const MANUAL_REVIEW_REPORT_PATH = path.join(OUTPUT_DIR, 'manual-review-report.json');
export const SPORT_MAPPING_REPORT_PATH = path.join(OUTPUT_DIR, 'sport-mapping-report.json');
export const DRY_RUN_SUMMARY_PATH = path.join(OUTPUT_DIR, 'dry-run-summary.json');
export const EXECUTION_LOG_PATH = path.join(OUTPUT_DIR, 'import-execution-log.json');
export const CHECKPOINT_PATH = path.join(OUTPUT_DIR, 'import-checkpoint.json');
export const RECONCILIATION_REPORT_PATH = path.join(OUTPUT_DIR, 'reconciliation-report.json');

export const IMPORT_BATCH_ID = 'retro26-pdf-v1';

/**
 * Authoritative RETRO'26 official sports catalogue (mirrors src/data/officialSports.ts).
 */
export const OFFICIAL_SPORTS_MAP = {
  cricket: { id: 'cricket', name: 'Cricket', participationModel: 'team', teamCapacity: 11 },
  throwball: { id: 'throwball', name: 'Throwball', participationModel: 'team', teamCapacity: 12 },
  volleyball: { id: 'volleyball', name: 'Volleyball', participationModel: 'team', teamCapacity: 12 },
  athletics: { id: 'athletics', name: 'Athletics', participationModel: 'individual', teamCapacity: 1 },
  badminton: { id: 'badminton', name: 'Badminton', participationModel: 'individual', teamCapacity: 1 },
};

/**
 * Sport normalization rules mapped strictly onto the 5 active official sports.
 * Handles typos and plural variations seen in organizer sheets (`athelete`, `Athletes`).
 */
export const SPORT_ALIASES = [
  { pattern: /^athl?e?t(?:e|es|ics)?(?:\s*[[(].*?[\])])*$/i, sportId: 'athletics', canonical: 'Athletics' },
  { pattern: /^athe?let(?:e|es|ics)?(?:\s*[[(].*?[\])])*$/i, sportId: 'athletics', canonical: 'Athletics' },
  { pattern: /^badmint[oa]n(?:\s*[[(].*?[\])])*$/i, sportId: 'badminton', canonical: 'Badminton' },
  { pattern: /^throw\s*ball(?:\s*[[(].*?[\])])*$/i, sportId: 'throwball', canonical: 'Throwball' },
  { pattern: /^volley\s*ball(?:\s*[[(].*?[\])])*$/i, sportId: 'volleyball', canonical: 'Volleyball' },
  { pattern: /^cricket(?:\s*[[(].*?[\])])*$/i, sportId: 'cricket', canonical: 'Cricket' },
];

export const VALIDATION_STATUS = {
  VALID: 'VALID',
  REVIEW_REQUIRED: 'REVIEW_REQUIRED',
  MISSING: 'MISSING',
  DUPLICATE: 'DUPLICATE',
  CONFLICT: 'CONFLICT',
};

export function deterministicParticipantId(stableKey) {
  const digest = crypto
    .createHash('sha256')
    .update(`retro26:participant:${String(stableKey).trim().toLowerCase()}`)
    .digest('hex')
    .slice(0, 12);
  return `ptp_${digest}`;
}

export function deterministicTeamId(teamName, sportId) {
  const slug = `${teamName}_${sportId}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return `team_${slug}`;
}

export function deterministicTeamCode(teamName, sportId) {
  const prefix = String(teamName || 'TEAM')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '')
    .slice(0, 6);
  const sportCode = String(sportId || 'SP')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '')
    .slice(0, 3);
  const digest = crypto
    .createHash('sha256')
    .update(`retro26:teamcode:${teamName.toLowerCase()}:${sportId.toLowerCase()}`)
    .digest('hex')
    .slice(0, 4)
    .toUpperCase();
  return `${prefix}-${sportCode}-${digest}`.slice(0, 20);
}
