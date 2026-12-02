import { create } from 'zustand';
import type { User } from 'firebase/auth';
import {
  OFFICIAL_SPORTS,
  type CustomSportField,
  type SportCategory,
  type SportData,
  type SportDiscipline,
} from '../data/officialSports';
import type { PurchasedGoodItem } from '../data/officialGoods';

export type { CustomSportField, PurchasedGoodItem, SportCategory, SportData, SportDiscipline };

export interface ConsentFormRecord {
  studentName: string;
  studentMobile: string;
  studentEmail: string;
  rollNumber: string;
  fatherMobile: string;
  motherMobile: string;
  signatureDataUrl: string;
  eventDateOptIn: boolean;
  declarationText: string;
  submittedAt: Date | null;
}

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
  purchasedGoods?: PurchasedGoodItem[];
  goodsPurchaseRef?: string;
  goodsLockedAt?: Date | null;
  studentQrCredentialId?: string | null;
  studentQrHash?: string | null;
  goodsDelivered?: boolean;
  goodsDeliveredAt?: Date | null;
  consentForm?: ConsentFormRecord | null;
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

export interface PublicTeamData {
  id: string;
  name: string;
  sportId: string;
  leaderId: string;
  memberCount: number;
  capacity: number;
  status: 'incomplete' | 'full' | 'closed' | 'disbanded';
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
  tempEventName: 'RETRO 26',
  officialEventTitle: 'RETRO 26',
  officialTitlePublished: true,
  eventDescription:
    `A college-wide championship organized by the UBA Club featuring a ₹25 Lakhs individual sports kit & equipment pool, complimentary Veg & Non-Veg meals, and Virtual QR E-Pass verification across ${OFFICIAL_SPORTS.length} official sporting disciplines.`,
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

export const INITIAL_SPORTS: SportData[] = OFFICIAL_SPORTS;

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
  profileFetchError: boolean;
  setUser: (user: User | null) => void;
  setStudentProfile: (profile: StudentProfile | null) => void;
  setEventSettings: (settings: EventSettings) => void;
  setSports: (sports: SportData[]) => void;
  setIsAdmin: (isAdmin: boolean) => void;
  setIsLoading: (loading: boolean) => void;
  setProfileFetchError: (hasError: boolean) => void;
  setAuthSession: (payload: {
    user: User | null;
    isAdmin: boolean;
    studentProfile: StudentProfile | null;
    profileFetchError?: boolean;
    isLoading?: boolean;
  }) => void;
}

export const useAppStore = create<AppState>((set) => ({
  user: null,
  studentProfile: null,
  eventSettings: loadCached<EventSettings>('uba_settings_cache_v5', INITIAL_EVENT_SETTINGS),
  sports: loadCached<SportData[]>('uba_sports_cache_v5', INITIAL_SPORTS),
  isAdmin: false,
  isLoading: true,
  profileFetchError: false,
  setUser: (user) => set({ user }),
  setStudentProfile: (profile) => set({ studentProfile: profile }),
  setEventSettings: (settings) => {
    try {
      localStorage.setItem('uba_settings_cache_v5', JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
    set({ eventSettings: settings });
  },
  setSports: (sports) => {
    try {
      localStorage.setItem('uba_sports_cache_v5', JSON.stringify(sports));
    } catch {
      // Ignore storage quota errors
    }
    set({ sports });
  },
  setIsAdmin: (isAdmin) => set({ isAdmin }),
  setIsLoading: (loading) => set({ isLoading: loading }),
  setProfileFetchError: (profileFetchError) => set({ profileFetchError }),
  setAuthSession: ({ user, isAdmin, studentProfile, profileFetchError = false, isLoading = false }) =>
    set({
      user,
      isAdmin,
      studentProfile,
      profileFetchError,
      isLoading,
    }),
}));
