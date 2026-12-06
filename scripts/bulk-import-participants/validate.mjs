#!/usr/bin/env node
/**
 * Step 2: Normalize, deduplicate, detect collisions, map sports, and resolve teams.
 * Produces:
 *   - output/validated-dataset.json
 *   - output/duplicates-report.json
 *   - output/manual-review-report.json
 *   - output/sport-mapping-report.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  DUPLICATES_REPORT_PATH,
  EXTRACTED_RAW_PATH,
  IMPORT_BATCH_ID,
  MANUAL_REVIEW_REPORT_PATH,
  SPORT_MAPPING_REPORT_PATH,
  VALIDATED_DATASET_PATH,
} from './config.mjs';
import { validateExtractedRows } from './parsers.mjs';

function parseCliArgs(argv) {
  const opts = { inPath: EXTRACTED_RAW_PATH };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--in' && argv[i + 1]) {
      opts.inPath = path.resolve(argv[i + 1]);
      i++;
    }
  }
  return opts;
}

export function runValidate({
  inPath = EXTRACTED_RAW_PATH,
  validatedOutPath = VALIDATED_DATASET_PATH,
  duplicatesOutPath = DUPLICATES_REPORT_PATH,
  reviewOutPath = MANUAL_REVIEW_REPORT_PATH,
  sportOutPath = SPORT_MAPPING_REPORT_PATH,
} = {}) {
  if (!fs.existsSync(inPath)) {
    throw new Error(`Extracted input missing: ${inPath}. Run import:extract first.`);
  }

  const rawPayload = JSON.parse(fs.readFileSync(inPath, 'utf8'));
  const result = validateExtractedRows(rawPayload.rows || []);
  const generatedAt = new Date().toISOString();

  const validatedDataset = {
    generatedAt,
    importBatchId: IMPORT_BATCH_ID,
    sourceFiles: rawPayload.sourceFiles || [],
    stats: result.stats,
    participants: result.participants,
    teams: result.teams,
  };

  for (const outFile of [validatedOutPath, duplicatesOutPath, reviewOutPath, sportOutPath]) {
    fs.mkdirSync(path.dirname(outFile), { recursive: true });
  }

  fs.writeFileSync(validatedOutPath, JSON.stringify(validatedDataset, null, 2), 'utf8');
  fs.writeFileSync(
    duplicatesOutPath,
    JSON.stringify({ generatedAt, total: result.duplicates.length, entries: result.duplicates }, null, 2),
    'utf8'
  );
  fs.writeFileSync(
    reviewOutPath,
    JSON.stringify({ generatedAt, total: result.manualReviews.length, entries: result.manualReviews }, null, 2),
    'utf8'
  );
  fs.writeFileSync(
    sportOutPath,
    JSON.stringify({ generatedAt, ...result.sportMappingReport }, null, 2),
    'utf8'
  );

  return {
    validatedDataset,
    duplicatesCount: result.duplicates.length,
    manualReviewsCount: result.manualReviews.length,
    sportMappingReport: result.sportMappingReport,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const opts = parseCliArgs(process.argv.slice(2));
  try {
    const out = runValidate(opts);
    const { stats } = out.validatedDataset;
    console.log('Validation complete:');
    console.log(`  Raw rows scanned         : ${stats.rawRowCount}`);
    console.log(`  Unique participants kept : ${stats.uniqueParticipantCount}`);
    console.log(`    - VERIFIED             : ${stats.verifiedCount}`);
    console.log(`    - REVIEW_REQUIRED      : ${stats.reviewRequiredCount}`);
    console.log(`  Duplicates / merged      : ${out.duplicatesCount}`);
    console.log(`  Teams resolved           : ${stats.teamCount} (${stats.teamedParticipantCount} members)`);
    console.log(`  Individual registrations : ${stats.individualParticipantCount}`);
    console.log('  Counts by official sport :', out.sportMappingReport.countsBySport);
  } catch (err) {
    console.error('Validation failed:', err);
    process.exit(1);
  }
}
