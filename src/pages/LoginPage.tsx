import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { sendEmailVerification, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { auth } from '../lib/firebase';
import {
  claimSingleSession,
  createStudentProfileAtomically,
  getStudentEmailLockUid,
  getStudentProfile,
  isAdminUser,
} from '../lib/firestore';
import { resolvePostAuthDestination } from '../lib/authRouting';
import {
  completeStudentGoogleAuth,
  GoogleAuthError,
  signInWithGoogle,
} from '../lib/googleAuth';
import { discoverNameFromGoogleUser } from '../lib/savedAccounts';
import { useAppStore } from '../store/appStore';
import {
  normalizeEmail,
  validateAuthorizedEmail,
} from '../utils/helpers';
import { RETRO_OFFICIAL_IDENTITY } from '../data/officialProgramme';
import {
  SignIn as LogIn,
  Eye,
  EyeSlash as EyeOff,
  SpinnerGap as Loader2,
  ArrowsClockwise as RefreshCw,
} from '@phosphor-icons/react';
import GoogleIcon from '../components/ui/GoogleIcon';
import AuthConfigAlert from '../components/ui/AuthConfigAlert';

export default function LoginPage() {
  const navigate = useNavigate();
  const {
    user,
    studentProfile,
    isAdmin,
    isLoading,
    profileFetchError,
    setAuthSession,
    eventSettings,
  } = useAppStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [authConfigError, setAuthConfigError] = useState<string | null>(null);
  const [retryingProfile, setRetryingProfile] = useState(false);

  useEffect(() => {
    const dest = resolvePostAuthDestination({
      isLoading,
      isBusy: loading,
      hasUser: Boolean(user),
      isAdmin,
      studentProfile,
      profileFetchError,
    });
    if (dest === '/admin' || dest === '/dashboard') {
      navigate(dest, { replace: true });
    }
  }, [loading, isLoading, user, isAdmin, studentProfile, profileFetchError, navigate]);

  const handleRetryProfileVerification = async () => {
    if (!user) return;
    setRetryingProfile(true);
    setAuthConfigError(null);
    try {
      const [adminStatus, profile] = await Promise.all([
        isAdminUser(user.uid, false, user.email).catch(() => false),
        getStudentProfile(user.uid, user.email),
      ]);
      setAuthSession({
        user,
        isAdmin: adminStatus,
        studentProfile: profile,
        profileFetchError: false,
        isLoading: false,
      });
      if (adminStatus) {
        navigate('/admin', { replace: true });
      } else if (profile) {
        navigate('/dashboard', { replace: true });
      } else if (user.email) {
        const cleanEmail = normalizeEmail(user.email);
        const fallbackName = discoverNameFromGoogleUser(user.displayName, cleanEmail);
        await createStudentProfileAtomically(user.uid, {
          name: fallbackName,
          email: cleanEmail,
          mobile: '',
          selectedSport: '',
        }).catch(() => {});
        const provisioned = await getStudentProfile(user.uid, cleanEmail).catch(() => null);
        if (provisioned) {
          setAuthSession({
            user,
            isAdmin: false,
            studentProfile: provisioned,
            profileFetchError: false,
            isLoading: false,
          });
          navigate('/dashboard', { replace: true });
        } else {
          navigate('/register', { replace: true });
        }
      } else {
        navigate('/register', { replace: true });
      }
    } catch {
      setAuthConfigError('Still unable to reach the database. Please check your connection and try again.');
    } finally {
      setRetryingProfile(false);
    }
  };

  const emailPasswordEnabled = eventSettings?.emailPasswordAuthEnabled ?? true;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthConfigError(null);
    if (!emailPasswordEnabled) {
      setAuthConfigError('Email/password login is currently disabled. Please use Google Sign-In.');
      return;
    }
    if (!email.trim() || !password) {
      setAuthConfigError('Please enter your email and password.');
      return;
    }
    setLoading(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      const adminStatus = await isAdminUser(cred.user.uid, false, cred.user.email || email.trim()).catch(() => false);

      if (!adminStatus && !cred.user.emailVerified) {
        void sendEmailVerification(cred.user).catch(() => {});
      }

      let profile = null;
      try {
        profile = await getStudentProfile(cred.user.uid, cred.user.email || email.trim());
        if (!profile && !adminStatus) {
          const accountEmailCheck = normalizeEmail(cred.user.email || email.trim());
          const lockUid = await getStudentEmailLockUid(accountEmailCheck).catch(() => null);
          if (lockUid && lockUid === cred.user.uid) {
            profile = await getStudentProfile(cred.user.uid, accountEmailCheck);
          } else if (lockUid && lockUid !== cred.user.uid) {
            profile = await getStudentProfile(lockUid, accountEmailCheck).catch(() => null);
          }
        }
      } catch {
        setAuthSession({
          user: cred.user,
          isAdmin: adminStatus,
          studentProfile: null,
          profileFetchError: true,
          isLoading: false,
        });
        setAuthConfigError(
          'Your login succeeded, but we could not load your database profile right now. Please retry.'
        );
        return;
      }

      await claimSingleSession(cred.user.uid).catch(() => {});
      setAuthSession({
        user: cred.user,
        isAdmin: adminStatus,
        studentProfile: profile,
        profileFetchError: false,
        isLoading: false,
      });
      if (adminStatus) {
        navigate('/admin', { replace: true });
      } else if (profile) {
        navigate('/dashboard', { replace: true });
      } else if (cred.user.email) {
        const cleanEmail = normalizeEmail(cred.user.email);
        const fallbackName = discoverNameFromGoogleUser(cred.user.displayName, cleanEmail);
        await createStudentProfileAtomically(cred.user.uid, {
          name: fallbackName,
          email: cleanEmail,
          mobile: '',
          selectedSport: '',
        }).catch(() => {});
        const provisioned = await getStudentProfile(cred.user.uid, cleanEmail).catch(() => null);
        if (provisioned) {
          setAuthSession({
            user: cred.user,
            isAdmin: false,
            studentProfile: provisioned,
            profileFetchError: false,
            isLoading: false,
          });
          navigate('/dashboard', { replace: true });
        } else {
          navigate('/register', { replace: true });
        }
      } else {
        navigate('/register', { replace: true });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      if (
        msg.includes('invalid-credential') ||
        msg.includes('wrong-password') ||
        msg.includes('user-not-found')
      ) {
        setAuthConfigError('Invalid email or password.');
      } else {
        setAuthConfigError('Sign in failed. Please check your credentials.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async (loginHint?: string) => {
    setLoading(true);
    setAuthConfigError(null);
    try {
      const outcome = await signInWithGoogle('student_login', {
        loginHint,
      });
      if (outcome.status !== 'success') {
        return;
      }

      const res = await completeStudentGoogleAuth(outcome.credential.user, {
        mode: 'login',
        fallbackSettings: eventSettings,
      });

      if (res.adminStatus) {
        setAuthSession({
          user: outcome.credential.user,
          isAdmin: true,
          studentProfile: null,
          profileFetchError: false,
          isLoading: false,
        });
        navigate('/admin', { replace: true });
      } else if (res.profile) {
        setAuthSession({
          user: outcome.credential.user,
          isAdmin: false,
          studentProfile: res.profile,
          profileFetchError: false,
          isLoading: false,
        });
        navigate('/dashboard', { replace: true });
      } else if (!res.profileVerified) {
        setAuthSession({
          user: outcome.credential.user,
          isAdmin: false,
          studentProfile: null,
          profileFetchError: true,
          isLoading: false,
        });
        setAuthConfigError(
          res.firestoreWarning ||
            'Could not verify your participant profile in the database. Please try again.'
        );
      } else {
        setAuthSession({
          user: outcome.credential.user,
          isAdmin: false,
          studentProfile: null,
          profileFetchError: false,
          isLoading: false,
        });
        navigate('/register', { replace: true });
      }
    } catch (err: unknown) {
      if (err instanceof GoogleAuthError) {
        setAuthConfigError(err.message);
      } else {
        const msg = err instanceof Error ? err.message : 'Google sign-in failed';
        if (msg) {
          setAuthConfigError(msg);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const emailIsValid = email.trim().includes('@')
    ? validateAuthorizedEmail(email.trim())
    : null;

  return (
    <div className="rounded-[30px]">
      <div className="relative overflow-hidden rounded-[30px] card-featured p-5 sm:p-6">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-brand via-brand-light to-brand-amber" />
        <div className="mb-4 text-center">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-brand-ink mb-1.5">
            {RETRO_OFFICIAL_IDENTITY.primaryBrand} · Portal Sign-In
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-charcoal uppercase leading-tight">
            Sign In
          </h1>
          <p className="text-charcoal-muted text-xs sm:text-sm mt-1">
            Sign in with any registered email address or authorized admin account
          </p>
        </div>

        {!isLoading && !profileFetchError && user && !isAdmin && !studentProfile && (
          <div className="mb-4 p-3.5 rounded-2xl bg-brand-highlight border border-brand/35 space-y-2.5">
            <div className="text-xs text-charcoal leading-relaxed">
              Signed in as <strong className="text-brand-ink break-all">{user.email}</strong>. No profile is saved in the database for this email yet.
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => navigate('/register')}
                className="btn-primary text-xs py-2 px-3.5 rounded-xl flex-1 whitespace-nowrap"
              >
                Finish One-Time Setup
              </button>
              <button
                type="button"
                onClick={() => void signOut(auth)}
                className="btn-secondary text-xs py-2 px-3.5 rounded-xl whitespace-nowrap"
              >
                Switch Account
              </button>
            </div>
          </div>
        )}

        {emailPasswordEnabled && (
          <form onSubmit={handleLogin} className="space-y-3.5">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="label mb-0">Email Address</label>
                {emailIsValid !== null && (
                  <span
                    className={`text-[10px] font-semibold uppercase tracking-wider ${
                      emailIsValid ? 'text-success' : 'text-gold-ink'
                    }`}
                  >
                    {emailIsValid ? '✓ Valid Email' : 'Check Email Format'}
                  </span>
                )}
              </div>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="input-field rounded-2xl py-2.5"
                placeholder="you@example.com"
              />
            </div>
            <div>
              <label className="label">Password</label>
              <div className="relative">
                <input
                  type={showPwd ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input-field rounded-2xl py-2.5 pr-10"
                  placeholder="Enter your password"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd(!showPwd)}
                  aria-label={showPwd ? 'Hide password' : 'Show password'}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-charcoal-muted hover:text-forest transition-colors"
                >
                  {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button type="submit" disabled={loading} className="btn-primary w-full py-3 rounded-2xl">
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        )}

        {emailPasswordEnabled && (
          <div className="relative flex items-center gap-3 my-4">
            <div className="flex-1 h-px bg-stone" />
            <span className="text-charcoal-muted text-[11px] uppercase tracking-wider">or</span>
            <div className="flex-1 h-px bg-stone" />
          </div>
        )}

        <button
          type="button"
          onClick={() => void handleGoogleLogin()}
          disabled={loading}
          className="w-full bg-cream-elevated hover:bg-brand-highlight border border-stone-dark hover:border-brand rounded-2xl px-4 py-3 text-charcoal text-sm font-semibold flex items-center justify-center gap-3 transition-colors disabled:opacity-50 shadow-theme-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          <GoogleIcon className="w-5 h-5" />
          Continue with Google
        </button>

        <AuthConfigAlert message={authConfigError} />

        {profileFetchError && user && (
          <div className="mt-3 p-3.5 rounded-2xl bg-cream border border-stone-dark flex items-center justify-between gap-3">
            <div className="text-xs text-charcoal">
              Signed in as <strong className="text-forest">{user.email}</strong>. Tap retry to load your profile.
            </div>
            <button
              type="button"
              onClick={() => void handleRetryProfileVerification()}
              disabled={retryingProfile}
              className="btn-primary text-xs px-3 py-1.5 rounded-xl flex-shrink-0"
            >
              {retryingProfile ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              Retry
            </button>
          </div>
        )}

        <div className="mt-4 pt-3.5 text-center border-t border-stone">
          <div className="text-charcoal-muted text-xs sm:text-sm">
            New to {RETRO_OFFICIAL_IDENTITY.primaryBrand}?{' '}
            <Link to="/register" className="text-brand-ink hover:text-brand underline underline-offset-4 transition-colors font-semibold">
              Register here
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
