import { describe, expect, it, beforeEach } from 'vitest';
import {
  clearSavedAccounts,
  discoverNameFromGoogleUser,
} from './savedAccounts';

describe('Account Discovery & Saved Login Cleanup', () => {
  const store = new Map<string, string>();

  beforeEach(() => {
    store.clear();
    Object.defineProperty(globalThis, 'localStorage', {
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
        removeItem: (k: string) => store.delete(k),
      },
      configurable: true,
    });
  });

  it('formats fallback display names from any email domain without institutional restrictions', () => {
    expect(discoverNameFromGoogleUser('Austin Joshua', 'austin@gmail.com')).toBe('Austin Joshua');
    expect(discoverNameFromGoogleUser('', 'riya.sharma.250141@outlook.com')).toBe(
      'Riya Sharma'
    );
    expect(discoverNameFromGoogleUser('', 'guest_runner@example.org')).toBe('Guest Runner');
  });

  it('clears legacy saved login entries from browser storage', () => {
    store.set('uba_saved_accounts_v1', '[{"email":"old@example.com"}]');
    clearSavedAccounts();
    expect(store.has('uba_saved_accounts_v1')).toBe(false);
  });
});
