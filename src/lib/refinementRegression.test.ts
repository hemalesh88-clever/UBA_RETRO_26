import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { Compass, DotsThreeOutline, IdentificationCard, QrCode, SquaresFour, Trophy, UserPlus, Users, UsersThree } from '@phosphor-icons/react';
import type { Toast } from 'react-hot-toast';
import RetroToastCard from '../components/ui/RetroToastCard';
import MobileBottomNav from '../components/layout/MobileBottomNav';
import mobileBottomNavSrc from '../components/layout/MobileBottomNav.tsx?raw';
import { INITIAL_EVENT_SETTINGS } from '../store/appStore';
import {
  APP_NAME,
  EVENT_COUNTDOWN_TARGET_IST,
  EVENT_DATE_ISO,
  EVENT_NAME,
} from '../data/officialProgramme';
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
import indexHtmlSrc from '../../index.html?raw';
import authSplitSrc from '../components/auth/AuthSplitShell.tsx?raw';
import navbarSrc from '../components/layout/Navbar.tsx?raw';
import changeSportModalSrc from '../components/student/ChangeSportModal.tsx?raw';
import adminStudentsSrc from '../pages/admin/AdminStudents.tsx?raw';
import adminTeamsSrc from '../pages/admin/AdminTeams.tsx?raw';
import adminDashboardSrc from '../pages/admin/AdminDashboard.tsx?raw';
import adminScannerSrc from '../pages/admin/AdminQRScanner.tsx?raw';
import adminSettingsSrc from '../pages/admin/AdminSettings.tsx?raw';
import adminProfileSettingsSrc from '../pages/admin/AdminProfileSettings.tsx?raw';
import appTsxSrc from '../App.tsx?raw';
import tailwindConfigSrc from '../../tailwind.config.js?raw';
import studentLayoutSrcRaw from '../components/layout/StudentLayout.tsx?raw';
import studentSettingsSrc from '../pages/student/StudentSettings.tsx?raw';
import adminLayoutSrcRaw from '../components/layout/AdminLayout.tsx?raw';
import errorBoundarySrc from '../components/ui/ErrorBoundary.tsx?raw';
import manifestRaw from '../../public/manifest.webmanifest?raw';
import partnerSectionSrc from '../components/landing/PartnerSponsorSection.tsx?raw';
import {
  PARTNER_CAROUSEL_SLIDES,
  PARTNER_COMPANY_PROFILE,
  PARTNER_LEADERSHIP_GALLERY,
  PARTNER_OWNER_PORTRAIT,
  PARTNER_STORE_IMAGE,
} from '../data/partnerShowcase';
import helpersSrc from '../utils/helpers.ts?raw';
import { buildStudentQrPayload } from '../utils/helpers';

