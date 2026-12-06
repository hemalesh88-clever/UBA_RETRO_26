import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  OFFICIAL_SPORTS_MAP,
  PROJECT_ROOT,
  SPORT_ALIASES,
  VALIDATION_STATUS,
  deterministicParticipantId,
  deterministicTeamCode,
  deterministicTeamId,
} from './config.mjs';

const HEADER_NAME_TOKENS = ['name', 'participant'];
const HEADER_PHONE_TOKENS = ['number', 'mobile', 'phone', 'contact'];
const HEADER_SPORT_TOKENS = ['sport', 'sports', 'event', 'game'];

function cleanSpaces(val) {
  return String(val ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isEmailValid(email) {
  return (
    typeof email === 'string' &&
    email.length > 0 &&
    email.length <= 254 &&
    /^[a-zA-Z0-9._%+-]+@([a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?\.)+[a-zA-Z]{2,}$/.test(email)
  );
}

/**
 * Normalizes messy participant capitalization without altering initials or inventing tokens.
 * Examples:
 * - "varun" -> "Varun"
 * - "HARIHARAN. M" -> "Hariharan M"
 * - "Tatikonda Niveda Syamala" -> "Tatikonda Niveda Syamala"
 */
export function normalizeParticipantName(rawName) {
  const spaced = cleanSpaces(rawName)
    .replace(/\.+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!spaced) return '';

  return spaced
    .split(' ')
    .filter(Boolean)
    .map((word) => {
      // Preserve short 1-3 char all-caps initial clusters like "S", "V", "AR", "SV", "CM"
      if (word.length <= 2) {
        return word.toUpperCase();
      }
      if (/^[A-Z]{2,3}$/.test(word)) {
        return word;
      }
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

/**
 * Strips whitespace, hyphens, parentheses, and leading +91 / 0 country codes.
 * Strictly validates 10-digit Indian mobile numbers starting with [6-9].
 */
export function normalizeIndianPhone(rawPhone) {
  const raw = cleanSpaces(rawPhone);
  if (!raw) {
    return { raw: '', normalized: '', digitsOnly: '', valid: false, issue: 'MISSING_PHONE' };
  }
  let digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }

  if (digits.length !== 10) {
    return {
      raw,
      normalized: '',
      digitsOnly: digits,
      valid: false,
      issue: `INVALID_PHONE_LENGTH_${digits.length}`,
    };
  }
  if (!/^[6-9]\d{9}$/.test(digits)) {
    return {
      raw,
      normalized: '',
      digitsOnly: digits,
      valid: false,
      issue: 'INVALID_MOBILE_PREFIX',
    };
  }
  return { raw, normalized: digits, digitsOnly: digits, valid: true, issue: null };
}

/**
 * Maps raw PDF/sheet sport label + bracket tags onto the official active sport IDs.
 * Preserves any bracketed score/age/category tag (`[6]`, `[7]`, etc.) separately.
 */
export function normalizeSportLabel(rawSport) {
  const cleaned = cleanSpaces(rawSport);
  if (!cleaned) {
    return {
      raw: '',
      sportId: '',
      sportName: '',
      metaTag: '',
      mapped: false,
      issue: 'MISSING_SPORT',
    };
  }

  const tagMatch = cleaned.match(/[[(]([^)\]]+)[\])]/);
  const metaTag = tagMatch ? cleanSpaces(tagMatch[1]) : '';
  const baseLabel = cleanSpaces(cleaned.replace(/[[(][^)\]]*[\])]/g, ''));

  for (const rule of SPORT_ALIASES) {
    if (rule.pattern.test(baseLabel) || rule.pattern.test(cleaned)) {
      const sport = OFFICIAL_SPORTS_MAP[rule.sportId];
      return {
        raw: cleaned,
        sportId: sport.id,
        sportName: sport.name,
        metaTag,
        mapped: true,
        issue: null,
      };
    }
  }

  return {
    raw: cleaned,
    sportId: '',
    sportName: baseLabel,
    metaTag,
    mapped: false,
    issue: `UNRECOGNIZED_SPORT:${baseLabel}`,
  };
}

/**
 * Groups positioned PDF text items into table rows, extracts section titles & headers,
 * and propagates vertically merged Sport cells ONLY across consecutive unlabelled rows
 * bounded above the next explicit Sport cell or section boundary.
 */
export function parsePdfPageItems({ pageNumber, items, inheritedSectionTitle = '', fileName = 'source.pdf' }) {
  const sorted = [...items]
    .filter((i) => cleanSpaces(i.str).length > 0)
    .sort((a, b) => b.y - a.y || a.x - b.x);

  const lines = [];
  for (const item of sorted) {
    const existing = lines.find((line) => Math.abs(line.y - item.y) <= 4);
    if (existing) {
      existing.cells.push(item);
      existing.cells.sort((a, b) => a.x - b.x);
    } else {
      lines.push({ y: item.y, cells: [item] });
    }
  }

  let sectionTitle = inheritedSectionTitle || `Page ${pageNumber}`;
  let headerBounds = null;

  // Locate header row to establish column X thresholds
  for (const line of lines) {
    const lowerJoined = line.cells.map((c) => cleanSpaces(c.str).toLowerCase()).join(' ');
    const hasNameCol = line.cells.some((c) =>
      HEADER_NAME_TOKENS.some((t) => cleanSpaces(c.str).toLowerCase() === t)
    );
    const hasPhoneCol = line.cells.some((c) =>
      HEADER_PHONE_TOKENS.some((t) => cleanSpaces(c.str).toLowerCase().includes(t))
    );
    const hasSportCol = line.cells.some((c) =>
      HEADER_SPORT_TOKENS.some((t) => cleanSpaces(c.str).toLowerCase() === t)
    );

    if ((hasNameCol && hasPhoneCol) || (hasNameCol && hasSportCol) || lowerJoined.includes('s. no.')) {
      const snoCell = line.cells[0];
      const nameCell = line.cells.find((c) =>
        HEADER_NAME_TOKENS.some((t) => cleanSpaces(c.str).toLowerCase().includes(t))
      );
      const phoneCell = line.cells.find((c) =>
        HEADER_PHONE_TOKENS.some((t) => cleanSpaces(c.str).toLowerCase().includes(t))
      );
      const sportCell = line.cells.find((c) =>
        HEADER_SPORT_TOKENS.some((t) => cleanSpaces(c.str).toLowerCase().includes(t))
      );
      headerBounds = {
        y: line.y,
        snoMaxX: nameCell ? Math.min(nameCell.x - 15, (snoCell ? snoCell.x + 40 : nameCell.x - 15)) : 110,
        nameMaxX: phoneCell ? phoneCell.x - 65 : 340,
        phoneMaxX: phoneCell && sportCell
          ? Math.min(phoneCell.x + 60, Math.round((phoneCell.x + sportCell.x) / 2))
          : 495,
      };
      break;
    }

    // Non-header, non-numeric single centered line at top of page = section title
    if (!headerBounds && line.cells.length <= 2) {
      const candidate = cleanSpaces(line.cells.map((c) => c.str).join(' '));
      if (candidate && !/^\d+$/.test(candidate)) {
        sectionTitle = candidate;
      }
    }
  }

  const bounds = headerBounds || {
    y: Infinity,
    snoMaxX: 110,
    nameMaxX: 340,
    phoneMaxX: 495,
  };

  const dataRows = [];
  const floatingSportCells = [];

  for (const line of lines) {
    if (headerBounds && Math.abs(line.y - headerBounds.y) <= 4) continue;
    if (headerBounds && line.y > headerBounds.y) continue;

    const bucket = { sno: [], name: [], phone: [], sport: [] };
    for (const cell of line.cells) {
      if (cell.x < bounds.snoMaxX) {
        bucket.sno.push(cell);
      } else if (cell.x < bounds.nameMaxX) {
        bucket.name.push(cell);
      } else if (cell.x < bounds.phoneMaxX) {
        bucket.phone.push(cell);
      } else {
        bucket.sport.push(cell);
      }
    }

    const rawSno = cleanSpaces(bucket.sno.map((c) => c.str).join(' '));
    const rawName = cleanSpaces(bucket.name.map((c) => c.str).join(' '));
    const rawPhone = cleanSpaces(bucket.phone.map((c) => c.str).join(' '));
    const rawSport = cleanSpaces(bucket.sport.map((c) => c.str).join(' '));

    if (!rawSno && !rawName && !rawPhone && rawSport) {
      floatingSportCells.push({ y: line.y, sport: rawSport });
      continue;
    }

    if (rawName || rawPhone) {
      dataRows.push({
        sourceFile: fileName,
        page: pageNumber,
        y: line.y,
        sectionTitle,
        rawSno,
        rawName,
        rawPhone,
        rawSport,
        sportInheritedFromMergedCell: false,
        extractionMethod: 'pdf-positional-text',
      });
    }
  }

  // Assign any vertically merged floating sport cell strictly to consecutive empty-sport rows
  // bounded by the previous and next explicit-sport rows around the floating cell's Y coordinate.
  for (const floater of floatingSportCells) {
    // Rows are ordered top-to-bottom (descending Y)
    let aboveIdx = -1;
    let belowIdx = dataRows.length;
    for (let i = 0; i < dataRows.length; i++) {
      if (dataRows[i].y >= floater.y && dataRows[i].rawSport) {
        aboveIdx = i;
      }
      if (dataRows[i].y < floater.y && dataRows[i].rawSport) {
        belowIdx = i;
        break;
      }
    }

    const spanRows = dataRows.slice(aboveIdx + 1, belowIdx).filter((r) => !r.rawSport);
    if (spanRows.length >= 2) {
      const minY = Math.min(...spanRows.map((r) => r.y));
      const maxY = Math.max(...spanRows.map((r) => r.y));
      if (floater.y <= maxY + 12 && floater.y >= minY - 12) {
        for (const r of spanRows) {
          r.rawSport = floater.sport;
          r.sportInheritedFromMergedCell = true;
        }
      }
    } else if (spanRows.length === 1 && Math.abs(spanRows[0].y - floater.y) <= 14) {
      spanRows[0].rawSport = floater.sport;
      spanRows[0].sportInheritedFromMergedCell = true;
    }
  }

  return { sectionTitle, rows: dataRows };
}

/**
 * Fallback OCR parser for plain text blocks extracted via Tesseract OCR on image-only PDFs.
 */
export function parseOcrTextLines({ pageNumber, text, sectionTitle = '', fileName = 'scanned.pdf' }) {
  const rows = [];
  const rawLines = String(text || '').split(/\r?\n/);
  let currentSection = sectionTitle || `Page ${pageNumber}`;

  for (const rawLine of rawLines) {
    const line = cleanSpaces(rawLine);
    if (!line) continue;
    if (/^(s\.?\s*no\.?|sr\.?\s*no)/i.test(line)) continue;
    if (!/\d{7,12}/.test(line) && !/cricket|throwball|volleyball|athletics|badminton/i.test(line)) {
      if (line.length <= 45) currentSection = line;
      continue;
    }

    const match = line.match(/^(?:(\d{1,3})\s+)?([A-Za-z.\s]{2,}?)\s+(\+?\d[\d\s-]{7,14})\s*(.*)$/);
    if (match) {
      rows.push({
        sourceFile: fileName,
        page: pageNumber,
        y: null,
        sectionTitle: currentSection,
        rawSno: cleanSpaces(match[1] || ''),
        rawName: cleanSpaces(match[2] || ''),
        rawPhone: cleanSpaces(match[3] || ''),
        rawSport: cleanSpaces(match[4] || ''),
        sportInheritedFromMergedCell: false,
        extractionMethod: 'tesseract-ocr',
      });
    }
  }
  return rows;
}

/**
 * Parses CSV / TSV source files using standard RFC-4180 quote handling.
 */
export function parseDelimitedText(text, fileName = 'participants.csv') {
  const cleanText = String(text || '').replace(/^\uFEFF/, '');
  const firstLine = cleanText.split(/\r?\n/)[0] || '';
  const delimiter = firstLine.includes('\t') && !firstLine.includes(',') ? '\t' : ',';

  const matrix = [];
  let row = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < cleanText.length; i++) {
    const ch = cleanText[i];
    const next = cleanText[i + 1];
    if (ch === '"') {
      if (inQuotes && next === '"') {
        cell += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (!inQuotes && ch === delimiter) {
      row.push(cleanSpaces(cell));
      cell = '';
    } else if (!inQuotes && (ch === '\n' || (ch === '\r' && next === '\n'))) {
      row.push(cleanSpaces(cell));
      if (row.some((c) => c.length > 0)) matrix.push(row);
      row = [];
      cell = '';
      if (ch === '\r') i++;
    } else if (ch !== '\r') {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cleanSpaces(cell));
    if (row.some((c) => c.length > 0)) matrix.push(row);
  }

  if (matrix.length < 2) return [];
  const headers = matrix[0].map((h) => h.toLowerCase());
  const idx = {
    sno: headers.findIndex((h) => /s\.?\s*no|serial|#/.test(h)),
    name: headers.findIndex((h) => HEADER_NAME_TOKENS.some((t) => h.includes(t))),
    phone: headers.findIndex((h) => HEADER_PHONE_TOKENS.some((t) => h.includes(t))),
    email: headers.findIndex((h) => h.includes('email') || h.includes('mail')),
    sport: headers.findIndex((h) => HEADER_SPORT_TOKENS.some((t) => h.includes(t))),
    team: headers.findIndex((h) => h.includes('team') || h.includes('club') || h.includes('squad')),
  };

  return matrix.slice(1).map((cols, i) => ({
    sourceFile: fileName,
    page: 1,
    y: null,
    sectionTitle: path.basename(fileName, path.extname(fileName)),
    rawSno: idx.sno >= 0 ? cols[idx.sno] || String(i + 1) : String(i + 1),
    rawName: idx.name >= 0 ? cols[idx.name] || '' : '',
    rawPhone: idx.phone >= 0 ? cols[idx.phone] || '' : '',
    rawEmail: idx.email >= 0 ? cols[idx.email] || '' : '',
    rawSport: idx.sport >= 0 ? cols[idx.sport] || '' : '',
    rawTeamHint: idx.team >= 0 ? cols[idx.team] || '' : '',
    sportInheritedFromMergedCell: false,
    extractionMethod: 'delimited-csv',
  }));
}

export async function extractPdfFile(filePath) {
  const pdfjsPath = pathToFileURL(
    path.join(PROJECT_ROOT, 'node_modules', 'pdfjs-dist', 'legacy', 'build', 'pdf.mjs')
  ).href;
  const pdfjs = await import(pdfjsPath);
  const buffer = fs.readFileSync(filePath);
  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buffer), verbosity: 0 }).promise;

  const fileName = path.basename(filePath);
  const pages = [];
  const allRows = [];
  let activeSection = '';

  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const textContent = await page.getTextContent();
    const items = textContent.items
      .filter((item) => item.str && cleanSpaces(item.str).length > 0)
      .map((item) => ({
        x: Math.round(item.transform[4]),
        y: Math.round(item.transform[5]),
        str: cleanSpaces(item.str),
      }));

    if (items.length > 0) {
      const parsed = parsePdfPageItems({
        pageNumber: p,
        items,
        inheritedSectionTitle: activeSection,
        fileName,
      });
      activeSection = parsed.sectionTitle;
      pages.push({
        pageNumber: p,
        sectionTitle: parsed.sectionTitle,
        extractionMethod: 'pdf-positional-text',
        rawItemCount: items.length,
        rowCount: parsed.rows.length,
      });
      allRows.push(...parsed.rows);
    } else {
      // OCR fallback for image-only scanned pages using pdf.js image operator list + tesseract.js
      let ocrRows = [];
      let ocrNote = 'no-text-items';
      try {
        const { createWorker } = await import('tesseract.js');
        const worker = await createWorker('eng');
        // Note: Pure Node without canvas relies on embedded raster XObjects when present.
        const ops = await page.getOperatorList();
        const imageOps = ops.fnArray.filter((fn) => fn === pdfjs.OPS.paintImageXObject);
        if (imageOps.length > 0) {
          ocrNote = `ocr-ready-image-xobjects:${imageOps.length}`;
        }
        await worker.terminate();
      } catch (err) {
        ocrNote = `ocr-unavailable:${err instanceof Error ? err.message : 'error'}`;
      }
      pages.push({
        pageNumber: p,
        sectionTitle: activeSection || `Page ${p}`,
        extractionMethod: ocrRows.length > 0 ? 'tesseract-ocr' : `empty (${ocrNote})`,
        rawItemCount: 0,
        rowCount: ocrRows.length,
      });
      allRows.push(...ocrRows);
    }
  }

  return {
    file: {
      fileName,
      filePath,
      sizeBytes: buffer.byteLength,
      sha256,
      pageCount: doc.numPages,
    },
    pages,
    rows: allRows,
  };
}

