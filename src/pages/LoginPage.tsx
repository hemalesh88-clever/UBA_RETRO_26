import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { getStudentProfile, isAdminUser } from '../lib/firestore';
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
import { LogIn, Eye, EyeOff, Loader2, Shield, CheckCircle2, Sparkles, Dumbbell, QrCode } from 'lucide-react';
import Navbar from '../components/layout/Navbar';
import GoogleIcon from '../components/ui/GoogleIcon';
import AuthConfigAlert from '../components/ui/AuthConfigAlert';
import ArenaBackdrop3D from '../components/three/ArenaBackdrop3D';
import PortalStage3D from '../components/three/PortalStage3D';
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
    sports,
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
  const domainLabel = formatAuthorizedDomainsLabel(allowedDomains);
  const emailPasswordEnabled = eventSettings?.emailPasswordAuthEnabled ?? true;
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
      const [profile, adminStatus] = await Promise.all([
        getStudentProfile(cred.user.uid),
        isAdminUser(cred.user.uid),
      ]);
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
    <div className="min-h-screen bg-navy relative overflow-hidden">
      <PortalStage3D accent="orange" showCanvas={false} />
      <Navbar />
      <div className="relative z-10 min-h-screen flex pt-16">
        {/* Left — 3D Interactive Athletic Split Showcase */}
        <div className="hidden lg:flex flex-1 relative overflow-hidden border-r border-white/10">
          <img
            src="https://images.unsplash.com/photo-1540747913346-19e32dc3e97e?w=1400&q=80"
            alt="Championship Arena"
            className="w-full h-full object-cover opacity-80"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-navy/60 via-navy/50 to-navy" />
          <div className="absolute inset-0 bg-gradient-to-t from-navy/95 via-navy/35 to-transparent" />
          <ArenaBackdrop3D variant="panel" accent="orange" />

          <div className="relative z-10 flex flex-col justify-between p-10 xl:p-12 w-full">
            {/* Top floating live 3D arena card */}
            <div className="max-w-sm mt-4">
              <Tilt3DCard maxTilt={8} glowColor="rgba(255, 107, 26, 0.24)" className="rounded-2xl">
                <div className="rounded-2xl bg-midnight/85 border border-orange/30 p-4 backdrop-blur-md shadow-2xl">
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber">
                      <Sparkles className="w-3.5 h-3.5" /> Live Portal Sync
                    </span>
                    <span className="badge badge-green text-[10px]">Active</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="bg-navy/90 border border-white/10 rounded-xl p-2.5">
                      <div className="text-[10px] text-gray-cool uppercase flex items-center gap-1">
                        <Dumbbell className="w-3 h-3 text-orange" /> Sports
                      </div>
                      <div className="font-display text-xl font-bold text-white mt-0.5">
                        {sports.length} Arenas
                      </div>
                    </div>
                    <div className="bg-navy/90 border border-white/10 rounded-xl p-2.5">
                      <div className="text-[10px] text-gray-cool uppercase flex items-center gap-1">
                        <QrCode className="w-3 h-3 text-emerald" /> Gate Pass
                      </div>
                      <div className="font-display text-xl font-bold text-emerald mt-0.5">
                        QR Verified
                      </div>
                    </div>
                  </div>
                </div>
              </Tilt3DCard>
            </div>

            <div className="max-w-lg">
              <div className="text-orange text-xs font-bold uppercase tracking-[0.25em] mb-3">
                {eventTitle} · Student Portal
              </div>
              <h2 className="font-display text-5xl font-bold text-white uppercase leading-none mb-4">
                Your Arena <br />
                <span className="gradient-text">Awaits</span>
              </h2>
              <p className="text-gray-cool text-sm leading-relaxed mb-6">
                Access your team roster, approve or request squad transfers, and download your verified team QR pass.
              </p>
              <div className="space-y-2.5 text-sm text-white/85">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald" />
                  <span>Restricted to {domainLabel}</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald" />
                  <span>Live team completion & QR verification tracking</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right — 3D Interactive Auth Form */}
        <div className="flex-1 lg:max-w-md flex items-center justify-center px-5 sm:px-6 py-12 sm:py-16 bg-midnight/95 backdrop-blur-sm">
          <div className="w-full max-w-sm">
            {/* Compact Mobile 3D Arena Ribbon */}
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="lg:hidden mb-5 p-3 rounded-xl bg-navy/90 border border-orange/30 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-orange">
                  {eventTitle} · RIT Portal
                </div>
                <div className="text-xs text-white font-medium truncate">
                  {sports.length} Official Sports · QR Entry Ready
                </div>
              </div>
              <QrCode className="w-5 h-5 text-amber flex-shrink-0" />
            </motion.div>

            <Tilt3DCard maxTilt={2.5} scale={1.004} glowColor="rgba(255, 107, 26, 0.14)" className="rounded-2xl">
              <motion.div
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-2xl bg-navy/60 border border-white/10 p-5 sm:p-6 shadow-2xl"
              >
                <div className="mb-6">
                  <div className="inline-flex items-center gap-2 bg-orange/10 border border-orange/30 rounded-full px-3.5 py-1.5 mb-3">
                    <LogIn className="w-3.5 h-3.5 text-orange" />
                    <span className="text-orange text-xs font-semibold uppercase tracking-wider">
                      Student Portal
                    </span>
                  </div>
                  <h1 className="font-display text-3xl font-bold text-white uppercase">Welcome Back</h1>
                  <p className="text-gray-cool text-sm mt-1">
                    Sign in to access your {eventTitle} dashboard
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  disabled={loading}
                  className="w-full bg-navy hover:bg-white/5 border border-orange/45 rounded-xl px-4 py-3.5 text-white text-sm font-semibold flex items-center justify-center gap-3 transition-all disabled:opacity-50 shadow-lg shadow-orange/10"
                >
                  <GoogleIcon className="w-5 h-5" />
                  Sign in with College Google
                </button>

                <AuthConfigAlert message={authConfigError} />

                {emailPasswordEnabled && (
                  <>
                    <div className="relative flex items-center gap-3 my-5">
                      <div className="flex-1 h-px bg-white/10" />
                      <span className="text-gray-cool text-xs uppercase tracking-wider">or with email</span>
                      <div className="flex-1 h-px bg-white/10" />
                    </div>

                    <form onSubmit={handleLogin} className="space-y-4">
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <label className="label mb-0">College Email</label>
                          {emailMatchesDomain !== null && (
                            <span
                              className={`text-[10px] font-semibold uppercase tracking-wider ${
                                emailMatchesDomain ? 'text-emerald' : 'text-amber'
                              }`}
                            >
                              {emailMatchesDomain ? '✓ Authorized Domain' : `Requires ${allowedDomains[0]}`}
                            </span>
                          )}
                        </div>
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          className="input-field"
                          placeholder={`your.name@${allowedDomains[0]}`}
                        />
                      </div>
                      <div>
                        <label className="label">Password</label>
                        <div className="relative">
                          <input
                            type={showPwd ? 'text' : 'password'}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="input-field pr-10"
                            placeholder="Enter your password"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPwd(!showPwd)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-cool hover:text-white"
                          >
                            {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      <button type="submit" disabled={loading} className="btn-primary w-full py-3">
                        {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
                        {loading ? 'Signing in...' : 'Sign In'}
                      </button>
                    </form>
                  </>
                )}

                <div className="mt-7 text-center space-y-3 border-t border-white/10 pt-5">
                  <div className="text-gray-cool text-sm">
                    New to UBA Event?{' '}
                    <Link to="/register" className="text-orange hover:text-amber transition-colors font-semibold">
                      Register here
                    </Link>
                  </div>
                  <div>
                    <Link
                      to="/admin/login"
                      className="inline-flex items-center gap-1.5 text-gray-cool hover:text-orange text-xs transition-colors"
                    >
                      <Shield className="w-3.5 h-3.5" /> Administrator Login
                    </Link>
                  </div>
                </div>
              </motion.div>
            </Tilt3DCard>
          </div>
        </div>
      </div>
    </div>
  );
}