describe('RETRO Production Refinement & Consistency Guardrails', () => {
  it('enforces canonical APP_NAME, EVENT_NAME & confirmed Sunday, 6 December 2026 event date in defaults', () => {
    expect(APP_NAME).toBe('RETRO');
    expect(EVENT_NAME).toBe('LEGEND STUDENT FESTIVAL – 2026');
    expect(INITIAL_EVENT_SETTINGS.tempEventName).toBe('RETRO');
    expect(INITIAL_EVENT_SETTINGS.officialEventTitle).toBe('LEGEND STUDENT FESTIVAL – 2026');
    expect(INITIAL_EVENT_SETTINGS.eventDate).toBe(EVENT_DATE_ISO);
    expect(INITIAL_EVENT_SETTINGS.countdownTarget).toBe(EVENT_COUNTDOWN_TARGET_IST);
  });

  it('uses the official graphic RETRO wordmark and crest logos everywhere across components and layouts', () => {
    expect(retroLogoSrc).toContain('/logos/retro-logo.png');
    expect(retroLogoSrc).toContain('/logos/retro-wordmark.png');
    expect(retroLogoSrc).not.toContain('bg-clip-text');
    expect(brandLogosSrc).toContain('RetroWordmark');
    expect(loadingScreenSrc).toContain('RetroWordmark');
    expect(brandLogosSrc).not.toContain('shadow-theme-sm');
    expect(brandLogosSrc).not.toContain('shadow-sm');
    expect(landingPageSrc).toContain('<BrandLogos variant="footer" />');
    expect(studentLayoutSrcRaw).toContain('<BrandLogos variant="compact" />');
    expect(adminLayoutSrcRaw).toContain('<BrandLogos variant="compact" />');
    expect(errorBoundarySrc).toContain('RETRO_LOGO_PATH');
    expect(errorBoundarySrc).toContain('RETRO_WORDMARK_PATH');
    expect(manifestRaw).toContain('/logos/retro-logo-192.png');
    expect(indexHtmlSrc).toContain('/logos/retro-logo-192.png');
    expect(indexHtmlSrc).toContain('/logos/retro-wordmark.png');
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

  it('uses authoritative event date 6 December 2026, 1 pair of shoes for Athletics, and removes WhatsApp group and browser notifications', () => {
    expect(dashboardSrc).not.toContain('Event Date To Be Announced');
    expect(landingPageSrc).not.toContain('Date To Be Announced');
    expect(landingPageSrc).toContain('EVENT_DATE_FULL_DISPLAY');
    expect(dashboardSrc).toContain('EVENT_DATE_FULL_DISPLAY');
    expect(firestoreLibSrc).toContain('EVENT_DATE_ISO');

    // Athletics displays finalized pair allocation without ambiguity notes
    const athletics = OFFICIAL_SPORTS.find((s) => s.id === 'athletics');
    expect(athletics?.equipmentRequirements).toBe('1 pair of shoes per participant');
    expect(athletics?.allocation?.summary).toBe('1 pair of shoes per participant');
    expect(athletics?.allocation?.confirmationRequired).toBeFalsy();

    // WhatsApp group / invite UI and links completely removed across public, student & admin settings
    for (const content of [landingPageSrc, dashboardSrc, squadHubSrc, myTeamSrc, helpersSrc]) {
      expect(content.toLowerCase()).not.toContain('whatsapp');
    }
    expect(adminSettingsSrc).not.toContain('Official WhatsApp Group Invitation Link');

    // Browser Notification UI & permission prompts completely removed
    expect(studentSettingsSrc).not.toContain('Browser Notifications');
    expect(studentSettingsSrc).not.toContain('requestPermission');
  });

  it('implements progressive svh/dvh viewport units and safe-area insets without bare min-h-screen', () => {
    expect(indexHtmlSrc).toContain('viewport-fit=cover');

    // Hero and stable utility views use svh via viewport-hero / viewport-stable
    expect(landingPageSrc).toContain('viewport-hero');
    expect(landingPageSrc).toContain('viewport-stable');
    expect(landingPageSrc).not.toContain('min-h-screen');

    // Interactive auth & authenticated shells use dvh via viewport-dynamic / viewport-auth-main
    expect(authSplitSrc).toContain('viewport-dynamic');
    expect(authSplitSrc).toContain('viewport-auth-main');
    expect(authSplitSrc).not.toContain('min-h-screen');

    expect(studentLayoutSrc).toContain('viewport-dynamic');
    expect(studentLayoutSrc).not.toContain('min-h-screen');

    expect(adminLayoutSrc).toContain('viewport-dynamic');
    expect(adminLayoutSrc).not.toContain('min-h-screen');

    expect(navbarSrc).toContain('safe-area-top');
    expect(navbarSrc).toContain('safe-area-bottom');
    expect(changeSportModalSrc).toContain('max-h-[90dvh]');
    expect(adminStudentsSrc).toContain('viewport-modal-panel');
    expect(adminTeamsSrc).toContain('viewport-modal-panel');
    expect(myTeamSrc).toContain('viewport-modal-panel');
  });

  it('enforces real-time listener error callbacks, team/QR idempotency guards, and admin retry resilience', () => {
    // Listener error propagation instead of silently clearing live data
    expect(firestoreLibSrc).toContain('onError?.(error)');
    expect(squadHubSrc).toContain('syncError');
    expect(squadHubSrc).toContain('isIndividualSport');
    expect(myTeamSrc).toContain('reloadTeamSnapshot');
    expect(myTeamSrc).toContain('resolvingReqRef');

    // QR replay-safe meal delivery & manual lookup by mobile/email
    expect(firestoreLibSrc).toContain('alreadyDelivered: true');
    expect(firestoreLibSrc).toContain('isMobileLookup');
    expect(firestoreLibSrc).toContain('isEmailLookup');
    expect(adminScannerSrc).toContain('lastProcessedRef');
    expect(adminScannerSrc).toContain('deliverLockRef');

    // Admin overview, students, teams, and settings surface recoverable retry controls
    expect(adminDashboardSrc).toContain('loadError');
    expect(adminStudentsSrc).toContain('loadError');
    expect(adminTeamsSrc).toContain('loadError');
    expect(adminSettingsSrc).toContain('loadError');

    // Clean restructured layouts without unwanted status pills or duplicate settings bloat
    expect(studentLayoutSrcRaw).toContain('min-w-0 md:hidden');
    expect(adminLayoutSrcRaw).toContain('min-w-0 md:hidden');
    expect(studentLayoutSrcRaw).not.toContain('Active Account');
    expect(studentLayoutSrcRaw).not.toContain('badge badge-gold');
    expect(adminLayoutSrcRaw).not.toContain('Access Level');
    expect(studentSettingsSrc).not.toContain('Single Active Browser Session');
    expect(studentSettingsSrc).not.toContain('Unavailable');
    expect(adminProfileSettingsSrc).not.toContain('Strict Admin Allowlist Active');
    expect(adminProfileSettingsSrc).not.toContain('Session Policy');

    // Canonical QR payload omits legacy class/department/roll leakage
    const qrPayloadJson = buildStudentQrPayload({
      uid: 'uid_abc123',
      studentQrCredentialId: 'cred_xyz789',
      studentQrHash: 'a'.repeat(64),
    });
    const parsed = JSON.parse(qrPayloadJson);
    expect(parsed).toEqual({
      ver: 2,
      kind: 'student',
      credId: 'cred_xyz789',
      uid: 'uid_abc123',
      hash: 'a'.repeat(64),
    });
  });

  it('integrates authentic Saravana Stores & owner portrait/event photographs across landing and auth split layouts', () => {
    expect(PARTNER_STORE_IMAGE.src).toBe('/partner/saravana-stores-building.jpg');
    expect(PARTNER_OWNER_PORTRAIT.src).toBe('/partner/owner-portrait.jpg');
    expect(PARTNER_CAROUSEL_SLIDES).toHaveLength(5);
    expect(PARTNER_LEADERSHIP_GALLERY).toHaveLength(3);

    const uniqueSrcs = new Set(PARTNER_CAROUSEL_SLIDES.map((s) => s.src));
    expect(uniqueSrcs).toEqual(
      new Set([
        '/partner/saravana-stores-building.jpg',
        '/partner/company-community-fleet.jpg',
        '/partner/company-outreach-grid.jpg',
        '/partner/owner-public-arrival.jpg',
        '/partner/owner-portrait.jpg',
      ])
    );

    expect(landingPageSrc).toContain('PartnerSponsorSection');
    expect(landingPageSrc).toContain('Proudly Presented With');
    expect(partnerSectionSrc).toContain('SponsorCarousel');
    expect(partnerSectionSrc).toContain('id="partner"');
    expect(partnerSectionSrc).toContain('id="leadership"');
    expect(PARTNER_COMPANY_PROFILE.branchCount).toBe(2);
    expect(PARTNER_COMPANY_PROFILE.branches.map((b) => b.id)).toEqual(['t-nagar', 'padi']);
    expect(PARTNER_COMPANY_PROFILE.officialWebsite).toBe('https://saravanastoreslegend.co.in/');
    expect(PARTNER_COMPANY_PROFILE.socials.length).toBeGreaterThanOrEqual(3);
    expect(authSplitSrc).toContain('PARTNER_STORE_IMAGE');
    expect(authSplitSrc).toContain('data-testid="auth-store-showcase"');
    expect(authSplitSrc).toContain('data-testid="auth-mobile-store-banner"');
  });

  it('uses unified Phosphor iconography, layered workspaces, and custom RetroToastCard notifications', () => {
    expect(adminLayoutSrc).toContain('admin-workspace-bg');
    expect(studentLayoutSrc).toContain('participant-workspace-bg');
    expect(tailwindConfigSrc).toContain('elevation-floating');
    expect(appTsxSrc).toContain('RetroToastCard');
    expect(appTsxSrc).not.toContain('<LoadingScreen');
    expect(appTsxSrc).not.toContain('RouteLoadingFallback');

    const baseToast = {
      id: 't1',
      duration: 3800,
      pauseDuration: 0,
      visible: true,
      dismissed: false,
      createdAt: Date.now(),
      ariaProps: { role: 'status', 'aria-live': 'polite' },
    } satisfies Partial<Toast>;

    const successHtml = renderToStaticMarkup(
      createElement(RetroToastCard, {
        t: { ...(baseToast as Toast), type: 'success', message: 'Administrator display name updated' },
      })
    );
    expect(successHtml).toContain('Confirmed');
    expect(successHtml).toContain('Administrator display name updated');
    expect(successHtml).toContain('Dismiss notification');

    const errorHtml = renderToStaticMarkup(
      createElement(RetroToastCard, {
        t: {
          ...(baseToast as Toast),
          type: 'error',
          ariaProps: { role: 'alert', 'aria-live': 'assertive' },
          message: 'Please enter a valid 10-digit Indian phone number.',
        },
      })
    );
    expect(errorHtml).toContain('Action Needed');
    expect(errorHtml).toContain('role="alert"');
  });

  it('provides a mobile bottom navbar with safe-area padding across all login portals', () => {
    expect(mobileBottomNavSrc).toContain('md:hidden fixed bottom-0');
    expect(mobileBottomNavSrc).toContain('safe-area-bottom');

    expect(studentLayoutSrc).toContain('<MobileBottomNav');
    expect(studentLayoutSrc).toContain('testId="student-mobile-bottom-nav"');
    expect(studentLayoutSrc).toContain('<BackToTop hasMobileBottomNav />');

    expect(adminLayoutSrc).toContain('<MobileBottomNav');
    expect(adminLayoutSrc).toContain('testId="admin-mobile-bottom-nav"');
    expect(adminLayoutSrc).toContain('<BackToTop hasMobileBottomNav />');

    const studentNavHtml = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: ['/profile'] },
        createElement(MobileBottomNav, {
          ariaLabel: 'Participant mobile navigation',
          layoutId: 'student-test',
          testId: 'student-mobile-bottom-nav',
          items: [
            { kind: 'link', key: '/dashboard', to: '/dashboard', label: 'Overview', icon: SquaresFour, active: false },
            { kind: 'link', key: '/sports', to: '/sports', label: 'Sports', icon: Compass, active: false },
            { kind: 'link', key: '/squads', to: '/squads', label: 'Squads', icon: UserPlus, active: false },
            { kind: 'link', key: '/my-team', to: '/my-team', label: 'My Team', icon: Users, active: false },
            { kind: 'link', key: '/profile', to: '/profile', label: 'E-Pass', icon: IdentificationCard, active: true },
          ],
        })
      )
    );
    expect(studentNavHtml).toContain('data-testid="student-mobile-bottom-nav"');
    expect(studentNavHtml).toContain('aria-current="page"');
    expect(studentNavHtml).toContain('E-Pass');

    const adminNavHtml = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: ['/admin/scanner'] },
        createElement(MobileBottomNav, {
          ariaLabel: 'Admin mobile navigation',
          layoutId: 'admin-test',
          testId: 'admin-mobile-bottom-nav',
          items: [
            { kind: 'link', key: '/admin', to: '/admin', label: 'Overview', icon: SquaresFour, active: false },
            { kind: 'link', key: '/admin/students', to: '/admin/students', label: 'Participants', icon: UsersThree, active: false },
            { kind: 'link', key: '/admin/scanner', to: '/admin/scanner', label: 'Scan QR', icon: QrCode, active: true },
            { kind: 'link', key: '/admin/teams', to: '/admin/teams', label: 'Teams', icon: Trophy, active: false },
            {
              kind: 'button',
              key: 'admin-more',
              label: 'More',
              icon: DotsThreeOutline,
              active: false,
              ariaExpanded: false,
              onClick: () => {},
            },
          ],
        })
      )
    );
    expect(adminNavHtml).toContain('data-testid="admin-mobile-bottom-nav"');
    expect(adminNavHtml).toContain('Scan QR');
    expect(adminNavHtml).toContain('aria-current="page"');
    expect(adminNavHtml).toContain('More');
  });
});
