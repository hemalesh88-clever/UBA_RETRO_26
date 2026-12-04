import { normalizeEmail } from '../utils/helpers';

const SAVED_ACCOUNTS_KEY = 'uba_saved_accounts_v1';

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
  return cleanedTokens.join(' ') || 'Participant';
}

export function clearSavedAccounts(): void {
  try {
    localStorage.removeItem(SAVED_ACCOUNTS_KEY);
  } catch {
    // Ignore storage errors
  }
}
