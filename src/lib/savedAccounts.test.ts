import { describe, expect, it, beforeEach } from 'vitest';
import {
  clearSavedAccounts,
  discoverDepartmentFromEmail,
  discoverNameFromGoogleUser,
} from './savedAccounts';

describe('Account Auto-Discovery & Saved Login Cleanup', () => {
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

  it('discovers department from institutional subdomain emails and formats fallback display names', () => {
    expect(discoverDepartmentFromEmail('hemalesh.250141@cse.university.edu.in')).toBe('CSE');
    expect(discoverDepartmentFromEmail('student.250200@aids.university.edu.in')).toBe('AI & DS');
    expect(discoverDepartmentFromEmail('student@gmail.com')).toBeNull();

    expect(discoverNameFromGoogleUser('Austin Joshua', 'austin@gmail.com')).toBe('Austin Joshua');
    expect(discoverNameFromGoogleUser('', 'riya.sharma.250141@outlook.com')).toBe(
      'Riya Sharma'
    );
  });

  it('clears legacy saved login entries from browser storage', () => {
    store.set('uba_saved_accounts_v1', '[{"email":"old@example.com"}]');
    clearSavedAccounts();
    expect(store.has('uba_saved_accounts_v1')).toBe(false);
  });
});
