import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { sendEmailVerification, sendPasswordResetEmail, signOut } from 'firebase/auth';
import { auth } from '../../lib/firebase';
import { clearLocalSessionId } from '../../lib/firestore';
import { useAppStore } from '../../store/appStore';
import { getSportName } from '../../utils/helpers';
import StudentLayout from '../../components/layout/StudentLayout';
import {
  Bell,
  KeyRound,
  LogOut,
  MailCheck,
  Loader2,
  CheckCircle,
  ArrowRight,
  Dumbbell,
} from 'lucide-react';
import toast from 'react-hot-toast';

export default function StudentSettings() {
  const { user, studentProfile, sports } = useAppStore();
  const navigate = useNavigate();

  const [sendingReset, setSendingReset] = useState(false);
  const [sendingVerify, setSendingVerify] = useState(false);
  const [browserAlertPerm, setBrowserAlertPerm] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );

  const providers = user?.providerData?.map((p) => p.providerId) || [];
  const usesPassword = providers.includes('password');
  const displayName = studentProfile?.name || user?.displayName || 'Participant';
  const emailAddress = studentProfile?.email || user?.email || '—';
  const sportLabel = getSportName(studentProfile?.selectedSport, sports);

  const handleEnableNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const res = await Notification.requestPermission();
      setBrowserAlertPerm(res);
      if (res === 'granted') {
        toast.success('Instant browser notifications enabled!');
      } else {
        toast('Notification permission not granted.');
      }
    } catch {
      toast.error('Browser blocked notification prompt.');
    }
  };

  const handleSendVerifyEmail = async () => {
    if (!auth.currentUser) return;
    setSendingVerify(true);
    try {
      await sendEmailVerification(auth.currentUser);
      toast.success(`Verification email sent to ${auth.currentUser.email}`);
    } catch {
      toast.error('Unable to dispatch verification link right now.');
    } finally {
      setSendingVerify(false);
    }
  };

  const handlePasswordReset = async () => {
    if (!user?.email) return;
    setSendingReset(true);
    try {
      await sendPasswordResetEmail(auth, user.email);
      toast.success(`Password reset link sent to ${user.email}`);
    } catch {
      toast.error('Could not dispatch password reset email.');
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
    <StudentLayout>
      <div className="space-y-6 w-full max-w-3xl mx-auto">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-forest uppercase">
            Settings
          </h1>
          <p className="text-charcoal-muted text-sm mt-0.5">
            Manage your security options, alerts, and account session.
          </p>
        </div>

        {/* Clean Single Identity Bar */}
        <div className="card border-stone p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-xl bg-brand text-white flex items-center justify-center font-display text-xl font-bold flex-shrink-0 shadow-theme-accent">
              {displayName.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-xl font-bold text-forest uppercase truncate">
                {displayName}
              </h2>
              <div className="text-xs sm:text-sm text-charcoal-muted truncate">
                {emailAddress}
              </div>
            </div>
          </div>

          <Link
            to="/profile"
            className="text-xs font-semibold text-forest hover:text-brand-ink inline-flex items-center gap-1 self-start sm:self-center whitespace-nowrap transition-colors"
          >
            Edit Profile &amp; Pass <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {/* Unified Settings Action Rows */}
        <div className="card border-stone p-0 overflow-hidden divide-y divide-stone">
          <div className="p-4 sm:px-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <Dumbbell className="w-4 h-4 text-brand mt-0.5 flex-shrink-0" />
              <div className="min-w-0">
                <div className="text-sm font-semibold text-charcoal">Selected Sport</div>
                <div className="text-xs text-charcoal-muted truncate">{sportLabel}</div>
              </div>
            </div>
            <Link to="/sports" className="btn-secondary text-xs py-2 px-3.5 min-h-[36px]">
              Change Sport
            </Link>
          </div>

          {user && !user.emailVerified && (
            <div className="p-4 sm:px-5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <MailCheck className="w-4 h-4 text-gold-ink mt-0.5 flex-shrink-0" />
                <div>
                  <div className="text-sm font-semibold text-charcoal">Email Verification</div>
                  <div className="text-xs text-charcoal-muted">
                    Verify your inbox email for account recovery.
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleSendVerifyEmail}
                disabled={sendingVerify}
                className="btn-secondary text-xs py-2 px-3.5 min-h-[36px]"
              >
                {sendingVerify ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Verify Email'}
              </button>
            </div>
          )}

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

          {browserAlertPerm !== 'unsupported' && (
            <div className="p-4 sm:px-5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <Bell className="w-4 h-4 text-gold-ink mt-0.5 flex-shrink-0" />
                <div>
                  <div className="text-sm font-semibold text-charcoal">Browser Notifications</div>
                  <div className="text-xs text-charcoal-muted">
                    Receive updates when your E-Pass or squad status changes.
                  </div>
                </div>
              </div>
              {browserAlertPerm === 'granted' ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-success">
                  <CheckCircle className="w-4 h-4" /> Enabled
                </span>
              ) : browserAlertPerm === 'default' ? (
                <button
                  type="button"
                  onClick={handleEnableNotifications}
                  className="btn-secondary text-xs py-2 px-3.5 min-h-[36px]"
                >
                  Enable Alerts
                </button>
              ) : (
                <span className="text-xs text-charcoal-muted">Blocked in browser</span>
              )}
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
    </StudentLayout>
  );
}
