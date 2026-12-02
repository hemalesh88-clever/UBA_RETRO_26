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

export const DEFAULT_ARENA_IMAGE = '/sports/cricket.jpg';

const SPORT_FALLBACK_IMAGES: Array<[RegExp, string]> = [
  [/cricket/, '/sports/cricket.jpg'],
  [/football|soccer/, '/sports/football.jpg'],
  [/hockey/, '/sports/hockey.jpg'],
  [/volleyball/, '/sports/volleyball.jpg'],
  [/basketball/, '/sports/basketball.jpg'],
  [/handball/, '/sports/handball.jpg'],
  [/throwball/, '/sports/throwball.jpg'],
  [/athletic|track|sprint|relay|running/, '/sports/athletics.jpg'],
  [/table[\s-]?tennis|ping[\s-]?pong/, '/sports/table-tennis.jpg'],
  [/tennis/, '/sports/tennis.jpg'],
  [/swim/, '/sports/swimming.jpg'],
  [/skat/, '/sports/skating.jpg'],
  [/chess/, '/sports/chess.jpg'],
  [/carrom/, '/sports/carrom.jpg'],
  [/badminton|shuttle/, '/sports/badminton.jpg'],
  [/yoga/, '/sports/yoga.jpg'],
  [/box/, '/sports/boxing.jpg'],
  [/cycl/, 'https://images.unsplash.com/photo-1517649763962-0c623066013b?w=1200&q=80'],
];

/**
 * Resolves a sport-accurate image URL (preserving valid stored images while supplying
 * per-discipline photography whenever a sport lacks a custom URL or fails to load).
 */
export function getSportImage(
  sport?: { id?: string; name?: string; imageUrl?: string } | null,
  width = 480
): string {
  const raw = sport?.imageUrl?.trim();
  const isLegacyUnsplash = Boolean(raw && raw.includes('images.unsplash.com'));
  if (raw && !isLegacyUnsplash) {
    return optimizeImageUrl(raw, width);
  }
  const key = `${sport?.id ?? ''} ${sport?.name ?? ''}`.toLowerCase();
  for (const [pattern, fallback] of SPORT_FALLBACK_IMAGES) {
    if (pattern.test(key)) {
      return optimizeImageUrl(fallback, width);
    }
  }
  if (raw) return optimizeImageUrl(raw, width);
  return optimizeImageUrl(DEFAULT_ARENA_IMAGE, width);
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
  return optimizeImageUrl(DEFAULT_ARENA_IMAGE, width);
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

const EXCLUDED_PUBLIC_SPORT_IDS = new Set(['skating', 'boxing']);

/**
 * Returns clean, deduplicated public sports ordered for landing showcases & tickers
 * (filters out inactive docs, legacy excluded sports, and integration test artifacts).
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
    if (EXCLUDED_PUBLIC_SPORT_IDS.has(idLower) || EXCLUDED_PUBLIC_SPORT_IDS.has(nameLower)) continue;
    if (/^(duo|solo)[_\s-]/i.test(idLower) || /\btest\b/i.test(nameLower)) continue;
    if (seenNames.has(nameLower)) continue;

    seenNames.add(nameLower);
    result.push(sport);
  }
  return result;
}

export function getDisplayEventTitle(settings: EventSettings | null): {
  title: string;
  isOfficial: boolean;
} {
  if (settings?.officialTitlePublished && settings.officialEventTitle?.trim()) {
    return { title: settings.officialEventTitle.trim(), isOfficial: true };
  }
  return {
    title: settings?.tempEventName?.trim() || 'RETRO 26',
    isOfficial: false,
  };
}

/**
 * Splits an event title cleanly into a primary line and accent suffix
 * (e.g. "RETRO 26" or "RETRO'26" -> ["RETRO", "26"]) without duplicating "'26".
 */
export function splitEventTitle(rawTitle: string): [string, string] {
  const clean = rawTitle.trim();
  if (!clean) return ['RETRO', '26'];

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

export function buildWhatsAppInviteUrl(
  teamName: string,
  code: string,
  sportName?: string
): string {
  const portalUrl = typeof window !== 'undefined' ? window.location.origin : 'https://uba-event.web.app';
  const sportLabel = sportName ? ` (${sportName})` : '';
  const text = `Join my UBA Retro'26 squad "${teamName}"${sportLabel}!\nTeam Invite Code: ${code}\nRequest to join at: ${portalUrl}/squads`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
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
  credId?: string | null
): string {
  const rollTail = String(rollNumber || '').replace(/\D/g, '').slice(-4).padStart(4, '0');
  const credTail = String(credId || '0000')
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(-4)
    .toUpperCase()
    .padStart(4, '0');
  return `RETRO-ORD-${rollTail}-${credTail}`;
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

/**
 * Formats a clean human-readable Gate Pass ID for Team / Arena Entry QR cards.
 */
export function formatTeamPassId(
  teamCode?: string | null,
  credId?: string | null
): string {
  const cleanCode = String(teamCode || '')
    .trim()
    .toUpperCase()
    .replace(/^UBA-/, '')
    .replace(/[^A-Z0-9]/g, '');
  if (cleanCode) return `RETRO-GATE-${cleanCode}`;
  const fallback = String(credId || 'ENTRY')
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(-6)
    .toUpperCase();
  return `RETRO-GATE-${fallback}`;
}
