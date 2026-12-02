import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { sendEmailVerification, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { claimSingleSession, getStudentProfile, isAdminUser } from '../lib/firestore';
import {
  completeStudentGoogleAuth,
  GoogleAuthError,
  signInWithGoogle,
} from '../lib/googleAuth';
import {
  DEFAULT_AUTHORIZED_DOMAINS,
  useAppStore,
} from '../store/appStore';
import {
  formatAuthorizedDomainsLabel,
  getDisplayEventTitle,
  validateAuthorizedEmail,
} from '../utils/helpers';
import toast from 'react-hot-toast';
import { LogIn, Eye, EyeOff, Loader2 } from 'lucide-react';
import GoogleIcon from '../components/ui/GoogleIcon';
import AuthConfigAlert from '../components/ui/AuthConfigAlert';
import Tilt3DCard from '../components/ui/Tilt3DCard';

export default function LoginPage() {
  const navigate = useNavigate();
  const {
    user,
    studentProfile,
    isAdmin,
    isLoading,
    setStudentProfile,
    setIsAdmin,
    eventSettings,
  } = useAppStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [authConfigError, setAuthConfigError] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && !isLoading && user) {
      if (isAdmin) navigate('/admin', { replace: true });
      else if (studentProfile) navigate('/dashboard', { replace: true });
      else navigate('/register', { replace: true });
    }
  }, [loading, isLoading, user, isAdmin, studentProfile, navigate]);

  const allowedDomains = eventSettings?.authorizedDomains?.length
    ? eventSettings.authorizedDomains
    : DEFAULT_AUTHORIZED_DOMAINS;
  const emailPasswordEnabled = eventSettings?.emailPasswordAuthEnabled ?? false;
  const { title: eventTitle } = getDisplayEventTitle(eventSettings);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailPasswordEnabled) {
      toast.error('Email/password login is currently disabled. Please use College Google Sign-In.');
      return;
    }
    if (!email.trim() || !password) {
      toast.error('Please enter your email and password');
      return;
    }
    setLoading(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      const adminStatus = await isAdminUser(cred.user.uid).catch(() => false);
      if (!adminStatus && !validateAuthorizedEmail(cred.user.email || email.trim(), allowedDomains)) {
        await signOut(auth).catch(() => {});
        const domainMsg = `Only official RIT college emails (${formatAuthorizedDomainsLabel(allowedDomains)}) are permitted.`;
        setAuthConfigError(domainMsg);
        toast.error(domainMsg, { duration: 6000 });
        return;
      }

      if (!adminStatus && !cred.user.emailVerified) {
        await sendEmailVerification(cred.user).catch(() => {});
        await signOut(auth).catch(() => {});
        const verifyMsg =
          'Email not verified yet. Check your @ritchennai.edu.in inbox for the verification link before signing in.';
        setAuthConfigError(verifyMsg);
        toast.error(verifyMsg, { duration: 7000 });
        return;
      }

      const profile = await getStudentProfile(cred.user.uid);
      await claimSingleSession(cred.user.uid).catch(() => {});
      setStudentProfile(profile);
      setIsAdmin(adminStatus);
      if (adminStatus) {
        navigate('/admin');
      } else if (profile) {
        navigate('/dashboard');
      } else {
        navigate('/register');
      }
      toast.success('Welcome back!');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      if (
        msg.includes('invalid-credential') ||
        msg.includes('wrong-password') ||
        msg.includes('user-not-found')
      ) {
        toast.error('Invalid email or password');
      } else {
        toast.error('Sign in failed. Please check your credentials.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setLoading(true);
    setAuthConfigError(null);
    try {
      const outcome = await signInWithGoogle('student_login', {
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
        mode: 'login',
        fallbackSettings: eventSettings,
      });

      setStudentProfile(res.profile);
      setIsAdmin(res.adminStatus);

      if (res.firestoreWarning) {
        toast.error(res.firestoreWarning, { duration: 6000 });
      }

      if (res.adminStatus) {
        navigate('/admin');
        toast.success('Signed in as Administrator');
      } else if (res.profile) {
        navigate('/dashboard');
        toast.success('Signed in with Google');
      } else {
        toast.success('College Google verified! Complete your registration to continue.');
        navigate('/register');
      }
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

  const emailMatchesDomain = email.trim().includes('@')
    ? validateAuthorizedEmail(email.trim(), allowedDomains)
    : null;

  return (
    <Tilt3DCard maxTilt={2} scale={1.003} glowColor="rgba(198, 154, 69, 0.14)" className="rounded-[34px]">
      <div className="rounded-[34px] bg-cream-surface border border-stone p-5 sm:p-6 shadow-xl shadow-charcoal/10">
        <div className="mb-4 text-center">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-forest uppercase leading-tight">
            Sign In
          </h1>
          <p className="text-charcoal-muted text-xs sm:text-sm mt-1">
            Use your <span className="text-forest font-semibold">@{allowedDomains[0]}</span> account
          </p>
        </div>

        {emailPasswordEnabled && (
          <form onSubmit={handleLogin} className="space-y-3.5">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="label mb-0">College Email</label>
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
          onClick={handleGoogleLogin}
          disabled={loading}
          className="w-full bg-cream-elevated hover:bg-stone/35 border border-stone-dark hover:border-forest rounded-2xl px-4 py-3 text-charcoal text-sm font-semibold flex items-center justify-center gap-3 transition-colors disabled:opacity-50 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest"
        >
          <GoogleIcon className="w-5 h-5" />
          Sign in with College Google
        </button>

        <AuthConfigAlert message={authConfigError} />

        <div className="mt-4 pt-3.5 text-center border-t border-stone">
          <div className="text-charcoal-muted text-xs sm:text-sm">
            New to {eventTitle}?{' '}
            <Link to="/register" className="text-forest hover:text-gold-ink underline underline-offset-4 transition-colors font-semibold">
              Register here
            </Link>
          </div>
        </div>
      </div>
    </Tilt3DCard>
  );
}
