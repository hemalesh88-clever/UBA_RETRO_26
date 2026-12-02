export interface CustomSportField {
  id: string;
  label: string;
  type: 'text' | 'select' | 'number';
  required: boolean;
  options?: string[];
  placeholder?: string;
}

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

export type SportCategory = 'outdoor' | 'indoor';
export type OfficialSportCategoryLabel = 'Outdoor Sports' | 'Indoor Sports';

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
  equipmentRequirements?: string;
  active: boolean;
  displayOrder: number;
}

/**
 * Authoritative UBA RETRO'26 sports catalogue (15 active sports: 8 Outdoor Sports + 7 Indoor Sports).
 * Preserves existing document IDs ('hockey', 'table-tennis', etc.) and official category order.
 */
export const OFFICIAL_SPORTS: SportData[] = [
  // Category A: Outdoor Sports (1–8)
  {
    id: 'cricket',
    name: 'Cricket',
    description: '11-a-side campus knockout championship with full match rules.',
    imageUrl: '/sports/cricket.jpg',
    teamCapacity: 11,
    participationModel: 'team',
    category: 'outdoor',
    customFields: [],
    equipmentRequirements: 'Sports whites / jersey and personal protective kit recommended',
    active: true,
    displayOrder: 1,
  },
  {
    id: 'football',
    name: 'Football',
    description: 'High-intensity turf battle requiring stamina, tactics, and sharp field play.',
    imageUrl: '/sports/football.jpg',
    teamCapacity: 11,
    participationModel: 'team',
    category: 'outdoor',
    customFields: [],
    equipmentRequirements: 'Football studs / turf boots and shin guards',
    active: true,
    displayOrder: 2,
  },
  {
    id: 'hockey',
    name: 'Field Hockey',
    description: 'Speed, stick skills, and disciplined field positioning.',
    imageUrl: '/sports/hockey.jpg',
    teamCapacity: 11,
    participationModel: 'team',
    category: 'outdoor',
    customFields: [],
    equipmentRequirements: 'Hockey stick, shin pads, mouthguard',
    active: true,
    displayOrder: 3,
  },
  {
    id: 'volleyball',
    name: 'Volleyball',
    description: 'Six-player rotation showdown — precision sets and explosive spikes.',
    imageUrl: '/sports/volleyball.jpg',
    teamCapacity: 6,
    participationModel: 'team',
    category: 'outdoor',
    customFields: [],
    equipmentRequirements: 'Non-marking court shoes',
    active: true,
    displayOrder: 4,
  },
  {
    id: 'basketball',
    name: 'Basketball',
    description: 'Full-court 5v5 fast-break action under the floodlights.',
    imageUrl: '/sports/basketball.jpg',
    teamCapacity: 5,
    participationModel: 'team',
    category: 'outdoor',
    customFields: [],
    equipmentRequirements: 'Basketball court shoes',
    active: true,
    displayOrder: 5,
  },
  {
    id: 'handball',
    name: 'Handball',
    description: 'Fast-paced 7-a-side court attack, quick passes, and goalkeeping.',
    imageUrl: '/sports/handball.jpg',
    teamCapacity: 7,
    participationModel: 'team',
    category: 'outdoor',
    customFields: [],
    equipmentRequirements: 'Non-marking court shoes',
    active: true,
    displayOrder: 6,
  },
  {
    id: 'throwball',
    name: 'Throwball',
    description: 'Seven-player net court precision, reflexes, and coordination.',
    imageUrl: '/sports/throwball.jpg',
    teamCapacity: 7,
    participationModel: 'team',
    category: 'outdoor',
    customFields: [],
    equipmentRequirements: 'Court shoes and sports jersey',
    active: true,
    displayOrder: 7,
  },
  {
    id: 'athletics',
    name: 'Athletics',
    description: 'Outdoor track and field competition testing speed, endurance, and explosive technique.',
    imageUrl: '/sports/athletics.jpg',
    teamCapacity: 1,
    participationModel: 'individual',
    category: 'outdoor',
    customFields: [],
    disciplines: [],
    equipmentRequirements: 'Running shoes / track attire recommended',
    active: true,
    displayOrder: 8,
  },

  // Category B: Indoor Sports (1–7, displayOrder 9–15)
  {
    id: 'tennis',
    name: 'Tennis',
    description: 'Baseline power and net precision.',
    imageUrl: '/sports/tennis.jpg',
    teamCapacity: 2,
    participationModel: 'team',
    category: 'indoor',
    customFields: [],
    equipmentRequirements: 'Tennis racquet and court shoes',
    active: true,
    displayOrder: 9,
  },
  {
    id: 'swimming',
    name: 'Swimming',
    description: 'Individual lane sprints and stroke competition.',
    imageUrl: '/sports/swimming.jpg',
    teamCapacity: 1,
    participationModel: 'individual',
    category: 'indoor',
    customFields: [],
    equipmentRequirements: 'Swimwear, cap, and goggles required',
    active: true,
    displayOrder: 10,
  },
  {
    id: 'chess',
    name: 'Chess',
    description: 'Pure tactical brilliance — openings, endgames, and clock mastery.',
    imageUrl: '/sports/chess.jpg',
    teamCapacity: 2,
    participationModel: 'team',
    category: 'indoor',
    customFields: [],
    equipmentRequirements: 'Standard tournament boards provided',
    active: true,
    displayOrder: 11,
  },
  {
    id: 'carrom',
    name: 'Carrom',
    description: 'Tactical board precision and clean pocketing under pressure.',
    imageUrl: '/sports/carrom.jpg',
    teamCapacity: 4,
    participationModel: 'team',
    category: 'indoor',
    customFields: [],
    equipmentRequirements: 'Strikers provided at venue',
    active: true,
    displayOrder: 12,
  },
  {
    id: 'badminton',
    name: 'Badminton',
    description: 'Sharp reflexes and razor-thin net drops across singles and doubles play.',
    imageUrl: '/sports/badminton.jpg',
    teamCapacity: 2,
    participationModel: 'team',
    category: 'indoor',
    customFields: [],
    equipmentRequirements: 'Personal racquet & non-marking indoor shoes',
    active: true,
    displayOrder: 13,
  },
  {
    id: 'table-tennis',
    name: 'Table Tennis',
    description: 'Spin, speed, and microsecond reactions at the championship table.',
    imageUrl: '/sports/table-tennis.jpg',
    teamCapacity: 2,
    participationModel: 'team',
    category: 'indoor',
    customFields: [],
    equipmentRequirements: 'Personal paddle optional',
    active: true,
    displayOrder: 14,
  },
  {
    id: 'yoga',
    name: 'Yoga',
    description: 'Individual asana mastery, flexibility, balance, and breath discipline.',
    imageUrl: '/sports/yoga.jpg',
    teamCapacity: 1,
    participationModel: 'individual',
    category: 'indoor',
    customFields: [],
    equipmentRequirements: 'Yoga mat recommended',
    active: true,
    displayOrder: 15,
  },
];

export const OFFICIAL_ACTIVE_SPORT_IDS = new Set(OFFICIAL_SPORTS.map((s) => s.id));
export const OFFICIAL_OUTDOOR_SPORTS_COUNT = OFFICIAL_SPORTS.filter((s) => s.category !== 'indoor').length;
export const OFFICIAL_INDOOR_SPORTS_COUNT = OFFICIAL_SPORTS.filter((s) => s.category === 'indoor').length;
export const OFFICIAL_TOTAL_SPORTS_COUNT = OFFICIAL_SPORTS.length;

/**
 * Non-official legacy entries that remain inactive by default (preserved if present in Firestore for historical integrity).
 */
export const EXCLUDED_LEGACY_SPORT_IDS = ['skating', 'boxing'] as const;
