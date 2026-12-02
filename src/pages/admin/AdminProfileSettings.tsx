import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { sendPasswordResetEmail, signOut, updateProfile } from 'firebase/auth';
import { auth } from '../../lib/firebase';
import { clearLocalSessionId, isAdminUser } from '../../lib/firestore';
import { useAppStore } from '../../store/appStore';
import AdminLayout from '../../components/layout/AdminLayout';
import {
  UserCircle2,
  Shield,
  LogOut,
  Save,
  Loader2,
  KeyRound,
  RefreshCw,
  CheckCircle,
  Lock,
  MailCheck,
  Smartphone,
} from 'lucide-react';
import toast from 'react-hot-toast';

export default function AdminProfileSettings() {
  const { user, setUser } = useAppStore();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [savingName, setSavingName] = useState(false);
  const [verifyingSession, setVerifyingSession] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);

  const providers = user?.providerData?.map((p) => p.providerId) || [];
  const usesPassword = providers.includes('password');
  const providerLabel =
    providers.length > 0
      ? providers
          .map((p) => (p === 'google.com' ? 'Google OAuth' : p === 'password' ? 'Email & Password' : p))
          .join(', ')
      : 'Google Admin Auth';

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth.currentUser) return;
    const cleanName = displayName.trim();
    if (cleanName.length < 2 || cleanName.length > 80) {
      toast.error('Display name must be between 2 and 80 characters');
      return;
    }
    setSavingName(true);
    try {
      await updateProfile(auth.currentUser, { displayName: cleanName });
      setUser({ ...auth.currentUser } as typeof auth.currentUser);
      toast.success('Personal admin profile updated');
    } catch {
      toast.error('Unable to update profile display name');
    } finally {
      setSavingName(false);
    }
  };

  const handleRefreshPrivileges = async () => {
    if (!user) return;
    setVerifyingSession(true);
    try {
      const ok = await isAdminUser(user.uid, true);
      if (ok) {
        toast.success('Verified active administrator session');
      } else {
        clearLocalSessionId(user.uid);
        await signOut(auth);
        toast.error('Administrator session revoked');
        navigate('/admin/login');
      }
    } catch {
      toast.error('Unable to verify session right now');
    } finally {
      setVerifyingSession(false);
    }
  };

  const handlePasswordReset = async () => {
    if (!user?.email) return;
    setSendingReset(true);
    try {
      await sendPasswordResetEmail(auth, user.email);
      toast.success(`Password reset link sent to ${user.email}`);
    } catch {
      toast.error('Could not dispatch password reset email');
    } finally {
      setSendingReset(false);
    }
  };

  const handleLogout = async () => {
    clearLocalSessionId(user?.uid);
    await signOut(auth);
    toast.success('Signed out from Admin Portal');
    navigate('/admin/login');
  };

  return (
    <AdminLayout>
      <div className="w-full space-y-6">
        {/* Top Banner */}
        <div className="card border-gold/40 bg-cream-surface flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-gold-ink">
              <Shield className="w-3.5 h-3.5" /> Administrator Console Settings
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-forest uppercase leading-none">
              Settings
            </h1>
            <p className="text-charcoal-muted text-sm">
              Manage your personal administrator identity, security verification status, and active session
            </p>
          </div>
          <div className="flex items-center gap-3 self-start sm:self-center">
            <span className="badge badge-green text-xs px-3 py-1.5 inline-flex items-center gap-1.5">
              <CheckCircle className="w-3.5 h-3.5" /> Active Admin
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className="btn-destructive text-sm px-5 py-2.5 rounded-full"
            >
              <LogOut className="w-4 h-4" /> Sign Out
            </button>
          </div>
        </div>

        {/* Full-Width Two-Column Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left: Personal Profile Management */}
          <section className="lg:col-span-7 card border-gold/45 flex flex-col justify-between gap-6">
            <div className="space-y-6">
              <div className="flex items-center gap-4 pb-5 border-b border-stone">
                <div className="w-16 h-16 rounded-full bg-forest text-gold flex items-center justify-center font-display text-2xl font-bold border-2 border-gold/55 shadow-md shadow-forest/15 flex-shrink-0">
                  {(user?.displayName || user?.email || 'A').charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-forest font-display text-xl sm:text-2xl uppercase truncate">
                      {user?.displayName || 'Authorized Admin'}
                    </h2>
                    <span className="badge badge-gold text-[10px] inline-flex items-center gap-1">
                      <Shield className="w-3 h-3" /> Authorized Admin
                    </span>
                  </div>
                  <div className="text-sm text-charcoal-muted truncate mt-0.5">{user?.email || '—'}</div>
                </div>
              </div>

              <form onSubmit={handleSaveProfile} className="space-y-3">
                <label className="label flex items-center gap-1.5">
                  <UserCircle2 className="w-4 h-4 text-forest" /> Display Name
                </label>
                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Enter your administrator display name"
                    className="input-field flex-1"
                    maxLength={80}
                  />
                  <button type="submit" disabled={savingName} className="btn-primary text-sm px-6 py-2.5">
                    {savingName ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    Save Name
                  </button>
                </div>
                <p className="text-xs text-charcoal-muted">
                  Shown in the admin header menu and audit attribution across console actions.
                </p>
              </form>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-4 border-t border-stone">
              <div className="p-4 rounded-xl bg-cream border border-stone">
                <div className="text-[11px] text-charcoal-muted uppercase tracking-wider flex items-center gap-1.5">
                  <MailCheck className="w-3.5 h-3.5 text-forest" /> Account Email
                </div>
                <div className="text-sm font-semibold text-charcoal truncate mt-1">{user?.email || '—'}</div>
              </div>
              <div className="p-4 rounded-xl bg-cream border border-stone">
                <div className="text-[11px] text-charcoal-muted uppercase tracking-wider flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-forest" /> Sign-In Method
                </div>
                <div className="text-sm font-semibold text-forest mt-1">{providerLabel}</div>
              </div>
              <div className="p-4 rounded-xl bg-cream border border-stone">
                <div className="text-[11px] text-charcoal-muted uppercase tracking-wider flex items-center gap-1.5">
                  <CheckCircle className="w-3.5 h-3.5 text-success" /> Email Verification
                </div>
                <div className="text-sm font-semibold text-success mt-1">
                  {user?.emailVerified ? 'Verified' : 'Managed by Admin Role'}
                </div>
              </div>
              <div className="p-4 rounded-xl bg-cream border border-stone">
                <div className="text-[11px] text-charcoal-muted uppercase tracking-wider flex items-center gap-1.5">
                  <Smartphone className="w-3.5 h-3.5 text-forest" /> Session Policy
                </div>
                <div className="text-sm font-semibold text-charcoal mt-1">Single Active Device</div>
              </div>
            </div>
          </section>

          {/* Right: Security & Session Controls */}
          <section className="lg:col-span-5 card flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 pb-4 border-b border-stone">
                <h2 className="text-forest font-display text-xl uppercase flex items-center gap-2">
                  <Lock className="w-5 h-5 text-gold-ink" /> Security &amp; Session Controls
                </h2>
              </div>

              <div className="space-y-3">
                <div className="p-4 rounded-xl bg-cream border border-stone">
                  <div className="text-xs font-bold uppercase tracking-wider text-forest">
                    Strict Admin Allowlist Active
                  </div>
                  <p className="text-xs text-charcoal-muted mt-1 leading-relaxed">
                    Administrative console routes and mutations are enforced strictly against verified entries in
                    Firestore <code className="font-mono text-forest">adminUsers</code>.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-cream border border-stone">
                  <div className="text-xs font-bold uppercase tracking-wider text-forest">
                    Single-Session Protection
                  </div>
                  <p className="text-xs text-charcoal-muted mt-1 leading-relaxed">
                    Signing in with this account on another browser or device automatically signs out older sessions.
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-3 pt-4 border-t border-stone">
              <button
                type="button"
                onClick={handleRefreshPrivileges}
                disabled={verifyingSession}
                className="btn-secondary w-full justify-center text-sm py-3"
              >
                {verifyingSession ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                Verify Active Admin Session
              </button>

              {usesPassword && (
                <button
                  type="button"
                  onClick={handlePasswordReset}
                  disabled={sendingReset}
                  className="btn-secondary w-full justify-center text-sm py-3"
                >
                  {sendingReset ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                  Send Password Reset Email
                </button>
              )}

              <button
                type="button"
                onClick={handleLogout}
                className="btn-destructive w-full justify-center text-sm py-3"
              >
                <LogOut className="w-4 h-4" /> Sign Out of Admin Console
              </button>
            </div>
          </section>
        </div>
      </div>
    </AdminLayout>
  );
}
