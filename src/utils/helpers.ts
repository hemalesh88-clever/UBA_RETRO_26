import type { EventSettings, SportData } from '../store/appStore';
import {
  EVENT_DATE_DISPLAY,
  EVENT_DATE_FULL_DISPLAY,
  EVENT_DATE_ISO,
  RETRO_OFFICIAL_IDENTITY,
} from '../data/officialProgramme';
import { OFFICIAL_SPORTS } from '../data/officialSports';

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

export function sanitizeExternalUrl(raw?: string | null): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : '';
  } catch {
    return '';
  }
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
  const d =
    typeof date === 'string'
      ? parseEventDateTargetIST(date) || new Date(date)
      : date;
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function formatEventDate(
  rawDate?: Date | string | null,
  options: { includeWeekday?: boolean } = {}
): string {
  const source =
    typeof rawDate === 'string'
      ? rawDate.trim() || EVENT_DATE_ISO
      : rawDate || EVENT_DATE_ISO;
  const d =
    typeof source === 'string'
      ? parseEventDateTargetIST(source) || new Date(source)
      : source;
  if (Number.isNaN(d.getTime())) {
    return options.includeWeekday ? EVENT_DATE_FULL_DISPLAY : EVENT_DATE_DISPLAY;
  }
  return d.toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    ...(options.includeWeekday ? { weekday: 'long' } : {}),
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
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

/**
 * Parses an event date or ISO target in Asia/Kolkata (+05:30) timezone.
 * Returns null if missing or invalid so callers show "To Be Announced" instead of misleading countdowns.
 */
export function parseEventDateTargetIST(raw?: string | null): Date | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const parsed = new Date(`${trimmed}T08:00:00+05:30`);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  const hasExplicitOffset = /(?:Z|[+-]\d{2}:\d{2})$/i.test(trimmed);
  const candidate =
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(trimmed) && !hasExplicitOffset
      ? `${trimmed}+05:30`
      : trimmed;
  const parsed = new Date(candidate);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function getTimeUntil(target: string): {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  expired: boolean;
  configured: boolean;
} {
  const targetDate = parseEventDateTargetIST(target);
  if (!targetDate) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, expired: true, configured: false };
  }
  const now = new Date();
  const diff = targetDate.getTime() - now.getTime();
  if (diff <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, expired: true, configured: true };
  }
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
  const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  const seconds = Math.floor((diff % (1000 * 60)) / 1000);
  return { days, hours, minutes, seconds, expired: false, configured: true };
}

export function validateIndianMobile(mobile: string): boolean {
  return /^[6-9]\d{9}$/.test(normalizeMobile(mobile));
}

