export interface ReportExportMeta {
  title: string;
  subtitle?: string;
  institution?: string;
  generatedAt?: Date;
  filterSummary?: string;
}

const FORMULA_PREFIX_RE = /^(?:[=+\-@\t\r\n]|[\s\u00A0]+[=+\-@])/;

export function neutralizeSpreadsheetValue(value: unknown): string | number | boolean {
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  const raw = String(value ?? '');
  return FORMULA_PREFIX_RE.test(raw) ? `'${raw}` : raw;
}

export function sanitizeCsvCell(value: unknown): string {
  const safe = String(neutralizeSpreadsheetValue(value));
  return `"${safe.replace(/"/g, '""')}"`;
}

export function exportReportCSV(
  rows: Record<string, unknown>[],
  filename: string
): void {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const csvRows = rows.map((row) =>
    headers.map((h) => sanitizeCsvCell(row[h])).join(',')
  );
  const csv = [headers.map((h) => sanitizeCsvCell(h)).join(','), ...csvRows].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${filename}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function exportReportXLSX(
  sheets: Array<{ name: string; data: Record<string, unknown>[] }>,
  filename: string,
  autoSave = true
): Promise<Uint8Array | ArrayBuffer | void> {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();

  sheets.forEach((sheet) => {
    const safeName =
      sheet.name.replace(/[\\/?*[\]:]/g, '').trim().slice(0, 31) || 'Report';
    const rawRows =
      sheet.data.length > 0 ? sheet.data : [{ Info: 'No records available' }];
    const dataRows = rawRows.map((row) => {
      const sanitizedRow: Record<string, unknown> = {};
      for (const key of Object.keys(row)) {
        const safeKey = String(neutralizeSpreadsheetValue(key));
        sanitizedRow[safeKey] = neutralizeSpreadsheetValue(row[key]);
      }
      return sanitizedRow;
    });
    const ws = XLSX.utils.json_to_sheet(dataRows);

    const headers = Object.keys(dataRows[0]);
    const sample = dataRows.slice(0, 200);
    ws['!cols'] = headers.map((header) => {
      let maxLen = header.length;
      for (const row of sample) {
        const val = row[header];
        const len = val === null || val === undefined ? 1 : String(val).length;
        if (len > maxLen) maxLen = len;
      }
      return { wch: Math.min(42, Math.max(10, maxLen + 3)) };
    });

    XLSX.utils.book_append_sheet(wb, ws, safeName);
  });

  if (!autoSave) {
    return XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  }

  XLSX.writeFile(wb, `${filename}.xlsx`);
}

function computeColumnWidths(
  headers: string[],
  rows: Record<string, unknown>[],
  totalWidthMm: number
): number[] {
  const sample = rows.slice(0, 100);
  const weights = headers.map((h) => {
    let maxLen = Math.max(h.length, 6);
    for (const r of sample) {
      const len = String(r[h] ?? '').length;
      if (len > maxLen) maxLen = len;
    }
    return Math.min(34, maxLen);
  });

  const weightSum = weights.reduce((a, b) => a + b, 0) || 1;
  const minColWidth = Math.min(16, totalWidthMm / Math.max(1, headers.length));
  const rawWidths = weights.map((w) =>
    Math.max(minColWidth, (w / weightSum) * totalWidthMm)
  );
  const rawSum = rawWidths.reduce((a, b) => a + b, 0) || 1;
  return rawWidths.map((w) => (w / rawSum) * totalWidthMm);
}

async function loadRitLogoDataUrl(): Promise<{ dataUrl: string; ratio: number } | null> {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return null;
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('logo load failed'));
      img.src = '/logos/rit-logo.png';
    });
    const w = img.naturalWidth || 240;
    const h = img.naturalHeight || 80;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0);
    return { dataUrl: canvas.toDataURL('image/png'), ratio: w / Math.max(1, h) };
  } catch {
    return null;
  }
}

/**
 * Generates a vector A4 PDF report with institutional RIT top-left branding,
 * summary strip, automatic portrait/landscape orientation, multi-page repeated
 * table headers, wrapped cell text (no clipping/overlap), and Page X of Y footers.
 */
