import { normalizeEmail } from '../utils/helpers';

export interface SavedAccountEntry {
  email: string;
  displayName: string;
  photoURL?: string;
  provider: 'google' | 'password';
  accountType: 'admin' | 'student' | 'pending';
  lastUsedAt: number;
}

const SAVED_ACCOUNTS_KEY = 'uba_saved_accounts_v1';
const MAX_SAVED_ACCOUNTS = 6;

const SUBDOMAIN_TO_DEPARTMENT: Record<string, string> = {
  cse: 'CSE',
  aids: 'AI & DS',
  aiml: 'AI & ML',
  csbs: 'CSBS',
  cce: 'CCE',
  cyber: 'Cyber Security',
  cybersecurity: 'Cyber Security',
  it: 'IT',
  ece: 'ECE',
  eee: 'EEE',
  mech: 'MECH',
  vlsi: 'VLSI',
  biotech: 'BioTech',
  bt: 'BioTech',
  civil: 'Civil',
  mtech: 'M.Tech',
};

export function discoverDepartmentFromEmail(email?: string | null): string | null {
  const clean = normalizeEmail(email || '');
  const parts = clean.split('@');
  if (parts.length !== 2) return null;
  const domainParts = parts[1].split('.');
  if (domainParts.length >= 4) {
    const deptKey = domainParts[0].toLowerCase().replace(/[^a-z]/g, '');
    if (SUBDOMAIN_TO_DEPARTMENT[deptKey]) {
      return SUBDOMAIN_TO_DEPARTMENT[deptKey];
    }
  }
  return null;
}

export function discoverNameFromGoogleUser(
  displayName?: string | null,
  email?: string | null
): string {
  const cleanName = String(displayName || '').trim();
  if (cleanName.length >= 2) return cleanName;
  const local = normalizeEmail(email || '').split('@')[0] || '';
  const cleanedTokens = local
    .replace(/\d+/g, ' ')
    .split(/[._-]+/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1));
  return cleanedTokens.join(' ') || 'RIT Student';
}

export function getSavedAccounts(): SavedAccountEntry[] {
  try {
    const raw = localStorage.getItem(SAVED_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SavedAccountEntry =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof (item as SavedAccountEntry).email === 'string' &&
          typeof (item as SavedAccountEntry).displayName === 'string' &&
          ((item as SavedAccountEntry).provider === 'google' ||
            (item as SavedAccountEntry).provider === 'password') &&
          ((item as SavedAccountEntry).accountType === 'admin' ||
            (item as SavedAccountEntry).accountType === 'student' ||
            (item as SavedAccountEntry).accountType === 'pending')
      )
      .sort((a, b) => (b.lastUsedAt || 0) - (a.lastUsedAt || 0))
      .slice(0, MAX_SAVED_ACCOUNTS);
  } catch {
    return [];
  }
}

export function upsertSavedAccount(
  entry: Omit<SavedAccountEntry, 'lastUsedAt'>
): SavedAccountEntry[] {
  const cleanEmail = normalizeEmail(entry.email);
  if (!cleanEmail) return getSavedAccounts();

  const existing = getSavedAccounts().filter((a) => normalizeEmail(a.email) !== cleanEmail);
  const next: SavedAccountEntry[] = [
    {
      email: cleanEmail,
      displayName: entry.displayName.trim() || cleanEmail.split('@')[0],
      photoURL: entry.photoURL || undefined,
      provider: entry.provider,
      accountType: entry.accountType,
      lastUsedAt: Date.now(),
    },
    ...existing,
  ].slice(0, MAX_SAVED_ACCOUNTS);

  try {
    localStorage.setItem(SAVED_ACCOUNTS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function removeSavedAccount(email: string): SavedAccountEntry[] {
  const cleanEmail = normalizeEmail(email);
  const next = getSavedAccounts().filter((a) => normalizeEmail(a.email) !== cleanEmail);
  try {
    localStorage.setItem(SAVED_ACCOUNTS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

/**
 * Promotes an already-saved account (e.g. previously marked `pending`) to `student`
 * once its Firestore student profile is confirmed.
 */
export function syncExistingStudentSavedAccount(
  email?: string | null,
  displayName?: string | null,
  photoURL?: string | null
): void {
  const cleanEmail = normalizeEmail(email || '');
  if (!cleanEmail) return;
  const existing = getSavedAccounts().find((a) => normalizeEmail(a.email) === cleanEmail);
  if (!existing) return;
  if (
    existing.accountType === 'student' &&
    (!displayName || existing.displayName === displayName.trim())
  ) {
    return;
  }
  upsertSavedAccount({
    email: cleanEmail,
    displayName: displayName?.trim() || existing.displayName,
    photoURL: photoURL || existing.photoURL,
    provider: existing.provider,
    accountType: existing.accountType === 'admin' ? 'admin' : 'student',
  });
}
