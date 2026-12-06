import { describe, expect, it } from 'vitest';
import {
  buildVerifiablePassPackage,
  normalizeIndianPhone,
  normalizeParticipantName,
  normalizeSportLabel,
  parseOcrTextLines,
  parsePdfPageItems,
  validateExtractedRows,
} from '../../scripts/bulk-import-participants/parsers.mjs';
import { provisionValidatedDataset } from '../../scripts/bulk-import-participants/provision.mjs';

function createInMemoryFirestore() {
  const store = new Map<string, Record<string, unknown>>();
  let batchCommits = 0;
  let maxBatchOps = 0;

  interface DocRef {
    path: string;
    id: string;
  }

  function makeRef(docPath: string): DocRef {
    return {
      path: docPath,
      id: docPath.split('/').pop() || '',
    };
  }

  const db = {
    store,
    get stats() {
      return { batchCommits, maxBatchOps };
    },
    collection(name: string) {
      return {
        doc(id?: string): DocRef {
          const docId = id || `auto_${store.size + 1}`;
          return makeRef(`${name}/${docId}`);
        },
        async add(data: Record<string, unknown>): Promise<DocRef> {
          const docId = `auto_${store.size + 1}`;
          store.set(`${name}/${docId}`, { ...data });
          return makeRef(`${name}/${docId}`);
        },
        async get() {
          const docs: Array<{ id: string; exists: boolean; data: () => Record<string, unknown> | undefined }> = [];
          for (const [k, v] of store.entries()) {
            if (k.startsWith(`${name}/`)) {
              docs.push({ id: k.slice(name.length + 1), exists: true, data: () => v });
            }
          }
          return { docs, size: docs.length };
        },
      };
    },
    async getAll(...refs: DocRef[]) {
      return refs.map((ref) => ({
        id: ref.id,
        exists: store.has(ref.path),
        data: () => store.get(ref.path),
      }));
    },
    batch() {
      const ops: Array<{ type: string; ref: DocRef; data: Record<string, unknown>; opts?: { merge?: boolean } }> = [];
      return {
        set(ref: DocRef, data: Record<string, unknown>, opts?: { merge?: boolean }) {
          ops.push({ type: 'set', ref, data, opts });
        },
        async commit() {
          batchCommits++;
          if (ops.length > maxBatchOps) maxBatchOps = ops.length;
          if (ops.length > 500) {
            throw new Error(`Exceeded Firestore 500-op batch cap (${ops.length})`);
          }
          for (const op of ops) {
            if (op.opts?.merge && store.has(op.ref.path)) {
              store.set(op.ref.path, { ...store.get(op.ref.path), ...op.data });
            } else {
              store.set(op.ref.path, { ...op.data });
            }
          }
        },
      };
    },
  };

  return db;
}

