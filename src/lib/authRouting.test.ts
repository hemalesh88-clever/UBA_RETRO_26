import { describe, expect, it } from 'vitest';
import { resolvePostAuthDestination } from './authRouting';
import type { StudentProfile } from '../store/appStore';

const SAMPLE_STUDENT: StudentProfile = {
  uid: 'student-123',
  name: 'Kavya Nair',
  mobile: '9876543210',
  email: 'kavya@cse.ritchennai.edu.in',
  className: 'II Year',
  department: 'CSE',
  section: 'A',
  rollNumber: '2117240010012',
  selectedSport: 'athletics',
  teamId: null,
  teamRole: null,
  registrationDate: new Date('2026-12-01T09:00:00Z'),
  status: 'active',
};

describe('resolvePostAuthDestination', () => {
  it('waits while auth or profile resolution is still in progress', () => {
    expect(
      resolvePostAuthDestination({
        isLoading: true,
        hasUser: true,
        isAdmin: false,
        studentProfile: null,
      })
    ).toBe('loading');

    expect(
      resolvePostAuthDestination({
        isLoading: false,
        isBusy: true,
        hasUser: true,
        isAdmin: false,
        studentProfile: null,
      })
    ).toBe('loading');
  });

  it('stays unauthenticated when there is no signed-in user', () => {
    expect(
      resolvePostAuthDestination({
        isLoading: false,
        hasUser: false,
        isAdmin: false,
        studentProfile: null,
      })
    ).toBe('unauthenticated');
  });

  it('routes admins directly to /admin', () => {
    expect(
      resolvePostAuthDestination({
        isLoading: false,
        hasUser: true,
        isAdmin: true,
        studentProfile: null,
      })
    ).toBe('/admin');
  });

  it('routes existing database students directly to /dashboard', () => {
    expect(
      resolvePostAuthDestination({
        isLoading: false,
        hasUser: true,
        isAdmin: false,
        studentProfile: SAMPLE_STUDENT,
      })
    ).toBe('/dashboard');
  });

  it('never sends a student to /register if profile lookup failed transiently', () => {
    expect(
      resolvePostAuthDestination({
        isLoading: false,
        hasUser: true,
        isAdmin: false,
        studentProfile: null,
        profileFetchError: true,
      })
    ).toBe('retry');
  });

  it('routes verified first-time users without a DB profile to /register once', () => {
    expect(
      resolvePostAuthDestination({
        isLoading: false,
        hasUser: true,
        isAdmin: false,
        studentProfile: null,
        profileFetchError: false,
      })
    ).toBe('/register');
  });
});