export async function exportReportPDF(
  rows: Record<string, unknown>[],
  meta: ReportExportMeta,
  filename: string,
  onProgress?: (percent: number) => void,
  autoSave = true
) {
  if (!rows.length) return null;

  const [{ jsPDF }, ritLogo] = await Promise.all([import('jspdf'), loadRitLogoDataUrl()]);
  const headers = Object.keys(rows[0]);
  const orientation = headers.length > 6 ? 'landscape' : 'portrait';
  const doc = new jsPDF({
    orientation,
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 12;
  const topMargin = 12;
  const bottomMargin = 15;
  const printableWidth = pageWidth - marginX * 2;
  const generatedAt = meta.generatedAt || new Date();
  const generatedLabel = generatedAt.toLocaleString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const colWidths = computeColumnWidths(headers, rows, printableWidth);
  const headerFontSize = headers.length > 10 ? 6.8 : 7.5;
  const bodyFontSize = headers.length > 10 ? 6.8 : 7.6;
  const lineHeight = bodyFontSize * 0.42;
  const cellPadX = 1.8;
  const cellPadY = 1.9;

  const drawFirstPageHeader = (): number => {
    // Printable Earth & Heritage institutional header (light cream surface, Forest Green RIT logo badge, Antique Gold rule)
    doc.setFillColor(250, 244, 230); // #FAF4E6 Heritage Cream surface
    doc.rect(marginX, topMargin, printableWidth, 24, 'F');
    doc.setDrawColor(216, 208, 188); // #D8D0BC Stone Beige border
    doc.rect(marginX, topMargin, printableWidth, 24, 'S');
    doc.setFillColor(23, 63, 50); // #173F32 Forest Green left spine
    doc.rect(marginX, topMargin, 2.4, 24, 'F');
    doc.setFillColor(198, 154, 69); // #C69A45 Antique Gold underline
    doc.rect(marginX, topMargin + 24, printableWidth, 1.0, 'F');

    let textLeftX = marginX + 5.5;
    if (ritLogo) {
      const logoH = 12;
      const logoW = Math.min(36, Math.max(18, logoH * ritLogo.ratio));
      const badgeW = logoW + 5;
      doc.setFillColor(23, 63, 50); // #173F32 crisp dark container behind white RIT logo
      doc.roundedRect(marginX + 4.5, topMargin + 3.5, badgeW, 17, 2, 2, 'F');
      doc.addImage(ritLogo.dataUrl, 'PNG', marginX + 7, topMargin + 6, logoW, logoH);
      textLeftX = marginX + badgeW + 9;
    }

    doc.setTextColor(133, 97, 27); // #85611B Accessible Antique Bronze
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(
      (meta.institution || 'RETRO 26 · Rajalakshmi Institute of Technology').toUpperCase(),
      textLeftX,
      topMargin + 7.2
    );

    doc.setTextColor(23, 63, 50); // #173F32 Forest Green heading
    doc.setFontSize(13.5);
    doc.text(meta.title, textLeftX, topMargin + 14.5);

    doc.setTextColor(74, 93, 82); // #4A5D52 Muted Charcoal Green
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    const subText = meta.subtitle || 'Official Individual Event Administration Report';
    doc.text(subText, textLeftX, topMargin + 20.2);

    // Right-aligned metadata
    doc.setTextColor(38, 53, 45); // #26352D Charcoal Green
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(`Records: ${rows.length}`, pageWidth - marginX - 4, topMargin + 12, {
      align: 'right',
    });
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(74, 93, 82);
    doc.setFontSize(7.5);
    doc.text(`Generated: ${generatedLabel}`, pageWidth - marginX - 4, topMargin + 19, {
      align: 'right',
    });

    let nextY = topMargin + 28.5;
    if (meta.filterSummary) {
      doc.setFillColor(245, 235, 213); // #F5EBD5 Heritage Cream
      doc.setDrawColor(216, 208, 188);
      doc.rect(marginX, nextY, printableWidth, 7, 'FD');
      doc.setTextColor(38, 53, 45);
      doc.setFontSize(7.8);
      doc.text(meta.filterSummary, marginX + 3, nextY + 4.7);
      nextY += 9.5;
    }

    return nextY;
  };

  const drawContinuationHeader = (): number => {
    doc.setTextColor(23, 63, 50);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text(`RETRO 26 — ${meta.title}`, marginX, topMargin + 3.5);
    doc.setTextColor(74, 93, 82);
    doc.setFont('helvetica', 'normal');
    doc.text(generatedLabel, pageWidth - marginX, topMargin + 3.5, { align: 'right' });
    doc.setDrawColor(198, 154, 69);
    doc.line(marginX, topMargin + 5.5, pageWidth - marginX, topMargin + 5.5);
    return topMargin + 8.5;
  };

  const drawTableHeader = (y: number): number => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(headerFontSize);

    const wrappedHeaders = headers.map((h, idx) =>
      doc.splitTextToSize(h, Math.max(8, colWidths[idx] - cellPadX * 2)) as string[]
    );
    const maxLines = Math.max(1, ...wrappedHeaders.map((lines) => lines.length));
    const headerHeight = maxLines * (headerFontSize * 0.42) + cellPadY * 2;

    doc.setFillColor(239, 231, 212); // Neutral Stone/Parchment table header
    doc.setDrawColor(23, 63, 50);
    doc.rect(marginX, y, printableWidth, headerHeight, 'F');
    doc.setTextColor(23, 63, 50); // Dark Forest Green header text

    let x = marginX;
    wrappedHeaders.forEach((lines, idx) => {
      lines.forEach((line, lineIdx) => {
        doc.text(
          line,
          x + cellPadX,
          y + cellPadY + headerFontSize * 0.35 + lineIdx * (headerFontSize * 0.42)
        );
      });
      x += colWidths[idx];
    });

    doc.setDrawColor(23, 63, 50);
    doc.line(marginX, y + headerHeight, marginX + printableWidth, y + headerHeight);

    return y + headerHeight;
  };

  let cursorY = drawFirstPageHeader();
  cursorY = drawTableHeader(cursorY);

  for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
    const row = rows[rowIndex];
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(bodyFontSize);

    const wrappedCells = headers.map((h, colIdx) => {
      const text = String(row[h] ?? '—');
      return doc.splitTextToSize(
        text,
        Math.max(8, colWidths[colIdx] - cellPadX * 2)
      ) as string[];
    });

    const maxLines = Math.max(1, ...wrappedCells.map((lines) => lines.length));
    const rowHeight = maxLines * lineHeight + cellPadY * 2;

    if (cursorY + rowHeight > pageHeight - bottomMargin) {
      doc.addPage();
      cursorY = drawContinuationHeader();
      cursorY = drawTableHeader(cursorY);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(bodyFontSize);
    }

    if (rowIndex % 2 === 1) {
      doc.setFillColor(250, 246, 236); // Subtle Heritage Cream stripe
      doc.rect(marginX, cursorY, printableWidth, rowHeight, 'F');
    }

    doc.setDrawColor(216, 208, 188); // Stone Beige border
    doc.rect(marginX, cursorY, printableWidth, rowHeight, 'S');

    let x = marginX;
    doc.setTextColor(38, 53, 45); // Charcoal Green body text
    wrappedCells.forEach((lines, colIdx) => {
      if (colIdx > 0) {
        doc.setDrawColor(228, 221, 206);
        doc.line(x, cursorY, x, cursorY + rowHeight);
      }
      lines.forEach((line, lineIdx) => {
        doc.text(
          line,
          x + cellPadX,
          cursorY + cellPadY + bodyFontSize * 0.35 + lineIdx * lineHeight
        );
      });
      x += colWidths[colIdx];
    });

    cursorY += rowHeight;

    if (rowIndex % 150 === 0) {
      if (onProgress) {
        onProgress(Math.min(95, Math.round(((rowIndex + 1) / rows.length) * 90)));
      }
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  // Page footers across all generated pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(216, 208, 188);
    doc.line(marginX, pageHeight - 10.5, pageWidth - marginX, pageHeight - 10.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(74, 93, 82);
    doc.text(
      'RETRO 26 Individual Event Report · Unnat Bharat Abhiyan, RIT Chennai',
      marginX,
      pageHeight - 6.5
    );
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - marginX, pageHeight - 6.5, {
      align: 'right',
    });
  }

  if (onProgress) onProgress(100);
  if (autoSave) {
    doc.save(`${filename}.pdf`);
  }
  return doc;
}
