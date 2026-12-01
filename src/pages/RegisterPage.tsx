import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  createUserWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { auth } from '../lib/firebase';
import {
  checkStudentLockExists,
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
  DEFAULT_AUTHORIZED_DOMAINS,
  DEPARTMENT_OPTIONS,
  useAppStore,
} from '../store/appStore';
import {
  formatAuthorizedDomainsLabel,
  getDisplayEventTitle,
  normalizeEmail,
  normalizeMobile,
  normalizeRollNumber,
  optimizeImageUrl,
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
  Dumbbell,
  Users,
  ShieldCheck,
  AlertCircle,
} from 'lucide-react';
import Navbar from '../components/layout/Navbar';
import GoogleIcon from '../components/ui/GoogleIcon';
import AuthConfigAlert from '../components/ui/AuthConfigAlert';
import ArenaBackdrop3D from '../components/three/ArenaBackdrop3D';
import PortalStage3D from '../components/three/PortalStage3D';
import Tilt3DCard from '../components/ui/Tilt3DCard';

const DEFAULT_REG_BG =
  'https://images.unsplash.com/photo-1517649763962-0c623066013b?w=1200&q=80';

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
  const [extraFields, setExtraFields] = useState<Record<string, string>>({});
  const [extraFieldErrors, setExtraFieldErrors] = useState<Record<string, string>>({});
  const [customDepartment, setCustomDepartment] = useState('');
  const [pwdError, setPwdError] = useState<string | null>(null);
  const [authConfigError, setAuthConfigError] = useState<string | null>(null);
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
    }
  }, [user, studentProfile, setValue]);

  const selectedSportValue = useWatch({ control, name: 'selectedSport' });
  const selectedDepartmentValue = useWatch({ control, name: 'department' });
  const watchedName = useWatch({ control, name: 'name' });
  const watchedClassName = useWatch({ control, name: 'className' });
  const watchedRollNumber = useWatch({ control, name: 'rollNumber' });

  const selectedSportData = useMemo(
    () => sports.find((s) => s.id === (selectedSportValue || searchParams.get('sport') || '')) || null,
    [sports, selectedSportValue, searchParams]
  );

  useEffect(() => {
    const paramSport = searchParams.get('sport');
    if (paramSport && !selectedSportValue) {
      const matched = sports.find((s) => s.id === paramSport);
      if (matched) {
        setValue('selectedSport', matched.id, { shouldValidate: false });
      }
    }
  }, [searchParams, sports, selectedSportValue, setValue]);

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
        uid = cred.user.uid;
        createdNewAuthUser = cred.user;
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
      } catch (txErr) {
        if (createdNewAuthUser) {
          await createdNewAuthUser.delete().catch(() => {});
        }
        throw txErr;
      }

      const createdProfile = await getStudentProfile(uid);
      setStudentProfile(createdProfile);
      toast.success('Registration complete! Welcome to UBA Event.');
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

      if (res.profile) {
        setStudentProfile(res.profile);
        toast.success('Welcome back!');
        navigate('/dashboard');
        return;
      }

      if (res.firestoreWarning) {
        toast.error(res.firestoreWarning, { duration: 6000 });
      }

      if (res.displayName) setValue('name', res.displayName);
      setValue('email', res.email);
      setStep(0);
      toast.success('College Google account verified! Please complete your student profile.');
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

  const showcaseBg = selectedSportData?.imageUrl || DEFAULT_REG_BG;
  const liveName = watchedName?.trim();
  const liveClass = watchedClassName;
  const liveDept =
    selectedDepartmentValue === 'Other'
      ? customDepartment.trim() || 'Other'
      : selectedDepartmentValue;
  const liveRoll = watchedRollNumber?.trim();

  const filteredSportsList = useMemo(() => {
    return sports.filter((s) => {
      if (sportCategoryFilter === 'outdoor') return s.category !== 'indoor';
      if (sportCategoryFilter === 'indoor') return s.category === 'indoor';
      if (sportCategoryFilter === 'solo') return s.teamCapacity === 1;
      return true;
    });
  }, [sports, sportCategoryFilter]);

  return (
    <div className="min-h-screen bg-navy relative overflow-hidden">
      <PortalStage3D accent={selectedSportData?.teamCapacity === 1 ? 'emerald' : 'orange'} showCanvas={false} />
      <Navbar />
      <div className="relative z-10 min-h-screen flex flex-col lg:flex-row pt-16">
        {/* Left Athletic Visual Panel (Dynamic 3D Live Athlete Pass) */}
        <div className="hidden lg:flex lg:w-5/12 relative overflow-hidden border-r border-white/10">
          <motion.img
            key={showcaseBg}
            src={showcaseBg}
            alt={selectedSportData?.name || 'UBA Event'}
            initial={{ opacity: 0.4, scale: 1.05 }}
            animate={{ opacity: 0.82, scale: 1 }}
            transition={{ duration: 0.6 }}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-navy via-navy/55 to-navy/35" />
          <ArenaBackdrop3D
            variant="panel"
            accent={selectedSportData?.teamCapacity === 1 ? 'emerald' : 'orange'}
          />
          <div className="relative z-10 flex flex-col justify-between p-10 w-full">
            {/* Real-time 3D Live Athlete Preview Card */}
            <Tilt3DCard maxTilt={8} glowColor="rgba(255, 107, 26, 0.25)" className="rounded-2xl max-w-sm mt-2">
              <div className="rounded-2xl bg-midnight/85 border border-orange/35 p-4 backdrop-blur-md shadow-2xl">
                <div className="flex items-center justify-between gap-2 pb-2.5 mb-3 border-b border-white/10">
                  <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber">
                    Live 3D Athlete Pass Preview
                  </span>
                  <span className="badge badge-orange text-[10px]">
                    Step {step + 1}/{STEPS.length}
                  </span>
                </div>
                <div style={{ transform: 'translateZ(18px)' }} className="space-y-1.5">
                  <div className="font-display text-2xl font-bold text-white uppercase truncate">
                    {liveName || 'Your Name'}
                  </div>
                  <div className="text-xs text-gray-cool flex flex-wrap gap-2">
                    <span>{liveClass || 'Year'}</span>
                    <span>•</span>
                    <span>{liveDept || 'Department'}</span>
                    {liveRoll && (
                      <>
                        <span>•</span>
                        <span className="font-mono text-amber">{liveRoll.toUpperCase()}</span>
                      </>
                    )}
                  </div>
                </div>
                <div className="mt-3 pt-2.5 border-t border-white/10 flex items-center justify-between text-xs">
                  <span className="text-gray-cool">Priority Sport</span>
                  <span className="text-orange font-bold uppercase">
                    {selectedSportData?.name || 'Choose in Step 3'}
                  </span>
                </div>
              </div>
            </Tilt3DCard>

            <div>
              <div className="inline-flex items-center gap-2 bg-orange/15 border border-orange/35 rounded-full px-3.5 py-1.5 mb-4">
                <Dumbbell className="w-3.5 h-3.5 text-orange" />
                <span className="text-orange text-xs font-bold uppercase tracking-wider">
                  {selectedSportData ? selectedSportData.name : eventTitle}
                </span>
              </div>
              <h2 className="font-display text-4xl font-bold text-white uppercase leading-tight mb-3">
                {selectedSportData
                  ? `${selectedSportData.name} Roster`
                  : 'Register for the Championship'}
              </h2>
              <p className="text-gray-cool text-sm leading-relaxed max-w-md mb-6">
                {selectedSportData
                  ? selectedSportData.description
                  : `Sign up using your official RIT college email (${domainLabel}). Select one priority sport and form your squad.`}
              </p>
              {selectedSportData && (
                <div className="grid grid-cols-2 gap-3 max-w-sm">
                  <div className="bg-midnight/90 border border-white/15 rounded-xl p-3 backdrop-blur-md">
                    <div className="text-[11px] text-gray-cool uppercase">Team Capacity</div>
                    <div className="text-amber font-bold text-lg flex items-center gap-1.5 mt-0.5">
                      <Users className="w-4 h-4 text-orange" />
                      {selectedSportData.teamCapacity === 1
                        ? '1 Player (Solo)'
                        : `${selectedSportData.teamCapacity} Players`}
                    </div>
                  </div>
                  <div className="bg-midnight/90 border border-white/15 rounded-xl p-3 backdrop-blur-md">
                    <div className="text-[11px] text-gray-cool uppercase">Model</div>
                    <div className="text-white font-bold text-lg capitalize mt-0.5">
                      {selectedSportData.participationModel}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="flex-1 flex items-center justify-center px-4 sm:px-8 py-10 lg:py-16">
          <div className="w-full max-w-xl">
            <motion.div initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} className="mb-5">
              <div className="inline-flex items-center gap-2 bg-orange/10 border border-orange/30 rounded-full px-3.5 py-1.5 mb-3">
                <UserPlus className="w-3.5 h-3.5 text-orange" />
                <span className="text-orange text-xs font-semibold uppercase tracking-wider">
                  {isGoogleUserPendingProfile ? 'Complete Google Profile' : 'Student Registration'}
                </span>
              </div>
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-white uppercase">
                {isGoogleUserPendingProfile ? 'Finish Your Registration' : `Join ${eventTitle}`}
              </h1>
              <p className="text-gray-cool text-sm mt-1">
                Authorized domain:{' '}
                <span className="text-amber font-medium">{domainLabel}</span>
              </p>
            </motion.div>

            {/* Compact Live Pass Strip on Mobile */}
            {(liveName || selectedSportData) && (
              <div className="lg:hidden mb-4 p-3 rounded-xl bg-midnight/90 border border-orange/30 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="text-[10px] text-amber font-bold uppercase tracking-wider">Live Pass Preview</div>
                  <div className="text-white font-semibold truncate">{liveName || 'New Participant'}</div>
                </div>
                {selectedSportData && (
                  <span className="badge badge-orange text-[10px] flex-shrink-0">
                    {selectedSportData.name}
                  </span>
                )}
              </div>
            )}

            {!registrationOpen ? (
              <div className="card border-red-500/30 text-center py-10">
                <AlertCircle className="w-12 h-12 text-red-400 mx-auto mb-3" />
                <h2 className="text-white font-semibold text-xl mb-2">Registration Closed</h2>
                <p className="text-gray-cool text-sm mb-6">
                  Student registrations are currently closed by the administrator. Please check back later or login if you already registered.
                </p>
                <Link to="/login" className="btn-secondary">
                  Student Login
                </Link>
              </div>
            ) : (
              <>
                {!isGoogleUserPendingProfile && (
                  <div className="mb-6">
                    <button
                      type="button"
                      onClick={handleGoogleSignIn}
                      disabled={loading}
                      className="w-full bg-midnight hover:bg-white/5 border border-orange/40 rounded-xl px-4 py-3.5 text-white text-sm font-semibold flex items-center justify-center gap-3 transition-all shadow-lg shadow-black/20"
                    >
                      <GoogleIcon className="w-5 h-5" />
                      Continue with College Google Account ({allowedDomains[0]})
                    </button>
                    <AuthConfigAlert message={authConfigError} />
                    {emailPasswordEnabled && (
                      <div className="relative flex items-center gap-3 my-5">
                        <div className="flex-1 h-px bg-white/10" />
                        <span className="text-gray-cool text-xs uppercase tracking-wider">
                          Or register with email
                        </span>
                        <div className="flex-1 h-px bg-white/10" />
                      </div>
                    )}
                  </div>
                )}

                {isGoogleUserPendingProfile && (
                  <div className="mb-5 p-3.5 rounded-xl bg-emerald/10 border border-emerald/30 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 text-xs text-emerald">
                      <ShieldCheck className="w-4 h-4 flex-shrink-0" />
                      <span>
                        Signed in as <strong>{user?.email}</strong>. Fill out your details below to activate your account.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => signOut(auth)}
                      className="text-xs text-gray-cool hover:text-white underline whitespace-nowrap"
                    >
                      Switch account
                    </button>
                  </div>
                )}

                {(emailPasswordEnabled || isGoogleUserPendingProfile) && (
                  <>
                    {/* Stepper */}
                    <div className="flex items-center justify-between mb-6 px-1">
                      {STEPS.map((s, i) => (
                        <React.Fragment key={s}>
                          <div className="flex flex-col items-center gap-1">
                            <div
                              className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                                i < step
                                  ? 'bg-emerald text-white'
                                  : i === step
                                  ? 'bg-orange text-white ring-4 ring-orange/20'
                                  : 'bg-white/10 text-gray-cool'
                              }`}
                            >
                              {i < step ? '✓' : i + 1}
                            </div>
                            <span className={`text-xs ${i === step ? 'text-orange font-semibold' : 'text-gray-cool'}`}>
                              {s}
                            </span>
                          </div>
                          {i < STEPS.length - 1 && (
                            <div className={`flex-1 h-0.5 mx-2 rounded ${i < step ? 'bg-emerald' : 'bg-white/10'}`} />
                          )}
                        </React.Fragment>
                      ))}
                    </div>

                    <Tilt3DCard maxTilt={2} scale={1.003} glowColor="rgba(255, 107, 26, 0.12)" className="rounded-xl">
                      <motion.div key={step} initial={{ opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }} className="card">
                      <form onSubmit={(e) => { e.preventDefault(); void handleSubmit(onSubmit)(e); }}>
                        {step === 0 && (
                          <div className="space-y-4">
                            <h2 className="text-white font-semibold text-lg">Personal Details</h2>
                            <div>
                              <label className="label">Full Name *</label>
                              <input {...register('name')} className="input-field" placeholder="Enter your full name" />
                              {errors.name && <p className="text-red-400 text-xs mt-1">{errors.name.message}</p>}
                            </div>
                            <div>
                              <label className="label">Indian Mobile Number (10 digits) *</label>
                              <input
                                {...register('mobile')}
                                className="input-field"
                                placeholder="e.g. 9876543210"
                                maxLength={10}
                                inputMode="numeric"
                              />
                              {errors.mobile && <p className="text-red-400 text-xs mt-1">{errors.mobile.message}</p>}
                            </div>
                            <div>
                              <label className="label">Official College Email *</label>
                              <div className="relative">
                                <input
                                  {...register('email')}
                                  readOnly={isGoogleUserPendingProfile}
                                  className={`input-field ${isGoogleUserPendingProfile ? 'opacity-70 pr-10 cursor-not-allowed' : ''}`}
                                  placeholder={
                                    allowedDomains[0] === 'ritchennai.edu.in'
                                      ? 'name@dept.ritchennai.edu.in or name@ritchennai.edu.in'
                                      : `name@${allowedDomains[0]}`
                                  }
                                  type="email"
                                />
                                {isGoogleUserPendingProfile && (
                                  <Lock className="w-4 h-4 text-emerald absolute right-3.5 top-1/2 -translate-y-1/2" />
                                )}
                              </div>
                              {errors.email && <p className="text-red-400 text-xs mt-1">{errors.email.message}</p>}
                            </div>
                          </div>
                        )}

                        {step === 1 && (
                          <div className="space-y-4">
                            <h2 className="text-white font-semibold text-lg">Academic Details</h2>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                              <div>
                                <label className="label">Class / Year *</label>
                                <select {...register('className')} className="input-field">
                                  <option value="">Select Class</option>
                                  {['I Year', 'II Year', 'III Year', 'IV Year', 'PG I Year', 'PG II Year'].map((c) => (
                                    <option key={c} value={c}>{c}</option>
                                  ))}
                                </select>
                                {errors.className && <p className="text-red-400 text-xs mt-1">{errors.className.message}</p>}
                              </div>
                              <div>
                                <label className="label">Department (Dept) *</label>
                                <select {...register('department')} className="input-field">
                                  <option value="">Select Department</option>
                                  {DEPARTMENT_OPTIONS.map((dept) => (
                                    <option key={dept} value={dept}>{dept}</option>
                                  ))}
                                </select>
                                {errors.department && <p className="text-red-400 text-xs mt-1">{errors.department.message}</p>}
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
                                {errors.section && <p className="text-red-400 text-xs mt-1">{errors.section.message}</p>}
                              </div>
                              <div>
                                <div className="flex items-center justify-between gap-2 mb-1.5">
                                  <label className="label mb-0">Roll Number (13 Digits) *</label>
                                  <span
                                    className={`text-[10px] font-mono font-bold ${
                                      (liveRoll?.length || 0) === 13 ? 'text-emerald' : 'text-amber'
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
                                  <p className="text-red-400 text-xs mt-1">{errors.rollNumber.message}</p>
                                )}
                              </div>
                            </div>
                          </div>
                        )}

                        {step === 2 && (
                          <div>
                            <div className="flex items-center justify-between mb-3">
                              <h2 className="text-white font-semibold text-lg">Select Priority Sport</h2>
                              <span className="text-xs text-amber font-medium">Choose exactly 1</span>
                            </div>

                            {!sportRegistrationOpen ? (
                              <div className="p-4 rounded-xl bg-amber/10 border border-amber/30 text-amber text-sm">
                                Sport registration is currently paused by the administrator.
                              </div>
                            ) : (
                              <>
                                {/* Real-time Sport Category Filter Pills */}
                                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar mb-3">
                                  {(
                                    [
                                      { id: 'all', label: `All (${sports.length})` },
                                      { id: 'outdoor', label: 'Outdoor' },
                                      { id: 'indoor', label: 'Indoor' },
                                      { id: 'solo', label: 'Solo (1)' },
                                    ] as const
                                  ).map((tab) => (
                                    <button
                                      key={tab.id}
                                      type="button"
                                      onClick={() => setSportCategoryFilter(tab.id)}
                                      className={`px-3 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap transition-colors ${
                                        sportCategoryFilter === tab.id
                                          ? 'bg-orange text-white'
                                          : 'bg-white/5 text-gray-cool hover:text-white'
                                      }`}
                                    >
                                      {tab.label}
                                    </button>
                                  ))}
                                </div>

                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-72 overflow-y-auto pr-1">
                                  {filteredSportsList.map((sport) => {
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
                                        className={`text-left relative rounded-xl overflow-hidden cursor-pointer border-2 transition-all aspect-[4/3] ${
                                          active
                                            ? 'border-orange shadow-lg shadow-orange/25 ring-2 ring-orange/30'
                                            : 'border-white/10 hover:border-white/30'
                                        }`}
                                      >
                                        <img
                                          src={optimizeImageUrl(sport.imageUrl, 360)}
                                          alt={sport.name}
                                          loading="lazy"
                                          decoding="async"
                                          onError={(e) => {
                                            e.currentTarget.onerror = null;
                                            e.currentTarget.src = DEFAULT_REG_BG;
                                          }}
                                          className="w-full h-full object-cover"
                                        />
                                        <div className="absolute inset-0 bg-gradient-to-t from-navy/90 via-navy/25 to-transparent" />
                                        <div className="absolute bottom-2 left-2.5 right-2.5">
                                          <div className="text-white text-xs font-bold leading-tight">{sport.name}</div>
                                          <div className="text-amber text-[11px] font-medium">
                                            {sport.teamCapacity === 1
                                              ? 'Solo (1 Player)'
                                              : `Team of ${sport.teamCapacity}`}
                                          </div>
                                        </div>
                                        {active && (
                                          <div className="absolute top-2 right-2 w-5 h-5 bg-orange rounded-full flex items-center justify-center">
                                            <span className="text-white text-xs font-bold">✓</span>
                                          </div>
                                        )}
                                      </button>
                                    );
                                  })}
                                </div>
                                {errors.selectedSport && (
                                  <p className="text-red-400 text-xs mt-2">{errors.selectedSport.message}</p>
                                )}

                                {selectedSportData?.equipmentRequirements && (
                                  <div className="mt-3 p-3 rounded-lg bg-white/5 border border-white/10 text-xs text-gray-cool">
                                    <span className="text-amber font-semibold">Equipment Note: </span>
                                    {selectedSportData.equipmentRequirements}
                                  </div>
                                )}

                                {selectedSportData?.customFields && selectedSportData.customFields.length > 0 && (
                                  <div className="mt-4 space-y-3 border-t border-white/10 pt-4">
                                    <div className="text-xs font-semibold uppercase tracking-wider text-orange">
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
                                          <p className="text-red-400 text-xs mt-1">{extraFieldErrors[field.id]}</p>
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
                            <h2 className="text-white font-semibold text-lg">Create Password</h2>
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
                                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-cool hover:text-white"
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
                            {pwdError && <p className="text-red-400 text-xs">{pwdError}</p>}
                          </div>
                        )}

                        <div className="flex items-center justify-between mt-6 pt-4 border-t border-white/10">
                          {step > 0 ? (
                            <button type="button" onClick={() => setStep((s) => s - 1)} className="btn-ghost text-sm">
                              <ArrowLeft className="w-4 h-4" /> Back
                            </button>
                          ) : (
                            <Link to="/login" className="btn-ghost text-sm">
                              Already registered?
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
                    </Tilt3DCard>
                  </>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
