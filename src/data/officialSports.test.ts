import { describe, expect, it } from 'vitest';
import {
  EXCLUDED_LEGACY_SPORT_IDS,
  OFFICIAL_ACTIVE_SPORT_IDS,
  OFFICIAL_SPORTS,
} from './officialSports';
import {
  getSportCategoryLabel,
  getSportFallbackImage,
  getSportImage,
  groupSportsByCategory,
} from '../utils/helpers';

describe('Official UBA RETRO 26 Sports Catalogue', () => {
  it('contains exactly 14 active official sports with 7 Outdoor and 7 Indoor entries in handwritten order', () => {
    expect(OFFICIAL_SPORTS).toHaveLength(14);
    expect(OFFICIAL_SPORTS.every((s) => s.active === true)).toBe(true);

    const grouped = groupSportsByCategory(OFFICIAL_SPORTS);
    expect(grouped.outdoor).toHaveLength(7);
    expect(grouped.indoor).toHaveLength(7);

    expect(grouped.outdoor.map((s) => s.name)).toEqual([
      'Cricket',
      'Football',
      'Field Hockey',
      'Volleyball',
      'Basketball',
      'Handball',
      'Throwball',
    ]);

    expect(grouped.indoor.map((s) => s.name)).toEqual([
      'Tennis',
      'Swimming',
      'Chess',
      'Carrom',
      'Badminton',
      'Table Tennis',
      'Yoga',
    ]);
  });

  it('excludes Athletics from active sports and enforces unique IDs and names', () => {
    expect(OFFICIAL_ACTIVE_SPORT_IDS.has('athletics')).toBe(false);
    expect(EXCLUDED_LEGACY_SPORT_IDS).toContain('athletics');
    expect(
      OFFICIAL_SPORTS.some((s) => s.name.toLowerCase() === 'athletics')
    ).toBe(false);

    const ids = new Set(OFFICIAL_SPORTS.map((s) => s.id));
    const names = new Set(OFFICIAL_SPORTS.map((s) => s.name.trim().toLowerCase()));
    expect(ids.size).toBe(14);
    expect(names.size).toBe(14);
  });

  it('formats category labels cleanly', () => {
    expect(getSportCategoryLabel('outdoor')).toBe('Outdoor Sports');
    expect(getSportCategoryLabel('indoor')).toBe('Indoor Sports');
    expect(getSportCategoryLabel(undefined)).toBe('Outdoor Sports');
  });

  it('binds every official sport to its matching local asset under /sports/', () => {
    for (const sport of OFFICIAL_SPORTS) {
      const expectedPath = `/sports/${sport.id}.jpg`;
      expect(sport.imageUrl).toBe(expectedPath);
      expect(getSportImage(sport, 480)).toBe(expectedPath);
      expect(getSportFallbackImage({ id: sport.id, name: sport.name }, 480)).toBe(expectedPath);
    }
  });
});
