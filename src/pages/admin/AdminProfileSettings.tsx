import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { sendPasswordResetEmail, signOut, updateProfile } from 'firebase/auth';
import { auth } from '../../lib/firebase';
import { clearLocalSessionId, isAdminUser } from '../../lib/firestore';
import { useAppStore } from '../../store/appStore';
import AdminLayout from '../../components/layout/AdminLayout';
import Tilt3DCard from '../../components/ui/Tilt3DCard';
import {
  UserCircle2,
  Shield,
  LogOut,
  Save,
  Loader2,
  KeyRound,
  RefreshCw,
  CheckCircle,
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
      <div className="max-w-3xl space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-forest uppercase">
              Personal Profile &amp; Account
            </h1>
            <p className="text-charcoal-muted text-sm">
              Manage your personal administrator identity, authentication session, and sign out
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="btn-destructive text-sm px-5 py-2.5 self-start sm:self-auto"
          >
            <LogOut className="w-4 h-4" /> Sign Out
          </button>
        </div>

        {/* Identity Card */}
        <Tilt3DCard maxTilt={2} scale={1.003} glowColor="rgba(198, 154, 69, 0.14)" className="rounded-2xl">
          <div className="card border-gold/45 space-y-5">
            <div className="flex items-center gap-4 pb-4 border-b border-stone">
              <div className="w-14 h-14 rounded-2xl bg-forest text-gold flex items-center justify-center font-display text-2xl font-bold border border-gold/40 flex-shrink-0">
                {(user?.displayName || user?.email || 'A').charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-forest font-display text-xl uppercase truncate">
                    {user?.displayName || 'Authorized Admin'}
                  </h2>
                  <span className="badge badge-green text-[10px] inline-flex items-center gap-1">
                    <Shield className="w-3 h-3" /> Active Admin
                  </span>
                </div>
                <div className="text-sm text-charcoal-muted truncate">{user?.email}</div>
              </div>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div>
                <label className="label flex items-center gap-1.5">
                  <UserCircle2 className="w-4 h-4 text-forest" /> Display Name
                </label>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Your administrator name"
                    className="input-field flex-1"
                    maxLength={80}
                  />
                  <button type="submit" disabled={savingName} className="btn-primary text-sm px-5 py-2.5">
                    {savingName ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    Save Name
                  </button>
                </div>
              </div>
            </form>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <div className="p-3.5 rounded-xl bg-cream border border-stone">
                <div className="text-[11px] text-charcoal-muted uppercase tracking-wider">Account Email</div>
                <div className="text-sm font-semibold text-charcoal truncate mt-0.5">{user?.email || '—'}</div>
              </div>
              <div className="p-3.5 rounded-xl bg-cream border border-stone">
                <div className="text-[11px] text-charcoal-muted uppercase tracking-wider">Auth Provider</div>
                <div className="text-sm font-semibold text-forest mt-0.5 capitalize">
                  {providers.length > 0 ? providers.join(', ') : 'Google / Firebase Auth'}
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-cream border border-stone sm:col-span-2">
                <div className="text-[11px] text-charcoal-muted uppercase tracking-wider">Firebase User UID</div>
                <div className="text-xs font-mono text-charcoal break-all mt-0.5">{user?.uid || '—'}</div>
              </div>
            </div>
          </div>
        </Tilt3DCard>

        {/* Security & Session Controls */}
        <div className="card space-y-4">
          <h2 className="text-forest font-display text-lg uppercase flex items-center gap-2">
            <CheckCircle className="w-5 h-5 text-success" /> Session &amp; Security Actions
          </h2>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleRefreshPrivileges}
              disabled={verifyingSession}
              className="btn-secondary text-sm py-2.5 px-4"
            >
              {verifyingSession ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
              Verify Admin Session
            </button>

            {usesPassword && (
              <button
                type="button"
                onClick={handlePasswordReset}
                disabled={sendingReset}
                className="btn-secondary text-sm py-2.5 px-4"
              >
                {sendingReset ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                Send Password Reset Email
              </button>
            )}

            <button
              type="button"
              onClick={handleLogout}
              className="btn-destructive text-sm py-2.5 px-5 ml-auto"
            >
              <LogOut className="w-4 h-4" /> Log Out
            </button>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}
