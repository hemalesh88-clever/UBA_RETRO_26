import { describe, expect, it } from 'vitest';
import {
  APP_NAME,
  EVENT_COUNTDOWN_TARGET_IST,
  EVENT_DATE_DISPLAY,
  EVENT_DATE_FULL_DISPLAY,
  EVENT_DATE_ISO,
  EVENT_NAME,
  EVENT_TIMEZONE,
  OFFICIAL_EVENT_PROGRAMME,
  RETRO_OFFICIAL_IDENTITY,
} from './officialProgramme';

describe('RETRO Official Identity & Event Programme', () => {
  it('maintains RETRO as primary identity with canonical LEGEND STUDENT FESTIVAL – 2026 event title and confirmed date', () => {
    expect(APP_NAME).toBe('RETRO');
    expect(EVENT_NAME).toBe('LEGEND STUDENT FESTIVAL – 2026');
    expect(EVENT_TIMEZONE).toBe('Asia/Kolkata');
    expect(EVENT_DATE_ISO).toBe('2026-12-06');
    expect(EVENT_COUNTDOWN_TARGET_IST).toBe('2026-12-06T08:00:00+05:30');
    expect(EVENT_DATE_DISPLAY).toBe('6 December 2026');
    expect(EVENT_DATE_FULL_DISPLAY).toBe('Sunday, 6 December 2026');
    expect(RETRO_OFFICIAL_IDENTITY.primaryBrand).toBe('RETRO');
    expect(RETRO_OFFICIAL_IDENTITY.officialEventTitle).toBe('LEGEND STUDENT FESTIVAL – 2026');
    expect(RETRO_OFFICIAL_IDENTITY.officialEventDate).toBe('Sunday, 6 December 2026');
    expect(RETRO_OFFICIAL_IDENTITY.officialEventDateShort).toBe('6 December 2026');
    expect(RETRO_OFFICIAL_IDENTITY.officialEventDateIso).toBe('2026-12-06');
    expect(RETRO_OFFICIAL_IDENTITY.officialEventTitle).not.toContain('LENGEND');
    expect(RETRO_OFFICIAL_IDENTITY.officialEventTitle).not.toContain('RETRO');
    expect(RETRO_OFFICIAL_IDENTITY.specialGuest).toBe('Legend Saravanan');
    expect(RETRO_OFFICIAL_IDENTITY.organisingAssociation).toBe(
      'All India Legend Saravanan Thalaimai Rasigar Narpani Mandram'
    );
  });

  it('includes all eight official event programme items in chronological order', () => {
    expect(OFFICIAL_EVENT_PROGRAMME).toHaveLength(8);
    expect(OFFICIAL_EVENT_PROGRAMME.map((item) => item.time)).toEqual([
      '8:00 AM',
      '9:00 AM',
      '9:30 AM',
      '10:00 AM',
      '10:00 AM',
      '11:00 AM',
      '12:00 PM',
      '12:30 PM',
    ]);
    const joined = OFFICIAL_EVENT_PROGRAMME.map((i) => `${i.title} ${i.details}`).join(' ');
    expect(joined).toContain('Silambam');
    expect(joined).toContain('Maan Kombu');
    expect(joined).toContain('Surul Vaal');
    expect(joined).toContain('Legend Saravanan');
    expect(joined).toContain('2,500');
  });
});
