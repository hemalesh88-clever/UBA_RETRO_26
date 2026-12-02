import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { sendEmailVerification, sendPasswordResetEmail, signOut } from 'firebase/auth';
import { auth } from '../../lib/firebase';
import { clearLocalSessionId } from '../../lib/firestore';
import { useAppStore } from '../../store/appStore';
import {
  formatDate,
  formatStudentAcademic,
  getSportName,
} from '../../utils/helpers';
import StudentLayout from '../../components/layout/StudentLayout';
import {
  UserCircle2,
  ShieldCheck,
  Bell,
  KeyRound,
  LogOut,
  MailCheck,
  Smartphone,
  Dumbbell,
  Loader2,
  CheckCircle,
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
  const providerLabel =
    providers.length > 0
      ? providers
          .map((p) => (p === 'google.com' ? 'Google OAuth' : p === 'password' ? 'Email & Password' : p))
          .join(', ')
      : 'College Account';

  const handleEnableNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      toast.error('Notifications are not supported in this browser.');
      return;
    }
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
      <div className="space-y-6 w-full max-w-6xl mx-auto">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-forest uppercase">
            Account &amp; Portal Settings
          </h1>
          <p className="text-charcoal-muted text-sm mt-0.5">
            Review your verified participant credentials, alert preferences, and active session controls.
          </p>
        </div>

        {/* Full-bleed Participant Identity Hero Card */}
        <div className="card border-stone p-5 sm:p-6 shadow-md">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-stone">
            <div className="flex items-center gap-4 min-w-0">
              <div className="w-14 h-14 rounded-2xl bg-forest text-gold flex items-center justify-center font-display text-2xl font-bold border-2 border-gold/60 shadow-md flex-shrink-0">
                {(studentProfile?.name || user?.displayName || user?.email || 'S')
                  .charAt(0)
                  .toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-xl font-bold text-forest uppercase truncate">
                    {studentProfile?.name || user?.displayName || 'Registered Student'}
                  </h2>
                  <span className="badge badge-green text-[10px]">
                    <ShieldCheck className="w-3 h-3" /> {studentProfile?.status || 'active'}
                  </span>
                </div>
                <div className="text-sm text-charcoal-muted truncate">
                  {studentProfile?.email || user?.email}
                </div>
              </div>
            </div>

            <Link
              to="/sports"
              className="btn-secondary text-xs py-2 px-4 self-start sm:self-center flex-shrink-0"
            >
              <Dumbbell className="w-3.5 h-3.5" />
              {getSportName(studentProfile?.selectedSport, sports)}
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 pt-5">
            {[
              { label: 'Academic Class', value: formatStudentAcademic(studentProfile) },
              { label: 'Roll Number', value: studentProfile?.rollNumber || '—' },
              { label: 'Mobile Number', value: studentProfile?.mobile || '—' },
              {
                label: 'Registered On',
                value: studentProfile?.registrationDate
                  ? formatDate(studentProfile.registrationDate)
                  : '—',
              },
            ].map((item) => (
              <div key={item.label} className="p-3.5 rounded-xl bg-cream border border-stone">
                <div className="text-[11px] font-bold uppercase tracking-wider text-charcoal-muted mb-1">
                  {item.label}
                </div>
                <div className="text-sm font-semibold text-forest truncate">{item.value}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Operational Cards Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Authentication & Security */}
          <div className="card border-stone space-y-4">
            <h2 className="text-forest font-display text-xl uppercase flex items-center gap-2">
              <UserCircle2 className="w-5 h-5 text-forest" /> Sign-In &amp; Security
            </h2>

            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between p-3 rounded-xl bg-cream border border-stone">
                <span className="text-charcoal-muted flex items-center gap-2">
                  <MailCheck className="w-4 h-4 text-forest" /> Sign-In Provider
                </span>
                <span className="font-semibold text-forest">{providerLabel}</span>
              </div>
              <div className="flex items-center justify-between p-3 rounded-xl bg-cream border border-stone">
                <span className="text-charcoal-muted flex items-center gap-2">
                  <Smartphone className="w-4 h-4 text-forest" /> Session Mode
                </span>
                <span className="text-xs font-semibold text-success">Single Active Browser Session</span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5 pt-1">
              {user && !user.emailVerified && (
                <button
                  type="button"
                  onClick={handleSendVerifyEmail}
                  disabled={sendingVerify}
                  className="btn-secondary text-xs py-2 px-4"
                >
                  {sendingVerify ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <MailCheck className="w-3.5 h-3.5" />}
                  Verify Inbox Email
                </button>
              )}
              {usesPassword && (
                <button
                  type="button"
                  onClick={handlePasswordReset}
                  disabled={sendingReset}
                  className="btn-secondary text-xs py-2 px-4"
                >
                  {sendingReset ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <KeyRound className="w-3.5 h-3.5" />}
                  Reset Password
                </button>
              )}
            </div>
          </div>

          {/* Alerts & Session Action */}
          <div className="card border-stone flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <h2 className="text-forest font-display text-xl uppercase flex items-center gap-2">
                <Bell className="w-5 h-5 text-gold-ink" /> Live Alerts &amp; Session
              </h2>
              <div className="p-3.5 rounded-xl bg-cream border border-stone flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-forest">Browser Notifications</div>
                  <div className="text-xs text-charcoal-muted">
                    Instant alerts for Virtual QR E-Pass issuance &amp; Veg/Non-Veg Meal handover.
                  </div>
                </div>
                {browserAlertPerm === 'granted' ? (
                  <span className="badge badge-green text-[10px] flex-shrink-0">
                    <CheckCircle className="w-3 h-3" /> Enabled
                  </span>
                ) : browserAlertPerm === 'default' ? (
                  <button
                    type="button"
                    onClick={handleEnableNotifications}
                    className="btn-secondary text-xs py-2 px-3 flex-shrink-0"
                  >
                    Enable
                  </button>
                ) : (
                  <span className="badge badge-stone text-[10px] flex-shrink-0">Unavailable</span>
                )}
              </div>
            </div>

            <div className="pt-3 border-t border-stone flex items-center justify-between gap-3">
              <div className="text-xs text-charcoal-muted">
                Closing the tab ends your active session automatically.
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="btn-destructive text-xs py-2 px-4 flex-shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" /> Sign Out
              </button>
            </div>
          </div>
        </div>
      </div>
    </StudentLayout>
  );
}
