import { describe, expect, it } from 'vitest';
import { INITIAL_EVENT_SETTINGS } from '../store/appStore';
import { EVENT_NAME, APP_NAME } from '../data/officialProgramme';
import { OFFICIAL_SPORTS } from '../data/officialSports';
import retroLogoSrc from '../components/ui/RetroLogo.tsx?raw';
import brandLogosSrc from '../components/ui/BrandLogos.tsx?raw';
import loadingScreenSrc from '../components/ui/LoadingScreen.tsx?raw';
import studentLayoutSrc from '../components/layout/StudentLayout.tsx?raw';
import adminLayoutSrc from '../components/layout/AdminLayout.tsx?raw';
import landingPageSrc from '../pages/LandingPage.tsx?raw';
import myTeamSrc from '../pages/student/MyTeam.tsx?raw';
import squadHubSrc from '../pages/student/SquadHub.tsx?raw';
import qrAndGoodsSrc from '../components/student/QrAndGoodsContent.tsx?raw';
import dashboardSrc from '../pages/student/Dashboard.tsx?raw';
import firestoreLibSrc from './firestore.ts?raw';

describe('RETRO Production Refinement & Consistency Guardrails', () => {
  it('enforces canonical APP_NAME & EVENT_NAME without unconfirmed dates in initial settings', () => {
    expect(APP_NAME).toBe('RETRO');
    expect(EVENT_NAME).toBe('LEGEND STUDENT FESTIVAL – 2026');
    expect(INITIAL_EVENT_SETTINGS.tempEventName).toBe('RETRO');
    expect(INITIAL_EVENT_SETTINGS.officialEventTitle).toBe('LEGEND STUDENT FESTIVAL – 2026');
    expect(INITIAL_EVENT_SETTINGS.eventDate).toBe('');
    expect(INITIAL_EVENT_SETTINGS.countdownTarget).toBe('');
  });

  it('removes obsolete RETRO\'26 graphic wordmark asset from active components and layouts', () => {
    for (const content of [
      retroLogoSrc,
      brandLogosSrc,
      loadingScreenSrc,
      studentLayoutSrc,
      adminLayoutSrc,
      landingPageSrc,
    ]) {
      expect(content).not.toContain('/logos/retro-wordmark.png');
    }
    expect(retroLogoSrc).toContain('/logos/retro-logo.png');
  });

  it('classifies Athletics & Badminton as individual sports and avoids missing-team warnings or Consent Form UI', () => {
    const individualIds = OFFICIAL_SPORTS.filter(
      (s) => s.participationModel === 'individual' || s.teamCapacity === 1
    ).map((s) => s.id);
    expect(individualIds).toEqual(['athletics', 'badminton']);

    expect(myTeamSrc).toContain('Individual Event — No Team Required');
    expect(myTeamSrc).toContain('Team creation and joining are not required for your participation.');

    expect(squadHubSrc).toContain('Individual Event Participation');
    expect(squadHubSrc).toContain('No squad creation, team invite code, or team leader approval is required.');

    expect(qrAndGoodsSrc.toLowerCase()).not.toContain('consent form');
    expect(qrAndGoodsSrc).toContain('Lock Meal & Generate Unique QR E-Pass');
  });

  it('does not fall back to unconfirmed 2026-12-06 date on Dashboard or Firestore defaults', () => {
    expect(dashboardSrc).not.toContain('2026-12-06');
    expect(dashboardSrc).toContain('Event Date To Be Announced');
    expect(firestoreLibSrc).not.toContain('2026-12-06');
  });
});