describe('Bulk Participant Import Pipeline', () => {
  it('normalizes names, Indian mobile phones, and official sports accurately', () => {
    expect(normalizeParticipantName('HARIHARAN. M')).toBe('Hariharan M');
    expect(normalizeParticipantName('  varun  ')).toBe('Varun');
    expect(normalizeParticipantName('Aswath AR')).toBe('Aswath AR');

    expect(normalizeIndianPhone('+91 91764-63001')).toMatchObject({
      valid: true,
      normalized: '9176463001',
    });
    expect(normalizeIndianPhone('934299163')).toMatchObject({
      valid: false,
      normalized: '',
      issue: 'INVALID_PHONE_LENGTH_9',
    });

    expect(normalizeSportLabel('athelete [9]')).toMatchObject({
      mapped: true,
      sportId: 'athletics',
      metaTag: '9',
    });
    expect(normalizeSportLabel('atheletics')).toMatchObject({
      mapped: true,
      sportId: 'athletics',
      metaTag: '',
    });
    expect(normalizeSportLabel('Athletes [7]')).toMatchObject({
      mapped: true,
      sportId: 'athletics',
      metaTag: '7',
    });
    expect(normalizeSportLabel('badminton')).toMatchObject({
      mapped: true,
      sportId: 'badminton',
      metaTag: '',
    });
    expect(normalizeSportLabel('Throwball')).toMatchObject({
      mapped: true,
      sportId: 'throwball',
    });
  });

  it('extracts vertically merged Throwball cells cleanly without bleeding into Athletics rows', () => {
    const items = [
      { x: 322, y: 537, str: 'CHOLA SPORTS CLUB' },
      { x: 86, y: 501, str: 'S. No.' },
      { x: 239, y: 501, str: 'Name' },
      { x: 437, y: 501, str: 'Number' },
      { x: 637, y: 501, str: 'Sports' },
      { x: 78, y: 476, str: '1' },
      { x: 135, y: 476, str: 'PLAYER ONE' },
      { x: 384, y: 476, str: '9994485073' },
      { x: 540, y: 348, str: 'Throwball' },
      { x: 78, y: 220, str: '2' },
      { x: 135, y: 220, str: 'PLAYER TWO' },
      { x: 384, y: 220, str: '6385799983' },
      { x: 78, y: 197, str: '3' },
      { x: 135, y: 197, str: 'RUNNER THREE' },
      { x: 384, y: 197, str: '7305056930' },
      { x: 540, y: 197, str: 'Athletics' },
    ];

    const parsed = parsePdfPageItems({ pageNumber: 4, items });
    expect(parsed.sectionTitle).toBe('CHOLA SPORTS CLUB');
    expect(parsed.rows).toHaveLength(3);
    expect(parsed.rows[0].rawSport).toBe('Throwball');
    expect(parsed.rows[0].sportInheritedFromMergedCell).toBe(true);
    expect(parsed.rows[1].rawSport).toBe('Throwball');
    expect(parsed.rows[1].sportInheritedFromMergedCell).toBe(true);
    expect(parsed.rows[2].rawSport).toBe('Athletics');
    expect(parsed.rows[2].sportInheritedFromMergedCell).toBe(false);
  });

  it('parses OCR fallback text lines when PDF page contains scanned lines', () => {
    const rows = parseOcrTextLines({
      pageNumber: 1,
      text: 'CLUB ALPHA\n1 Arjun Kumar 9876543210 Cricket\n2 Priya S 9123456789 Badminton',
    });
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      sectionTitle: 'CLUB ALPHA',
      rawName: 'Arjun Kumar',
      rawPhone: '9876543210',
      rawSport: 'Cricket',
      extractionMethod: 'tesseract-ocr',
    });
  });

  it('deduplicates repeats, consolidates same-person alias, quarantines cross-person collision, and never forces individual events into teams', () => {
    const validated = validateExtractedRows([
      { sourceFile: 'a.pdf', page: 1, sectionTitle: "Viswa's list", rawSno: '1', rawName: 'Priya', rawPhone: '7845558588', rawSport: 'Athletics [6]' },
      { sourceFile: 'a.pdf', page: 3, sectionTitle: "Viswa's list", rawSno: '52', rawName: 'Priya', rawPhone: '7845558588', rawSport: 'Athletics [6]' },
      { sourceFile: 'a.pdf', page: 1, sectionTitle: "Viswa's list", rawSno: '6', rawName: 'harish', rawPhone: '63838 11445', rawSport: 'athelete [7]' },
      { sourceFile: 'a.pdf', page: 1, sectionTitle: "Viswa's list", rawSno: '7', rawName: 'Harish Prathap V K', rawPhone: '6383811445', rawSport: 'athletics [7]' },
      { sourceFile: 'a.pdf', page: 1, sectionTitle: "Viswa's list", rawSno: '12', rawName: 'Tirzah D', rawPhone: '934299163', rawSport: 'badminton' },
      { sourceFile: 'a.pdf', page: 4, sectionTitle: 'CHOLA SPORTS CLUB', rawSno: '13', rawName: 'Someone Else', rawPhone: '7845558588', rawSport: 'Badminton' },
    ]);

    expect(validated.participants).toHaveLength(3);
    expect(validated.teams).toHaveLength(0);
    expect(validated.duplicates).toHaveLength(3);
    expect(validated.manualReviews.some((r: Record<string, unknown>) => r.reason === 'INVALID_PHONE_LENGTH_9')).toBe(true);
    expect(validated.manualReviews.some((r: Record<string, unknown>) => r.reason === 'CROSS_PERSON_PHONE_CONFLICT')).toBe(true);
    expect(validated.participants.find((p: Record<string, unknown>) => p.mobile === '6383811445')?.name).toBe('Harish Prathap V K');
  });

  it('provisions > 500 participants in chunked batches, supports dry-run, idempotent re-run, and resume', async () => {
    const db = createInMemoryFirestore();
    const participants = Array.from({ length: 610 }, (_, idx) => ({
      uid: `ptp_test_${idx}`,
      name: `Participant ${idx}`,
      mobile: String(9000000000 + idx),
      email: '',
      selectedSport: idx % 2 === 0 ? 'athletics' : 'badminton',
      teamId: null,
      teamRole: null,
      status: 'active',
      validationStatus: 'VALID',
      sourceMeta: { section: 'Scale Test' },
    }));

    const dryRes = await provisionValidatedDataset({
      db,
      dataset: { participants, teams: [] },
      dryRun: true,
    });
    expect(dryRes.summary.totals.createParticipants).toBe(610);
    expect(db.store.size).toBe(0);

    // Partial checkpoint resume test (first 300 skipped)
    const resumeIds = new Set(participants.slice(0, 300).map((p) => p.uid));
    const applyRes = await provisionValidatedDataset({
      db,
      dataset: { participants, teams: [] },
      dryRun: false,
      confirmApply: true,
      batchSize: 150,
      resumeCommittedIds: resumeIds,
    });
    expect(applyRes.summary.totals.resumedSkipped).toBe(300);
    expect(applyRes.summary.totals.createParticipants).toBe(310);
    expect(db.stats.maxBatchOps).toBeLessThanOrEqual(300);

    // Full apply + preserve existing purchasedGoods on idempotent re-run
    await provisionValidatedDataset({
      db,
      dataset: { participants, teams: [] },
      dryRun: false,
      confirmApply: true,
      batchSize: 150,
    });
    const samplePath = 'students/ptp_test_0';
    db.store.set(samplePath, {
      ...db.store.get(samplePath),
      purchasedGoods: [{ itemId: 'lunch', itemName: 'Lunch Coupon', quantity: 1 }],
    });

    const rerun = await provisionValidatedDataset({
      db,
      dataset: { participants, teams: [] },
      dryRun: false,
      confirmApply: true,
      batchSize: 150,
    });
    expect(rerun.summary.totals.createParticipants).toBe(0);
    expect(rerun.summary.totals.updateParticipants).toBe(610);
    expect((db.store.get(samplePath)?.purchasedGoods as unknown[])).toHaveLength(1);

    const passPkg = buildVerifiablePassPackage({
      uid: 'ptp_austin_demo',
      name: 'Austin Joshua M',
      mobile: '9344208046',
      selectedSport: 'athletics',
    });
    expect(passPkg.email).toBe('austinjoshuam.8046@retro26-event.in');
    expect(passPkg.goodsHash).toMatch(/^[a-f0-9]{64}$/);
    expect(passPkg.credId).toBe('qr_ptp_austin_demo');
  });
});
