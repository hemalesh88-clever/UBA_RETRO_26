import { describe, expect, it } from 'vitest';
import {
  formatAuthorizedDomainsLabel,
  formatEventDate,
  formatStudentAcademic,
  formatStudentPassId,
  buildStudentQrPayload,
  getDisplayEventTitle,
  getPublicActiveSports,
  getSportFallbackImage,
  getSportImage,
  getStatusColor,
  getTimeUntil,
  normalizeEmail,
  normalizeMobile,
  normalizeOfficialEventTitle,
  normalizeRollNumber,
  optimizeImageUrl,
  parseEventDateTargetIST,
  splitEventTitle,
  validateAuthorizedEmail,
  validateIndianMobile,
  validateRollNumber,
} from './helpers';
import { sanitizeCsvCell } from '../lib/reportExports';
import type { EventSettings } from '../store/appStore';

describe('validation & normalization helpers', () => {
  it('normalizes 10-digit Indian mobile numbers and validates prefix 6-9', () => {
    expect(normalizeMobile('+91 98765-43210')).toBe('9876543210');
    expect(validateIndianMobile('9876543210')).toBe(true);
    expect(validateIndianMobile('5876543210')).toBe(false);
    expect(validateIndianMobile('12345')).toBe(false);
  });

  it('normalizes emails and accepts any valid email domain while rejecting malformed addresses', () => {
    expect(normalizeEmail('  Alex.Morgan@GMAIL.com  ')).toBe('alex.morgan@gmail.com');
    expect(validateAuthorizedEmail('alex@gmail.com')).toBe(true);
    expect(validateAuthorizedEmail('alex@outlook.com')).toBe(true);
    expect(validateAuthorizedEmail('alex@yahoo.com')).toBe(true);
    expect(validateAuthorizedEmail('alex@icloud.com')).toBe(true);
    expect(validateAuthorizedEmail('alex@proton.me')).toBe(true);
    expect(validateAuthorizedEmail('alex@company.io')).toBe(true);
    expect(validateAuthorizedEmail('alex@university.edu')).toBe(true);
    expect(validateAuthorizedEmail('not-an-email')).toBe(false);
    expect(validateAuthorizedEmail('alex@localhost')).toBe(false);
  });

  it('normalizes and validates exact 13-digit numeric roll numbers', () => {
    expect(normalizeRollNumber('2117-2400-12345')).toBe('2117240012345');
    expect(validateRollNumber('2117240012345')).toBe(true);
    expect(validateRollNumber('211724001234')).toBe(false);
    expect(validateRollNumber('211724001234A')).toBe(false);
  });

  it('formats academic strings and open email access label', () => {
    expect(formatStudentAcademic({ className: 'III Year', department: 'CSE', section: 'A' })).toBe(
      'III Year · CSE - A'
    );
    expect(formatStudentAcademic(null)).toBe('—');
    expect(formatAuthorizedDomainsLabel([])).toContain('any valid email address');
  });
});

