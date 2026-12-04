export interface OfficialProgrammeItem {
  id: string;
  time: string;
  title: string;
  details: string;
  category: 'ceremony' | 'hospitality' | 'enrolment' | 'cultural' | 'martial_arts' | 'guest';
}

export const APP_NAME = 'RETRO' as const;
export const EVENT_NAME = 'LEGEND STUDENT FESTIVAL – 2026' as const;
export const EVENT_TIMEZONE = 'Asia/Kolkata' as const;

export const RETRO_OFFICIAL_IDENTITY = {
  primaryBrand: APP_NAME,
  officialEventTitle: EVENT_NAME,
  specialGuest: 'Legend Saravanan',
  organisingAssociation: 'All India Legend Saravanan Thalaimai Rasigar Narpani Mandram',
} as const;

/**
 * Authoritative eight-item Official Event Programme derived from the supplied schedule brief.
 * Note: This covers the cultural, hospitality, and guest festival programme rather than
 * individual sport match brackets or round timings. Specific date/venue address details beyond
 * 2026 are omitted where unverified from the poster.
 */
export const OFFICIAL_EVENT_PROGRAMME: OfficialProgrammeItem[] = [
  {
    id: 'prog-welcome',
    time: '8:00 AM',
    title: 'Welcome Ceremony',
    details: 'Around 500 students welcoming with drums and 50 banners.',
    category: 'ceremony',
  },
  {
    id: 'prog-refreshments',
    time: '9:00 AM',
    title: 'Refreshments',
    details: 'Snacks / refreshments provided for 1,000 people.',
    category: 'hospitality',
  },
  {
    id: 'prog-enrolment',
    time: '9:30 AM',
    title: 'Membership Enrolment',
    details: 'Student fan-club / mandram enrolment for 1,500 members.',
    category: 'enrolment',
  },
  {
    id: 'prog-cultural-opening',
    time: '10:00 AM',
    title: 'Cultural Performances',
    details: 'Dance, music, and cultural performances.',
    category: 'cultural',
  },
  {
    id: 'prog-martial-arts',
    time: '10:00 AM',
    title: 'Traditional Martial Arts',
    details: 'Traditional demonstrations: Silambam, Boxing, Maan Kombu, and Surul Vaal.',
    category: 'martial_arts',
  },
  {
    id: 'prog-student-cultural',
    time: '11:00 AM',
    title: 'Student Cultural Programme',
    details: 'Student cultural showcase.',
    category: 'cultural',
  },
  {
    id: 'prog-photo-session',
    time: '12:00 PM',
    title: 'Photo Session with Legend Saravanan',
    details: 'Official photo session featuring Special Guest Legend Saravanan.',
    category: 'guest',
  },
  {
    id: 'prog-lunch',
    time: '12:30 PM',
    title: 'Lunch',
    details: 'Festival lunch arranged for 2,500 people.',
    category: 'hospitality',
  },
];
