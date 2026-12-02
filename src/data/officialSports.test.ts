import { describe, expect, it } from 'vitest';
import {
  EXCLUDED_LEGACY_SPORT_IDS,
  OFFICIAL_ACTIVE_SPORT_IDS,
  OFFICIAL_INDOOR_SPORTS_COUNT,
  OFFICIAL_OUTDOOR_SPORTS_COUNT,
  OFFICIAL_SPORTS,
  OFFICIAL_TOTAL_SPORTS_COUNT,
} from './officialSports';
import {
  getPublicActiveSports,
  getSportCategoryLabel,
  getSportFallbackImage,
  getSportImage,
  groupSportsByCategory,
} from '../utils/helpers';

describe('Official UBA RETRO 26 Sports Catalogue', () => {
  it('contains 15 active official sports with 8 Outdoor and 7 Indoor entries including Athletics', () => {
    expect(OFFICIAL_SPORTS).toHaveLength(15);
    expect(OFFICIAL_TOTAL_SPORTS_COUNT).toBe(15);
    expect(OFFICIAL_OUTDOOR_SPORTS_COUNT).toBe(8);
    expect(OFFICIAL_INDOOR_SPORTS_COUNT).toBe(7);
    expect(OFFICIAL_SPORTS.every((s) => s.active === true)).toBe(true);

    const grouped = groupSportsByCategory(OFFICIAL_SPORTS);
    expect(grouped.outdoor).toHaveLength(8);
    expect(grouped.indoor).toHaveLength(7);

    expect(grouped.outdoor.map((s) => s.name)).toEqual([
      'Cricket',
      'Football',
      'Field Hockey',
      'Volleyball',
      'Basketball',
      'Handball',
      'Throwball',
      'Athletics',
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

  it('includes Athletics as an active official outdoor sport while preserving other excluded legacy IDs', () => {
    expect(OFFICIAL_ACTIVE_SPORT_IDS.has('athletics')).toBe(true);
    expect(EXCLUDED_LEGACY_SPORT_IDS).not.toContain('athletics');
    expect(EXCLUDED_LEGACY_SPORT_IDS).toContain('skating');
    expect(EXCLUDED_LEGACY_SPORT_IDS).toContain('boxing');

    const athletics = OFFICIAL_SPORTS.find((s) => s.id === 'athletics');
    expect(athletics).toBeDefined();
    expect(athletics?.name).toBe('Athletics');
    expect(athletics?.active).toBe(true);
    expect(athletics?.category).toBe('outdoor');
    expect(athletics?.participationModel).toBe('individual');
    expect(athletics?.teamCapacity).toBe(1);
    expect(getPublicActiveSports(OFFICIAL_SPORTS).some((s) => s.id === 'athletics')).toBe(true);

    const ids = new Set(OFFICIAL_SPORTS.map((s) => s.id));
    const names = new Set(OFFICIAL_SPORTS.map((s) => s.name.trim().toLowerCase()));
    expect(ids.size).toBe(15);
    expect(names.size).toBe(15);
  });

  it('formats category labels cleanly', () => {
    expect(getSportCategoryLabel('outdoor')).toBe('Outdoor Sports');
    expect(getSportCategoryLabel('indoor')).toBe('Indoor Sports');
    expect(getSportCategoryLabel(undefined)).toBe('Outdoor Sports');
  });

  it('binds every official sport (including Athletics) to its matching local asset under /sports/', () => {
    for (const sport of OFFICIAL_SPORTS) {
      const expectedPath = `/sports/${sport.id}.jpg`;
      expect(sport.imageUrl).toBe(expectedPath);
      expect(getSportImage(sport, 480)).toBe(expectedPath);
      expect(getSportFallbackImage({ id: sport.id, name: sport.name }, 480)).toBe(expectedPath);
    }
  });
});
