import { normalizeEmail } from '../utils/helpers';

const SAVED_ACCOUNTS_KEY = 'uba_saved_accounts_v1';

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

export function clearSavedAccounts(): void {
  try {
    localStorage.removeItem(SAVED_ACCOUNTS_KEY);
  } catch {
    // Ignore storage errors
  }
}
