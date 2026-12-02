import React, { Suspense, lazy, useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { WifiOff } from 'lucide-react';
import toast, { Toaster } from 'react-hot-toast';
import { auth } from './lib/firebase';
import {
  claimSingleSession,
  clearLocalSessionId,
  getEventSettings,
  getAllSports,
  getLocalSessionId,
  isAdminUser,
  subscribeSingleSession,
  subscribeStudentProfile,
  verifySingleSessionOnServer,
} from './lib/firestore';
import {
  completeStudentGoogleAuth,
  consumeGoogleRedirectResult,
} from './lib/googleAuth';
import {
  discoverDepartmentFromEmail,
  discoverNameFromGoogleUser,
  upsertSavedAccount,
} from './lib/savedAccounts';
import {
  DEFAULT_AUTHORIZED_DOMAINS,
  useAppStore,
  INITIAL_EVENT_SETTINGS,
  INITIAL_SPORTS,
} from './store/appStore';
import { formatAuthorizedDomainsLabel, scrollPortalToTop, validateAuthorizedEmail } from './utils/helpers';
import LoadingScreen from './components/ui/LoadingScreen';
import IntroOverlay from './components/ui/IntroOverlay';
import LandingPage from './pages/LandingPage';

// Lazy-loaded portal routes for fast mobile initial paint
const AuthSplitLayout = lazy(() => import('./components/auth/AuthSplitShell'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const StudentDashboard = lazy(() => import('./pages/student/Dashboard'));
const StudentSports = lazy(() => import('./pages/student/StudentSports'));
const StudentSettings = lazy(() => import('./pages/student/StudentSettings'));
const StudentProfilePage = lazy(() => import('./pages/student/StudentProfilePage'));
const SquadHub = lazy(() => import('./pages/student/SquadHub'));
const MyTeamPage = lazy(() => import('./pages/student/MyTeam'));
const TeamQRPage = lazy(() => import('./pages/student/TeamQR'));
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'));
const AdminSports = lazy(() => import('./pages/admin/AdminSports'));
const AdminStudents = lazy(() => import('./pages/admin/AdminStudents'));
const AdminTeams = lazy(() => import('./pages/admin/AdminTeams'));
const AdminQRScanner = lazy(() => import('./pages/admin/AdminQRScanner'));
const AdminSettings = lazy(() => import('./pages/admin/AdminSettings'));
const AdminProfileSettings = lazy(() => import('./pages/admin/AdminProfileSettings'));
const AdminReports = lazy(() => import('./pages/admin/AdminReports'));
const NotFound = lazy(() => import('./pages/NotFound'));
const AccessDenied = lazy(() => import('./pages/AccessDenied'));

function ProtectedStudentRoute({ children }: { children: React.ReactNode }) {
  const { user, studentProfile, isAdmin, isLoading } = useAppStore();
  if (isLoading) return <LoadingScreen />;
  if (!user) return <Navigate to="/login" replace />;
  if (isAdmin && !studentProfile) return <Navigate to="/admin" replace />;
  if (!studentProfile) return <Navigate to="/register" replace />;
  return <>{children}</>;
}

function ProtectedAdminRoute({ children }: { children: React.ReactNode }) {
  const { user, isAdmin, isLoading } = useAppStore();
  if (isLoading) return <LoadingScreen />;
  if (!user) return <Navigate to="/login" replace />;
  if (!isAdmin) return <Navigate to="/access-denied" replace />;
  return <>{children}</>;
}

function PublicOnlyRoute({ children }: { children: React.ReactNode }) {
  const { user, studentProfile, isAdmin } = useAppStore();
  if (user && isAdmin) return <Navigate to="/admin" replace />;
  if (user && studentProfile) return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}

function ScrollToTopOnRouteChange() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (pathname === '/' && hash) return;
    scrollPortalToTop();
  }, [pathname, hash]);
  return null;
}

