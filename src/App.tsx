import React, { Suspense, lazy, useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { SpinnerGap, WifiSlash } from '@phosphor-icons/react';
import { Toaster } from 'react-hot-toast';
import { auth } from './lib/firebase';
import {
  claimSingleSession,
  clearLocalSessionId,
  getEventSettings,
  getAllSports,
  getLocalSessionId,
  getStudentProfile,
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
  clearSavedAccounts,
} from './lib/savedAccounts';
import {
  useAppStore,
  INITIAL_EVENT_SETTINGS,
  INITIAL_SPORTS,
  type StudentProfile,
} from './store/appStore';
import { scrollPortalToTop } from './utils/helpers';
import IntroCurtain from './components/layout/IntroCurtain';
import RetroToastCard from './components/ui/RetroToastCard';
import LandingPage from './pages/LandingPage';

function RouteLoadingFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading view"
      className="viewport-dynamic bg-cream flex items-center justify-center p-6"
    >
      <div className="flex flex-col items-center gap-2.5 text-charcoal-muted">
        <SpinnerGap className="w-7 h-7 animate-spin text-brand" />
      </div>
    </div>
  );
}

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
  const { user, studentProfile, isAdmin, isLoading, profileFetchError } = useAppStore();
  if (isLoading) return <RouteLoadingFallback />;
  if (!user) return <Navigate to="/login" replace />;
  if (isAdmin && !studentProfile) return <Navigate to="/admin" replace />;
  if (!studentProfile && profileFetchError) return <Navigate to="/login" replace />;
  if (!studentProfile) return <Navigate to="/register" replace />;
  return <>{children}</>;
}

function ProtectedAdminRoute({ children }: { children: React.ReactNode }) {
  const { user, isAdmin, isLoading } = useAppStore();
  if (isLoading) return <RouteLoadingFallback />;
  if (!user) return <Navigate to="/login" replace />;
  if (!isAdmin) return <Navigate to="/access-denied" replace />;
  return <>{children}</>;
}

function PublicOnlyRoute({ children }: { children: React.ReactNode }) {
  const { user, studentProfile, isAdmin, isLoading } = useAppStore();
  if (!isLoading && user && isAdmin) return <Navigate to="/admin" replace />;
  if (!isLoading && user && studentProfile) return <Navigate to="/dashboard" replace />;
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
    setStudentProfile,
    setEventSettings,
    setSports,
    setIsAdmin,
    setIsLoading,
    setProfileFetchError,
    setAuthSession,
  } = useAppStore();
  const [isOffline, setIsOffline] = useState(
    () => typeof navigator !== 'undefined' && navigator.onLine === false
  );

  useEffect(() => {
    const handleOffline = () => setIsOffline(true);
    const handleOnline = () => {
      setIsOffline(false);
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
    clearSavedAccounts();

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
          setProfileFetchError(false);
        } else if (!outcome.profileVerified) {
          setProfileFetchError(true);
        }
      } catch {
        // Redirect auth errors are surfaced cleanly when user re-attempts sign-in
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
          try {
            await currentUser.reload();
          } catch (reloadErr: unknown) {
            const reloadCode =
              reloadErr &&
              typeof reloadErr === 'object' &&
              'code' in reloadErr &&
              typeof reloadErr.code === 'string'
                ? reloadErr.code
                : '';
            if (
              reloadCode === 'auth/user-not-found' ||
              reloadCode === 'auth/user-disabled' ||
              reloadCode === 'auth/user-token-expired' ||
              reloadCode === 'auth/invalid-user-token'
            ) {
              clearLocalSessionId(currentUser.uid);
              await signOut(auth).catch(() => {});
              if (!active) return;
              setAuthSession({
                user: null,
                isAdmin: false,
                studentProfile: null,
                profileFetchError: false,
                isLoading: false,
              });
              return;
            }
          }
          if (!active) return;

          const adminStatus = await isAdminUser(currentUser.uid, false, currentUser.email).catch(() => false);
          if (!active) return;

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
            setAuthSession({
              user: null,
              isAdmin: false,
              studentProfile: null,
              profileFetchError: false,
              isLoading: false,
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

          let initialProfile: StudentProfile | null = null;
          let profileFetchFailed = false;
          const currentStore = useAppStore.getState();
          try {
            initialProfile = await getStudentProfile(currentUser.uid, currentUser.email);
          } catch {
            profileFetchFailed = true;
            if (currentStore.user?.uid === currentUser.uid && currentStore.studentProfile) {
              initialProfile = currentStore.studentProfile;
            }
          }
          if (!active) return;

          setAuthSession({
            user: currentUser,
            isAdmin: adminStatus,
            studentProfile: initialProfile,
            profileFetchError: profileFetchFailed && !initialProfile,
            isLoading: false,
          });

          const profileDocUid = initialProfile?.uid || currentUser.uid;
          unsubProfile = subscribeStudentProfile(
            profileDocUid,
            (profile) => {
              setStudentProfile(profile);
              setProfileFetchError(false);
            },
            () => {
              if (!useAppStore.getState().studentProfile) {
                setProfileFetchError(true);
              }
            }
          );
        } catch {
          setIsLoading(false);
        }
      } else {
        setAuthSession({
          user: null,
          isAdmin: false,
          studentProfile: null,
          profileFetchError: false,
          isLoading: false,
        });
      }
    });

    return () => {
      active = false;
      unsubscribeAuth();
      if (unsubProfile) unsubProfile();
      if (unsubSession) unsubSession();
      if (unsubWakeCheck) unsubWakeCheck();
    };
  }, [setAuthSession, setStudentProfile, setEventSettings, setSports, setIsAdmin, setIsLoading, setProfileFetchError]);

  return (
    <BrowserRouter>
      <ScrollToTopOnRouteChange />
      {isOffline && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-4 left-1/2 -translate-x-1/2 z-[60] px-4 py-2 rounded-full bg-terracotta text-white text-xs font-semibold shadow-lg inline-flex items-center gap-2 border border-white/25"
        >
          <WifiSlash className="w-3.5 h-3.5" />
          Offline — reconnecting to live RETRO portal...
        </div>
      )}
      <IntroCurtain />
      <Toaster
        position="top-center"
        gutter={10}
        containerStyle={{
          top: 'calc(14px + env(safe-area-inset-top, 0px))',
        }}
        toastOptions={{
          duration: 3800,
        }}
      >
        {(t) => <RetroToastCard t={t} />}
      </Toaster>
      <Suspense fallback={<RouteLoadingFallback />}>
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
                <MyTeamPage />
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
