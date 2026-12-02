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

export default function RegisterPage() {
  const {
    user,
    studentProfile,
    isAdmin,
    eventSettings,
    setUser,
    setStudentProfile,
    setIsAdmin,
    setIsLoading,
  } = useAppStore();
  const navigate = useNavigate();

  const isGoogleUserPendingProfile = Boolean(user && !studentProfile);
  const STEPS = isGoogleUserPendingProfile
    ? ['Personal', 'Academic']
    : ['Personal', 'Academic', 'Account'];

  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const submittingRef = useRef(false);
  const [checkingStep, setCheckingStep] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [customDepartment, setCustomDepartment] = useState(
    () => readPendingRegDraft(user?.email)?.customDepartment || ''
  );
  const [pwdError, setPwdError] = useState<string | null>(null);
  const [authConfigError, setAuthConfigError] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && user) {
      if (isAdmin) {
        navigate('/admin', { replace: true });
      } else if (studentProfile) {
        navigate('/dashboard', { replace: true });
      }
    }
  }, [loading, user, isAdmin, studentProfile, navigate]);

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
      }
    }
  }, [user, studentProfile, setValue]);

  const selectedDepartmentValue = useWatch({ control, name: 'department' });
  const watchedRollNumber = useWatch({ control, name: 'rollNumber' });
  const liveRoll = watchedRollNumber?.trim();

  const { setSelectedSport } = useAuthShowcase();

  useEffect(() => {
    setSelectedSport(null);
  }, [setSelectedSport]);

  const stepFields: Record<number, (keyof FormData)[]> = {
    0: ['name', 'mobile', 'email'],
    1: ['className', 'department', 'section', 'rollNumber'],
    2: ['password', 'confirmPassword'],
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

      let uid = user?.uid || auth.currentUser?.uid || '';
      let createdNewAuthUser: import('firebase/auth').User | null = null;
      if (!isGoogleUserPendingProfile) {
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

      const fetchedProfile = await getStudentProfile(uid).catch(() => null);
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
        provider: isGoogleUserPendingProfile ? 'google' : 'password',
        accountType: 'student',
      });
      setUser(createdNewAuthUser || auth.currentUser || user);
      setIsAdmin(false);
      setStudentProfile(createdProfile);
      setIsLoading(false);
      toast.success('Registration complete! Welcome to your student dashboard.');
      navigate('/dashboard', { replace: true });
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

  const onInvalid = (fieldErrors: FieldErrors<FormData>) => {
    const step0Keys: (keyof FormData)[] = ['name', 'mobile', 'email'];
    const step1Keys: (keyof FormData)[] = ['className', 'department', 'section', 'rollNumber'];
    const errStep0 = step0Keys.find((k) => Boolean(fieldErrors[k]));
    const errStep1 = step1Keys.find((k) => Boolean(fieldErrors[k]));

    if (errStep0) {
      setStep(0);
      toast.error(fieldErrors[errStep0]?.message || 'Please complete your Personal details.');
      return;
    }
    if (errStep1) {
      setStep(1);
      toast.error(fieldErrors[errStep1]?.message || 'Please complete your Academic details.');
      return;
    }
    const firstMsg = Object.values(fieldErrors)[0]?.message;
    toast.error(typeof firstMsg === 'string' ? firstMsg : 'Please check your registration details.');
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
        setUser(outcome.credential.user);
        setIsAdmin(true);
        setIsLoading(false);
        toast.success('Signed in as Administrator');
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
        setUser(outcome.credential.user);
        setIsAdmin(false);
        setStudentProfile(res.profile);
        setIsLoading(false);
        toast.success('Welcome back!');
        navigate('/dashboard', { replace: true });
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
      setUser(outcome.credential.user);
      setIsAdmin(false);
      setIsLoading(false);
      setValue('name', discoveredName);
      setValue('email', res.email);
      if (discoveredDept) {
        setValue('department', discoveredDept);
      }
      setStep(0);
      toast.success('New RIT Google account discovered & saved! Complete your Personal & Academic details below.');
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
      ) : (
        <>
          {isGoogleUserPendingProfile && (
            <div className="mb-3 p-2.5 rounded-2xl bg-success/10 border border-success/30 flex items-center justify-between gap-3">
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
                  <form onSubmit={(e) => { e.preventDefault(); void handleSubmit(onSubmit, onInvalid)(e); }}>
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
                      <div className="space-y-3.5">
                        <h2 className="text-forest font-semibold text-base">Academic Details</h2>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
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
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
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

                    {step === 2 && !isGoogleUserPendingProfile && (
                      <div className="space-y-3.5">
                        <h2 className="text-forest font-semibold text-base">Create Password</h2>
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