export function validateAuthorizedEmail(email: string, _allowedDomains?: string[]): boolean {
  const normalized = normalizeEmail(email);
  // Accept any valid email address regardless of domain (Gmail, Outlook, Proton, personal, organizational, etc.).
  const emailRegex = /^[a-z0-9._%+-]+@([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/;
  return normalized.length <= 254 && emailRegex.test(normalized);
}

export function formatAuthorizedDomainsLabel(_allowedDomains?: string[]): string {
  return 'any valid email address (Gmail, Outlook, organizational, or personal)';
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

export const DEFAULT_ARENA_IMAGE = '/sports/cricket.jpg';

const SPORT_FALLBACK_IMAGES: Array<[RegExp, string]> = [
  [/cricket/, '/sports/cricket.jpg'],
  [/throwball/, '/sports/throwball.jpg'],
  [/volleyball/, '/sports/volleyball.jpg'],
  [/athletic|track|sprint|relay|running/, '/sports/athletics.jpg'],
  [/badminton|shuttle/, '/sports/badminton.jpg'],
];

/**
 * Resolves a sport-accurate image URL (preserving valid stored images while supplying
 * per-discipline photography for active RETRO sports or a clean emblem fallback for retired sports).
 */
export function getSportImage(
  sport?: { id?: string; name?: string; imageUrl?: string } | null,
  width = 480
): string {
  const key = `${sport?.id ?? ''} ${sport?.name ?? ''}`.toLowerCase();
  for (const [pattern, fallback] of SPORT_FALLBACK_IMAGES) {
    if (pattern.test(key)) {
      const raw = sport?.imageUrl?.trim();
      const isLegacyUnsplash = Boolean(raw && raw.includes('images.unsplash.com'));
      if (raw && !isLegacyUnsplash) {
        return optimizeImageUrl(raw, width);
      }
      return optimizeImageUrl(fallback, width);
    }
  }
  const raw = sport?.imageUrl?.trim();
  if (raw && !raw.includes('images.unsplash.com') && !raw.startsWith('/sports/')) {
    return optimizeImageUrl(raw, width);
  }
  return '/logos/retro-logo.png';
}

export function getSportFallbackImage(
  sport?: { id?: string; name?: string } | null,
  width = 480
): string {
  const key = `${sport?.id ?? ''} ${sport?.name ?? ''}`.toLowerCase();
  for (const [pattern, fallback] of SPORT_FALLBACK_IMAGES) {
    if (pattern.test(key)) {
      return optimizeImageUrl(fallback, width);
    }
  }
  return '/logos/retro-logo.png';
}

export function getSportName(sportId: string | undefined | null, sports: SportData[]): string {
  if (!sportId) return 'Not Selected';
  return getSportById(sportId, sports)?.name || sportId;
}

export function getSportCategoryLabel(category?: string | null): 'Outdoor Sports' | 'Indoor Sports' {
  return category === 'indoor' ? 'Indoor Sports' : 'Outdoor Sports';
}

export function groupSportsByCategory(sports: SportData[]): {
  outdoor: SportData[];
  indoor: SportData[];
} {
  const sorted = [...sports].sort((a, b) => a.displayOrder - b.displayOrder);
  return {
    outdoor: sorted.filter((s) => s.category !== 'indoor'),
    indoor: sorted.filter((s) => s.category === 'indoor'),
  };
}

const OFFICIAL_PUBLIC_SPORT_IDS = new Set([
  'cricket',
  'throwball',
  'volleyball',
  'athletics',
  'badminton',
]);

/**
 * Returns clean, deduplicated public sports from the authoritative 5-sport catalogue
 * ordered for landing showcases, registration cards & tickers.
 */
export function getPublicActiveSports(sports: SportData[]): SportData[] {
  const seenNames = new Set<string>();
  const result: SportData[] = [];

  const sorted = [...sports].sort((a, b) => a.displayOrder - b.displayOrder);
  for (const sport of sorted) {
    if (sport.active === false) continue;
    const idLower = (sport.id || '').trim().toLowerCase();
    const nameLower = (sport.name || '').trim().toLowerCase();
    if (!nameLower) continue;
    if (!OFFICIAL_PUBLIC_SPORT_IDS.has(idLower)) continue;
    if (/^(duo|solo)[_\s-]/i.test(idLower) || /\btest\b/i.test(nameLower)) continue;
    if (seenNames.has(nameLower)) continue;

    seenNames.add(nameLower);
    if (idLower === 'athletics') {
      const canonicalAthletics = OFFICIAL_SPORTS.find((s) => s.id === 'athletics');
      if (canonicalAthletics) {
        result.push({
          ...sport,
          allocation: canonicalAthletics.allocation,
          equipmentRequirements: canonicalAthletics.equipmentRequirements,
          description:
            !sport.description || /await organiser confirmation|1 shoe/i.test(sport.description)
              ? canonicalAthletics.description
              : sport.description,
        });
        continue;
      }
    }
    result.push(sport);
  }
  return result;
}

const LEGACY_TITLE_PATTERN = /^(?:uba\s+)?retro(?:[\s'’-]*(?:26|2026))?$/i;
const FESTIVAL_TITLE_VARIANT_PATTERN = /^legend\s+student\s+festival(?:\s+retro)?\s*[-–—]\s*2026$/i;

function normalizeEventTitle(raw?: string | null): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed || LEGACY_TITLE_PATTERN.test(trimmed)) return RETRO_OFFICIAL_IDENTITY.primaryBrand;
  return trimmed;
}

export function normalizeOfficialEventTitle(raw?: string | null): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed || FESTIVAL_TITLE_VARIANT_PATTERN.test(trimmed)) {
    return RETRO_OFFICIAL_IDENTITY.officialEventTitle;
  }
  return trimmed;
}

export function getDisplayEventTitle(settings: EventSettings | null): {
  title: string;
  isOfficial: boolean;
} {
  if (settings?.officialTitlePublished && settings.officialEventTitle?.trim()) {
    const rawOfficial = settings.officialEventTitle.trim();
    if (FESTIVAL_TITLE_VARIANT_PATTERN.test(rawOfficial)) {
      return { title: RETRO_OFFICIAL_IDENTITY.primaryBrand, isOfficial: true };
    }
    return { title: normalizeEventTitle(rawOfficial), isOfficial: true };
  }
  return {
    title: normalizeEventTitle(settings?.tempEventName),
    isOfficial: false,
  };
}

/**
 * Splits an event title cleanly into a primary line and accent suffix.
 */
export function splitEventTitle(rawTitle: string): [string, string] {
  const clean = normalizeEventTitle(rawTitle);
  if (!clean) return ['RETRO', ''];

  const spaceParts = clean.split(/\s+/).filter(Boolean);
  if (spaceParts.length > 1) {
    return [spaceParts[0], spaceParts.slice(1).join(' ')];
  }

  const singleWordMatch = clean.match(/^([^\d'’-]+?)(?:['’-]+|\s*)(26|\d{2,4})$/);
  if (singleWordMatch) {
    return [singleWordMatch[1], singleWordMatch[2]];
  }

  return [clean, ''];
}

export function getStatusColor(status: string): string {
  switch (status) {
    case 'full':
      return 'badge-green';
    case 'incomplete':
      return 'badge-forest';
    case 'closed':
      return 'badge-gold';
    case 'disbanded':
      return 'badge-terracotta';
    default:
      return 'badge-stone';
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

export async function downloadXLSX(
  sheets: Array<{ name: string; data: Record<string, unknown>[] }>,
  filename: string
) {
  const { exportReportXLSX } = await import('../lib/reportExports');
  return exportReportXLSX(sheets, filename);
}

export function scrollPortalToTop(): void {
  if (typeof window === 'undefined') return;
  window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  document.documentElement.scrollTop = 0;
  document.body.scrollTop = 0;
}

/**
 * Formats a clean human-readable Pass ID for student Kit/Order QR cards & E-Passes.
 */
export function formatStudentPassId(
  rollNumber?: string | null,
  credId?: string | null,
  uid?: string | null
): string {
  const digits = String(rollNumber || '').replace(/\D/g, '');
  const primaryTail = digits
    ? digits.slice(-4).padStart(4, '0')
    : String(uid || credId || 'PART')
        .replace(/[^a-zA-Z0-9]/g, '')
        .slice(-4)
        .toUpperCase()
        .padStart(4, '0');
  const credTail = String(credId || '0000')
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(-4)
    .toUpperCase()
    .padStart(4, '0');
  return `RETRO-ORD-${primaryTail}-${credTail}`;
}

/**
 * Builds the canonical unique QR payload shared identically across both the
 * Virtual E-Pass and the Participant & Meal Pass for a single student profile.
 */
export function buildStudentQrPayload(
  student?: {
    uid?: string | null;
    studentQrCredentialId?: string | null;
    studentQrHash?: string | null;
  } | null
): string {
  if (!student?.uid || !student?.studentQrCredentialId || !student?.studentQrHash) {
    return '';
  }
  return JSON.stringify({
    ver: 2,
    kind: 'student',
    credId: student.studentQrCredentialId,
    uid: student.uid,
    hash: student.studentQrHash,
  });
}
