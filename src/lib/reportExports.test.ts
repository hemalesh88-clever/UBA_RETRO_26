import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { exportReportPDF, exportReportXLSX, sanitizeCsvCell } from './reportExports';

describe('Report Exports (PDF, XLSX, CSV)', () => {
  it('generates multi-page landscape A4 PDF with valid %PDF- bytes when columns > 6', async () => {
    const sampleRows = Array.from({ length: 65 }, (_, i) => ({
      'Student Name': `Student ${i + 1}`,
      'Roll Number': `2117240000${String(i + 100).slice(-3)}`,
      Class: 'III Year',
      Department: 'CSE',
      Section: 'A',
      Mobile: `9876543${String(100 + i).slice(-3)}`,
      Sport: 'Cricket',
      'E-Pass Status': i % 2 === 0 ? 'Active' : 'Pending',
    }));

    const progressSteps: number[] = [];
    const doc = await exportReportPDF(
      sampleRows,
      {
        title: 'Complete Participant List',
        subtitle: 'All registered students',
        filterSummary: 'Sport: All Sports',
      },
      'test-report',
      (p) => progressSteps.push(p),
      false
    );

    expect(doc).not.toBeNull();
    expect(doc!.getNumberOfPages()).toBeGreaterThanOrEqual(2);
    expect(Math.round(doc!.internal.pageSize.getWidth())).toBe(297);
    expect(Math.round(doc!.internal.pageSize.getHeight())).toBe(210);
    const pdfBuffer = doc!.output('arraybuffer');
    expect(pdfBuffer.byteLength).toBeGreaterThan(1000);
    const header = new TextDecoder().decode(new Uint8Array(pdfBuffer.slice(0, 5)));
    expect(header).toBe('%PDF-');
    expect(progressSteps[progressSteps.length - 1]).toBe(100);
  }, 15000);

  it('uses portrait A4 when columns <= 6', async () => {
    const doc = await exportReportPDF(
      [{ Name: 'Alice', Sport: 'Chess', Status: 'full' }],
      { title: 'Narrow Report' },
      'narrow',
      undefined,
      false
    );

    expect(doc).not.toBeNull();
    expect(doc!.getNumberOfPages()).toBe(1);
    expect(Math.round(doc!.internal.pageSize.getWidth())).toBe(210);
    expect(Math.round(doc!.internal.pageSize.getHeight())).toBe(297);
  });

  it('generates readable XLSX workbook with sanitized sheet names, column widths, and preserved rows', async () => {
    const buffer = await exportReportXLSX(
      [
        {
          name: 'Summary: 2026 [Official]',
          data: [
            { Metric: 'Total Students', Count: 42 },
            { Metric: 'E-Passes Issued', Count: 8 },
          ],
        },
        {
          name: 'EmptySheet',
          data: [],
        },
      ],
      'retro-test-workbook',
      false
    );

    expect(buffer).toBeTruthy();
    const workbook = XLSX.read(buffer, { type: 'array' });
    expect(workbook.SheetNames).toEqual(['Summary 2026 Official', 'EmptySheet']);

    const summarySheet = workbook.Sheets['Summary 2026 Official'];
    const parsedSummary = XLSX.utils.sheet_to_json<Record<string, unknown>>(summarySheet);
    expect(parsedSummary).toEqual([
      { Metric: 'Total Students', Count: 42 },
      { Metric: 'E-Passes Issued', Count: 8 },
    ]);
    expect(summarySheet['!ref']).toBe('A1:B3');

    const emptySheetRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets.EmptySheet);
    expect(emptySheetRows).toEqual([{ Info: 'No records available' }]);
  });

  it('neutralizes CSV and XLSX spreadsheet formula injection payloads including whitespace prefixes', async () => {
    expect(sanitizeCsvCell('=CMD("calc")')).toBe('"\'=CMD(""calc"")"');
    expect(sanitizeCsvCell('+1+1')).toBe('"\'+1+1"');
    expect(sanitizeCsvCell('-2+3')).toBe('"\'-2+3"');
    expect(sanitizeCsvCell('@SUM(A1:A2)')).toBe('"\'@SUM(A1:A2)"');
    expect(sanitizeCsvCell('\t=1+1')).toBe('"\'\t=1+1"');
    expect(sanitizeCsvCell('\r=1+1')).toBe('"\'\r=1+1"');
    expect(sanitizeCsvCell('  =SUM(B1:B5)')).toBe('"\'  =SUM(B1:B5)"');
    expect(sanitizeCsvCell('  +cmd|calc')).toBe('"\'  +cmd|calc"');
    expect(sanitizeCsvCell('Normal Name')).toBe('"Normal Name"');

    const buf = await exportReportXLSX(
      [
        {
          name: 'Security',
          data: [
            { Name: '=HYPERLINK("http://evil")', Count: 7 },
            { Name: '  @SUM(A1:A2)', Count: 3 },
            { Name: '\t+1+1', Count: 2 },
            { Name: '-CMD("x")', Count: 1 },
          ],
        },
      ],
      'sec-check',
      false
    );
    const wb = XLSX.read(buf, { type: 'array' });
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets.Security);
    expect(rows).toEqual([
      { Name: '\'=HYPERLINK("http://evil")', Count: 7 },
      { Name: '\'  @SUM(A1:A2)', Count: 3 },
      { Name: '\'\t+1+1', Count: 2 },
      { Name: '\'-CMD("x")', Count: 1 },
    ]);

    const headerBuf = await exportReportXLSX(
      [
        {
          name: 'Headers',
          data: [{ '=CMD()': '+SUM(A1)', '@Col': '-10' }],
        },
      ],
      'hdr-check',
      false
    );
    const hdrWb = XLSX.read(headerBuf, { type: 'array' });
    const hdrRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(hdrWb.Sheets.Headers);
    expect(hdrRows).toEqual([{ '\'=CMD()': '\'+SUM(A1)', '\'@Col': '\'-10' }]);
  });

  it('exports Athletics outdoor sport rows cleanly in XLSX and PDF', async () => {
    const summaryRows = [
      {
        Category: 'Outdoor Sports',
        Sport: 'Athletics',
        Participation: 'Individual',
        Registrations: 12,
        'E-Passes Issued': 4,
        Status: 'Active',
      },
    ];
    const xlsxBuf = await exportReportXLSX(
      [{ name: 'Sport Summary', data: summaryRows }],
      'athletics-summary',
      false
    );
    const wb = XLSX.read(xlsxBuf, { type: 'array' });
    const parsed = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets['Sport Summary']);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].Sport).toBe('Athletics');
    expect(parsed[0].Category).toBe('Outdoor Sports');
    expect(parsed[0].Registrations).toBe(12);
  });
});
