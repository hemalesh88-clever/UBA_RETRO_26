import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { sendPasswordResetEmail, signOut, updateProfile } from 'firebase/auth';
import { auth } from '../../lib/firebase';
import { clearLocalSessionId, isAdminUser } from '../../lib/firestore';
import { useAppStore } from '../../store/appStore';
import AdminLayout from '../../components/layout/AdminLayout';
import {
  UserCircle2,
  LogOut,
  Save,
  Loader2,
  KeyRound,
  RefreshCw,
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
  const currentName = user?.displayName || 'Administrator';
  const emailAddress = user?.email || '—';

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
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-forest uppercase">
            Admin Settings
          </h1>
          <p className="text-charcoal-muted text-sm mt-0.5">
            Manage your administrator display name, session verification, and account access.
          </p>
        </div>

        {/* Clean Identity Summary */}
        <div className="card border-stone p-5 flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-brand text-white flex items-center justify-center font-display text-xl font-bold shadow-theme-accent flex-shrink-0">
            {currentName.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-forest font-display text-xl uppercase truncate">
              {currentName}
            </h2>
            <div className="text-xs sm:text-sm text-charcoal-muted truncate">
              {emailAddress}
            </div>
          </div>
        </div>

        {/* Display Name Update */}
        <form onSubmit={handleSaveProfile} className="card border-stone p-5 space-y-3">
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
            Shown in the admin header and audit logs.
          </p>
        </form>

        {/* Security & Session Action Rows */}
        <div className="card border-stone p-0 overflow-hidden divide-y divide-stone">
          <div className="p-4 sm:px-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <RefreshCw className="w-4 h-4 text-forest mt-0.5 flex-shrink-0" />
              <div>
                <div className="text-sm font-semibold text-charcoal">Admin Privileges</div>
                <div className="text-xs text-charcoal-muted">
                  Re-check active administrator allowlist permissions.
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleRefreshPrivileges}
              disabled={verifyingSession}
              className="btn-secondary text-xs py-2 px-3.5 min-h-[36px]"
            >
              {verifyingSession ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Verify Session'}
            </button>
          </div>

          {usesPassword && (
            <div className="p-4 sm:px-5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <KeyRound className="w-4 h-4 text-forest mt-0.5 flex-shrink-0" />
                <div>
                  <div className="text-sm font-semibold text-charcoal">Password</div>
                  <div className="text-xs text-charcoal-muted">
                    Send a password reset link to {emailAddress}.
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={handlePasswordReset}
                disabled={sendingReset}
                className="btn-secondary text-xs py-2 px-3.5 min-h-[36px]"
              >
                {sendingReset ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Reset Password'}
              </button>
            </div>
          )}

          <div className="p-4 sm:px-5 flex flex-wrap items-center justify-between gap-3 bg-cream/60">
            <div>
              <div className="text-sm font-semibold text-charcoal">Session</div>
              <div className="text-xs text-charcoal-muted">
                Sign out from this browser session.
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="btn-destructive text-xs py-2 px-4 min-h-[38px]"
            >
              <LogOut className="w-3.5 h-3.5" /> Sign Out
            </button>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}
