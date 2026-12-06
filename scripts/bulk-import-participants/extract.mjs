#!/usr/bin/env node
/**
 * Step 1: Extract raw participant records from source PDF / CSV / TSV files.
 * Read-only on source files; emits scripts/bulk-import-participants/output/extracted-raw.json.
 *
 * Usage:
 *   node scripts/bulk-import-participants/extract.mjs
 *   node scripts/bulk-import-participants/extract.mjs --source ./data-sources --out ./out.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { DEFAULT_SOURCE_DIR, EXTRACTED_RAW_PATH } from './config.mjs';
import { extractPdfFile, parseDelimitedText } from './parsers.mjs';

function parseCliArgs(argv) {
  const opts = { sourceDir: DEFAULT_SOURCE_DIR, outPath: EXTRACTED_RAW_PATH };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--source' && argv[i + 1]) {
      opts.sourceDir = path.resolve(argv[i + 1]);
      i++;
    } else if (argv[i] === '--out' && argv[i + 1]) {
      opts.outPath = path.resolve(argv[i + 1]);
      i++;
    }
  }
  return opts;
}

export async function runExtract({ sourceDir = DEFAULT_SOURCE_DIR, outPath = EXTRACTED_RAW_PATH } = {}) {
  if (!fs.existsSync(sourceDir)) {
    throw new Error(`Source directory does not exist: ${sourceDir}`);
  }

  const entries = fs
    .readdirSync(sourceDir, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .sort((a, b) => a.name.localeCompare(b.name));

  const filesMetadata = [];
  const allRows = [];
  const unsupportedFiles = [];

  for (const entry of entries) {
    const ext = path.extname(entry.name).toLowerCase();
    const fullPath = path.join(sourceDir, entry.name);

    if (ext === '.pdf') {
      const result = await extractPdfFile(fullPath);
      filesMetadata.push({ ...result.file, pages: result.pages, extractedRowCount: result.rows.length });
      allRows.push(...result.rows);
    } else if (ext === '.csv' || ext === '.tsv') {
      const content = fs.readFileSync(fullPath, 'utf8');
      const rows = parseDelimitedText(content, entry.name);
      filesMetadata.push({
        fileName: entry.name,
        filePath: fullPath,
        sizeBytes: fs.statSync(fullPath).size,
        pageCount: 1,
        pages: [{ pageNumber: 1, extractionMethod: 'delimited-csv', rowCount: rows.length }],
        extractedRowCount: rows.length,
      });
      allRows.push(...rows);
    } else {
      unsupportedFiles.push(entry.name);
    }
  }

  const payload = {
    generatedAt: new Date().toISOString(),
    sourceDir,
    sourceFiles: filesMetadata,
    unsupportedFiles,
    totalRawRows: allRows.length,
    rows: allRows,
  };

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(payload, null, 2), 'utf8');
  return payload;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const opts = parseCliArgs(process.argv.slice(2));
  runExtract(opts)
    .then((result) => {
      console.log(`Extracted ${result.totalRawRows} raw row(s) from ${result.sourceFiles.length} file(s).`);
      for (const f of result.sourceFiles) {
        console.log(`  - ${f.fileName}: ${f.extractedRowCount} rows (${f.pageCount} pages)`);
      }
      console.log(`Output written to: ${path.relative(process.cwd(), opts.outPath)}`);
    })
    .catch((err) => {
      console.error('Extraction failed:', err);
      process.exit(1);
    });
}
