import * as XLSX from 'xlsx';
import type { EventSettings, SportData } from '../store/appStore';

export function nanoid(length = 21): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  const array = new Uint8Array(length);
  crypto.getRandomValues(array);
  for (let i = 0; i < length; i++) {
    result += chars[array[i] % chars.length];
  }
  return result;
}

export function normalizeMobile(mobile: string): string {
  return mobile.replace(/\D/g, '').slice(-10);
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizeRollNumber(roll: string): string {
  return roll.replace(/\D/g, '').slice(0, 13);
}

export function validateRollNumber(roll: string): boolean {
  return /^\d{13}$/.test(roll.trim());
}

export function formatStudentAcademic(student?: {
  className?: string;
  department?: string;
  section?: string;
} | null): string {
  if (!student?.className) return '—';
  const deptPart = student.department ? ` · ${student.department}` : '';
  const secPart = student.section ? ` - ${student.section}` : '';
  return `${student.className}${deptPart}${secPart}`;
}

export function formatDate(date: Date | string | null | undefined): string {
  if (!date) return '—';
  const d = typeof date === 'string' ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' });
}

export function formatDateTime(date: Date | string | null | undefined): string {
  if (!date) return '—';
  const d = typeof date === 'string' ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getTimeUntil(target: string): {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  expired: boolean;
} {
  const now = new Date();
  const targetDate = new Date(target);
  const diff = targetDate.getTime() - now.getTime();
  if (Number.isNaN(targetDate.getTime()) || diff <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, expired: true };
  }
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
  const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  const seconds = Math.floor((diff % (1000 * 60)) / 1000);
  return { days, hours, minutes, seconds, expired: false };
}

export function validateIndianMobile(mobile: string): boolean {
  return /^[6-9]\d{9}$/.test(normalizeMobile(mobile));
}

export function validateAuthorizedEmail(email: string, allowedDomains: string[]): boolean {
  const normalized = normalizeEmail(email);
  const emailRegex = /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/;
  if (!emailRegex.test(normalized)) return false;
  const domain = normalized.split('@')[1];
  return allowedDomains.some((d) => {
    const clean = d.trim().toLowerCase().replace(/^@/, '');
    if (!clean) return false;
    // Allow exact domain (e.g. ritchennai.edu.in) and valid subdomains (e.g. cse.ritchennai.edu.in, ece.ritchennai.edu.in).
    return domain === clean || domain.endsWith(`.${clean}`);
  });
}

export function formatAuthorizedDomainsLabel(allowedDomains: string[]): string {
  const cleaned = allowedDomains
    .map((d) => d.trim().toLowerCase().replace(/^@/, ''))
    .filter(Boolean);
  if (!cleaned.length) return '@ritchennai.edu.in';
  if (cleaned.length === 1 && cleaned[0] === 'ritchennai.edu.in') {
    return '@ritchennai.edu.in & department subdomains (e.g. @cse.ritchennai.edu.in, @ece.ritchennai.edu.in)';
  }
  return cleaned.map((d) => `@${d}`).join(', ');
}

export function getSportById(sportId: string | undefined | null, sports: SportData[]): SportData | undefined {
  if (!sportId) return undefined;
  return sports.find((s) => s.id === sportId || s.name.toLowerCase() === sportId.toLowerCase());
}

export function optimizeImageUrl(url: string | undefined, width = 480): string {
  if (!url) return '';
  if (url.includes('images.unsplash.com')) {
    const base = url.split('?')[0];
    return `${base}?w=${width}&auto=format&fit=crop&q=75`;
  }
  return url;
}

export function getSportName(sportId: string | undefined | null, sports: SportData[]): string {
  if (!sportId) return 'Not Selected';
  return getSportById(sportId, sports)?.name || sportId;
}

export function getDisplayEventTitle(settings: EventSettings | null): {
  title: string;
  isOfficial: boolean;
} {
  if (settings?.officialTitlePublished && settings.officialEventTitle?.trim()) {
    return { title: settings.officialEventTitle.trim(), isOfficial: true };
  }
  return {
    title: settings?.tempEventName?.trim() || 'UBA EVENT',
    isOfficial: false,
  };
}

export function getStatusColor(status: string): string {
  switch (status) {
    case 'full':
      return 'badge-green';
    case 'incomplete':
      return 'badge-orange';
    case 'closed':
      return 'badge-amber';
    case 'disbanded':
      return 'badge-red';
    default:
      return 'badge-gray';
  }
}

function sanitizeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  // Neutralize spreadsheet formula triggers while escaping embedded quotes
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function downloadCSV(data: Record<string, unknown>[], filename: string) {
  if (!data.length) return;
  const headers = Object.keys(data[0]);
  const rows = data.map((row) => headers.map((h) => sanitizeCsvCell(row[h])).join(','));
  const csv = [headers.join(','), ...rows].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${filename}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadXLSX(
  sheets: Array<{ name: string; data: Record<string, unknown>[] }>,
  filename: string
) {
  const wb = XLSX.utils.book_new();
  sheets.forEach((sheet) => {
    const safeName = sheet.name.replace(/[\\/?*[\]]/g, '').slice(0, 31) || 'Sheet';
    const ws = XLSX.utils.json_to_sheet(
      sheet.data.length > 0 ? sheet.data : [{ Info: 'No records available' }]
    );
    XLSX.utils.book_append_sheet(wb, ws, safeName);
  });
  XLSX.writeFile(wb, `${filename}.xlsx`);
}
