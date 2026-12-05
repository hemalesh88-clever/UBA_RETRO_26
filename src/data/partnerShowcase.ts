export interface PartnerMediaItem {
  id: string;
  src: string;
  alt: string;
  badge: string;
  title: string;
  caption: string;
  width: number;
  height: number;
  objectMode: 'cover' | 'contain';
  objectPosition?: string;
}

/**
 * Authoritative partner photography inventory derived directly from the
 * supplied project media assets.
 */
export const PARTNER_STORE_IMAGE: PartnerMediaItem = {
  id: 'saravana-stores-flagship',
  src: '/partner/saravana-stores-building.jpg',
  alt: 'Saravana Stores flagship retail building with illuminated multi-floor facade and storefront signage',
  badge: 'Official Store Partner',
  title: 'Saravana Stores',
  caption: 'Flagship Saravana Stores multi-floor retail landmark supporting RETRO\'26.',
  width: 837,
  height: 1024,
  objectMode: 'cover',
  objectPosition: 'center 22%',
};

export const PARTNER_OWNER_PORTRAIT: PartnerMediaItem = {
  id: 'owner-legend-saravanan',
  src: '/partner/owner-portrait.jpg',
  alt: 'Portrait of Legend Saravanan in a tailored orange blazer',
  badge: 'Company Owner & Special Guest',
  title: 'Legend Saravanan',
  caption: 'Owner of Saravana Stores and Special Guest for LEGEND STUDENT FESTIVAL – 2026.',
  width: 682,
  height: 1024,
  objectMode: 'cover',
  objectPosition: 'center 10%',
};

export const PARTNER_CAROUSEL_SLIDES: PartnerMediaItem[] = [
  PARTNER_STORE_IMAGE,
  {
    id: 'company-community-fleet',
    src: '/partner/company-community-fleet.jpg',
    alt: 'Aerial LEGEND vehicle formation, auto-rickshaw fleet rows, and Legend Saravanan community outreach gathering',
    badge: 'Store & Community Scale',
    title: 'Community Fleet & Public Gatherings',
    caption: 'Flagship public initiatives, organized vehicle rallies forming LEGEND, and community events.',
    width: 1024,
    height: 1024,
    objectMode: 'contain',
    objectPosition: 'center center',
  },
  {
    id: 'company-outreach-grid',
    src: '/partner/company-outreach-grid.jpg',
    alt: 'Four-panel showcase of Legend Saravanan speaking, distributing welfare bags, and supporting women auto drivers',
    badge: 'Community Welfare',
    title: 'Direct Support & Welfare Drives',
    caption: 'Addressing participants, distributing event bags, and supporting women drivers across community drives.',
    width: 1024,
    height: 789,
    objectMode: 'contain',
    objectPosition: 'center center',
  },
  {
    id: 'owner-public-arrival',
    src: '/partner/owner-public-arrival.jpg',
    alt: 'Legend Saravanan greeting welcoming crowds amidst confetti during a public appearance',
    badge: 'Public Welcome',
    title: 'Welcoming Supporters & Festival Spirit',
    caption: 'Celebratory arrival greeting supporters and community members.',
    width: 577,
    height: 1024,
    objectMode: 'cover',
    objectPosition: 'center 18%',
  },
  PARTNER_OWNER_PORTRAIT,
];

export const PARTNER_LEADERSHIP_GALLERY: PartnerMediaItem[] = [
  {
    id: 'leadership-arrival',
    src: '/partner/owner-public-arrival.jpg',
    alt: 'Legend Saravanan in a brown suit greeting supporters surrounded by confetti',
    badge: 'Public Celebration',
    title: 'Celebratory Arrival & Public Greeting',
    caption: 'Warm public welcome greeting crowds ahead of festival festivities.',
    width: 577,
    height: 1024,
    objectMode: 'cover',
    objectPosition: 'center 16%',
  },
  {
    id: 'leadership-fleet',
    src: '/partner/company-community-fleet.jpg',
    alt: 'Four-strip collage including auto-rickshaw rows spelling LEGEND and Legend Saravanan at a public press gathering',
    badge: 'Community Event',
    title: 'Large-Scale LEGEND Community Formations',
    caption: 'Coordinated community rallies and public distribution moments.',
    width: 1024,
    height: 1024,
    objectMode: 'contain',
    objectPosition: 'center center',
  },
  {
    id: 'leadership-outreach',
    src: '/partner/company-outreach-grid.jpg',
    alt: 'Four-panel collage showing public address, kit handover, packed welfare bags, and women auto-rickshaw drivers',
    badge: 'Partner Initiative',
    title: 'Leadership Address & Welfare Support',
    caption: 'Public address, direct kit distribution, and women-driven transport initiatives.',
    width: 1024,
    height: 789,
    objectMode: 'contain',
    objectPosition: 'center center',
  },
];
