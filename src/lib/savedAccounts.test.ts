import { describe, expect, it, beforeEach } from 'vitest';
import {
  discoverDepartmentFromEmail,
  discoverNameFromGoogleUser,
  getSavedAccounts,
  removeSavedAccount,
  upsertSavedAccount,
} from './savedAccounts';

describe('Saved Accounts & Auto-Discovery', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    Object.defineProperty(globalThis, 'localStorage', {
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
        removeItem: (k: string) => store.delete(k),
      },
      configurable: true,
    });
  });

  it('discovers department from RIT subdomain emails and formats fallback display names', () => {
    expect(discoverDepartmentFromEmail('hemalesh.250141@cse.ritchennai.edu.in')).toBe('CSE');
    expect(discoverDepartmentFromEmail('student.250200@aids.ritchennai.edu.in')).toBe('AI & DS');
    expect(discoverDepartmentFromEmail('student@ritchennai.edu.in')).toBeNull();

    expect(discoverNameFromGoogleUser('Austin Joshua', 'austin@gmail.com')).toBe('Austin Joshua');
    expect(discoverNameFromGoogleUser('', 'riya.sharma.250141@cse.ritchennai.edu.in')).toBe(
      'Riya Sharma'
    );
  });

  it('upserts, deduplicates, upgrades pending to student, and removes saved accounts', () => {
    upsertSavedAccount({
      email: 'newuser@cse.ritchennai.edu.in',
      displayName: 'New User',
      provider: 'google',
      accountType: 'pending',
    });
    expect(getSavedAccounts()).toHaveLength(1);
    expect(getSavedAccounts()[0].accountType).toBe('pending');

    upsertSavedAccount({
      email: 'NEWUSER@cse.ritchennai.edu.in',
      displayName: 'New User Active',
      provider: 'google',
      accountType: 'student',
    });
    const list = getSavedAccounts();
    expect(list).toHaveLength(1);
    expect(list[0].accountType).toBe('student');
    expect(list[0].displayName).toBe('New User Active');

    removeSavedAccount('newuser@cse.ritchennai.edu.in');
    expect(getSavedAccounts()).toHaveLength(0);
  });
});
