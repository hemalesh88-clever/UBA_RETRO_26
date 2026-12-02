import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useForm, useWatch, type FieldErrors } from 'react-hook-form';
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
import {
  discoverDepartmentFromEmail,
  discoverNameFromGoogleUser,
  upsertSavedAccount,
} from '../lib/savedAccounts';
import {
  DEFAULT_AUTHORIZED_DOMAINS,
  DEPARTMENT_OPTIONS,
  type StudentProfile,
  useAppStore,
} from '../store/appStore';
import {
  formatAuthorizedDomainsLabel,
  getDisplayEventTitle,
  normalizeEmail,
  normalizeMobile,
  normalizeRollNumber,
  validateAuthorizedEmail,
  validateIndianMobile,
  validateRollNumber,
} from '../utils/helpers';
import {
  UserPlus,
  Eye,
  EyeOff,
  Loader2,
  ArrowLeft,
  ChevronRight,
  Lock,
  ShieldCheck,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { useAuthShowcase } from '../components/auth/authShowcaseContext';
import GoogleIcon from '../components/ui/GoogleIcon';
import AuthConfigAlert from '../components/ui/AuthConfigAlert';

const baseSchema = z.object({
  name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(80),
  mobile: z
    .string()
    .refine((v) => validateIndianMobile(v), 'Enter a valid 10-digit Indian mobile number (starts with 6-9)'),
  email: z.string().trim().email('Enter a valid official college email address'),
  className: z.string().min(1, 'Please select your class / year'),
  department: z.string().trim().min(1, 'Please select your department').max(60),
  section: z.string().min(1, 'Please select your section'),
  rollNumber: z
    .string()
    .trim()
    .refine(
      (v) => validateRollNumber(v),
      'Roll number must be an exact 13-digit integer (digits 0–9 only, no letters or symbols)'
    ),
  password: z.string().optional(),
  confirmPassword: z.string().optional(),
});

type PendingRegDraft = {
  email?: string;
  name?: string;
  mobile?: string;
  className?: string;
  department?: string;
  customDepartment?: string;
  section?: string;
  rollNumber?: string;
};

function readPendingRegDraft(userEmail?: string | null): PendingRegDraft | null {
  try {
    const rawDraft = sessionStorage.getItem('uba_pending_reg_draft_v1');
    if (!rawDraft) return null;
    const draft = JSON.parse(rawDraft) as PendingRegDraft;
    if (draft.email && userEmail && draft.email !== normalizeEmail(userEmail)) {
      return null;
    }
    return draft;
  } catch {
    return null;
  }
}

type FormData = z.infer<typeof baseSchema>;

const NEW_ACCOUNT_STEPS = ['Personal Info', 'Academic & Account'] as const;

export default function RegisterPage() {
  const {
    user,
    studentProfile,
    isAdmin,
    isLoading,
    profileFetchError,
    eventSettings,
    setAuthSession,
  } = useAppStore();
  const navigate = useNavigate();

  const isFirstTimeGoogleSetup = Boolean(user && !studentProfile && !profileFetchError);

  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const submittingRef = useRef(false);
  const [checkingStep, setCheckingStep] = useState(false);
  const [retryingProfile, setRetryingProfile] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [customDepartment, setCustomDepartment] = useState(
    () => readPendingRegDraft(user?.email)?.customDepartment || ''
  );
  const [pwdError, setPwdError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [suggestSignIn, setSuggestSignIn] = useState(false);
  const [authConfigError, setAuthConfigError] = useState<string | null>(null);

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

  const allowedDomains = eventSettings?.authorizedDomains?.length
    ? eventSettings.authorizedDomains
    : DEFAULT_AUTHORIZED_DOMAINS;
  const domainLabel = formatAuthorizedDomainsLabel(allowedDomains);
  const emailPasswordEnabled = eventSettings?.emailPasswordAuthEnabled ?? true;
  const registrationOpen = eventSettings?.registrationOpen ?? true;
  const { title: eventTitle } = getDisplayEventTitle(eventSettings);

  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
    getValues,
    trigger,
    setValue,
    setError,
  } = useForm<FormData>({
    resolver: zodResolver(baseSchema),
    defaultValues: {
      name: user?.displayName || '',
      email: user?.email || '',
    },
  });

  useEffect(() => {
    if (user && !studentProfile && !profileFetchError) {
      if (user.displayName) setValue('name', user.displayName);
      if (user.email) setValue('email', user.email);
      const discoveredDept = discoverDepartmentFromEmail(user.email);
      if (discoveredDept) {
        setValue('department', discoveredDept);
      }
      const draft = readPendingRegDraft(user.email);
      if (draft) {
        if (draft.name) setValue('name', draft.name);
        if (draft.mobile) setValue('mobile', draft.mobile);
        if (draft.className) setValue('className', draft.className);
        if (draft.department) setValue('department', draft.department);
        if (draft.section) setValue('section', draft.section);
        if (draft.rollNumber) setValue('rollNumber', draft.rollNumber);
      }
    }
  }, [user, studentProfile, profileFetchError, setValue]);

  const selectedDepartmentValue = useWatch({ control, name: 'department' });
  const watchedRollNumber = useWatch({ control, name: 'rollNumber' });
  const watchedEmail = useWatch({ control, name: 'email' });
  const liveRoll = watchedRollNumber?.trim();
  const emailMatchesDomain =
    watchedEmail && watchedEmail.includes('@')
      ? validateAuthorizedEmail(watchedEmail.trim(), allowedDomains)
      : null;

  const { setSelectedSport } = useAuthShowcase();

  useEffect(() => {
    setSelectedSport(null);
  }, [setSelectedSport]);

  const handleRetryProfileCheck = async () => {
    if (!user) return;
    setRetryingProfile(true);
    setFormError(null);
    try {
      const [adminStatus, existingProfile] = await Promise.all([
        isAdminUser(user.uid, false, user.email).catch(() => false),
        getStudentProfile(user.uid, user.email),
      ]);
      setAuthSession({
        user,
        isAdmin: adminStatus,
        studentProfile: existingProfile,
        profileFetchError: false,
        isLoading: false,
      });
      if (adminStatus) {
        navigate('/admin', { replace: true });
      } else if (existingProfile) {
        navigate('/dashboard', { replace: true });
      }
    } catch {
      setFormError('Could not reach the database to check your account. Please retry in a moment.');
    } finally {
      setRetryingProfile(false);
    }
  };

  const nextStep = async () => {
    setFormError(null);
    setSuggestSignIn(false);
    const valid = await trigger(['name', 'mobile', 'email']);
    if (!valid) return;

    setCheckingStep(true);
    try {
      const emailVal = getValues('email');

      if (!validateAuthorizedEmail(emailVal, allowedDomains)) {
        setError('email', {
          type: 'manual',
          message: `Only official RIT college email domains (${domainLabel}) are permitted.`,
        });
        return;
      }

      if (user) {
        const [adminMatch, existingProfile] = await Promise.all([
          isAdminUser(user.uid, false, emailVal).catch(() => false),
          getStudentProfile(user.uid, emailVal).catch(() => null),
        ]);
        if (adminMatch) {
          setAuthSession({
            user,
            isAdmin: true,
            studentProfile: null,
            profileFetchError: false,
            isLoading: false,
          });
          navigate('/admin', { replace: true });
          return;
        }
        if (existingProfile) {
          setAuthSession({
            user,
            isAdmin: false,
            studentProfile: existingProfile,
            profileFetchError: false,
            isLoading: false,
          });
          navigate('/dashboard', { replace: true });
          return;
        }
      }

      setStep(1);
    } finally {
      setCheckingStep(false);
    }
  };

  const onSubmit = async (data: FormData) => {
    if (submittingRef.current || loading) return;
    setFormError(null);
    setSuggestSignIn(false);
    setPwdError(null);

    if (!registrationOpen) {
      setFormError('Registration is currently closed.');
      return;
    }

    const resolvedDepartment =
      data.department === 'Other' ? customDepartment.trim() : data.department.trim();
    if (!resolvedDepartment) {
      if (!isFirstTimeGoogleSetup) setStep(1);
      setError('department', { type: 'manual', message: 'Please enter your department name' });
      return;
    }

    if (!isFirstTimeGoogleSetup) {
      if (!emailPasswordEnabled) {
        setFormError('Email/password registration is disabled. Please use College Google Sign-In.');
        return;
      }
      if (!data.password || data.password.length < 6) {
        setPwdError('Password must be at least 6 characters.');
        return;
      }
      if (data.password !== data.confirmPassword) {
        setPwdError('Passwords do not match.');
        return;
      }
    }

    submittingRef.current = true;
    setLoading(true);
    try {
      const settings = await getEventSettings();
      const liveDomains = settings.authorizedDomains?.length
        ? settings.authorizedDomains
        : DEFAULT_AUTHORIZED_DOMAINS;

      const targetEmail = isFirstTimeGoogleSetup && user?.email ? user.email : data.email;
      if (!validateAuthorizedEmail(targetEmail, liveDomains)) {
        setFormError(`Only ${formatAuthorizedDomainsLabel(liveDomains)} accounts are allowed.`);
        return;
      }

      // If already signed in, verify once more that neither admin nor student DB record exists for this email
      if (isFirstTimeGoogleSetup && user) {
        const [adminMatch, existingByEmail] = await Promise.all([
          isAdminUser(user.uid, true, targetEmail).catch(() => false),
          getStudentProfile(user.uid, targetEmail).catch(() => null),
        ]);
        if (adminMatch) {
          setAuthSession({
            user,
            isAdmin: true,
            studentProfile: null,
            profileFetchError: false,
            isLoading: false,
          });
          navigate('/admin', { replace: true });
          return;
        }
        if (existingByEmail) {
          setAuthSession({
            user,
            isAdmin: false,
            studentProfile: existingByEmail,
            profileFetchError: false,
            isLoading: false,
          });
          navigate('/dashboard', { replace: true });
          return;
        }
      }

      let uid = user?.uid || auth.currentUser?.uid || '';
      let createdNewAuthUser: import('firebase/auth').User | null = null;
      if (!isFirstTimeGoogleSetup) {
        const cred = await createUserWithEmailAndPassword(
          auth,
          normalizeEmail(data.email),
          data.password!
        );
        await updateProfile(cred.user, { displayName: data.name.trim() });
        if (!cred.user.emailVerified) {
          void sendEmailVerification(cred.user).catch(() => {});
        }
        uid = cred.user.uid;
        createdNewAuthUser = cred.user;
      }

      const cleanMobile = normalizeMobile(data.mobile);
      const cleanEmail = normalizeEmail(targetEmail);
      const cleanRoll = normalizeRollNumber(data.rollNumber);

      try {
        await createStudentProfileAtomically(uid, {
          name: data.name.trim(),
          mobile: cleanMobile,
          email: cleanEmail,
          className: data.className,
          department: resolvedDepartment,
          section: data.section,
          rollNumber: cleanRoll,
          selectedSport: '',
          teamId: null,
          teamRole: null,
          extraFields: {},
        });
        try {
          sessionStorage.removeItem('uba_pending_reg_draft_v1');
        } catch {
          // Ignore storage errors
        }
      } catch (txErr) {
        if (createdNewAuthUser) {
          await createdNewAuthUser.delete().catch(() => {});
        }
        throw txErr;
      }

      const fetchedProfile = await getStudentProfile(uid, cleanEmail).catch(() => null);
      const createdProfile: StudentProfile = fetchedProfile || {
        uid,
        name: data.name.trim(),
        mobile: cleanMobile,
        email: cleanEmail,
        className: data.className,
        department: resolvedDepartment,
        section: data.section,
        rollNumber: cleanRoll,
        selectedSport: '',
        teamId: null,
        teamRole: null,
        registrationDate: new Date(),
        status: 'active',
        extraFields: {},
      };

      await claimSingleSession(uid).catch(() => {});
      upsertSavedAccount({
        email: cleanEmail,
        displayName: data.name.trim(),
        photoURL: (createdNewAuthUser || user || auth.currentUser)?.photoURL || undefined,
        provider: isFirstTimeGoogleSetup ? 'google' : 'password',
        accountType: 'student',
      });
      setAuthSession({
        user: createdNewAuthUser || auth.currentUser || user,
        isAdmin: false,
        studentProfile: createdProfile,
        profileFetchError: false,
        isLoading: false,
      });
      navigate('/dashboard', { replace: true });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Registration failed';
      if (msg.includes('This roll number is already registered')) {
        setError('rollNumber', { type: 'manual', message: 'This roll number is already registered.' });
      } else if (msg.includes('This mobile number is already registered')) {
        setError('mobile', { type: 'manual', message: 'This mobile number is already registered.' });
        if (!isFirstTimeGoogleSetup) setStep(0);
      } else if (msg.includes('auth/email-already-in-use') || msg.toLowerCase().includes('email address is already registered')) {
        setFormError('This college email already has an account. Sign in to go straight to your Dashboard.');
        setSuggestSignIn(true);
      } else if (msg.includes('Student profile already exists')) {
        const current = auth.currentUser || user;
        if (current) {
          const existing = await getStudentProfile(current.uid, current.email).catch(() => null);
          if (existing) {
            setAuthSession({
              user: current,
              isAdmin: false,
              studentProfile: existing,
              profileFetchError: false,
              isLoading: false,
            });
            navigate('/dashboard', { replace: true });
            return;
          }
        }
        setFormError('Your student profile already exists. Sign in to access your Dashboard.');
        setSuggestSignIn(true);
      } else if (msg.includes('auth/too-many-requests') || msg.includes('auth/network-request-failed')) {
        setFormError('High traffic or unstable network detected. Please wait a few seconds and retry.');
      } else if (
        msg.includes('permission-denied') ||
        msg.toLowerCase().includes('insufficient permissions')
      ) {
        setFormError(
          'Unable to complete registration right now. Verify your official RIT email and academic details are valid.'
        );
      } else {
        setFormError(msg);
      }
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  const onInvalid = (fieldErrors: FieldErrors<FormData>) => {
    const personalKeys: (keyof FormData)[] = ['name', 'mobile', 'email'];
    const errPersonal = personalKeys.find((k) => Boolean(fieldErrors[k]));

    if (!isFirstTimeGoogleSetup && errPersonal) {
      setStep(0);
      setFormError(fieldErrors[errPersonal]?.message || 'Please complete your Personal Info.');
      return;
    }
    const firstMsg = Object.values(fieldErrors)[0]?.message;
    setFormError(typeof firstMsg === 'string' ? firstMsg : 'Please check your registration details.');
  };

  const handleGoogleSignIn = async () => {
    if (!registrationOpen) {
      setFormError('Registration is currently closed.');
      return;
    }

    setLoading(true);
    setFormError(null);
    setSuggestSignIn(false);
    setAuthConfigError(null);
    try {
      const outcome = await signInWithGoogle('student_register', {
        authorizedDomains: allowedDomains,
        restrictToCollegeDomain: true,
      });
      if (outcome.status !== 'success') {
        return;
      }

      const res = await completeStudentGoogleAuth(outcome.credential.user, {
        mode: 'register',
        fallbackSettings: eventSettings,
      });

      const photoURL = outcome.credential.user.photoURL || undefined;
      if (res.adminStatus) {
        upsertSavedAccount({
          email: res.email,
          displayName: res.displayName || 'Authorized Admin',
          photoURL,
          provider: 'google',
          accountType: 'admin',
        });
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
        upsertSavedAccount({
          email: res.profile.email || res.email,
          displayName: res.profile.name || discoverNameFromGoogleUser(res.displayName, res.email),
          photoURL,
          provider: 'google',
          accountType: 'student',
        });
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
        return;
      }

      const discoveredName = discoverNameFromGoogleUser(res.displayName, res.email);
      const discoveredDept = discoverDepartmentFromEmail(res.email);
      upsertSavedAccount({
        email: res.email,
        displayName: discoveredName,
        photoURL,
        provider: 'google',
        accountType: 'pending',
      });
      setAuthSession({
        user: outcome.credential.user,
        isAdmin: false,
        studentProfile: null,
        profileFetchError: false,
        isLoading: false,
      });
      setValue('name', discoveredName);
      setValue('email', res.email);
      if (discoveredDept) {
        setValue('department', discoveredDept);
      }
      setStep(0);
    } catch (err: unknown) {
      if (err instanceof GoogleAuthError) {
        setAuthConfigError(err.message);
      } else {
        const msg = err instanceof Error ? err.message : 'Google sign-in failed';
        if (msg) {
          setFormError(msg);
        }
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
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-forest uppercase leading-tight">
          {isFirstTimeGoogleSetup ? 'One-Time Profile Setup' : `Join ${eventTitle}`}
        </h1>
        <p className="text-charcoal-muted text-xs sm:text-sm mt-1">
          {isFirstTimeGoogleSetup
            ? 'Add your contact & academic details once — future logins go straight to Dashboard.'
            : `Create your student pass once using your @${allowedDomains[0]} account`}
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
            Student Login
          </Link>
        </div>
      ) : (
        <>
          {isFirstTimeGoogleSetup && (
            <div className="mb-3 p-3 rounded-2xl bg-success/10 border border-success/30 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-success font-medium min-w-0">
                <ShieldCheck className="w-4 h-4 flex-shrink-0" />
                <span className="truncate">
                  Verified: <strong>{user?.email}</strong>
                </span>
              </div>
              <button
                type="button"
                onClick={() => void signOut(auth)}
                className="text-xs text-charcoal-muted hover:text-forest underline whitespace-nowrap flex-shrink-0"
              >
                Switch account
              </button>
            </div>
          )}

          {!isFirstTimeGoogleSetup && (
            <div className="mb-3.5">
              <button
                type="button"
                onClick={() => void handleGoogleSignIn()}
                disabled={loading}
                className="w-full bg-cream-surface hover:bg-stone/35 border border-stone-dark hover:border-forest rounded-2xl px-4 py-3 text-charcoal text-sm font-semibold flex items-center justify-center gap-3 transition-colors shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest"
              >
                <GoogleIcon className="w-5 h-5" />
                Continue with College Google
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
          )}

          {(emailPasswordEnabled || isFirstTimeGoogleSetup) && (
            <>
              {!isFirstTimeGoogleSetup && (
                <div className="flex items-center justify-between mb-3 px-2">
                  {NEW_ACCOUNT_STEPS.map((label, i) => (
                    <React.Fragment key={label}>
                      <div className="flex items-center gap-2">
                        <div
                          className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold transition-colors ${
                            i < step
                              ? 'bg-success text-white'
                              : i === step
                              ? 'bg-forest text-white ring-4 ring-gold/30'
                              : 'bg-stone/70 text-charcoal-muted'
                          }`}
                        >
                          {i < step ? '✓' : i + 1}
                        </div>
                        <span className={`text-xs ${i === step ? 'text-forest font-semibold' : 'text-charcoal-muted'}`}>
                          {label}
                        </span>
                      </div>
                      {i < NEW_ACCOUNT_STEPS.length - 1 && (
                        <div className={`flex-1 h-0.5 mx-3 rounded ${i < step ? 'bg-success' : 'bg-stone'}`} />
                      )}
                    </React.Fragment>
                  ))}
                </div>
              )}

              <div className="rounded-[34px]">
                <motion.div
                  key={isFirstTimeGoogleSetup ? 'google-complete' : `reg-step-${step}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="rounded-[34px] bg-cream-surface border border-stone p-4 sm:p-5 shadow-xl shadow-charcoal/10"
                >
                  <form onSubmit={(e) => { e.preventDefault(); void handleSubmit(onSubmit, onInvalid)(e); }}>
                    {(isFirstTimeGoogleSetup || step === 0) && (
                      <div className="space-y-3.5">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-start">
                          <div>
                            <div className="h-5 flex items-center justify-between gap-2 mb-1.5">
                              <label className="label mb-0 whitespace-nowrap">Full Name *</label>
                            </div>
                            <input {...register('name')} className="input-field" placeholder="Your full name" />
                            {errors.name && <p role="alert" className="text-terracotta-dark text-xs mt-1 font-medium">⚠ {errors.name.message}</p>}
                          </div>
                          <div>
                            <div className="h-5 flex items-center justify-between gap-2 mb-1.5">
                              <label className="label mb-0 whitespace-nowrap">Mobile (10 digits) *</label>
                            </div>
                            <input
                              {...register('mobile')}
                              className="input-field"
                              placeholder="e.g. 9876543210"
                              maxLength={10}
                              inputMode="numeric"
                            />
                            {errors.mobile && <p role="alert" className="text-terracotta-dark text-xs mt-1 font-medium">⚠ {errors.mobile.message}</p>}
                          </div>
                        </div>
                        <div>
                          <div className="h-5 flex items-center justify-between gap-2 mb-1.5">
                            <label className="label mb-0 whitespace-nowrap">College Email *</label>
                            {!isFirstTimeGoogleSetup && emailMatchesDomain !== null && (
                              <span
                                className={`text-[10px] font-semibold uppercase tracking-wider whitespace-nowrap ${
                                  emailMatchesDomain ? 'text-success' : 'text-gold-ink'
                                }`}
                              >
                                {emailMatchesDomain ? '✓ Verified Domain' : `Use @${allowedDomains[0]}`}
                              </span>
                            )}
                          </div>
                          <div className="relative">
                            <input
                              {...register('email')}
                              readOnly={isFirstTimeGoogleSetup}
                              className={`input-field ${isFirstTimeGoogleSetup ? 'opacity-75 pr-10 cursor-not-allowed' : ''}`}
                              placeholder={`name@${allowedDomains[0]}`}
                              type="email"
                            />
                            {isFirstTimeGoogleSetup && (
                              <Lock className="w-4 h-4 text-success absolute right-3.5 top-1/2 -translate-y-1/2" />
                            )}
                          </div>
                          {errors.email && <p role="alert" className="text-terracotta-dark text-xs mt-1 font-medium">⚠ {errors.email.message}</p>}
                        </div>
                      </div>
                    )}

                    {(isFirstTimeGoogleSetup || step === 1) && (
                      <div className={`space-y-3.5 ${isFirstTimeGoogleSetup ? 'mt-3.5 pt-3.5 border-t border-stone' : ''}`}>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-start">
                          <div>
                            <div className="h-5 flex items-center justify-between gap-2 mb-1.5">
                              <label className="label mb-0 whitespace-nowrap">Class / Year *</label>
                            </div>
                            <select {...register('className')} className="input-field">
                              <option value="">Select Class</option>
                              {['I Year', 'II Year', 'III Year', 'IV Year', 'PG I Year', 'PG II Year'].map((c) => (
                                <option key={c} value={c}>{c}</option>
                              ))}
                            </select>
                            {errors.className && <p role="alert" className="text-terracotta-dark text-xs mt-1 font-medium">⚠ {errors.className.message}</p>}
                          </div>
                          <div>
                            <div className="h-5 flex items-center justify-between gap-2 mb-1.5">
                              <label className="label mb-0 whitespace-nowrap">Department *</label>
                            </div>
                            <select {...register('department')} className="input-field">
                              <option value="">Select Department</option>
                              {DEPARTMENT_OPTIONS.map((dept) => (
                                <option key={dept} value={dept}>{dept}</option>
                              ))}
                            </select>
                            {errors.department && <p role="alert" className="text-terracotta-dark text-xs mt-1 font-medium">⚠ {errors.department.message}</p>}
                          </div>
                        </div>
                        {selectedDepartmentValue === 'Other' && (
                          <div>
                            <div className="h-5 flex items-center justify-between gap-2 mb-1.5">
                              <label className="label mb-0 whitespace-nowrap">Specify Department *</label>
                            </div>
                            <input
                              value={customDepartment}
                              onChange={(e) => setCustomDepartment(e.target.value)}
                              className="input-field"
                              placeholder="e.g. Robotics & Automation"
                              maxLength={60}
                            />
                          </div>
                        )}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-start">
                          <div>
                            <div className="h-5 flex items-center justify-between gap-2 mb-1.5">
                              <label className="label mb-0 whitespace-nowrap">Section *</label>
                            </div>
                            <select {...register('section')} className="input-field">
                              <option value="">Select Section</option>
                              {['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'].map((s) => (
                                <option key={s} value={s}>{s}</option>
                              ))}
                            </select>
                            {errors.section && <p role="alert" className="text-terracotta-dark text-xs mt-1 font-medium">⚠ {errors.section.message}</p>}
                          </div>
                          <div>
                            <div className="h-5 flex items-center justify-between gap-2 mb-1.5">
                              <label className="label mb-0 whitespace-nowrap">Roll Number *</label>
                              <span
                                className={`text-[10px] font-mono font-bold whitespace-nowrap flex-shrink-0 ${
                                  (liveRoll?.length || 0) === 13 ? 'text-success' : 'text-gold-ink'
                                }`}
                              >
                                {liveRoll?.length || 0}/13 digits
                              </span>
                            </div>
                            <input
                              {...register('rollNumber', {
                                onChange: (e) => {
                                  const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 13);
                                  if (e.target.value !== digitsOnly) {
                                    e.target.value = digitsOnly;
                                  }
                                  setValue('rollNumber', digitsOnly, {
                                    shouldValidate: Boolean(errors.rollNumber),
                                  });
                                },
                              })}
                              type="text"
                              inputMode="numeric"
                              pattern="\d{13}"
                              maxLength={13}
                              autoComplete="off"
                              className="input-field font-mono tracking-wider"
                              placeholder="13-digit roll no"
                            />
                            {errors.rollNumber && (
                              <p role="alert" className="text-terracotta-dark text-xs mt-1 font-medium">⚠ {errors.rollNumber.message}</p>
                            )}
                          </div>
                        </div>

                        {!isFirstTimeGoogleSetup && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-start pt-2 border-t border-stone">
                            <div>
                              <div className="h-5 flex items-center justify-between gap-2 mb-1.5">
                                <label className="label mb-0 whitespace-nowrap">Password *</label>
                              </div>
                              <div className="relative">
                                <input
                                  {...register('password')}
                                  type={showPassword ? 'text' : 'password'}
                                  className="input-field pr-10"
                                  placeholder="Min 6 characters"
                                />
                                <button
                                  type="button"
                                  onClick={() => setShowPassword(!showPassword)}
                                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-charcoal-muted hover:text-forest transition-colors"
                                >
                                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                </button>
                              </div>
                            </div>
                            <div>
                              <div className="h-5 flex items-center justify-between gap-2 mb-1.5">
                                <label className="label mb-0 whitespace-nowrap">Confirm Password *</label>
                              </div>
                              <input
                                {...register('confirmPassword')}
                                type="password"
                                className="input-field"
                                placeholder="Re-enter password"
                              />
                            </div>
                            {pwdError && (
                              <p role="alert" className="sm:col-span-2 text-terracotta-dark text-xs font-medium">
                                ⚠ {pwdError}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {(formError || suggestSignIn) && (
                      <div
                        role="alert"
                        className="mt-3.5 p-3 rounded-2xl bg-terracotta/10 border border-terracotta/35 text-xs text-terracotta-dark flex flex-col gap-1.5"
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
                            Go to Student Login <ChevronRight className="w-3.5 h-3.5" />
                          </Link>
                        )}
                      </div>
                    )}

                    <div className="mt-4 pt-3.5 border-t border-stone space-y-2.5">
                      {!isFirstTimeGoogleSetup && step === 0 ? (
                        <button
                          type="button"
                          onClick={() => void nextStep()}
                          disabled={checkingStep}
                          className="btn-primary w-full py-3 rounded-2xl text-sm whitespace-nowrap"
                        >
                          {checkingStep ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <>
                              Continue to Academic Details <ChevronRight className="w-4 h-4" />
                            </>
                          )}
                        </button>
                      ) : (
                        <button
                          type="submit"
                          disabled={loading}
                          className="btn-primary w-full py-3 rounded-2xl text-sm whitespace-nowrap"
                        >
                          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                          {loading
                            ? 'Saving Profile...'
                            : isFirstTimeGoogleSetup
                            ? 'Save Profile & Open Dashboard'
                            : 'Complete Registration'}
                        </button>
                      )}

                      <div className="flex items-center justify-between gap-3 text-xs">
                        {!isFirstTimeGoogleSetup && step > 0 ? (
                          <button type="button" onClick={() => setStep(0)} className="btn-ghost py-1.5 px-2.5 text-xs">
                            <ArrowLeft className="w-3.5 h-3.5" /> Back
                          </button>
                        ) : (
                          <span />
                        )}
                        <Link
                          to="/login"
                          className="text-charcoal-muted hover:text-forest font-semibold underline underline-offset-4 whitespace-nowrap ml-auto"
                        >
                          Already registered? Sign in
                        </Link>
                      </div>
                    </div>
                  </form>
                </motion.div>
              </div>
            </>
          )}
        </>
      )}
    </>
  );
}
