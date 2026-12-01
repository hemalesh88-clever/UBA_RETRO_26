import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { auth } from '../../lib/firebase';
import { isAdminUser } from '../../lib/firestore';
import { GoogleAuthError, signInWithGoogle } from '../../lib/googleAuth';
import { useAppStore } from '../../store/appStore';
import toast from 'react-hot-toast';
import { Shield, Eye, EyeOff, Loader2, QrCode, FileBarChart, Lock } from 'lucide-react';
import GoogleIcon from '../../components/ui/GoogleIcon';
import BrandLogos from '../../components/ui/BrandLogos';
import AuthConfigAlert from '../../components/ui/AuthConfigAlert';
import ArenaBackdrop3D from '../../components/three/ArenaBackdrop3D';
import PortalStage3D from '../../components/three/PortalStage3D';
import Tilt3DCard from '../../components/ui/Tilt3DCard';

const ADMIN_USERNAME_EMAILS: Record<string, string> = {
  ubaretro26: 'ubaretro26@admin.ritchennai.edu.in',
};

export default function AdminLogin() {
  const navigate = useNavigate();
  const { user, isAdmin, isLoading, setIsAdmin } = useAppStore();
  const [loginMode, setLoginMode] = useState<'username' | 'email'>('username');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [authConfigError, setAuthConfigError] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && !isLoading && user && isAdmin) {
      navigate('/admin', { replace: true });
    }
  }, [loading, isLoading, user, isAdmin, navigate]);

  const verifyAndEnterAdmin = async (uid: string, accountEmail?: string | null) => {
    try {
      const admin = await isAdminUser(uid, true);
      if (!admin) {
        const cleanEmail = accountEmail || auth.currentUser?.email || '';
        await signOut(auth);
        setAuthConfigError(
          `Account "${cleanEmail || uid}" is not an active admin yet. Add document "adminUsers/${uid}" in Firebase Console -> Firestore with fields: uid="${uid}", email="${cleanEmail || 'admin@email'}", role="admin", status="active", createdAt=(timestamp).`
        );
        toast.error('Access denied. This account does not have active administrator privileges.');
        return;
      }
      setAuthConfigError(null);
      setIsAdmin(true);
      toast.success('Welcome to the Admin Console');
      navigate('/admin');
    } catch (err: unknown) {
      await signOut(auth).catch(() => {});
      const msg = err instanceof Error ? err.message : 'Unable to verify admin privileges';
      setAuthConfigError(msg);
      toast.error(msg);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = identifier.trim();
    if (!raw || !password) {
      toast.error('Enter your admin credentials');
      return;
    }

    const mappedEmail = ADMIN_USERNAME_EMAILS[raw.toLowerCase()];
    const resolvedEmail = mappedEmail || raw;
    if (!resolvedEmail.includes('@')) {
      toast.error('Unrecognized admin username. Switch to Admin Email or check your username.');
      return;
    }

    setLoading(true);
    setAuthConfigError(null);
    try {
      const cred = await signInWithEmailAndPassword(auth, resolvedEmail, password);
      await verifyAndEnterAdmin(cred.user.uid, cred.user.email);
    } catch {
      toast.error('Invalid administrator credentials');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleAdminLogin = async () => {
    setLoading(true);
    setAuthConfigError(null);
    try {
      const outcome = await signInWithGoogle('admin_login', {
        restrictToCollegeDomain: false,
      });
      if (outcome.status !== 'success') {
        if (outcome.status === 'redirecting') {
          toast('Opening Google Sign-In...');
        }
        return;
      }
      await verifyAndEnterAdmin(outcome.credential.user.uid, outcome.credential.user.email);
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
    <div className="min-h-screen bg-navy flex relative overflow-hidden">
      <PortalStage3D accent="amber" showCanvas={false} />

      {/* Left Side — 3D Interactive Command Center */}
      <div className="hidden lg:flex flex-1 relative overflow-hidden border-r border-white/10">
        <img
          src="https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=1400&q=80"
          alt="Stadium Control"
          className="w-full h-full object-cover opacity-80"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-navy/60 via-navy/50 to-navy" />
        <div className="absolute inset-0 bg-gradient-to-t from-navy/95 via-navy/35 to-transparent" />
        <ArenaBackdrop3D variant="panel" accent="amber" />

        <div className="relative z-10 flex flex-col justify-between p-12 w-full">
          <div className="max-w-sm">
            <Tilt3DCard maxTilt={8} glowColor="rgba(255, 176, 0, 0.24)" className="rounded-2xl">
              <div className="rounded-2xl bg-midnight/85 border border-amber/30 p-4 backdrop-blur-md shadow-2xl">
                <div className="flex items-center justify-between mb-3">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber">
                    <Lock className="w-3.5 h-3.5" /> Zero-Trust Admin Gate
                  </span>
                  <span className="badge badge-orange text-[10px]">RBAC</span>
                </div>
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="p-2.5 rounded-xl bg-navy/90 border border-white/10 flex items-center gap-2">
                    <QrCode className="w-4 h-4 text-orange flex-shrink-0" />
                    <span className="text-white/90 font-medium">QR Check-in</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-navy/90 border border-white/10 flex items-center gap-2">
                    <FileBarChart className="w-4 h-4 text-emerald flex-shrink-0" />
                    <span className="text-white/90 font-medium">Live Exports</span>
                  </div>
                </div>
              </div>
            </Tilt3DCard>
          </div>

          <div className="max-w-lg">
            <div className="mb-5">
              <BrandLogos variant="compact" />
            </div>
            <div className="inline-flex items-center gap-2 bg-orange/15 border border-orange/35 rounded-full px-4 py-1.5 mb-4">
              <Shield className="w-4 h-4 text-orange" />
              <span className="text-orange text-xs font-bold uppercase tracking-wider">
                Restricted Access
              </span>
            </div>
            <h2 className="font-display text-5xl font-bold text-white uppercase leading-none mb-4">
              Admin <br />
              <span className="gradient-text">Command</span>
            </h2>
            <p className="text-gray-cool text-sm leading-relaxed">
              Configure sports, manage participant rosters, scan team QR credentials, export reports, and publish the official event title.
            </p>
          </div>
        </div>
      </div>

      {/* Right Side — 3D Form Surface */}
      <div className="relative z-10 flex-1 lg:max-w-md bg-midnight/95 backdrop-blur-sm flex items-center justify-center px-5 sm:px-6 py-12 sm:py-16">
        <div className="w-full max-w-sm">
          <Tilt3DCard maxTilt={2.5} scale={1.004} glowColor="rgba(255, 176, 0, 0.14)" className="rounded-2xl">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              className="rounded-2xl bg-navy/65 border border-white/10 p-5 sm:p-6 shadow-2xl"
            >
              <div className="mb-7 text-center">
                <div className="flex justify-center mb-4">
                  <BrandLogos variant="compact" />
                </div>
                <h1 className="font-display text-3xl font-bold text-white uppercase">Admin Portal</h1>
                <p className="text-gray-cool text-sm mt-1">
                  Authorized organizers & UBA Club administrators only
                </p>
              </div>

              {/* Auth Mode Toggle: Username + Password | Admin Email + Password */}
              <div className="grid grid-cols-2 gap-1.5 bg-midnight/90 border border-white/10 rounded-xl p-1 mb-5">
                {(
                  [
                    { id: 'username', label: 'Username' },
                    { id: 'email', label: 'Admin Email' },
                  ] as const
                ).map((mode) => {
                  const active = loginMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => {
                        setLoginMode(mode.id);
                        setIdentifier('');
                        setAuthConfigError(null);
                      }}
                      className={`relative py-2 rounded-lg text-xs font-semibold transition-colors ${
                        active ? 'text-white' : 'text-gray-cool hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="admin-auth-mode-pill"
                          transition={{ type: 'spring', bounce: 0.2, duration: 0.35 }}
                          className="absolute inset-0 bg-orange rounded-lg shadow-md shadow-orange/20"
                        />
                      )}
                      <span className="relative z-10">{mode.label}</span>
                    </button>
                  );
                })}
              </div>

              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="label">
                    {loginMode === 'username' ? 'Admin Username' : 'Admin Email'}
                  </label>
                  <input
                    type={loginMode === 'email' ? 'email' : 'text'}
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    className="input-field"
                    placeholder={
                      loginMode === 'username' ? 'UBARetro26' : 'admin@ritchennai.edu.in'
                    }
                    autoComplete={loginMode === 'username' ? 'username' : 'email'}
                    required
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
                      placeholder="••••••••"
                      required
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
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Shield className="w-4 h-4" />}
                  {loading ? 'Verifying...' : 'Sign In to Admin'}
                </button>
              </form>

              <div className="relative flex items-center gap-3 my-5">
                <div className="flex-1 h-px bg-white/10" />
                <span className="text-gray-cool text-xs">or</span>
                <div className="flex-1 h-px bg-white/10" />
              </div>

              <button
                type="button"
                onClick={handleGoogleAdminLogin}
                disabled={loading}
                className="w-full bg-navy hover:bg-white/5 border border-white/20 rounded-xl px-4 py-3 text-white text-sm font-medium flex items-center justify-center gap-3 transition-all"
              >
                <GoogleIcon className="w-5 h-5" />
                Sign in with Google Admin Account
              </button>

              <AuthConfigAlert message={authConfigError} />

              <div className="mt-6 text-center">
                <Link to="/" className="text-gray-cool hover:text-orange text-sm transition-colors">
                  ← Back to public website
                </Link>
              </div>
            </motion.div>
          </Tilt3DCard>
        </div>
      </div>
    </div>
  );
}
