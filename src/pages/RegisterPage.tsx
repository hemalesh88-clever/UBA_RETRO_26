import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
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
  checkStudentLockExists,
  claimSingleSession,
  createStudentProfileAtomically,
  getEventSettings,
  getStudentProfile,
} from '../lib/firestore';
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
  useAppStore,
} from '../store/appStore';
import {
  formatAuthorizedDomainsLabel,
  getDisplayEventTitle,
  getPublicActiveSports,
  getSportFallbackImage,
  getSportImage,
  normalizeEmail,
  normalizeMobile,
  normalizeRollNumber,
  validateAuthorizedEmail,
  validateIndianMobile,
  validateRollNumber,
} from '../utils/helpers';
import toast from 'react-hot-toast';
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
} from 'lucide-react';
import { useAuthShowcase } from '../components/auth/authShowcaseContext';
import GoogleIcon from '../components/ui/GoogleIcon';
import AuthConfigAlert from '../components/ui/AuthConfigAlert';
import { getSportCategoryLabel, groupSportsByCategory } from '../utils/helpers';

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
  selectedSport: z.string().min(1, 'Please select exactly one priority sport'),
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
  selectedSport?: string;
  extraFields?: Record<string, string>;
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

export default function RegisterPage() {
  const { user, studentProfile, sports, eventSettings, setStudentProfile } = useAppStore();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const isGoogleUserPendingProfile = Boolean(user && !studentProfile);
  const STEPS = isGoogleUserPendingProfile
    ? ['Personal', 'Academic', 'Sport']
    : ['Personal', 'Academic', 'Sport', 'Account'];

  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const submittingRef = useRef(false);
  const [checkingStep, setCheckingStep] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [extraFields, setExtraFields] = useState<Record<string, string>>(
    () => readPendingRegDraft(user?.email)?.extraFields || {}
  );
  const [extraFieldErrors, setExtraFieldErrors] = useState<Record<string, string>>({});
  const [customDepartment, setCustomDepartment] = useState(
    () => readPendingRegDraft(user?.email)?.customDepartment || ''
  );
  const [pwdError, setPwdError] = useState<string | null>(null);
  const [authConfigError, setAuthConfigError] = useState<string | null>(null);
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<string | null>(null);
  const [sportCategoryFilter, setSportCategoryFilter] = useState<'all' | 'outdoor' | 'indoor' | 'solo'>('all');

  const allowedDomains = eventSettings?.authorizedDomains?.length
    ? eventSettings.authorizedDomains
    : DEFAULT_AUTHORIZED_DOMAINS;
  const domainLabel = formatAuthorizedDomainsLabel(allowedDomains);
  const emailPasswordEnabled = eventSettings?.emailPasswordAuthEnabled ?? true;
  const registrationOpen = eventSettings?.registrationOpen ?? true;
  const sportRegistrationOpen = eventSettings?.sportRegistrationOpen ?? true;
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
    if (user && !studentProfile) {
      if (user.displayName) setValue('name', user.displayName);
      if (user.email) setValue('email', user.email);
      const draft = readPendingRegDraft(user.email);
      if (draft) {
        if (draft.name) setValue('name', draft.name);
        if (draft.mobile) setValue('mobile', draft.mobile);
        if (draft.className) setValue('className', draft.className);
        if (draft.department) setValue('department', draft.department);
        if (draft.section) setValue('section', draft.section);
        if (draft.rollNumber) setValue('rollNumber', draft.rollNumber);
        if (draft.selectedSport) setValue('selectedSport', draft.selectedSport);
      }
    }
  }, [user, studentProfile, setValue]);

  const selectedSportValue = useWatch({ control, name: 'selectedSport' });
  const selectedDepartmentValue = useWatch({ control, name: 'department' });
  const watchedRollNumber = useWatch({ control, name: 'rollNumber' });
  const liveRoll = watchedRollNumber?.trim();

  const { setSelectedSport } = useAuthShowcase();

  const activeSports = useMemo(() => getPublicActiveSports(sports), [sports]);

  const selectedSportData = useMemo(
    () => activeSports.find((s) => s.id === (selectedSportValue || searchParams.get('sport') || '')) || null,
    [activeSports, selectedSportValue, searchParams]
  );

  useEffect(() => {
    setSelectedSport(selectedSportData);
  }, [selectedSportData, setSelectedSport]);

  useEffect(() => {
    const paramSport = searchParams.get('sport');
    if (paramSport && !selectedSportValue) {
      const matched = activeSports.find((s) => s.id === paramSport);
      if (matched) {
        setValue('selectedSport', matched.id, { shouldValidate: false });
      }
    }
  }, [searchParams, activeSports, selectedSportValue, setValue]);

  const stepFields: Record<number, (keyof FormData)[]> = {
    0: ['name', 'mobile', 'email'],
    1: ['className', 'department', 'section', 'rollNumber'],
    2: ['selectedSport'],
    3: ['password', 'confirmPassword'],
  };

  const validateCustomSportFields = (): boolean => {
    if (!selectedSportData?.customFields?.length) return true;
    const errs: Record<string, string> = {};
    for (const field of selectedSportData.customFields) {
      if (field.required && !extraFields[field.id]?.trim()) {
        errs[field.id] = `${field.label} is required`;
      }
    }
    setExtraFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const nextStep = async () => {
    const valid = await trigger(stepFields[step]);
    if (!valid) return;

    setCheckingStep(true);
    try {
      if (step === 0) {
        const emailVal = getValues('email');
        const mobileVal = getValues('mobile');

        if (!validateAuthorizedEmail(emailVal, allowedDomains)) {
          setError('email', {
            type: 'manual',
            message: `Only official RIT college email domains (${domainLabel}) are permitted.`,
          });
          setCheckingStep(false);
          return;
        }

        if (user) {
          const [mobDup, emailDup] = await Promise.all([
            checkStudentLockExists('mobile', mobileVal),
            isGoogleUserPendingProfile
              ? Promise.resolve(false)
              : checkStudentLockExists('email', emailVal),
          ]);

          if (mobDup) {
            setError('mobile', { type: 'manual', message: 'This mobile number is already registered.' });
            setCheckingStep(false);
            return;
          }
          if (emailDup) {
            setError('email', { type: 'manual', message: 'This email address is already registered.' });
            setCheckingStep(false);
            return;
          }
        }
      }

      if (step === 1) {
        if (getValues('department') === 'Other' && !customDepartment.trim()) {
          setError('department', {
            type: 'manual',
            message: 'Please enter your department name',
          });
          setCheckingStep(false);
          return;
        }
        if (user) {
          const rollVal = getValues('rollNumber');
          const rollDup = await checkStudentLockExists('roll', rollVal);
          if (rollDup) {
            setError('rollNumber', { type: 'manual', message: 'This roll number is already registered.' });
            setCheckingStep(false);
            return;
          }
        }
      }

      if (step === 2) {
        if (!sportRegistrationOpen) {
          toast.error('Sport selection is currently paused by the administrator.');
          setCheckingStep(false);
          return;
        }
        const picked = activeSports.find((s) => s.id === getValues('selectedSport'));
        if (!picked) {
          setError('selectedSport', {
            type: 'manual',
            message: 'Please select an active official sport.',
          });
          setCheckingStep(false);
          return;
        }
        if (!validateCustomSportFields()) {
          setCheckingStep(false);
          return;
        }
      }

      setStep((s) => Math.min(STEPS.length - 1, s + 1));
    } finally {
      setCheckingStep(false);
    }
  };

  const onSubmit = async (data: FormData) => {
    if (submittingRef.current || loading) return;
    if (!registrationOpen) {
      toast.error('Registration is currently closed.');
      return;
    }

    const validActiveSport = activeSports.find((s) => s.id === data.selectedSport);
    if (!validActiveSport) {
      setStep(2);
      setError('selectedSport', {
        type: 'manual',
        message: 'Selected sport is inactive or unavailable. Please pick an active sport.',
      });
      toast.error('Selected sport is invalid or inactive.');
      return;
    }

    if (!validateCustomSportFields()) {
      setStep(2);
      return;
    }

    const resolvedDepartment =
      data.department === 'Other' ? customDepartment.trim() : data.department.trim();
    if (!resolvedDepartment) {
      setStep(1);
      setError('department', { type: 'manual', message: 'Please enter your department name' });
      return;
    }

    setPwdError(null);
    if (!isGoogleUserPendingProfile) {
      if (!emailPasswordEnabled) {
        toast.error('Email/password registration is disabled. Please use College Google Sign-In.');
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

      const targetEmail = isGoogleUserPendingProfile && user?.email ? user.email : data.email;
      if (!validateAuthorizedEmail(targetEmail, liveDomains)) {
        toast.error(`Only ${formatAuthorizedDomainsLabel(liveDomains)} accounts are allowed.`);
        return;
      }

      let uid = user?.uid || '';
      let createdNewAuthUser: import('firebase/auth').User | null = null;
      if (!isGoogleUserPendingProfile) {
        const cred = await createUserWithEmailAndPassword(
          auth,
          normalizeEmail(data.email),
          data.password!
        );
        await updateProfile(cred.user, { displayName: data.name.trim() });
        if (!cred.user.emailVerified) {
          try {
            sessionStorage.setItem(
              'uba_pending_reg_draft_v1',
              JSON.stringify({
                email: normalizeEmail(data.email),
                name: data.name.trim(),
                mobile: normalizeMobile(data.mobile),
                className: data.className,
                department: data.department,
                customDepartment: customDepartment.trim(),
                section: data.section,
                rollNumber: normalizeRollNumber(data.rollNumber),
                selectedSport: data.selectedSport,
                extraFields,
              })
            );
          } catch {
            // Ignore storage quota errors
          }
          await sendEmailVerification(cred.user).catch(() => {});
          await signOut(auth).catch(() => {});
          setPendingVerificationEmail(normalizeEmail(data.email));
          toast.success(
            'Verification email sent! Confirm the link in your RIT inbox, then sign in on Login to complete your profile.',
            { duration: 7000 }
          );
          return;
        }
        uid = cred.user.uid;
        createdNewAuthUser = cred.user;
      } else if (user && !user.emailVerified) {
        await sendEmailVerification(user).catch(() => {});
        await signOut(auth).catch(() => {});
        setPendingVerificationEmail(normalizeEmail(targetEmail));
        toast.error('Please verify your college email inbox before creating your profile.', {
          duration: 7000,
        });
        return;
      }

      try {
        await createStudentProfileAtomically(uid, {
          name: data.name.trim(),
          mobile: normalizeMobile(data.mobile),
          email: normalizeEmail(targetEmail),
          className: data.className,
          department: resolvedDepartment,
          section: data.section,
          rollNumber: normalizeRollNumber(data.rollNumber),
          selectedSport: data.selectedSport,
          teamId: null,
          teamRole: null,
          extraFields,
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

      const createdProfile = await getStudentProfile(uid);
      await claimSingleSession(uid).catch(() => {});
      upsertSavedAccount({
        email: normalizeEmail(targetEmail),
        displayName: data.name.trim(),
        photoURL: user?.photoURL || undefined,
        provider: isGoogleUserPendingProfile ? 'google' : 'password',
        accountType: 'student',
      });
      setStudentProfile(createdProfile);
      toast.success('Registration complete! Added as an active user.');
      navigate('/dashboard');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Registration failed';
      if (msg.includes('auth/email-already-in-use')) {
        toast.error('This email address is already registered. Please log in instead.');
      } else if (msg.includes('auth/too-many-requests') || msg.includes('auth/network-request-failed')) {
        toast.error('High traffic or unstable network detected. Please wait a few seconds and retry.');
      } else if (
        msg.includes('permission-denied') ||
        msg.toLowerCase().includes('insufficient permissions')
      ) {
        toast.error(
          'Missing or insufficient Firestore permissions. Verify Firestore security rules are deployed and your official RIT email & details are valid.',
          { duration: 6000 }
        );
      } else {
        toast.error(msg);
      }
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (!registrationOpen) {
      toast.error('Registration is currently closed.');
      return;
    }

    setLoading(true);
    setAuthConfigError(null);
    try {
      const outcome = await signInWithGoogle('student_register', {
        authorizedDomains: allowedDomains,
        restrictToCollegeDomain: true,
      });
      if (outcome.status !== 'success') {
        if (outcome.status === 'redirecting') {
          toast('Opening Google Sign-In...');
        }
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
        toast.success('Signed in as Administrator');
        navigate('/admin');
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
        setStudentProfile(res.profile);
        toast.success('Welcome back!');
        navigate('/dashboard');
        return;
      }

      if (res.firestoreWarning) {
        toast.error(res.firestoreWarning, { duration: 6000 });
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
      setValue('name', discoveredName);
      setValue('email', res.email);
      if (discoveredDept) {
        setValue('department', discoveredDept);
      }
      setStep(0);
      toast.success('New RIT Google account discovered & saved! Complete your student profile below.');
    } catch (err: unknown) {
      if (err instanceof GoogleAuthError && err.isConfigIssue) {
        setAuthConfigError(err.message);
      }
      const msg = err instanceof Error ? err.message : 'Google sign-in failed';
      if (msg) {
        toast.error(msg, { duration: 6000 });
      }
    } finally {
      setLoading(false);
    }
  };

  const filteredSportsList = useMemo(() => {
    return activeSports.filter((s) => {
      if (sportCategoryFilter === 'outdoor') return s.category !== 'indoor';
      if (sportCategoryFilter === 'indoor') return s.category === 'indoor';
      if (sportCategoryFilter === 'solo') return s.teamCapacity === 1;
      return true;
    });
  }, [activeSports, sportCategoryFilter]);

  const groupedFilteredSports = useMemo(
    () => groupSportsByCategory(filteredSportsList),
    [filteredSportsList]
  );

  const groupedAllActiveSports = useMemo(
    () => groupSportsByCategory(activeSports),
    [activeSports]
  );

  return (
    <>
      <div className="mb-3 text-center">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-forest uppercase leading-tight">
          {isGoogleUserPendingProfile ? 'Finish Registration' : `Join ${eventTitle}`}
        </h1>
        <p className="text-charcoal-muted text-xs sm:text-sm mt-1">
          Use your <span className="text-forest font-semibold">@{allowedDomains[0]}</span> account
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
      ) : pendingVerificationEmail ? (
        <div className="rounded-[34px] bg-cream-surface border border-success/40 p-5 sm:p-6 text-center shadow-lg">
          <ShieldCheck className="w-11 h-11 text-success mx-auto mb-3" />
          <h2 className="text-forest font-semibold text-xl mb-2">Verify Your College Inbox</h2>
          <p className="text-charcoal-muted text-sm mb-5">
            We sent a verification link to <strong className="text-forest">{pendingVerificationEmail}</strong>. Open
            that link first, then sign in on Student Login to complete your registration.
          </p>
          <Link to="/login" className="btn-primary rounded-2xl">
            Go to Student Login
          </Link>
        </div>
      ) : (
        <>
          {isGoogleUserPendingProfile && (
            <div className="mb-4 p-3 rounded-2xl bg-success/10 border border-success/30 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-success font-medium">
                <ShieldCheck className="w-4 h-4 flex-shrink-0" />
                <span>
                  Signed in as <strong>{user?.email}</strong>. Complete your profile below.
                </span>
              </div>
              <button
                type="button"
                onClick={() => signOut(auth)}
                className="text-xs text-charcoal-muted hover:text-forest underline whitespace-nowrap"
              >
                Switch account
              </button>
            </div>
          )}

          {(emailPasswordEnabled || isGoogleUserPendingProfile) && (
            <>
              {/* Stepper */}
              <div className="flex items-center justify-between mb-3 px-1">
                {STEPS.map((s, i) => (
                  <React.Fragment key={s}>
                    <div className="flex flex-col items-center gap-1">
                      <div
                        className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                          i < step
                            ? 'bg-success text-white'
                            : i === step
                            ? 'bg-forest text-white ring-4 ring-gold/30'
                            : 'bg-stone/70 text-charcoal-muted'
                        }`}
                      >
                        {i < step ? '✓' : i + 1}
                      </div>
                      <span className={`text-[11px] ${i === step ? 'text-forest font-semibold' : 'text-charcoal-muted'}`}>
                        {s}
                      </span>
                    </div>
                    {i < STEPS.length - 1 && (
                      <div className={`flex-1 h-0.5 mx-2 rounded ${i < step ? 'bg-success' : 'bg-stone'}`} />
                    )}
                  </React.Fragment>
                ))}
              </div>

              <div className="rounded-[34px]">
                <motion.div
                  key={step}
                  initial={{ opacity: 0, x: 14 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="rounded-[34px] bg-cream-surface border border-stone p-4 sm:p-5 shadow-xl shadow-charcoal/10"
                >
                      <form onSubmit={(e) => { e.preventDefault(); void handleSubmit(onSubmit)(e); }}>
                        {step === 0 && (
                          <div className="space-y-3">
                            <h2 className="text-forest font-semibold text-base">Personal Details</h2>
                            <div>
                              <label className="label">Full Name *</label>
                              <input {...register('name')} className="input-field" placeholder="Enter your full name" />
                              {errors.name && <p role="alert" className="text-terracotta-dark text-xs mt-1 font-medium">⚠ {errors.name.message}</p>}
                            </div>
                            <div>
                              <label className="label">Mobile Number (10 digits) *</label>
                              <input
                                {...register('mobile')}
                                className="input-field"
                                placeholder="e.g. 9876543210"
                                maxLength={10}
                                inputMode="numeric"
                              />
                              {errors.mobile && <p role="alert" className="text-terracotta-dark text-xs mt-1 font-medium">⚠ {errors.mobile.message}</p>}
                            </div>
                            <div>
                              <label className="label">College Email *</label>
                              <div className="relative">
                                <input
                                  {...register('email')}
                                  readOnly={isGoogleUserPendingProfile}
                                  className={`input-field ${isGoogleUserPendingProfile ? 'opacity-75 pr-10 cursor-not-allowed' : ''}`}
                                  placeholder={`name@${allowedDomains[0]}`}
                                  type="email"
                                />
                                {isGoogleUserPendingProfile && (
                                  <Lock className="w-4 h-4 text-success absolute right-3.5 top-1/2 -translate-y-1/2" />
                                )}
                              </div>
                              {errors.email && <p role="alert" className="text-terracotta-dark text-xs mt-1 font-medium">⚠ {errors.email.message}</p>}
                            </div>
                          </div>
                        )}

                        {step === 1 && (
                          <div className="space-y-4">
                            <h2 className="text-forest font-semibold text-lg">Academic Details</h2>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                              <div>
                                <label className="label">Class / Year *</label>
                                <select {...register('className')} className="input-field">
                                  <option value="">Select Class</option>
                                  {['I Year', 'II Year', 'III Year', 'IV Year', 'PG I Year', 'PG II Year'].map((c) => (
                                    <option key={c} value={c}>{c}</option>
                                  ))}
                                </select>
                                {errors.className && <p role="alert" className="text-terracotta-dark text-xs mt-1 font-medium">⚠ {errors.className.message}</p>}
                              </div>
                              <div>
                                <label className="label">Department (Dept) *</label>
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
                                <label className="label">Specify Department *</label>
                                <input
                                  value={customDepartment}
                                  onChange={(e) => setCustomDepartment(e.target.value)}
                                  className="input-field"
                                  placeholder="e.g. Robotics & Automation"
                                  maxLength={60}
                                />
                              </div>
                            )}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                              <div>
                                <label className="label">Section *</label>
                                <select {...register('section')} className="input-field">
                                  <option value="">Select Section</option>
                                  {['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'].map((s) => (
                                    <option key={s} value={s}>{s}</option>
                                  ))}
                                </select>
                                {errors.section && <p role="alert" className="text-terracotta-dark text-xs mt-1 font-medium">⚠ {errors.section.message}</p>}
                              </div>
                              <div>
                                <div className="flex items-center justify-between gap-2 mb-1.5">
                                  <label className="label mb-0">Roll Number (13 Digits) *</label>
                                  <span
                                    className={`text-[10px] font-mono font-bold ${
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
                                  placeholder="e.g. 2117240010012 (13 digits)"
                                />
                                {errors.rollNumber && (
                                  <p role="alert" className="text-terracotta-dark text-xs mt-1 font-medium">⚠ {errors.rollNumber.message}</p>
                                )}
                              </div>
                            </div>
                          </div>
                        )}

                        {step === 2 && (
                          <div>
                            <div className="flex items-center justify-between mb-3">
                              <h2 className="text-forest font-semibold text-lg">Select Priority Sport</h2>
                              <span className="text-xs text-gold-ink font-semibold">Choose exactly 1</span>
                            </div>

                            {!sportRegistrationOpen ? (
                              <div className="p-4 rounded-xl bg-gold/15 border border-gold/45 text-gold-ink text-sm font-medium">
                                Sport registration is currently paused by the administrator.
                              </div>
                            ) : (
                              <>
                                {/* Real-time Sport Category Filter Pills */}
                                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar mb-3">
                                  {(
                                    [
                                      { id: 'all', label: `All (${activeSports.length})` },
                                      { id: 'outdoor', label: `Outdoor Sports (${groupedAllActiveSports.outdoor.length})` },
                                      { id: 'indoor', label: `Indoor Sports (${groupedAllActiveSports.indoor.length})` },
                                      { id: 'solo', label: `Solo (${activeSports.filter((s) => s.teamCapacity === 1).length})` },
                                    ] as const
                                  ).map((tab) => (
                                    <button
                                      key={tab.id}
                                      type="button"
                                      onClick={() => setSportCategoryFilter(tab.id)}
                                      className={`px-3 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap transition-colors ${
                                        sportCategoryFilter === tab.id
                                          ? 'bg-forest text-white'
                                          : 'bg-stone/50 text-charcoal-muted hover:text-forest'
                                      }`}
                                    >
                                      {tab.label}
                                    </button>
                                  ))}
                                </div>

                                <div className="space-y-4 max-h-80 overflow-y-auto pr-1">
                                  {(
                                    [
                                      { label: 'Outdoor Sports', list: groupedFilteredSports.outdoor },
                                      { label: 'Indoor Sports', list: groupedFilteredSports.indoor },
                                    ] as const
                                  )
                                    .filter((grp) => grp.list.length > 0)
                                    .map((grp) => (
                                      <div key={grp.label}>
                                        <div className="flex items-center justify-between mb-2">
                                          <span className="text-[11px] font-bold uppercase tracking-wider text-forest">
                                            {grp.label}
                                          </span>
                                          <span className="text-[10px] font-semibold text-charcoal-muted">
                                            {grp.list.length} {grp.list.length === 1 ? 'sport' : 'sports'}
                                          </span>
                                        </div>
                                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                                          {grp.list.map((sport) => {
                                            const active = selectedSportValue === sport.id;
                                            return (
                                              <button
                                                key={sport.id}
                                                type="button"
                                                onClick={() => {
                                                  setValue('selectedSport', sport.id, { shouldValidate: true });
                                                  setExtraFields({});
                                                  setExtraFieldErrors({});
                                                }}
                                                className={`text-left relative rounded-xl overflow-hidden cursor-pointer border-2 transition-all aspect-[4/3] bg-forest-deep ${
                                                  active
                                                    ? 'border-forest shadow-md ring-2 ring-gold/60'
                                                    : 'border-stone hover:border-forest/50'
                                                }`}
                                              >
                                                <img
                                                  src={getSportImage(sport, 360)}
                                                  alt={sport.name}
                                                  loading="lazy"
                                                  decoding="async"
                                                  onError={(e) => {
                                                    e.currentTarget.onerror = null;
                                                    e.currentTarget.src = getSportFallbackImage(sport, 360);
                                                  }}
                                                  className="w-full h-full object-cover object-center"
                                                />
                                                <div className="absolute inset-0 bg-gradient-to-t from-forest-deep/90 via-forest-deep/25 to-transparent" />
                                                <div className="absolute top-1.5 left-2">
                                                  <span className="text-[9px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-forest/85 text-cream/90 border border-white/15">
                                                    {getSportCategoryLabel(sport.category).replace(' Sports', '')}
                                                  </span>
                                                </div>
                                                <div className="absolute bottom-2 left-2.5 right-2.5">
                                                  <div className="text-white text-xs font-bold leading-tight">{sport.name}</div>
                                                  <div className="text-gold text-[11px] font-medium">
                                                    {sport.teamCapacity === 1
                                                      ? 'Solo (1 Player)'
                                                      : `Team of ${sport.teamCapacity}`}
                                                  </div>
                                                </div>
                                                {active && (
                                                  <div className="absolute top-2 right-2 w-5 h-5 bg-forest border border-gold rounded-full flex items-center justify-center">
                                                    <span className="text-white text-xs font-bold">✓</span>
                                                  </div>
                                                )}
                                              </button>
                                            );
                                          })}
                                        </div>
                                      </div>
                                    ))}
                                </div>
                                {errors.selectedSport && (
                                  <p role="alert" className="text-terracotta-dark text-xs mt-2 font-medium">⚠ {errors.selectedSport.message}</p>
                                )}

                                {selectedSportData?.equipmentRequirements && (
                                  <div className="mt-3 p-3 rounded-xl bg-cream border border-stone text-xs text-charcoal-muted">
                                    <span className="text-gold-ink font-semibold">Equipment Note: </span>
                                    {selectedSportData.equipmentRequirements}
                                  </div>
                                )}

                                {selectedSportData?.customFields && selectedSportData.customFields.length > 0 && (
                                  <div className="mt-4 space-y-3 border-t border-stone pt-4">
                                    <div className="text-xs font-semibold uppercase tracking-wider text-forest">
                                      {selectedSportData.name} — Required Specifications
                                    </div>
                                    {selectedSportData.customFields.map((field) => (
                                      <div key={field.id}>
                                        <label className="label">
                                          {field.label} {field.required && '*'}
                                        </label>
                                        {field.type === 'select' && field.options?.length ? (
                                          <select
                                            className="input-field"
                                            value={extraFields[field.id] || ''}
                                            onChange={(e) => {
                                              setExtraFields((prev) => ({ ...prev, [field.id]: e.target.value }));
                                              setExtraFieldErrors((prev) => ({ ...prev, [field.id]: '' }));
                                            }}
                                          >
                                            <option value="">Select {field.label}</option>
                                            {field.options.map((opt) => (
                                              <option key={opt} value={opt}>{opt}</option>
                                            ))}
                                          </select>
                                        ) : (
                                          <input
                                            type={field.type === 'number' ? 'number' : 'text'}
                                            className="input-field"
                                            placeholder={field.placeholder || field.label}
                                            value={extraFields[field.id] || ''}
                                            onChange={(e) => {
                                              setExtraFields((prev) => ({ ...prev, [field.id]: e.target.value }));
                                              setExtraFieldErrors((prev) => ({ ...prev, [field.id]: '' }));
                                            }}
                                          />
                                        )}
                                        {extraFieldErrors[field.id] && (
                                          <p role="alert" className="text-terracotta-dark text-xs mt-1 font-medium">⚠ {extraFieldErrors[field.id]}</p>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                        )}

                        {step === 3 && !isGoogleUserPendingProfile && (
                          <div className="space-y-4">
                            <h2 className="text-forest font-semibold text-lg">Create Password</h2>
                            <div>
                              <label className="label">Password *</label>
                              <div className="relative">
                                <input
                                  {...register('password')}
                                  type={showPassword ? 'text' : 'password'}
                                  className="input-field pr-10"
                                  placeholder="Minimum 6 characters"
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
                              <label className="label">Confirm Password *</label>
                              <input
                                {...register('confirmPassword')}
                                type="password"
                                className="input-field"
                                placeholder="Re-enter your password"
                              />
                            </div>
                            {pwdError && <p role="alert" className="text-terracotta-dark text-xs font-medium">⚠ {pwdError}</p>}
                          </div>
                        )}

                        <div className="flex items-center justify-between mt-4 pt-3.5 border-t border-stone">
                          {step > 0 ? (
                            <button type="button" onClick={() => setStep((s) => s - 1)} className="btn-ghost text-sm">
                              <ArrowLeft className="w-4 h-4" /> Back
                            </button>
                          ) : (
                            <Link to="/login" className="btn-ghost text-sm">
                              Already registered? Sign in
                            </Link>
                          )}

                          {step < STEPS.length - 1 ? (
                            <button
                              type="button"
                              onClick={nextStep}
                              disabled={checkingStep}
                              className="btn-primary text-sm px-6"
                            >
                              {checkingStep ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <>
                                  Next <ChevronRight className="w-4 h-4" />
                                </>
                              )}
                            </button>
                          ) : (
                            <button type="submit" disabled={loading} className="btn-primary text-sm px-6">
                              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                              {loading ? 'Registering...' : 'Complete Registration'}
                            </button>
                          )}
                        </div>
                      </form>
                    </motion.div>
                    </div>
                  </>
                )}

              {!isGoogleUserPendingProfile && (
                <div className="mt-3.5">
                  {emailPasswordEnabled && (
                    <div className="relative flex items-center gap-3 mb-3.5">
                      <div className="flex-1 h-px bg-stone" />
                      <span className="text-charcoal-muted text-[11px] uppercase tracking-wider">
                        or
                      </span>
                      <div className="flex-1 h-px bg-stone" />
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={handleGoogleSignIn}
                    disabled={loading}
                    className="w-full bg-cream-elevated hover:bg-stone/35 border border-stone-dark hover:border-forest rounded-2xl px-4 py-3 text-charcoal text-sm font-semibold flex items-center justify-center gap-3 transition-colors shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest"
                  >
                    <GoogleIcon className="w-5 h-5" />
                    Continue with College Google
                  </button>
                  <AuthConfigAlert message={authConfigError} />
                </div>
              )}
              </>
            )}
    </>
  );
}
