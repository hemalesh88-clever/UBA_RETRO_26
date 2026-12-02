import { create } from 'zustand';
import type { User } from 'firebase/auth';

export interface StudentProfile {
  uid: string;
  name: string;
  mobile: string;
  email: string;
  className: string;
  department?: string;
  section: string;
  rollNumber: string;
  selectedSport: string;
  teamId: string | null;
  teamRole: 'leader' | 'member' | null;
  registrationDate: Date;
  status: 'active' | 'inactive';
  extraFields?: Record<string, string>;
}

export const DEPARTMENT_OPTIONS = [
  'CSE',
  'AI & DS',
  'AI & ML',
  'CSBS',
  'CCE',
  'Cyber Security',
  'IT',
  'ECE',
  'EEE',
  'MECH',
  'VLSI',
  'BioTech',
  'Civil',
  'M.Tech',
  'Other',
] as const;

export interface CustomSportField {
  id: string;
  label: string;
  type: 'text' | 'select' | 'number';
  required: boolean;
  options?: string[];
  placeholder?: string;
}

export interface SportData {
  id: string;
  name: string;
  description: string;
  imageUrl: string;
  teamCapacity: number;
  participationModel: 'team' | 'individual';
  category?: 'outdoor' | 'indoor';
  customFields: CustomSportField[];
  equipmentRequirements?: string;
  active: boolean;
  displayOrder: number;
}