export default function App() {
  const {
    setUser,
    setStudentProfile,
    setEventSettings,
    setSports,
    setIsAdmin,
    setIsLoading,
  } = useAppStore();
  const [isOffline, setIsOffline] = useState(
    () => typeof navigator !== 'undefined' && navigator.onLine === false
  );

  useEffect(() => {
    const handleOffline = () => setIsOffline(true);
    const handleOnline = () => {
      setIsOffline(false);
      toast.success('Back online — live sync resumed');
    };
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  useEffect(() => {
    let active = true;

    const initData = async () => {
      try {
        const [settings, sports] = await Promise.all([getEventSettings(), getAllSports()]);
        if (!active) return;
        setEventSettings(settings);
        setSports(sports.length > 0 ? sports : INITIAL_SPORTS);
      } catch {
        if (!active) return;
        setEventSettings(INITIAL_EVENT_SETTINGS);
        setSports(INITIAL_SPORTS);
      }
    };

    initData();

    const handleRedirect = async () => {
      const res = await consumeGoogleRedirectResult();
      if (!active) return;
      if (res.errorMessage) {
        toast.error(res.errorMessage, { duration: 7000 });
        return;
      }
      if (!res.credential?.user) return;

      try {
        const outcome = await completeStudentGoogleAuth(res.credential.user, {
          mode: res.intent === 'student_register' ? 'register' : 'login',
          fallbackSettings: useAppStore.getState().eventSettings,
        });
        if (!active) return;
        setIsAdmin(outcome.adminStatus);
        if (outcome.profile) {
          setStudentProfile(outcome.profile);
        }
        const photoURL = res.credential.user.photoURL || undefined;
        if (outcome.adminStatus) {
          upsertSavedAccount({
            email: outcome.email,
            displayName: outcome.displayName || 'Authorized Admin',
            photoURL,
            provider: 'google',
            accountType: 'admin',
          });
        } else if (outcome.profile) {
          upsertSavedAccount({
            email: outcome.profile.email || outcome.email,
            displayName:
              outcome.profile.name || discoverNameFromGoogleUser(outcome.displayName, outcome.email),
            photoURL,
            provider: 'google',
            accountType: 'student',
          });
        } else {
          const discoveredName = discoverNameFromGoogleUser(outcome.displayName, outcome.email);
          const discoveredDept = discoverDepartmentFromEmail(outcome.email);
          upsertSavedAccount({
            email: outcome.email,
            displayName: discoveredName,
            photoURL,
            provider: 'google',
            accountType: 'pending',
          });
          try {
            sessionStorage.setItem(
              'uba_pending_reg_draft_v1',
              JSON.stringify({
                email: outcome.email.toLowerCase(),
                name: discoveredName,
                department: discoveredDept || '',
              })
            );
          } catch {
            // Ignore storage errors
          }
        }
        if (outcome.firestoreWarning) {
          toast.error(outcome.firestoreWarning, { duration: 6000 });
        } else if (outcome.adminStatus) {
          toast.success('Signed in as Administrator');
        } else if (outcome.profile) {
          toast.success('Signed in with Google');
        } else {
          toast.success('New Google account discovered & saved! Complete your details to continue.');
        }
      } catch (err: unknown) {
        if (err instanceof Error && err.message) {
          toast.error(err.message, { duration: 6000 });
        }
      }
    };

    const redirectTask = handleRedirect();

    let unsubProfile: (() => void) | null = null;
    let unsubSession: (() => void) | null = null;
    let unsubWakeCheck: (() => void) | null = null;

    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      if (unsubProfile) {
        unsubProfile();
        unsubProfile = null;
      }
      if (unsubSession) {
        unsubSession();
        unsubSession = null;
      }
      if (unsubWakeCheck) {
        unsubWakeCheck();
        unsubWakeCheck = null;
      }

      await redirectTask;
      if (!active) return;
      const currentUser = auth.currentUser;

      if (currentUser && user && currentUser.uid === user.uid) {
        try {
          const adminStatus = await isAdminUser(currentUser.uid).catch(() => false);
          if (!active) return;

          const settings = useAppStore.getState().eventSettings;
          const liveDomains = settings?.authorizedDomains?.length
            ? settings.authorizedDomains
            : DEFAULT_AUTHORIZED_DOMAINS;

          if (!adminStatus && !validateAuthorizedEmail(currentUser.email || '', liveDomains)) {
            clearLocalSessionId(currentUser.uid);
            await signOut(auth).catch(() => {});
            if (!active) return;
            setUser(null);
            setStudentProfile(null);
            setIsAdmin(false);
            setIsLoading(false);
            toast.error(
              `Only official college accounts (${formatAuthorizedDomainsLabel(liveDomains)}) are permitted.`,
              { duration: 6000 }
            );
            return;
          }

          if (!getLocalSessionId(currentUser.uid)) {
            await claimSingleSession(currentUser.uid).catch(() => {});
            if (!active) return;
          }

          let conflictHandled = false;
          const handleSessionConflict = () => {
            if (!active || conflictHandled) return;
            conflictHandled = true;
            clearLocalSessionId(currentUser.uid);
            void signOut(auth).catch(() => {});
            setUser(null);
            setStudentProfile(null);
            setIsAdmin(false);
            toast.error('Signed out because your account logged in on another device.', {
              duration: 7000,
            });
          };

          unsubSession = subscribeSingleSession(currentUser.uid, handleSessionConflict);

          let lastWakeCheckAt = 0;
          const checkSessionOnWake = () => {
            if (!active || conflictHandled) return;
            if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
            const now = Date.now();
            if (now - lastWakeCheckAt < 15_000) return;
            lastWakeCheckAt = now;
            void verifySingleSessionOnServer(currentUser.uid).then((stillValid) => {
              if (!stillValid) handleSessionConflict();
            });
          };

          window.addEventListener('focus', checkSessionOnWake);
          window.addEventListener('online', checkSessionOnWake);
          document.addEventListener('visibilitychange', checkSessionOnWake);
          unsubWakeCheck = () => {
            window.removeEventListener('focus', checkSessionOnWake);
            window.removeEventListener('online', checkSessionOnWake);
            document.removeEventListener('visibilitychange', checkSessionOnWake);
          };

          setUser(currentUser);
          setIsAdmin(adminStatus);
          unsubProfile = subscribeStudentProfile(currentUser.uid, (profile) => {
            setStudentProfile(profile);
            setIsLoading(false);
          });
        } catch {
          setIsLoading(false);
        }
      } else {
        setUser(null);
        setStudentProfile(null);
        setIsAdmin(false);
        setIsLoading(false);
      }
    });

    return () => {
      active = false;
      unsubscribeAuth();
      if (unsubProfile) unsubProfile();
      if (unsubSession) unsubSession();
      if (unsubWakeCheck) unsubWakeCheck();
    };
  }, [setUser, setStudentProfile, setEventSettings, setSports, setIsAdmin, setIsLoading]);

  return (
    <BrowserRouter>
      <ScrollToTopOnRouteChange />
      {isOffline && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-4 left-1/2 -translate-x-1/2 z-[60] px-4 py-2 rounded-full bg-terracotta text-white text-xs font-semibold shadow-lg inline-flex items-center gap-2 border border-white/25"
        >
          <WifiOff className="w-3.5 h-3.5" />
          Offline — reconnecting to live UBA portal...
        </div>
      )}
      <IntroOverlay />
      <Toaster
        position="top-right"
        toastOptions={{
          style: {
            background: '#FAF4E6',
            color: '#26352D',
            border: '1px solid #C69A45',
            boxShadow: '0 10px 25px -5px rgba(23, 63, 50, 0.14)',
          },
          success: { iconTheme: { primary: '#1F6B43', secondary: '#FAF4E6' } },
          error: { iconTheme: { primary: '#A64B35', secondary: '#FAF4E6' } },
        }}
      />
      <Suspense fallback={<LoadingScreen />}>
        <Routes>
          {/* Public — instant render without auth blocking */}
          <Route path="/" element={<LandingPage />} />
          <Route
            element={
              <PublicOnlyRoute>
                <AuthSplitLayout />
              </PublicOnlyRoute>
            }
          >
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/login" element={<LoginPage />} />
          </Route>

          {/* Student Portal */}
          <Route
            path="/dashboard"
            element={
              <ProtectedStudentRoute>
                <StudentDashboard />
              </ProtectedStudentRoute>
            }
          />
          <Route
            path="/sports"
            element={
              <ProtectedStudentRoute>
                <StudentSports />
              </ProtectedStudentRoute>
            }
          />
          <Route
            path="/settings"
            element={
              <ProtectedStudentRoute>
                <StudentSettings />
              </ProtectedStudentRoute>
            }
          />
          <Route
            path="/profile"
            element={
              <ProtectedStudentRoute>
                <StudentProfilePage />
              </ProtectedStudentRoute>
            }
          />
          <Route
            path="/squads"
            element={
              <ProtectedStudentRoute>
                <SquadHub />
              </ProtectedStudentRoute>
            }
          />
          <Route
            path="/create-team"
            element={
              <ProtectedStudentRoute>
                <SquadHub />
              </ProtectedStudentRoute>
            }
          />
          <Route
            path="/join-team"
            element={
              <ProtectedStudentRoute>
                <SquadHub />
              </ProtectedStudentRoute>
            }
          />
          <Route
            path="/my-team"
            element={
              <ProtectedStudentRoute>
                <MyTeamPage />
              </ProtectedStudentRoute>
            }
          />
          <Route
            path="/team-qr"
            element={
              <ProtectedStudentRoute>
                <TeamQRPage />
              </ProtectedStudentRoute>
            }
          />

          {/* Admin Portal */}
          <Route path="/admin/login" element={<Navigate to="/login" replace />} />
          <Route
            path="/admin"
            element={
              <ProtectedAdminRoute>
                <AdminDashboard />
              </ProtectedAdminRoute>
            }
          />
          <Route
            path="/admin/sports"
            element={
              <ProtectedAdminRoute>
                <AdminSports />
              </ProtectedAdminRoute>
            }
          />
          <Route
            path="/admin/students"
            element={
              <ProtectedAdminRoute>
                <AdminStudents />
              </ProtectedAdminRoute>
            }
          />
          <Route
            path="/admin/teams"
            element={
              <ProtectedAdminRoute>
                <AdminTeams />
              </ProtectedAdminRoute>
            }
          />
          <Route
            path="/admin/scanner"
            element={
              <ProtectedAdminRoute>
                <AdminQRScanner />
              </ProtectedAdminRoute>
            }
          />
          <Route
            path="/admin/reports"
            element={
              <ProtectedAdminRoute>
                <AdminReports />
              </ProtectedAdminRoute>
            }
          />
          <Route
            path="/admin/settings"
            element={
              <ProtectedAdminRoute>
                <AdminSettings />
              </ProtectedAdminRoute>
            }
          />
          <Route
            path="/admin/profile"
            element={
              <ProtectedAdminRoute>
                <AdminProfileSettings />
              </ProtectedAdminRoute>
            }
          />

          {/* Error & Access Control */}
          <Route path="/access-denied" element={<AccessDenied />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
