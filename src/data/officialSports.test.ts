import { describe, expect, it } from 'vitest';
import {
  calculateSportsAllocations,
  EXCLUDED_LEGACY_SPORT_IDS,
  getOfficialSportAllocationSpec,
  isOfficialActiveSportId,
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

describe('Official RETRO Five-Sport Catalogue & Allocation Rules', () => {
  it('contains strictly the 5 active official sports with exact team capacities and participation models', () => {
    expect(OFFICIAL_SPORTS).toHaveLength(5);
    expect(OFFICIAL_TOTAL_SPORTS_COUNT).toBe(5);
    expect(OFFICIAL_OUTDOOR_SPORTS_COUNT).toBe(4);
    expect(OFFICIAL_INDOOR_SPORTS_COUNT).toBe(1);
    expect(OFFICIAL_SPORTS.every((s) => s.active === true)).toBe(true);

    expect(OFFICIAL_SPORTS.map((s) => ({
      id: s.id,
      model: s.participationModel,
      capacity: s.teamCapacity,
    }))).toEqual([
      { id: 'cricket', model: 'team', capacity: 11 },
      { id: 'throwball', model: 'team', capacity: 12 },
      { id: 'volleyball', model: 'team', capacity: 12 },
      { id: 'athletics', model: 'individual', capacity: 1 },
      { id: 'badminton', model: 'individual', capacity: 1 },
    ]);

    const grouped = groupSportsByCategory(OFFICIAL_SPORTS);
    expect(grouped.outdoor.map((s) => s.id)).toEqual(['cricket', 'throwball', 'volleyball', 'athletics']);
    expect(grouped.indoor.map((s) => s.id)).toEqual(['badminton']);
  });

  it('rejects all retired sport IDs from the active set and preserves historical list', () => {
    expect(Array.from(OFFICIAL_ACTIVE_SPORT_IDS).sort()).toEqual([
      'athletics',
      'badminton',
      'cricket',
      'throwball',
      'volleyball',
    ]);

    for (const retiredId of [
      'football',
      'hockey',
      'basketball',
      'handball',
      'tennis',
      'swimming',
      'chess',
      'carrom',
      'table-tennis',
      'yoga',
      'skating',
      'boxing',
    ] as const) {
      expect(isOfficialActiveSportId(retiredId)).toBe(false);
      expect(EXCLUDED_LEGACY_SPORT_IDS).toContain(retiredId);
    }
  });

  it('encodes exact equipment allocation rules including confirmation flags', () => {
    const cricketSpec = getOfficialSportAllocationSpec('cricket');
    expect(cricketSpec).toMatchObject({
      unitType: 'kit',
      qualifyingSize: 11,
      quantity: 1,
      confirmationRequired: true,
    });

    const throwballSpec = getOfficialSportAllocationSpec('throwball');
    expect(throwballSpec?.items).toEqual([
      { name: 'Ball', quantity: 1 },
      { name: 'Net', quantity: 1 },
    ]);
    expect(throwballSpec?.qualifyingSize).toBe(12);

    const volleyballSpec = getOfficialSportAllocationSpec('volleyball');
    expect(volleyballSpec?.items).toEqual([
      { name: 'Ball', quantity: 1 },
      { name: 'Net', quantity: 1 },
    ]);
    expect(volleyballSpec?.qualifyingSize).toBe(12);

    const athletics = OFFICIAL_SPORTS.find((s) => s.id === 'athletics');
    expect(athletics).toMatchObject({
      id: 'athletics',
      active: true,
      category: 'outdoor',
      participationModel: 'individual',
      teamCapacity: 1,
    });
    expect(athletics?.description).toContain('Athletics — Individual Participation');
    expect(athletics?.description.toLowerCase()).not.toMatch(/sprint|relay|distance/);

    const athleticsSpec = getOfficialSportAllocationSpec('athletics');
    expect(athleticsSpec?.items).toEqual([{ name: 'Pair of Shoes', quantity: 1 }]);
    expect(athleticsSpec?.confirmationRequired).toBeFalsy();
    expect(athleticsSpec?.summary).toBe('1 pair of shoes per participant');
    expect(athletics?.equipmentRequirements).toBe('1 pair of shoes per participant');
    expect(athletics?.description.toLowerCase()).not.toContain('await organiser confirmation');

    const badmintonSpec = getOfficialSportAllocationSpec('badminton');
    expect(badmintonSpec?.items).toEqual([
      { name: 'Shuttlecock', quantity: 1 },
      { name: 'Racket', quantity: 1 },
    ]);
  });

  it('calculates team kits per qualifying full group (never per player) and tracks incomplete squads + individual goods', () => {
    const students = [
      // 15 cricket players (11 in qualifying team, 4 in incomplete team)
      ...Array.from({ length: 11 }, () => ({
        selectedSport: 'cricket',
        status: 'active',
        teamId: 'team_crk_full',
      })),
      ...Array.from({ length: 4 }, () => ({
        selectedSport: 'cricket',
        status: 'active',
        teamId: 'team_crk_inc',
      })),
      // 12 throwball players forming 1 qualifying team (checked in = distributed)
      ...Array.from({ length: 12 }, () => ({
        selectedSport: 'throwball',
        status: 'active',
        teamId: 'team_tb_full',
      })),
      // 3 athletics participants (1 already delivered)
      { selectedSport: 'athletics', status: 'active', goodsDelivered: true },
      { selectedSport: 'athletics', status: 'active', goodsDelivered: false },
      { selectedSport: 'athletics', status: 'active', goodsDelivered: false },
      // 2 badminton participants
      { selectedSport: 'badminton', status: 'active', goodsDelivered: true },
      { selectedSport: 'badminton', status: 'active', goodsDelivered: true },
      // 1 historical retired-sport student preserved without breaking active totals
      { selectedSport: 'chess', status: 'active', goodsDelivered: false },
    ];

    const teams = [
      { sportId: 'cricket', memberCount: 11, capacity: 11, status: 'full', checkedIn: false },
      { sportId: 'cricket', memberCount: 4, capacity: 11, status: 'incomplete', checkedIn: false },
      { sportId: 'throwball', memberCount: 12, capacity: 12, status: 'full', checkedIn: true },
      { sportId: 'volleyball', memberCount: 5, capacity: 12, status: 'disbanded', checkedIn: false },
    ];

    const report = calculateSportsAllocations(students, teams);
    const cricket = report.bySport.find((s) => s.sportId === 'cricket')!;
    const throwball = report.bySport.find((s) => s.sportId === 'throwball')!;
    const volleyball = report.bySport.find((s) => s.sportId === 'volleyball')!;
    const athletics = report.bySport.find((s) => s.sportId === 'athletics')!;
    const badminton = report.bySport.find((s) => s.sportId === 'badminton')!;

    expect(cricket.participantsCount).toBe(15);
    expect(cricket.qualifyingTeamsCount).toBe(1);
    expect(cricket.incompleteTeamsCount).toBe(1);
    expect(cricket.expectedUnits).toBe(1); // 1 kit, NOT 15!
    expect(cricket.distributedUnits).toBe(0);
    expect(cricket.pendingUnits).toBe(1);

    expect(throwball.qualifyingTeamsCount).toBe(1);
    expect(throwball.expectedUnits).toBe(1);
    expect(throwball.distributedUnits).toBe(1);
    expect(throwball.itemTotals).toEqual([
      { name: 'Ball', perUnitQuantity: 1, expectedQuantity: 1, distributedQuantity: 1, pendingQuantity: 0, confirmationRequired: undefined },
      { name: 'Net', perUnitQuantity: 1, expectedQuantity: 1, distributedQuantity: 1, pendingQuantity: 0, confirmationRequired: undefined },
    ]);

    expect(volleyball.totalTeamsCount).toBe(0); // disbanded ignored
    expect(volleyball.expectedUnits).toBe(0);

    expect(athletics.participantsCount).toBe(3);
    expect(athletics.expectedUnits).toBe(3);
    expect(athletics.distributedUnits).toBe(1);
    expect(athletics.pendingUnits).toBe(2);
    expect(athletics.confirmationRequired).toBe(false);

    expect(badminton.participantsCount).toBe(2);
    expect(badminton.itemTotals).toEqual([
      { name: 'Shuttlecock', perUnitQuantity: 1, expectedQuantity: 2, distributedQuantity: 2, pendingQuantity: 0, confirmationRequired: undefined },
      { name: 'Racket', perUnitQuantity: 1, expectedQuantity: 2, distributedQuantity: 2, pendingQuantity: 0, confirmationRequired: undefined },
    ]);

    expect(report.historicalParticipantsCount).toBe(1);
    expect(report.historicalSportIds).toEqual(['chess']);
    expect(report.totalActiveParticipants).toBe(32);
    expect(report.totalQualifyingTeams).toBe(2);
    expect(report.totalExpectedKits).toBe(2);
    expect(report.totalDistributedKits).toBe(1);
  });

  it('formats category labels cleanly and maps all 5 active sports to local /sports/<id>.jpg assets', () => {
    expect(getSportCategoryLabel('outdoor')).toBe('Outdoor Sports');
    expect(getSportCategoryLabel('indoor')).toBe('Indoor Sports');
    expect(getSportCategoryLabel(undefined)).toBe('Outdoor Sports');

    expect(getPublicActiveSports(OFFICIAL_SPORTS)).toHaveLength(5);
    for (const sport of OFFICIAL_SPORTS) {
      const expectedPath = `/sports/${sport.id}.jpg`;
      expect(sport.imageUrl).toBe(expectedPath);
      expect(getSportImage(sport, 480)).toBe(expectedPath);
      expect(getSportFallbackImage({ id: sport.id, name: sport.name }, 480)).toBe(expectedPath);
    }
  });
});