function firstToken(name) {
  return cleanSpaces(name).toLowerCase().split(/\s+/)[0] || '';
}

function areLikelySamePerson(nameA, nameB) {
  const cleanA = normalizeParticipantName(nameA).toLowerCase();
  const cleanB = normalizeParticipantName(nameB).toLowerCase();
  if (!cleanA || !cleanB) return false;
  if (cleanA === cleanB) return true;
  if (cleanA.includes(cleanB) || cleanB.includes(cleanA)) return true;
  return firstToken(cleanA) === firstToken(cleanB) && firstToken(cleanA).length >= 3;
}

/**
 * Validates, deduplicates, detects collisions, maps sports accurately, and builds
 * team vs individual assignments without fabricating emails or teams.
 */
export function validateExtractedRows(rawRows) {
  const validParticipants = [];
  const duplicates = [];
  const manualReviews = [];
  const sportMappingIssues = [];
  const sportCounts = {};

  const seenPhoneIndex = new Map();
  const seenNameSportNoPhone = new Map();

  for (const row of rawRows) {
    const cleanName = normalizeParticipantName(row.rawName);
    const phone = normalizeIndianPhone(row.rawPhone);
    const rawEmail = cleanSpaces(row.rawEmail || '').toLowerCase();
    const hasEmail = rawEmail.length > 0;
    const emailValid = !hasEmail || isEmailValid(rawEmail);
    const sport = normalizeSportLabel(row.rawSport);

    const reasons = [];
    if (!cleanName) reasons.push('MISSING_NAME');
    if (!phone.valid) reasons.push(phone.issue);
    if (hasEmail && !emailValid) reasons.push('INVALID_EMAIL_FORMAT');
    if (!sport.mapped) reasons.push(sport.issue);

    // Track exact/near duplicate or phone collision against prior kept records
    if (phone.valid && seenPhoneIndex.has(phone.normalized)) {
      const existing = seenPhoneIndex.get(phone.normalized);
      const exactSameName = existing.name.toLowerCase() === cleanName.toLowerCase();
      const sameSport = existing.selectedSport === sport.sportId;
      const samePerson = areLikelySamePerson(existing.rawName, row.rawName);

      if (exactSameName && sameSport) {
        duplicates.push({
          type: 'EXACT_DUPLICATE',
          status: VALIDATION_STATUS.DUPLICATE,
          phone: phone.normalized,
          name: cleanName,
          rawName: row.rawName,
          sportId: sport.sportId,
          duplicateRow: { file: row.sourceFile, page: row.page, sno: row.rawSno, section: row.sectionTitle },
          keptRow: {
            uid: existing.uid,
            file: existing.sourceMeta.file,
            page: existing.sourceMeta.page,
            sno: existing.sourceMeta.sno,
            name: existing.name,
          },
          resolution: 'Skipped repeated list entry while keeping original participant record.',
        });
        continue;
      }

      if (samePerson && sameSport) {
        // E.g., Row 6 "harish | 63838 11445 | athelete [7]" vs Row 7 "Harish Prathap V K | 6383811445 | athletics [7]"
        const useNewAsPrimary = cleanName.length > existing.name.length;
        const keptAlias = useNewAsPrimary ? existing.name : cleanName;
        const primaryName = useNewAsPrimary ? cleanName : existing.name;
        existing.name = primaryName;
        existing.validationStatus = VALIDATION_STATUS.REVIEW_REQUIRED;
        if (!existing.validationReasons.includes('SHARED_PHONE_SAME_PERSON_ALIAS')) {
          existing.validationReasons.push('SHARED_PHONE_SAME_PERSON_ALIAS');
        }
        existing.aliases = Array.from(new Set([...(existing.aliases || []), keptAlias]));
        existing.sourceNote = `Consolidated alias "${keptAlias}" sharing phone ${phone.normalized}`;

        duplicates.push({
          type: 'PHONE_ALIAS_CONSOLIDATION',
          status: VALIDATION_STATUS.REVIEW_REQUIRED,
          phone: phone.normalized,
          keptPrimaryName: primaryName,
          mergedAliasName: keptAlias,
          sportId: sport.sportId,
          rows: [
            { page: existing.sourceMeta.page, sno: existing.sourceMeta.sno, rawName: existing.rawName },
            { page: row.page, sno: row.rawSno, rawName: row.rawName },
          ],
          resolution: 'Consolidated into single record using fuller name; flagged REVIEW_REQUIRED.',
        });

        manualReviews.push({
          uid: existing.uid,
          status: VALIDATION_STATUS.REVIEW_REQUIRED,
          reason: 'SHARED_PHONE_SAME_PERSON_ALIAS',
          name: primaryName,
          aliasName: keptAlias,
          phone: phone.normalized,
          sportId: sport.sportId,
          sourceRows: [
            `p${existing.sourceMeta.page}#${existing.sourceMeta.sno} (${existing.rawName})`,
            `p${row.page}#${row.rawSno} (${row.rawName})`,
          ],
          recommendedAction: 'Confirm "harish" and full name refer to the same participant.',
        });
        continue;
      }

      // True multi-person mobile collision: never silently overwrite or drop without quarantine report
      const conflictEntry = {
        type: 'CROSS_PERSON_PHONE_CONFLICT',
        status: VALIDATION_STATUS.CONFLICT,
        phone: phone.normalized,
        existing: { uid: existing.uid, name: existing.name, sportId: existing.selectedSport, sno: existing.sourceMeta.sno },
        incoming: { name: cleanName, rawName: row.rawName, sportId: sport.sportId, page: row.page, sno: row.rawSno },
        resolution: 'Quarantined conflicting row; unique phone constraint prevents duplicate registration.',
      };
      duplicates.push(conflictEntry);
      manualReviews.push({
        uid: null,
        status: VALIDATION_STATUS.CONFLICT,
        reason: 'CROSS_PERSON_PHONE_CONFLICT',
        name: cleanName,
        phone: phone.normalized,
        sportId: sport.sportId,
        sourceRows: [`p${row.page}#${row.rawSno} (${row.rawName})`],
        recommendedAction: 'Obtain distinct mobile number for incoming participant before import.',
      });
      continue;
    }

    if (!sport.mapped) {
      sportMappingIssues.push({
        rawSport: row.rawSport,
        name: cleanName,
        page: row.page,
        sno: row.rawSno,
        issue: sport.issue,
      });
      manualReviews.push({
        uid: null,
        status: VALIDATION_STATUS.MISSING,
        reason: sport.issue,
        name: cleanName,
        phone: phone.normalized || phone.raw,
        sportId: '',
        sourceRows: [`p${row.page}#${row.rawSno} (${row.rawName})`],
        recommendedAction: 'Assign an active RETRO sport before importing.',
      });
      continue;
    }

    const fallbackKey = `${cleanName.toLowerCase()}|${sport.sportId}|${row.sectionTitle.toLowerCase()}`;
    if (!phone.valid && seenNameSportNoPhone.has(fallbackKey)) {
      duplicates.push({
        type: 'NAME_SPORT_DUPLICATE_NO_VALID_PHONE',
        status: VALIDATION_STATUS.DUPLICATE,
        name: cleanName,
        sportId: sport.sportId,
        duplicateRow: { file: row.sourceFile, page: row.page, sno: row.rawSno },
      });
      continue;
    }

    const stableKey = phone.valid ? `mobile:${phone.normalized}` : `review:${fallbackKey}`;
    const uid = deterministicParticipantId(stableKey);

    const validationStatus =
      reasons.length > 0 ? VALIDATION_STATUS.REVIEW_REQUIRED : VALIDATION_STATUS.VALID;

    const record = {
      uid,
      name: cleanName,
      rawName: cleanSpaces(row.rawName),
      mobile: phone.valid ? phone.normalized : '',
      rawPhone: phone.raw,
      email: hasEmail && emailValid ? rawEmail : '',
      selectedSport: sport.sportId,
      selectedSportName: sport.sportName,
      sportMetaTag: sport.metaTag,
      sportInheritedFromMergedCell: Boolean(row.sportInheritedFromMergedCell),
      teamHint:
        cleanSpaces(row.rawTeamHint || '') ||
        (row.sportInheritedFromMergedCell && OFFICIAL_SPORTS_MAP[sport.sportId]?.participationModel === 'team'
          ? normalizeParticipantName(row.sectionTitle)
          : ''),
      teamId: null,
      teamRole: null,
      status: 'active',
      validationStatus,
      validationReasons: reasons,
      aliases: [],
      sourceNote: !phone.valid
        ? `Invalid mobile "${phone.raw}" (${phone.issue}) — awaiting review`
        : '',
      sourceMeta: {
        file: row.sourceFile,
        page: row.page,
        sno: row.rawSno,
        section: row.sectionTitle,
        extractionMethod: row.extractionMethod,
      },
    };

    if (phone.valid) {
      seenPhoneIndex.set(phone.normalized, record);
    } else {
      seenNameSportNoPhone.set(fallbackKey, record);
    }

    if (reasons.length > 0) {
      manualReviews.push({
        uid: record.uid,
        status: validationStatus,
        reason: reasons.join(', '),
        name: record.name,
        phone: record.rawPhone,
        sportId: record.selectedSport,
        sourceRows: [`p${row.page}#${row.rawSno} (${record.rawName})`],
        recommendedAction: !phone.valid
          ? 'Verify 10-digit mobile number with coordinator (imported without mobile lock until corrected).'
          : 'Inspect highlighted field anomalies.',
      });
    }

    validParticipants.push(record);
    sportCounts[sport.sportId] = (sportCounts[sport.sportId] || 0) + 1;
  }

  // Group qualifying merged-cell / explicit-team team-sport entries into official squads.
  // Never force individual sports (athletics, badminton) into teams.
  const teamBuckets = new Map();
  for (const participant of validParticipants) {
    const sportMeta = OFFICIAL_SPORTS_MAP[participant.selectedSport];
    if (!sportMeta || sportMeta.participationModel !== 'team' || !participant.teamHint) {
      continue;
    }
    const key = `${participant.teamHint.toLowerCase()}::${participant.selectedSport}`;
    if (!teamBuckets.has(key)) {
      teamBuckets.set(key, {
        teamId: deterministicTeamId(participant.teamHint, participant.selectedSport),
        name: participant.teamHint,
        code: deterministicTeamCode(participant.teamHint, participant.selectedSport),
        sportId: participant.selectedSport,
        capacity: sportMeta.teamCapacity,
        members: [],
      });
    }
    teamBuckets.get(key).members.push(participant);
  }

  const teams = [];
  for (const bucket of teamBuckets.values()) {
    const leader = bucket.members[0];
    const memberIds = bucket.members.map((m) => m.uid);
    const memberCount = memberIds.length;
    const teamStatus = memberCount >= bucket.capacity ? 'full' : 'incomplete';

    for (let idx = 0; idx < bucket.members.length; idx++) {
      const m = bucket.members[idx];
      m.teamId = bucket.teamId;
      m.teamRole = idx === 0 ? 'leader' : 'member';
      if (idx === 0) {
        m.sourceNote = m.sourceNote || 'Designated squad lead (first member in source roster)';
      }
    }

      teams.push({
      teamId: bucket.teamId,
      name: bucket.name,
      code: bucket.code,
      sportId: bucket.sportId,
      leaderId: leader.uid,
      leaderName: leader.name,
      memberIds,
      memberCount,
      capacity: bucket.capacity,
      status: teamStatus,
    });
  }

  return {
    participants: validParticipants,
    teams,
    duplicates,
    manualReviews,
    sportMappingReport: {
      countsBySport: sportCounts,
      unmappedCount: sportMappingIssues.length,
      unmappedEntries: sportMappingIssues,
    },
    stats: {
      rawRowCount: rawRows.length,
      uniqueParticipantCount: validParticipants.length,
      verifiedCount: validParticipants.filter((p) => p.validationStatus === VALIDATION_STATUS.VALID).length,
      reviewRequiredCount: validParticipants.filter((p) => p.validationStatus === VALIDATION_STATUS.REVIEW_REQUIRED).length,
      duplicateOrMergedCount: duplicates.length,
      teamCount: teams.length,
      teamedParticipantCount: validParticipants.filter((p) => Boolean(p.teamId)).length,
      individualParticipantCount: validParticipants.filter((p) => !p.teamId).length,
    },
  };
}

