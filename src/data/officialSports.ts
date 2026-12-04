export interface CustomSportField {
  id: string;
  label: string;
  type: 'text' | 'number' | 'select';
  required: boolean;
  placeholder?: string;
  options?: string[];
}

export type SportCategory = 'outdoor' | 'indoor';

export interface SportDiscipline {
  id: string;
  name: string;
  participationType: string;
  participationModel: 'individual' | 'team';
  maxParticipants: number;
  registrationOpen: boolean;
  requiredInfo?: string;
  displayOrder: number;
}

export interface SportAllocationItem {
  name: string;
  quantity: number;
  confirmationRequired?: boolean;
}

export interface SportAllocationSpec {
  unitType: 'kit' | 'individual';
  qualifyingSize: number;
  quantity: number;
  items: SportAllocationItem[];
  summary: string;
  confirmationRequired?: boolean;
}

export interface SportData {
  id: string;
  name: string;
  description: string;
  imageUrl: string;
  teamCapacity: number;
  participationModel: 'team' | 'individual';
  category?: SportCategory;
  customFields: CustomSportField[];
  disciplines?: SportDiscipline[];
  allocation?: SportAllocationSpec;
  equipmentRequirements?: string;
  active: boolean;
  displayOrder: number;
}

/**
 * Authoritative RETRO five-sport catalogue.
 * Only these five sports accept new student registrations and team creation.
 * Team sports (Cricket: 11, Throwball: 12, Volleyball: 12) allocate one kit per
 * complete qualifying team. Individual sports (Athletics, Badminton) allocate per student.
 */
export const OFFICIAL_SPORTS: SportData[] = [
  {
    id: 'cricket',
    name: 'Cricket',
    description:
      'Team tournament for full 11-member squads competing under official match conditions.',
    imageUrl: '/sports/cricket.jpg',
    teamCapacity: 11,
    participationModel: 'team',
    category: 'outdoor',
    customFields: [],
    disciplines: [],
    allocation: {
      unitType: 'kit',
      qualifyingSize: 11,
      quantity: 1,
      items: [{ name: 'Cricket Kit', quantity: 1, confirmationRequired: true }],
      summary: '1 kit per 11-member team (kit contents pending confirmation)',
      confirmationRequired: true,
    },
    equipmentRequirements:
      '1 kit per qualifying 11-member team (exact kit contents not specified — confirm before distribution)',
    active: true,
    displayOrder: 1,
  },
  {
    id: 'throwball',
    name: 'Throwball',
    description:
      'Team throwball championship for 12-member squads with official court ball and net kit.',
    imageUrl: '/sports/throwball.jpg',
    teamCapacity: 12,
    participationModel: 'team',
    category: 'outdoor',
    customFields: [],
    disciplines: [],
    allocation: {
      unitType: 'kit',
      qualifyingSize: 12,
      quantity: 1,
      items: [
        { name: 'Ball', quantity: 1 },
        { name: 'Net', quantity: 1 },
      ],
      summary: '1 kit (1 ball & 1 net) per 12-member team',
    },
    equipmentRequirements: '1 kit (1 ball & 1 net) per qualifying 12-member team',
    active: true,
    displayOrder: 2,
  },
  {
    id: 'volleyball',
    name: 'Volleyball',
    description:
      'Team volleyball competition for 12-member squads with court ball and net kit.',
    imageUrl: '/sports/volleyball.jpg',
    teamCapacity: 12,
    participationModel: 'team',
    category: 'outdoor',
    customFields: [],
    disciplines: [],
    allocation: {
      unitType: 'kit',
      qualifyingSize: 12,
      quantity: 1,
      items: [
        { name: 'Ball', quantity: 1 },
        { name: 'Net', quantity: 1 },
      ],
      summary: '1 kit (1 ball & 1 net) per 12-member team',
    },
    equipmentRequirements: '1 kit (1 ball & 1 net) per qualifying 12-member team',
    active: true,
    displayOrder: 3,
  },
  {
    id: 'athletics',
    name: 'Athletics',
    description:
      'Athletics — Individual Participation. Specific track or field discipline details await organiser confirmation.',
    imageUrl: '/sports/athletics.jpg',
    teamCapacity: 1,
    participationModel: 'individual',
    category: 'outdoor',
    customFields: [],
    disciplines: [],
    allocation: {
      unitType: 'individual',
      qualifyingSize: 1,
      quantity: 1,
      items: [{ name: 'Shoe', quantity: 1, confirmationRequired: true }],
      summary: '1 shoe per participant (clarification pending: confirm 1 unit vs 1 pair)',
      confirmationRequired: true,
    },
    equipmentRequirements:
      '1 shoe per participant (unit ambiguity preserved — confirm 1 pair vs 1 unit with organiser)',
    active: true,
    displayOrder: 4,
  },
  {
    id: 'badminton',
    name: 'Badminton',
    description:
      'Individual singles court registration with shuttlecock and racket equipment allocation.',
    imageUrl: '/sports/badminton.jpg',
    teamCapacity: 1,
    participationModel: 'individual',
    category: 'indoor',
    customFields: [],
    disciplines: [],
    allocation: {
      unitType: 'individual',
      qualifyingSize: 1,
      quantity: 2,
      items: [
        { name: 'Shuttlecock', quantity: 1 },
        { name: 'Racket', quantity: 1 },
      ],
      summary: '1 shuttlecock & 1 racket per participant',
    },
    equipmentRequirements: '1 shuttlecock & 1 racket per individual participant',
    active: true,
    displayOrder: 5,
  },
];

