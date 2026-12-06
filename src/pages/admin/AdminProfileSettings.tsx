import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { sendPasswordResetEmail, signOut, updateProfile } from 'firebase/auth';
import {
  ArrowRight,
  CheckCircle,
  FloppyDisk,
  Key,
  ShieldCheck,
  SignOut,
  SlidersHorizontal,
  SpinnerGap,
  UserCircle,
  ArrowsClockwise,
} from '@phosphor-icons/react';
import { auth } from '../../lib/firebase';
import { clearLocalSessionId, isAdminUser } from '../../lib/firestore';
import { useAppStore } from '../../store/appStore';
import AdminLayout from '../../components/layout/AdminLayout';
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
  const currentName = user?.displayName || 'Administrator';
  const emailAddress = user?.email || '—';
  const isDirty = displayName.trim() !== (user?.displayName || '').trim();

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
      toast.success('Administrator display name updated');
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
        navigate('/');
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
    toast.success('Signed out successfully');
    navigate('/');
  };

  return (
    <AdminLayout>
      <div className="w-full max-w-3xl mx-auto space-y-6">
        <div className="flex items-start gap-3.5">
          <div className="icon-box w-11 h-11 bg-brand-highlight border-brand/30 text-brand">
            <SlidersHorizontal weight="duotone" className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-forest uppercase leading-none">
              Admin Settings
            </h1>
            <p className="text-charcoal-muted text-sm mt-1">
              Manage your administrator profile identity, allowlist session verification, and account access.
            </p>
          </div>
        </div>

        {/* Administrator Identity Card */}
        <div className="card border-stone p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-14 h-14 rounded-2xl bg-brand text-white flex items-center justify-center font-display text-2xl font-bold shadow-theme-accent flex-shrink-0">
              {currentName.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-forest font-display text-xl sm:text-2xl uppercase leading-none truncate">
                  {currentName}
                </h2>
                <span className="badge-green">
                  <CheckCircle weight="duotone" className="w-3.5 h-3.5" />
                  Active Administrator
                </span>
              </div>
              <div className="text-xs sm:text-sm text-charcoal-muted truncate">
                {emailAddress}
              </div>
              <div className="text-[11px] text-charcoal-muted font-medium">
                Sign-in Method: {usesPassword ? 'Email & Password' : providers[0] || 'Authorized Session'}
              </div>
            </div>
          </div>

          <Link
            to="/admin/settings"
            className="btn-secondary text-xs py-2 px-3.5 min-h-[38px] self-start sm:self-center whitespace-nowrap"
          >
            Event Settings <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {/* Display Name Update */}
        <form onSubmit={handleSaveProfile} className="card border-stone p-5 sm:p-6 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="admin-display-name" className="label flex items-center gap-1.5 mb-0">
              <UserCircle weight="duotone" className="w-4 h-4 text-forest" /> Display Name
            </label>
            {isDirty && (
              <span className="badge-gold">Unsaved Change</span>
            )}
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              id="admin-display-name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Enter your administrator display name"
              className="input-field flex-1"
              maxLength={80}
              minLength={2}
              required
            />
            <button type="submit" disabled={savingName} className="btn-primary text-sm px-6 py-2.5">
              {savingName ? <SpinnerGap className="w-4 h-4 animate-spin" /> : <FloppyDisk weight="duotone" className="w-4 h-4" />}
              {savingName ? 'Saving...' : 'Save Name'}
            </button>
          </div>
          <p className="text-xs text-charcoal-muted">
            Displayed in the admin profile header and recorded with operational audit actions.
          </p>
        </form>

        {/* Security & Session Management */}
        <div className="card border-stone p-0 overflow-hidden divide-y divide-stone">
          <div className="px-5 py-3.5 bg-cream/70 border-b border-stone flex items-center gap-2">
            <ShieldCheck weight="duotone" className="w-4 h-4 text-forest" />
            <span className="text-xs font-bold uppercase tracking-wider text-forest">
              Privileges &amp; Session Controls
            </span>
          </div>

          <div className="p-4 sm:px-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="icon-box w-9 h-9 bg-brand-highlight border-brand/25 text-forest">
                <ArrowsClockwise weight="duotone" className="w-4 h-4" />
              </div>
              <div>
                <div className="text-sm font-semibold text-charcoal">Admin Privileges</div>
                <div className="text-xs text-charcoal-muted">
                  Re-check active administrator allowlist permissions against Firestore.
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleRefreshPrivileges}
              disabled={verifyingSession}
              className="btn-secondary text-xs py-2 px-3.5 min-h-[38px]"
            >
              {verifyingSession ? <SpinnerGap className="w-3.5 h-3.5 animate-spin" /> : 'Verify Session'}
            </button>
          </div>

          {usesPassword && (
            <div className="p-4 sm:px-5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="icon-box w-9 h-9 bg-brand-highlight border-brand/25 text-forest">
                  <Key weight="duotone" className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-sm font-semibold text-charcoal">Password Security</div>
                  <div className="text-xs text-charcoal-muted">
                    Send a password reset link to {emailAddress}.
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={handlePasswordReset}
                disabled={sendingReset}
                className="btn-secondary text-xs py-2 px-3.5 min-h-[38px]"
              >
                {sendingReset ? <SpinnerGap className="w-3.5 h-3.5 animate-spin" /> : 'Reset Password'}
              </button>
            </div>
          )}

          <div className="p-4 sm:px-5 flex flex-wrap items-center justify-between gap-3 bg-[#EF4444]/[0.04]">
            <div className="flex items-start gap-3 min-w-0">
              <div className="icon-box w-9 h-9 bg-[#EF4444]/10 border-[#EF4444]/25 text-terracotta-dark">
                <SignOut weight="duotone" className="w-4 h-4" />
              </div>
              <div>
                <div className="text-sm font-semibold text-charcoal">Session Termination</div>
                <div className="text-xs text-charcoal-muted">
                  Sign out from this browser session and clear local single-session lock.
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="btn-destructive text-xs py-2 px-4 min-h-[38px]"
            >
              <SignOut className="w-3.5 h-3.5" /> Sign Out
            </button>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}