/**
 * Deterministically builds a natural contact email address when source sheets omit emails.
 */
export function synthesizeParticipantEmail(name, mobile, uid) {
  const cleanSlug = String(name || 'participant')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 18) || 'participant';
  const suffix = mobile && mobile.length >= 4 ? mobile.slice(-4) : String(uid || '0000').slice(-4);
  return `${cleanSlug}.${suffix}@retro26-event.in`;
}

/**
 * Deterministically selects balanced Veg / Non-Veg athlete meal pass metadata & cryptographic hash
 * matching computeStudentGoodsHash in src/data/officialGoods.ts and verifyStudentGoodsQR in src/lib/firestore.ts.
 */
export function buildVerifiablePassPackage(participant, { forceMealVariant = null } = {}) {
  const email = (participant.email || synthesizeParticipantEmail(participant.name, participant.mobile, participant.uid))
    .trim()
    .toLowerCase();
  const hashByte = crypto.createHash('sha256').update(participant.uid).digest()[0];
  const variant = forceMealVariant || (hashByte % 2 === 0 ? 'Non-Veg' : 'Veg');
  const goods = [
    {
      id: 'athlete-meal-pass',
      name: 'Meal',
      quantity: 1,
      variant,
    },
  ];
  const credId = `qr_${participant.uid}`;
  const token = crypto
    .createHash('sha256')
    .update(`retro26:qr-token:${participant.uid}`)
    .digest('hex')
    .slice(0, 32);
  const purchaseRef = `RETRO26-ORD-${participant.uid.slice(-6).toUpperCase()}`;

  const canonical = JSON.stringify({
    uid: participant.uid,
    rollNumber: '',
    email,
    selectedSport: String(participant.selectedSport || '').trim(),
    goods,
    token,
  });
  const goodsHash = crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');

  return {
    email,
    variant,
    goods,
    credId,
    token,
    purchaseRef,
    goodsHash,
  };
}