export const OFFICIAL_ACTIVE_SPORT_IDS = new Set(OFFICIAL_SPORTS.map((s) => s.id));
export const OFFICIAL_OUTDOOR_SPORTS_COUNT = OFFICIAL_SPORTS.filter((s) => s.category !== 'indoor').length;
export const OFFICIAL_INDOOR_SPORTS_COUNT = OFFICIAL_SPORTS.filter((s) => s.category === 'indoor').length;
export const OFFICIAL_TOTAL_SPORTS_COUNT = OFFICIAL_SPORTS.length;

/** Retired or excluded legacy sport identifiers kept inactive to protect historical data. */
export const EXCLUDED_LEGACY_SPORT_IDS = [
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
] as const;

export const EXCLUDED_LEGACY_SPORT_ID_SET = new Set<string>(EXCLUDED_LEGACY_SPORT_IDS);

export interface AllocationStudentInput {
  selectedSport?: string | null;
  status?: string | null;
  teamId?: string | null;
  goodsDelivered?: boolean | null;
}

export interface AllocationTeamInput {
  sportId?: string | null;
  memberCount?: number | null;
  capacity?: number | null;
  status?: string | null;
  checkedIn?: boolean | null;
}

export interface SportAllocationSummary {
  sportId: string;
  sportName: string;
  participationModel: 'team' | 'individual';
  qualifyingSize: number;
  participantsCount: number;
  unassignedParticipantsCount: number;
  totalTeamsCount: number;
  qualifyingTeamsCount: number;
  incompleteTeamsCount: number;
  expectedUnits: number;
  distributedUnits: number;
  pendingUnits: number;
  itemTotals: Array<{
    name: string;
    perUnitQuantity: number;
    expectedQuantity: number;
    distributedQuantity: number;
    pendingQuantity: number;
    confirmationRequired?: boolean;
  }>;
  allocationSummary: string;
  confirmationRequired: boolean;
}

export interface OverallAllocationReport {
  bySport: SportAllocationSummary[];
  historicalParticipantsCount: number;
  historicalSportIds: string[];
  totalActiveParticipants: number;
  totalQualifyingTeams: number;
  totalExpectedKits: number;
  totalDistributedKits: number;
}

const OFFICIAL_SPORT_MAP = new Map(OFFICIAL_SPORTS.map((sport) => [sport.id, sport]));

export function isOfficialActiveSportId(sportId?: string | null): boolean {
  return Boolean(sportId && OFFICIAL_ACTIVE_SPORT_IDS.has(sportId.trim().toLowerCase()));
}

export function getOfficialSportAllocationSpec(sportId?: string | null): SportAllocationSpec | undefined {
  if (!sportId) return undefined;
  return OFFICIAL_SPORT_MAP.get(sportId.trim().toLowerCase())?.allocation;
}

/**
 * Calculates required equipment kits and individual goods from live students and teams.
 * Team sports strictly require full qualifying squads (Cricket: 11, Throwball: 12, Volleyball: 12)
 * per kit rather than multiplying kits by individual members.
 */