describe('event title, countdown, status badges & image helpers', () => {
  it('resolves temporary vs published official event titles as RETRO', () => {
    const base = {
      tempEventName: 'RETRO',
      officialEventTitle: 'RETRO OFFICIAL',
      officialTitlePublished: false,
    } as EventSettings;
    expect(getDisplayEventTitle(base)).toEqual({ title: 'RETRO', isOfficial: false });
    expect(getDisplayEventTitle({ ...base, officialTitlePublished: true })).toEqual({
      title: 'RETRO OFFICIAL',
      isOfficial: true,
    });
    expect(
      getDisplayEventTitle({
        tempEventName: 'RETRO 26',
        officialEventTitle: 'RETRO 26',
        officialTitlePublished: false,
      } as EventSettings)
    ).toEqual({ title: 'RETRO', isOfficial: false });
    expect(splitEventTitle('RETRO')).toEqual(['RETRO', '']);
    expect(splitEventTitle('RETRO 26')).toEqual(['RETRO', '']);
    expect(splitEventTitle("RETRO'26")).toEqual(['RETRO', '']);
    expect(splitEventTitle('CHAMPIONSHIP')).toEqual(['CHAMPIONSHIP', '']);
    expect(normalizeOfficialEventTitle('LEGEND STUDENT FESTIVAL - 2026')).toBe(
      'LEGEND STUDENT FESTIVAL – 2026'
    );
    expect(normalizeOfficialEventTitle('LEGEND STUDENT FESTIVAL RETRO - 2026')).toBe(
      'LEGEND STUDENT FESTIVAL – 2026'
    );
    expect(normalizeOfficialEventTitle('')).toBe('LEGEND STUDENT FESTIVAL – 2026');
  });

  it('handles missing, date-only IST, expired, and future countdown targets safely without negative values', () => {
    expect(getTimeUntil('')).toEqual({
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      expired: true,
      configured: false,
    });
    expect(getTimeUntil('not-a-date')).toEqual({
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      expired: true,
      configured: false,
    });
    expect(getTimeUntil('2020-01-01T00:00:00Z')).toEqual({
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      expired: true,
      configured: true,
    });
    const istParsed = parseEventDateTargetIST('2030-05-15');
    expect(istParsed?.toISOString()).toBe('2030-05-15T02:30:00.000Z');
    expect(formatEventDate('2026-12-06')).toBe('6 December 2026');
    expect(formatEventDate('2026-12-06', { includeWeekday: true })).toBe(
      'Sunday, 6 December 2026'
    );
    expect(formatEventDate('')).toBe('6 December 2026');
    const future = new Date(Date.now() + 3600_000 * 5).toISOString();
    const res = getTimeUntil(future);
    expect(res.configured).toBe(true);
    expect(res.expired).toBe(false);
    expect(res.hours).toBeGreaterThanOrEqual(4);
  });

  it('maps status badges, optimizes URLs, and resolves per-sport images', () => {
    expect(getStatusColor('full')).toBe('badge-green');
    expect(getStatusColor('incomplete')).toBe('badge-forest');
    expect(getStatusColor('closed')).toBe('badge-gold');
    expect(getStatusColor('disbanded')).toBe('badge-terracotta');
    expect(optimizeImageUrl('https://images.unsplash.com/photo-1?w=1200', 480)).toBe(
      'https://images.unsplash.com/photo-1?w=480&auto=format&fit=crop&q=75'
    );
    expect(getSportImage({ id: 'badminton', name: 'Badminton' }, 480)).toBe('/sports/badminton.jpg');
    expect(
      getSportImage(
        { id: 'cricket', name: 'Cricket', imageUrl: 'https://images.unsplash.com/photo-1?w=1200' },
        480
      )
    ).toBe('/sports/cricket.jpg');
    expect(
      getSportImage(
        { id: 'cricket', name: 'Cricket', imageUrl: '/sports/custom-cricket.jpg' },
        480
      )
    ).toBe('/sports/custom-cricket.jpg');
    // Retired sports resolve cleanly to the RETRO emblem fallback without referencing removed images
    expect(getSportImage({ id: 'chess', name: 'Chess' }, 480)).toBe('/logos/retro-logo.png');
    expect(getSportFallbackImage({ id: 'boxing', name: 'Boxing' })).toBe('/logos/retro-logo.png');
  });

  it('deduplicates and restricts getPublicActiveSports to the five official active sports', () => {
    const mockList = [
      { id: 'cricket', name: 'Cricket', description: '', imageUrl: '/sports/cricket.jpg', teamCapacity: 11, participationModel: 'team' as const, customFields: [], active: true, displayOrder: 1 },
      { id: 'cricket-dup', name: 'Cricket', description: '', imageUrl: '', teamCapacity: 11, participationModel: 'team' as const, customFields: [], active: true, displayOrder: 2 },
      { id: 'athletics', name: 'Athletics', description: '', imageUrl: '/sports/athletics.jpg', teamCapacity: 1, participationModel: 'individual' as const, customFields: [], active: true, displayOrder: 4 },
      { id: 'skating', name: 'Skating', description: '', imageUrl: '', teamCapacity: 1, participationModel: 'individual' as const, customFields: [], active: true, displayOrder: 98 },
      { id: 'duo_12345', name: 'Duo Test Badminton', description: '', imageUrl: '', teamCapacity: 2, participationModel: 'team' as const, customFields: [], active: true, displayOrder: 99 },
      { id: 'solo_12345', name: 'Solo Test Chess', description: '', imageUrl: '', teamCapacity: 1, participationModel: 'individual' as const, customFields: [], active: true, displayOrder: 99 },
      { id: 'chess', name: 'Chess', description: '', imageUrl: '/sports/chess.jpg', teamCapacity: 1, participationModel: 'individual' as const, customFields: [], active: true, displayOrder: 11 },
    ];
    const filtered = getPublicActiveSports(mockList);
    expect(filtered.map((s) => s.id)).toEqual(['cricket', 'athletics']);
    const normalizedAthletics = filtered.find((s) => s.id === 'athletics');
    expect(normalizedAthletics?.equipmentRequirements).toBe('1 pair of shoes per participant');
    expect(normalizedAthletics?.allocation?.summary).toBe('1 pair of shoes per participant');
  });
});

describe('CSV formula injection neutralization', () => {
  it('neutralizes formula prefixes and escapes embedded quotes', () => {
    expect(sanitizeCsvCell('=CMD("calc")')).toBe('"\'=CMD(""calc"")"');
    expect(sanitizeCsvCell('+SUM(A1:A2)')).toBe('"\'+SUM(A1:A2)"');
    expect(sanitizeCsvCell('-1+1')).toBe('"\'-1+1"');
    expect(sanitizeCsvCell('@HYPERLINK("http://evil")')).toBe('"\'@HYPERLINK(""http://evil"")"');
    expect(sanitizeCsvCell('Normal Name')).toBe('"Normal Name"');
  });
});

describe('readable QR pass ID formatters', () => {
  it('formats consistent participant pass IDs (with or without legacy rollNumber) and unique QR payloads', () => {
    expect(formatStudentPassId('2117240044001', 'abc123def999')).toBe('RETRO-ORD-4001-F999');
    expect(formatStudentPassId(undefined, 'abc123def999', 'uid_alice_01')).toBe('RETRO-ORD-CE01-F999');

    const studentA = {
      uid: 'uid_alice_01',
      studentQrCredentialId: 'cred_alice_01',
      studentQrHash: 'a'.repeat(64),
    };
    const studentB = {
      uid: 'uid_bob_02',
      studentQrCredentialId: 'cred_bob_02',
      studentQrHash: 'b'.repeat(64),
    };
    // Both Virtual E-Pass and Participant & Meal Pass receive identical QR payload for same profile
    expect(buildStudentQrPayload(studentA)).toBe(buildStudentQrPayload({ ...studentA }));
    // Distinct profiles always receive unique QR payloads
    expect(buildStudentQrPayload(studentA)).not.toBe(buildStudentQrPayload(studentB));
  });
});