export interface TeamData {
  id: string;
  name: string;
  code: string;
  sportId: string;
  leaderId: string;
  leaderName?: string;
  memberIds: string[];
  memberCount: number;
  capacity: number;
  status: 'incomplete' | 'full' | 'closed' | 'disbanded';
  qrCredentialId: string | null;
  checkedIn?: boolean;
  checkedInAt?: Date | null;
  checkedInBy?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface TeamRequestData {
  id: string;
  type: 'join' | 'leave';
  teamId: string;
  teamName: string;
  teamCode: string;
  sportId: string;
  leaderId: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  studentRollNumber: string;
  studentAcademic: string;
  studentMobile: string;
  reason?: string;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  createdAt: Date;
  updatedAt: Date;
  resolvedAt?: Date | null;
  resolvedBy?: string | null;
}

export interface EventSettings {
  tempEventName: string;
  officialEventTitle: string;
  officialTitlePublished: boolean;
  eventDescription: string;
  eventDate: string;
  countdownTarget: string;
  clubInfo: string;
  collegeName: string;
  contactEmail: string;
  contactPhone: string;
  whatsappLink: string;
  authorizedDomains: string[];
  registrationOpen: boolean;
  sportRegistrationOpen: boolean;
  emailPasswordAuthEnabled: boolean;
}

export interface AdminUserRecord {
  uid: string;
  email: string;
  role: string;
  status: 'active' | 'inactive';
  createdAt?: Date;
}

export interface AuditLogRecord {
  id: string;
  actorId: string;
  action: string;
  target: string;
  summary: string;
  timestamp: Date;
}

export const DEFAULT_AUTHORIZED_DOMAINS: string[] = ['ritchennai.edu.in'];

export const INITIAL_EVENT_SETTINGS: EventSettings = {
  tempEventName: 'UBA EVENT',
  officialEventTitle: '',
  officialTitlePublished: false,
  eventDescription:
    'A college-wide event organized by the UBA Club. Register your squad, complete your roster, and compete across 17 official outdoor and indoor sporting disciplines.',
  eventDate: '2026-12-06',
  countdownTarget: '2026-12-06T08:00:00+05:30',
  clubInfo: 'UBA Club — Rajalakshmi Institute of Technology, Chennai',
  collegeName: 'Rajalakshmi Institute of Technology',
  contactEmail: 'uba@ritchennai.edu.in',
  contactPhone: '',
  whatsappLink: '',
  authorizedDomains: [...DEFAULT_AUTHORIZED_DOMAINS],
  registrationOpen: true,
  sportRegistrationOpen: true,
  emailPasswordAuthEnabled: true,
};

export const INITIAL_SPORTS: SportData[] = [
  { id: 'cricket', name: 'Cricket', description: '11-a-side campus knockout championship.', imageUrl: 'https://images.unsplash.com/photo-1540747913346-19e32dc3e97e?w=800&auto=format&fit=crop&q=75', teamCapacity: 11, participationModel: 'team', category: 'outdoor', customFields: [], active: true, displayOrder: 1 },
  { id: 'football', name: 'Football', description: 'High-intensity turf battle.', imageUrl: 'https://images.unsplash.com/photo-1575361204480-aadea25e6e68?w=800&auto=format&fit=crop&q=75', teamCapacity: 11, participationModel: 'team', category: 'outdoor', customFields: [], active: true, displayOrder: 2 },
  { id: 'hockey', name: 'Field Hockey', description: 'Speed, stick skills, and field discipline.', imageUrl: '/sports/hockey.jpg', teamCapacity: 11, participationModel: 'team', category: 'outdoor', customFields: [], active: true, displayOrder: 3 },
  { id: 'volleyball', name: 'Volleyball', description: 'Six-player rotation showdown.', imageUrl: 'https://images.unsplash.com/photo-1612872087720-bb876e2e67d1?w=800&auto=format&fit=crop&q=75', teamCapacity: 6, participationModel: 'team', category: 'outdoor', customFields: [], active: true, displayOrder: 4 },
  { id: 'basketball', name: 'Basketball', description: 'Full-court 5v5 fast-break action.', imageUrl: '/sports/basketball.jpg', teamCapacity: 5, participationModel: 'team', category: 'outdoor', customFields: [], active: true, displayOrder: 5 },
  { id: 'handball', name: 'Handball', description: 'Fast-paced 7-a-side court attack and defense.', imageUrl: '/sports/handball.jpg', teamCapacity: 7, participationModel: 'team', category: 'outdoor', customFields: [], active: true, displayOrder: 6 },
  { id: 'throwball', name: 'Throwball', description: 'Seven-player net court precision and teamwork.', imageUrl: '/sports/throwball.jpg', teamCapacity: 7, participationModel: 'team', category: 'outdoor', customFields: [], active: true, displayOrder: 7 },
  { id: 'athletics', name: 'Athletics', description: 'Track & field solo championship — Sprints, Jumps, and Throws.', imageUrl: 'https://images.unsplash.com/photo-1552674605-db6ffd4facb5?w=800&auto=format&fit=crop&q=75', teamCapacity: 1, participationModel: 'individual', category: 'outdoor', customFields: [{ id: 'shoeSize', label: 'Shoe Size', type: 'text', required: true }], active: true, displayOrder: 8 },
  { id: 'tennis', name: 'Tennis', description: 'Baseline power and net control.', imageUrl: 'https://images.unsplash.com/photo-1595435934249-5df7ed86e1c0?w=800&auto=format&fit=crop&q=75', teamCapacity: 2, participationModel: 'team', category: 'outdoor', customFields: [], active: true, displayOrder: 9 },
  { id: 'swimming', name: 'Swimming', description: 'Individual lane sprints and stroke competition.', imageUrl: '/sports/swimming.jpg', teamCapacity: 1, participationModel: 'individual', category: 'outdoor', customFields: [], active: true, displayOrder: 10 },
  { id: 'skating', name: 'Skating', description: 'Solo speed and balance on wheels.', imageUrl: '/sports/skating.jpg', teamCapacity: 1, participationModel: 'individual', category: 'outdoor', customFields: [{ id: 'skateSize', label: 'Skate Size', type: 'text', required: true }], active: true, displayOrder: 11 },
  { id: 'chess', name: 'Chess', description: 'Pure tactical brilliance.', imageUrl: 'https://images.unsplash.com/photo-1529699211952-734e80c4d42b?w=800&auto=format&fit=crop&q=75', teamCapacity: 2, participationModel: 'team', category: 'indoor', customFields: [], active: true, displayOrder: 12 },
  { id: 'carrom', name: 'Carrom', description: 'Tactical board precision.', imageUrl: '/sports/carrom.jpg', teamCapacity: 4, participationModel: 'team', category: 'indoor', customFields: [], active: true, displayOrder: 13 },
  { id: 'badminton', name: 'Badminton', description: 'Sharp reflexes and court precision.', imageUrl: 'https://images.unsplash.com/photo-1626224583764-f87db24ac4ea?w=800&auto=format&fit=crop&q=75', teamCapacity: 2, participationModel: 'team', category: 'indoor', customFields: [], active: true, displayOrder: 14 },
  { id: 'table-tennis', name: 'Table Tennis', description: 'Spin, speed, and rapid rallies.', imageUrl: 'https://images.unsplash.com/photo-1534158914592-062992fbe900?w=800&auto=format&fit=crop&q=75', teamCapacity: 2, participationModel: 'team', category: 'indoor', customFields: [], active: true, displayOrder: 15 },
  { id: 'yoga', name: 'Yoga', description: 'Individual posture mastery, balance, and poise.', imageUrl: '/sports/yoga.jpg', teamCapacity: 1, participationModel: 'individual', category: 'indoor', customFields: [], active: true, displayOrder: 16 },
  { id: 'boxing', name: 'Boxing', description: 'Discipline and ring craft.', imageUrl: '/sports/boxing.jpg', teamCapacity: 2, participationModel: 'team', category: 'indoor', customFields: [{ id: 'gloveSize', label: 'Glove Size', type: 'select', required: true, options: ['10 oz', '12 oz', '14 oz', '16 oz'] }], active: true, displayOrder: 17 },
];

function loadCached<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

interface AppState {
  user: User | null;
  studentProfile: StudentProfile | null;
  eventSettings: EventSettings | null;
  sports: SportData[];
  isAdmin: boolean;
  isLoading: boolean;
  setUser: (user: User | null) => void;
  setStudentProfile: (profile: StudentProfile | null) => void;
  setEventSettings: (settings: EventSettings) => void;
  setSports: (sports: SportData[]) => void;
  setIsAdmin: (isAdmin: boolean) => void;
  setIsLoading: (loading: boolean) => void;
}

export const useAppStore = create<AppState>((set) => ({
  user: null,
  studentProfile: null,
  eventSettings: loadCached<EventSettings>('uba_settings_cache_v3', INITIAL_EVENT_SETTINGS),
  sports: loadCached<SportData[]>('uba_sports_cache_v3', INITIAL_SPORTS),
  isAdmin: false,
  isLoading: true,
  setUser: (user) => set({ user }),
  setStudentProfile: (profile) => set({ studentProfile: profile }),
  setEventSettings: (settings) => {
    try {
      localStorage.setItem('uba_settings_cache_v3', JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
    set({ eventSettings: settings });
  },
  setSports: (sports) => {
    try {
      localStorage.setItem('uba_sports_cache_v3', JSON.stringify(sports));
    } catch {
      // Ignore storage quota errors
    }
    set({ sports });
  },
  setIsAdmin: (isAdmin) => set({ isAdmin }),
  setIsLoading: (loading) => set({ isLoading: loading }),
}));
