import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { auth } from '../lib/firebase';
import {
  claimSingleSession,
  createStudentProfileAtomically,
  getEventSettings,
  getStudentProfile,
  isAdminUser,
} from '../lib/firestore';
import { resolvePostAuthDestination } from '../lib/authRouting';
import {
  completeStudentGoogleAuth,
  GoogleAuthError,
  signInWithGoogle,
} from '../lib/googleAuth';
import { type StudentProfile, useAppStore } from '../store/appStore';
import { normalizeEmail, validateAuthorizedEmail } from '../utils/helpers';
import { RETRO_OFFICIAL_IDENTITY } from '../data/officialProgramme';
import {
  UserPlus,
  Eye,
  EyeSlash as EyeOff,
  SpinnerGap as Loader2,
  CaretRight as ChevronRight,
  WarningCircle as AlertCircle,
  ArrowsClockwise as RefreshCw,
} from '@phosphor-icons/react';
import { useAuthShowcase } from '../components/auth/authShowcaseContext';
import GoogleIcon from '../components/ui/GoogleIcon';
import AuthConfigAlert from '../components/ui/AuthConfigAlert';

const registerSchema = z
  .object({
    name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(80),
    email: z
      .string()
      .trim()
      .email('Enter a valid email address')
      .refine((v) => validateAuthorizedEmail(v), 'Enter a valid email address'),
    password: z.string().min(8, 'Password must be at least 8 characters'),
    confirmPassword: z.string().min(8, 'Confirm your password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

type RegFormData = z.infer<typeof registerSchema>;

export default function RegisterPage() {
  const navigate = useNavigate();
  const { setSelectedSport } = useAuthShowcase();
  const {
    user,
    studentProfile,
    isAdmin,
    isLoading,
    profileFetchError,
    eventSettings,
    setEventSettings,
    setAuthSession,
  } = useAppStore();

  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [suggestSignIn, setSuggestSignIn] = useState(false);
  const [authConfigError, setAuthConfigError] = useState<string | null>(null);
  const [retryingProfile, setRetryingProfile] = useState(false);

  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<RegFormData>({
    resolver: zodResolver(registerSchema),
    mode: 'onBlur',
    defaultValues: {
      name: '',
      email: '',
      password: '',
      confirmPassword: '',
    },
  });

  const watchedEmail = useWatch({ control, name: 'email' });
  const emailIsValid = watchedEmail?.includes('@')
    ? validateAuthorizedEmail(watchedEmail)
    : null;

  useEffect(() => {
    setSelectedSport(null);
  }, [setSelectedSport]);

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

  // If a signed-in non-admin user somehow reached /register without a profile, auto-provision and enter dashboard
  useEffect(() => {
    if (isLoading || loading || !user || isAdmin || studentProfile || profileFetchError) return;
    if (!user.email) return;
    let cancelled = false;
    const autoProvision = async () => {
      setLoading(true);
      try {
        const outcome = await completeStudentGoogleAuth(user, {
          mode: 'register',
          fallbackSettings: eventSettings,
        });
        if (cancelled) return;
        if (outcome.profile) {
          setAuthSession({
            user,
            isAdmin: false,
            studentProfile: outcome.profile,
            profileFetchError: false,
            isLoading: false,
          });
          navigate('/dashboard', { replace: true });
        }
      } catch {
        // User can sign out or retry cleanly
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void autoProvision();
    return () => {
      cancelled = true;
    };
  }, [user, isAdmin, studentProfile, profileFetchError, isLoading, loading, eventSettings, setAuthSession, navigate]);

  const handleRetryProfileCheck = async () => {
    if (!user) return;
    setRetryingProfile(true);
    setFormError(null);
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
      }
    } catch {
      setFormError('Could not connect to the database. Please try again.');
    } finally {
      setRetryingProfile(false);
    }
  };

  const registrationOpen = eventSettings?.registrationOpen ?? true;
  const emailPasswordEnabled = eventSettings?.emailPasswordAuthEnabled ?? true;

  const onSubmit = async (data: RegFormData) => {
    setFormError(null);
    setSuggestSignIn(false);

    let liveSettings = eventSettings;
    try {
      liveSettings = await getEventSettings(true);
      setEventSettings(liveSettings);
    } catch {
      // Use cached settings if offline
    }

    if (liveSettings?.registrationOpen === false) {
      setFormError('Registration is currently closed by the organizers.');
      return;
    }

    setLoading(true);
    try {
      const cleanEmail = normalizeEmail(data.email);
      const cleanName = data.name.trim();
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, data.password);
      await updateProfile(cred.user, { displayName: cleanName });
      if (!cred.user.emailVerified) {
        void sendEmailVerification(cred.user).catch(() => {});
      }

      try {
        await createStudentProfileAtomically(cred.user.uid, {
          name: cleanName,
          email: cleanEmail,
          mobile: '',
          selectedSport: '',
        });
      } catch (txErr) {
        await cred.user.delete().catch(() => {});
        throw txErr;
      }

      const fetchedProfile = await getStudentProfile(cred.user.uid, cleanEmail).catch(() => null);
      const createdProfile: StudentProfile = fetchedProfile || {
        uid: cred.user.uid,
        name: cleanName,
        mobile: '',
        email: cleanEmail,
        selectedSport: '',
        teamId: null,
        teamRole: null,
        registrationDate: new Date(),
        status: 'active',
        extraFields: {},
      };

      await claimSingleSession(cred.user.uid).catch(() => {});
      setAuthSession({
        user: cred.user,
        isAdmin: false,
        studentProfile: createdProfile,
        profileFetchError: false,
        isLoading: false,
      });
      navigate('/dashboard', { replace: true });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Registration failed';
      if (
        msg.includes('auth/email-already-in-use') ||
        msg.toLowerCase().includes('email address is already registered')
      ) {
        setFormError('This email already has an account. Sign in to go straight to your Dashboard.');
        setSuggestSignIn(true);
      } else {
        setFormError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setFormError(null);
    setAuthConfigError(null);
    setSuggestSignIn(false);

    if (!registrationOpen) {
      setFormError('Registration is currently closed by the organizers.');
      return;
    }

    setLoading(true);
    try {
      const outcome = await signInWithGoogle('student_register');
      if (outcome.status !== 'success') {
        return;
      }

      const res = await completeStudentGoogleAuth(outcome.credential.user, {
        mode: 'register',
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
        return;
      }

      if (res.profile) {
        setAuthSession({
          user: outcome.credential.user,
          isAdmin: false,
          studentProfile: res.profile,
          profileFetchError: false,
          isLoading: false,
        });
        navigate('/dashboard', { replace: true });
        return;
      }

      if (!res.profileVerified) {
        setAuthSession({
          user: outcome.credential.user,
          isAdmin: false,
          studentProfile: null,
          profileFetchError: true,
          isLoading: false,
        });
        setAuthConfigError(
          res.firestoreWarning ||
            'Could not verify your database profile right now. Please tap Retry.'
        );
      }
    } catch (err: unknown) {
      if (err instanceof GoogleAuthError) {
        setAuthConfigError(err.message);
      } else {
        const msg = err instanceof Error ? err.message : 'Google sign-in failed';
        if (msg) setFormError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  if (isLoading) {
    return (
      <div className="rounded-[34px] bg-cream-surface border border-stone p-8 text-center shadow-xl">
        <Loader2 className="w-7 h-7 animate-spin text-forest mx-auto mb-3" />
        <p className="text-sm font-semibold text-forest">Checking your account status...</p>
      </div>
    );
  }

  if (user && !studentProfile && profileFetchError) {
    return (
      <div className="rounded-[34px] bg-cream-surface border border-stone p-6 text-center shadow-xl space-y-4">
        <AlertCircle className="w-10 h-10 text-terracotta mx-auto" />
        <div>
          <h1 className="font-display text-xl font-bold text-forest uppercase">
            Could Not Verify Account
          </h1>
          <p className="text-xs text-charcoal-muted mt-1">
            Signed in as <strong className="text-forest">{user.email}</strong>. Tap retry to load your profile before continuing.
          </p>
        </div>
        {formError && <p className="text-xs text-terracotta-dark font-medium">{formError}</p>}
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => void handleRetryProfileCheck()}
            disabled={retryingProfile}
            className="btn-primary text-xs px-5 py-2.5 rounded-2xl"
          >
            {retryingProfile ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
            Retry Check
          </button>
          <button
            type="button"
            onClick={() => void signOut(auth)}
            className="btn-ghost text-xs px-4 py-2.5 rounded-2xl"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="mb-3 text-center">
        <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-brand-ink mb-1">
          {RETRO_OFFICIAL_IDENTITY.primaryBrand} · Participant Registration
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-forest uppercase leading-tight">
          Join {RETRO_OFFICIAL_IDENTITY.primaryBrand}
        </h1>
        <p className="text-charcoal-muted text-xs sm:text-sm mt-1">
          Sign up in seconds with Google or any email address — complete your profile inside the portal.
        </p>
      </div>

      {!registrationOpen ? (
        <div className="rounded-[34px] bg-cream-surface border border-terracotta/40 p-5 sm:p-6 text-center shadow-lg">
          <AlertCircle className="w-11 h-11 text-terracotta mx-auto mb-3" />
          <h2 className="text-forest font-semibold text-xl mb-2">Registration Closed</h2>
          <p className="text-charcoal-muted text-sm mb-5">
            Registrations are closed right now. Sign in if you already have an account.
          </p>
          <Link to="/login" className="btn-secondary rounded-2xl">
            Participant Login
          </Link>
        </div>
      ) : (
        <>
          <div className="mb-3.5">
            <button
              type="button"
              onClick={() => void handleGoogleSignIn()}
              disabled={loading}
              className="w-full bg-cream-elevated hover:bg-brand-highlight border border-stone-dark hover:border-brand rounded-2xl px-4 py-3 text-charcoal text-sm font-semibold flex items-center justify-center gap-3 transition-colors shadow-theme-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <GoogleIcon className="w-5 h-5" />
              Continue with Google
            </button>
            <AuthConfigAlert message={authConfigError} />
            {emailPasswordEnabled && (
              <div className="relative flex items-center gap-3 mt-3.5">
                <div className="flex-1 h-px bg-stone" />
                <span className="text-charcoal-muted text-[11px] uppercase tracking-wider">
                  or register with email
                </span>
                <div className="flex-1 h-px bg-stone" />
              </div>
            )}
          </div>

          {emailPasswordEnabled && (
            <div className="relative overflow-hidden rounded-[30px] card-featured p-4 sm:p-5">
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-brand via-brand-light to-brand-amber" />
              <form onSubmit={(e) => { e.preventDefault(); void handleSubmit(onSubmit)(e); }} className="space-y-3.5">
                <div>
                  <label className="label">Full Name *</label>
                  <input {...register('name')} className="input-field" placeholder="Your full name" />
                  {errors.name && (
                    <p role="alert" className="text-terracotta-dark text-xs mt-1 font-medium">
                      ⚠ {errors.name.message}
                    </p>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label className="label mb-0">Email Address *</label>
                    {emailIsValid !== null && (
                      <span
                        className={`text-[10px] font-semibold uppercase tracking-wider ${
                          emailIsValid ? 'text-success' : 'text-gold-ink'
                        }`}
                      >
                        {emailIsValid ? '✓ Valid Email' : 'Check Format'}
                      </span>
                    )}
                  </div>
                  <input
                    {...register('email')}
                    type="email"
                    className="input-field"
                    placeholder="you@example.com"
                  />
                  {errors.email && (
                    <p role="alert" className="text-terracotta-dark text-xs mt-1 font-medium">
                      ⚠ {errors.email.message}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="label">Password *</label>
                    <div className="relative">
                      <input
                        {...register('password')}
                        type={showPwd ? 'text' : 'password'}
                        className="input-field pr-10"
                        placeholder="Min 8 characters"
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
                    {errors.password && (
                      <p role="alert" className="text-terracotta-dark text-xs mt-1 font-medium">
                        ⚠ {errors.password.message}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="label">Confirm Password *</label>
                    <input
                      {...register('confirmPassword')}
                      type={showPwd ? 'text' : 'password'}
                      className="input-field"
                      placeholder="Re-enter password"
                    />
                    {errors.confirmPassword && (
                      <p role="alert" className="text-terracotta-dark text-xs mt-1 font-medium">
                        ⚠ {errors.confirmPassword.message}
                      </p>
                    )}
                  </div>
                </div>

                {(formError || suggestSignIn) && (
                  <div
                    role="alert"
                    className="p-3 rounded-2xl bg-terracotta/10 border border-terracotta/35 text-xs text-terracotta-dark flex flex-col gap-1.5"
                  >
                    <div className="flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-terracotta flex-shrink-0 mt-0.5" />
                      <span>{formError}</span>
                    </div>
                    {suggestSignIn && (
                      <Link
                        to="/login"
                        className="inline-flex items-center gap-1 font-bold text-forest hover:text-gold-ink underline underline-offset-4 pl-6"
                      >
                        Go to Login <ChevronRight className="w-3.5 h-3.5" />
                      </Link>
                    )}
                  </div>
                )}

                <div className="pt-2 space-y-2.5">
                  <button
                    type="submit"
                    disabled={loading}
                    className="btn-primary w-full py-3 rounded-2xl text-sm whitespace-nowrap"
                  >
                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                    {loading ? 'Creating Account...' : 'Create Account & Open Dashboard'}
                  </button>

                  <div className="pt-3 border-t border-stone text-center">
                    <p className="text-charcoal-muted text-xs sm:text-sm">
                      Already registered?{' '}
                      <Link
                        to="/login"
                        className="text-brand-ink hover:text-brand font-bold underline underline-offset-4 transition-colors"
                      >
                        Sign in
                      </Link>
                    </p>
                  </div>
                </div>
              </form>
            </div>
          )}
        </>
      )}
    </>
  );
}