export function calculateSportsAllocations(
  students: AllocationStudentInput[],
  teams: AllocationTeamInput[],
  sports: SportData[] = OFFICIAL_SPORTS
): OverallAllocationReport {
  const activeSports = sports
    .filter((s) => OFFICIAL_ACTIVE_SPORT_IDS.has(s.id) && s.active !== false)
    .sort((a, b) => a.displayOrder - b.displayOrder);

  const bySport: SportAllocationSummary[] = activeSports.map((sport) => {
    const canonical = OFFICIAL_SPORT_MAP.get(sport.id);
    const allocation = canonical?.allocation || sport.allocation;
    const participationModel = canonical?.participationModel || sport.participationModel;
    const qualifyingSize = allocation?.qualifyingSize || sport.teamCapacity || 1;
    const items = allocation?.items || [];

    const sportStudents = students.filter(
      (st) => st.selectedSport === sport.id && st.status !== 'inactive'
    );
    const activeTeams = teams.filter(
      (tm) => tm.sportId === sport.id && tm.status !== 'disbanded'
    );

    if (participationModel === 'team') {
      const qualifyingTeams = activeTeams.filter(
        (tm) => (tm.memberCount || 0) >= qualifyingSize
      );
      const incompleteTeams = activeTeams.filter(
        (tm) => (tm.memberCount || 0) < qualifyingSize
      );
      const distributedTeams = qualifyingTeams.filter((tm) => Boolean(tm.checkedIn));
      const expectedUnits = qualifyingTeams.length * (allocation?.quantity ?? 1);
      const distributedUnits = distributedTeams.length * (allocation?.quantity ?? 1);

      return {
        sportId: sport.id,
        sportName: sport.name,
        participationModel,
        qualifyingSize,
        participantsCount: sportStudents.length,
        unassignedParticipantsCount: sportStudents.filter((st) => !st.teamId).length,
        totalTeamsCount: activeTeams.length,
        qualifyingTeamsCount: qualifyingTeams.length,
        incompleteTeamsCount: incompleteTeams.length,
        expectedUnits,
        distributedUnits,
        pendingUnits: Math.max(0, expectedUnits - distributedUnits),
        itemTotals: items.map((item) => ({
          name: item.name,
          perUnitQuantity: item.quantity,
          expectedQuantity: qualifyingTeams.length * item.quantity,
          distributedQuantity: distributedTeams.length * item.quantity,
          pendingQuantity: Math.max(0, qualifyingTeams.length - distributedTeams.length) * item.quantity,
          confirmationRequired: item.confirmationRequired,
        })),
        allocationSummary: allocation?.summary || sport.equipmentRequirements || '1 kit per team',
        confirmationRequired: Boolean(allocation?.confirmationRequired),
      };
    }

    const expectedUnits = sportStudents.length;
    const distributedCount = sportStudents.filter((st) => Boolean(st.goodsDelivered)).length;

    return {
      sportId: sport.id,
      sportName: sport.name,
      participationModel,
      qualifyingSize: 1,
      participantsCount: sportStudents.length,
      unassignedParticipantsCount: 0,
      totalTeamsCount: 0,
      qualifyingTeamsCount: 0,
      incompleteTeamsCount: 0,
      expectedUnits,
      distributedUnits: distributedCount,
      pendingUnits: Math.max(0, expectedUnits - distributedCount),
      itemTotals: items.map((item) => ({
        name: item.name,
        perUnitQuantity: item.quantity,
        expectedQuantity: expectedUnits * item.quantity,
        distributedQuantity: distributedCount * item.quantity,
        pendingQuantity: Math.max(0, expectedUnits - distributedCount) * item.quantity,
        confirmationRequired: item.confirmationRequired,
      })),
      allocationSummary: allocation?.summary || sport.equipmentRequirements || 'Per participant',
      confirmationRequired: Boolean(allocation?.confirmationRequired),
    };
  });

  const historicalSet = new Set<string>();
  let historicalParticipantsCount = 0;
  for (const st of students) {
    if (st.status === 'inactive') continue;
    if (st.selectedSport && !OFFICIAL_ACTIVE_SPORT_IDS.has(st.selectedSport)) {
      historicalParticipantsCount += 1;
      historicalSet.add(st.selectedSport);
    }
  }

  return {
    bySport,
    historicalParticipantsCount,
    historicalSportIds: Array.from(historicalSet).sort(),
    totalActiveParticipants: bySport.reduce((sum, s) => sum + s.participantsCount, 0),
    totalQualifyingTeams: bySport.reduce((sum, s) => sum + s.qualifyingTeamsCount, 0),
    totalExpectedKits: bySport
      .filter((s) => s.participationModel === 'team')
      .reduce((sum, s) => sum + s.expectedUnits, 0),
    totalDistributedKits: bySport
      .filter((s) => s.participationModel === 'team')
      .reduce((sum, s) => sum + s.distributedUnits, 0),
  };
}
