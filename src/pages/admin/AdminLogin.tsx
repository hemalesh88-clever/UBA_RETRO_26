import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { auth } from '../../lib/firebase';
import { isAdminUser } from '../../lib/firestore';
import { GoogleAuthError, signInWithGoogle } from '../../lib/googleAuth';
import { useAppStore } from '../../store/appStore';
import toast from 'react-hot-toast';
import { Shield, Eye, EyeOff, Loader2, QrCode, FileBarChart } from 'lucide-react';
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
    <div className="min-h-screen bg-cream flex relative overflow-hidden">
      <PortalStage3D accent="amber" showCanvas={false} />

      {/* Left Side — Heritage Forest Showcase */}
      <div className="hidden lg:flex flex-1 relative overflow-hidden border-r border-stone bg-forest-deep">
        <img
          src="https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=1400&q=80"
          alt="Event venue"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-50"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-forest-deep/75 via-forest/65 to-forest-deep/90" />
        <div className="absolute inset-0 bg-gradient-to-t from-forest-deep via-forest/40 to-transparent" />
        <ArenaBackdrop3D variant="panel" accent="amber" />

        <div className="relative z-10 flex flex-col items-center justify-center text-center p-12 w-full">
          <Link
            to="/"
            aria-label="Return to Landing Page"
            className="inline-flex items-center justify-center p-2.5 mb-7 rounded-2xl hover:bg-white/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
          >
            <BrandLogos variant="pass" showEventTitle={false} />
          </Link>

          <div className="max-w-md mx-auto">
            <div className="text-gold text-xs font-bold uppercase tracking-[0.22em] mb-2">
              Organizer Access
            </div>
            <h2 className="font-display text-5xl font-bold text-cream uppercase leading-none mb-4">
              Admin <span className="text-gold">Portal</span>
            </h2>
            <p className="text-cream/85 text-sm leading-relaxed">
              Manage sports, review teams, scan QR passes, and export event reports.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-2 gap-3 text-xs max-w-xs w-full">
            <div className="p-3 rounded-xl bg-forest-deep/85 border border-white/15 flex items-center justify-center gap-2">
              <QrCode className="w-4 h-4 text-gold flex-shrink-0" />
              <span className="text-cream font-medium">QR Check-in</span>
            </div>
            <div className="p-3 rounded-xl bg-forest-deep/85 border border-white/15 flex items-center justify-center gap-2">
              <FileBarChart className="w-4 h-4 text-gold flex-shrink-0" />
              <span className="text-cream font-medium">Reports</span>
            </div>
          </div>
        </div>
      </div>

      {/* Right Side — Heritage Cream Form Surface */}
      <div className="relative z-10 flex-1 lg:max-w-md bg-cream flex items-center justify-center px-5 sm:px-6 py-8 sm:py-10">
        <div className="w-full max-w-sm">
          <Tilt3DCard maxTilt={2} scale={1.003} glowColor="rgba(198, 154, 69, 0.14)" className="rounded-[34px]">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              className="rounded-[34px] bg-cream-surface border border-stone p-5 sm:p-6 shadow-xl shadow-charcoal/10"
            >
              <div className="mb-5 text-center">
                <Link
                  to="/"
                  aria-label="Return to Landing Page"
                  className="inline-flex justify-center mb-3 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest"
                >
                  <BrandLogos variant="compact" />
                </Link>
                <h1 className="font-display text-3xl font-bold text-forest uppercase">Admin Portal</h1>
                <p className="text-charcoal-muted text-xs sm:text-sm mt-1">
                  Authorized organizers &amp; UBA Club administrators only
                </p>
              </div>

              {/* Auth Mode Toggle: Username + Password | Admin Email + Password */}
              <div className="grid grid-cols-2 gap-1.5 bg-cream border border-stone rounded-xl p-1 mb-5">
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
                        active ? 'text-white' : 'text-charcoal-muted hover:text-forest'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="admin-auth-mode-pill"
                          transition={{ type: 'spring', bounce: 0.2, duration: 0.35 }}
                          className="absolute inset-0 bg-forest rounded-lg shadow-sm shadow-forest/20"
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
                      aria-label={showPwd ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-charcoal-muted hover:text-forest transition-colors"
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
                <div className="flex-1 h-px bg-stone" />
                <span className="text-charcoal-muted text-xs">or</span>
                <div className="flex-1 h-px bg-stone" />
              </div>

              <button
                type="button"
                onClick={handleGoogleAdminLogin}
                disabled={loading}
                className="w-full bg-cream-elevated hover:bg-stone/35 border border-stone-dark hover:border-forest rounded-xl px-4 py-3 text-charcoal text-sm font-medium flex items-center justify-center gap-3 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest"
              >
                <GoogleIcon className="w-5 h-5" />
                Sign in with Google Admin Account
              </button>

              <AuthConfigAlert message={authConfigError} />

              <div className="mt-6 text-center">
                <Link to="/" className="text-charcoal-muted hover:text-forest text-sm transition-colors">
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
