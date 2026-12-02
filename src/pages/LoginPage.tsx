import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { sendEmailVerification, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { auth } from '../lib/firebase';
import {
  claimSingleSession,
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
import {
  discoverDepartmentFromEmail,
  discoverNameFromGoogleUser,
  getSavedAccounts,
  removeSavedAccount,
  upsertSavedAccount,
  type SavedAccountEntry,
} from '../lib/savedAccounts';
import {
  DEFAULT_AUTHORIZED_DOMAINS,
  useAppStore,
} from '../store/appStore';
import {
  formatAuthorizedDomainsLabel,
  getDisplayEventTitle,
  normalizeEmail,
  validateAuthorizedEmail,
} from '../utils/helpers';
import { LogIn, Eye, EyeOff, Loader2, X, Shield, UserCheck, RefreshCw, KeyRound, GraduationCap } from 'lucide-react';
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
  const [savedAccounts, setSavedAccounts] = useState<SavedAccountEntry[]>(() => getSavedAccounts());
  const passwordInputRef = useRef<HTMLInputElement | null>(null);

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
      } else {
        navigate('/register', { replace: true });
      }
    } catch {
      setAuthConfigError('Still unable to reach the database. Please check your connection and try again.');
    } finally {
      setRetryingProfile(false);
    }
  };

  const allowedDomains = eventSettings?.authorizedDomains?.length
    ? eventSettings.authorizedDomains
    : DEFAULT_AUTHORIZED_DOMAINS;
  const emailPasswordEnabled = eventSettings?.emailPasswordAuthEnabled ?? true;
  const { title: eventTitle } = getDisplayEventTitle(eventSettings);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthConfigError(null);
    if (!emailPasswordEnabled) {
      setAuthConfigError('Email/password login is currently disabled. Please use College Google Sign-In.');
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
      if (!adminStatus && !validateAuthorizedEmail(cred.user.email || email.trim(), allowedDomains)) {
        await signOut(auth).catch(() => {});
        const domainMsg = `Only official RIT college emails (${formatAuthorizedDomainsLabel(allowedDomains)}) are permitted.`;
        setAuthConfigError(domainMsg);
        return;
      }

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
      const accountEmail = normalizeEmail(cred.user.email || email.trim());
      setSavedAccounts(
        upsertSavedAccount({
          email: accountEmail,
          displayName: adminStatus
            ? cred.user.displayName || 'Authorized Admin'
            : profile?.name || discoverNameFromGoogleUser(cred.user.displayName, accountEmail),
          photoURL: cred.user.photoURL || undefined,
          provider: 'password',
          accountType: adminStatus ? 'admin' : profile ? 'student' : 'pending',
        })
      );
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
        authorizedDomains: allowedDomains,
        restrictToCollegeDomain: false,
        loginHint,
      });
      if (outcome.status !== 'success') {
        return;
      }

      const res = await completeStudentGoogleAuth(outcome.credential.user, {
        mode: 'login',
        fallbackSettings: eventSettings,
      });

      const photoURL = outcome.credential.user.photoURL || undefined;
      if (res.adminStatus) {
        setSavedAccounts(
          upsertSavedAccount({
            email: res.email,
            displayName: res.displayName || 'Authorized Admin',
            photoURL,
            provider: 'google',
            accountType: 'admin',
          })
        );
        setAuthSession({
          user: outcome.credential.user,
          isAdmin: true,
          studentProfile: null,
          profileFetchError: false,
          isLoading: false,
        });
        navigate('/admin', { replace: true });
      } else if (res.profile) {
        setSavedAccounts(
          upsertSavedAccount({
            email: res.profile.email || res.email,
            displayName: res.profile.name || discoverNameFromGoogleUser(res.displayName, res.email),
            photoURL,
            provider: 'google',
            accountType: 'student',
          })
        );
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
            'Could not verify your student profile in the database. Please try again.'
        );
      } else {
        const discoveredName = discoverNameFromGoogleUser(res.displayName, res.email);
        const discoveredDept = discoverDepartmentFromEmail(res.email);
        setSavedAccounts(
          upsertSavedAccount({
            email: res.email,
            displayName: discoveredName,
            photoURL,
            provider: 'google',
            accountType: 'pending',
          })
        );
        try {
          sessionStorage.setItem(
            'uba_pending_reg_draft_v1',
            JSON.stringify({
              email: normalizeEmail(res.email),
              name: discoveredName,
              department: discoveredDept || '',
            })
          );
        } catch {
          // Ignore storage errors
        }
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

  const emailMatchesDomain = email.trim().includes('@')
    ? validateAuthorizedEmail(email.trim(), allowedDomains)
    : null;

  return (
    <div className="rounded-[34px]">
      <div className="rounded-[34px] bg-cream-surface border border-stone p-5 sm:p-6 shadow-xl shadow-charcoal/10">
        <div className="mb-4 text-center">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-forest/10 border border-forest/20 text-[10px] font-bold uppercase tracking-widest text-forest mb-2">
            <GraduationCap className="w-3.5 h-3.5 text-gold-ink" /> Official Portal Sign-In
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-forest uppercase leading-tight">
            Sign In
          </h1>
          <p className="text-charcoal-muted text-xs sm:text-sm mt-1">
            Use your <span className="text-forest font-semibold">@{allowedDomains[0]}</span> or authorized admin account
          </p>
        </div>

        {!isLoading && !profileFetchError && user && !isAdmin && !studentProfile && (
          <div className="mb-4 p-3.5 rounded-2xl bg-gold/15 border border-gold/45 space-y-2.5">
            <div className="text-xs text-charcoal leading-relaxed">
              Signed in as <strong className="text-forest break-all">{user.email}</strong>. No profile is saved in the database for this email yet.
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

        {savedAccounts.length > 0 && (
          <div className="mb-4 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-charcoal-muted">
              <span>Saved Logins</span>
              <span>{savedAccounts.length} on this browser</span>
            </div>
            <p className="text-[11px] text-charcoal-muted leading-snug">
              Quick-switch here · Full profile, Meal &amp; Virtual QR E-Pass sync live across all devices
            </p>
            <div className="space-y-1.5">
              {savedAccounts.map((saved) => (
                <div
                  key={saved.email}
                  className="flex items-center gap-2 rounded-2xl bg-cream border border-stone hover:border-forest/60 px-3 py-2 transition-colors"
                >
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => {
                      if (saved.provider === 'google') {
                        void handleGoogleLogin(saved.email);
                      } else {
                        setEmail(saved.email);
                        passwordInputRef.current?.focus();
                      }
                    }}
                    className="flex-1 min-w-0 flex items-center gap-2.5 text-left"
                  >
                    <div className="relative w-8 h-8 rounded-full bg-forest text-gold flex items-center justify-center text-xs font-bold flex-shrink-0 border border-gold/40">
                      {saved.displayName.charAt(0).toUpperCase()}
                      <span
                        title={saved.provider === 'google' ? 'Google Sign-In' : 'Password Login'}
                        className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-cream-surface border border-stone flex items-center justify-center shadow-sm"
                      >
                        {saved.provider === 'google' ? (
                          <GoogleIcon className="w-2.5 h-2.5" />
                        ) : (
                          <KeyRound className="w-2.5 h-2.5 text-forest" />
                        )}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-forest truncate flex items-center gap-1.5">
                        <span className="truncate">{saved.displayName}</span>
                        {saved.accountType === 'admin' ? (
                          <span className="badge badge-gold text-[9px] px-1.5 py-0 inline-flex items-center gap-0.5">
                            <Shield className="w-2.5 h-2.5" /> Admin
                          </span>
                        ) : saved.accountType === 'student' ? (
                          <span className="badge badge-green text-[9px] px-1.5 py-0 inline-flex items-center gap-0.5">
                            <UserCheck className="w-2.5 h-2.5" /> Existing
                          </span>
                        ) : (
                          <span className="badge badge-stone text-[9px] px-1.5 py-0">Finish Setup</span>
                        )}
                      </div>
                      <div className="text-[11px] text-charcoal-muted truncate">{saved.email}</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSavedAccounts(removeSavedAccount(saved.email))}
                    aria-label={`Remove saved account ${saved.email}`}
                    className="w-6 h-6 rounded-full text-charcoal-muted hover:text-terracotta-dark hover:bg-terracotta/10 inline-flex items-center justify-center flex-shrink-0 transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {emailPasswordEnabled && (
          <form onSubmit={handleLogin} className="space-y-3.5">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="label mb-0">Account Email</label>
                {emailMatchesDomain !== null && (
                  <span
                    className={`text-[10px] font-semibold uppercase tracking-wider ${
                      emailMatchesDomain ? 'text-success' : 'text-gold-ink'
                    }`}
                  >
                    {emailMatchesDomain ? '✓ Verified Domain' : `Use @${allowedDomains[0]}`}
                  </span>
                )}
              </div>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="input-field rounded-2xl py-2.5"
                placeholder={`name@${allowedDomains[0]}`}
              />
            </div>
            <div>
              <label className="label">Password</label>
              <div className="relative">
                <input
                  ref={passwordInputRef}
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
          className="w-full bg-cream-elevated hover:bg-stone/35 border border-stone-dark hover:border-forest rounded-2xl px-4 py-3 text-charcoal text-sm font-semibold flex items-center justify-center gap-3 transition-colors disabled:opacity-50 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest"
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
            New student to {eventTitle}?{' '}
            <Link to="/register" className="text-forest hover:text-gold-ink underline underline-offset-4 transition-colors font-semibold">
              Register here
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
