import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  PencilSimple as Edit2,
  SpinnerGap as Loader2,
  EnvelopeSimple as Mail,
  Phone,
  FloppyDisk as Save,
  UserCheck,
  UsersThree as Users,
  CalendarBlank as Calendar,
} from '@phosphor-icons/react';
import toast from 'react-hot-toast';
import { updateOwnParticipantProfile } from '../../lib/firestore';
import StudentLayout from '../../components/layout/StudentLayout';
import ChangeSportModal from '../../components/student/ChangeSportModal';
import QrAndGoodsContent from '../../components/student/QrAndGoodsContent';
import { useAppStore } from '../../store/appStore';
import {
  formatDate,
  getSportById,
  getSportName,
  normalizeMobile,
  validateIndianMobile,
} from '../../utils/helpers';

export default function StudentProfilePage() {
  const { user, studentProfile, sports, setStudentProfile } = useAppStore();
  const [changeSportOpen, setChangeSportOpen] = useState(false);
  const [editName, setEditName] = useState(studentProfile?.name || '');
  const [editMobile, setEditMobile] = useState(studentProfile?.mobile || '');
  const [savingDetails, setSavingDetails] = useState(false);

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentProfile) return;
    const cleanName = editName.trim();
    const cleanMobile = normalizeMobile(editMobile);
    if (cleanName.length < 2) {
      toast.error('Please enter your Full Name.');
      return;
    }
    if (!validateIndianMobile(cleanMobile)) {
      toast.error('Enter a valid 10-digit Indian phone number (starts with 6–9).');
      return;
    }
    setSavingDetails(true);
    try {
      const updated = await updateOwnParticipantProfile(studentProfile.uid, {
        name: cleanName,
        mobile: cleanMobile,
      });
      setStudentProfile(updated);
      toast.success('Profile details updated.');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to save details.');
    } finally {
      setSavingDetails(false);
    }
  };

  const sportData = getSportById(studentProfile?.selectedSport, sports);
  const extraEntries = Object.entries(studentProfile?.extraFields || {}).filter(([, val]) => val);

  return (
    <StudentLayout>
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Clean Identity Banner */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative overflow-hidden rounded-2xl p-5 sm:p-6 bg-shell text-[#FFF4E8] border border-brand-light/40 shadow-theme-lg"
        >
          <div className="absolute top-0 inset-x-0 h-[2px] bg-gradient-to-r from-transparent via-brand to-transparent opacity-90" />

          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="flex items-center gap-4 min-w-0">
              {user?.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={studentProfile?.name || 'Participant'}
                  className="w-16 h-16 rounded-2xl object-cover border-2 border-brand-light shadow-theme-md flex-shrink-0"
                />
              ) : (
                <div className="w-16 h-16 rounded-2xl bg-shell-deep text-brand-light border-2 border-brand-light flex items-center justify-center font-display text-2xl font-bold shadow-theme-md flex-shrink-0">
                  {(studentProfile?.name || user?.email || 'P').charAt(0).toUpperCase()}
                </div>
              )}

              <div className="min-w-0">
                <div className="text-brand-light text-[11px] font-bold uppercase tracking-[0.18em]">
                  My Profile
                </div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#FFF4E8] uppercase truncate">
                  {studentProfile?.name || user?.displayName || 'Participant'}
                </h1>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#FFF4E8]/85 mt-1 min-w-0">
                  <span className="inline-flex items-center gap-1.5 min-w-0 break-all">
                    <Mail className="w-3.5 h-3.5 text-brand-light flex-shrink-0" />
                    {studentProfile?.email || user?.email || 'No email on file'}
                  </span>
                  {studentProfile?.mobile && (
                    <span className="inline-flex items-center gap-1.5 flex-shrink-0 tabular-nums">
                      <Phone className="w-3.5 h-3.5 text-brand-light flex-shrink-0" />
                      {studentProfile.mobile}
                    </span>
                  )}
                  {studentProfile?.registrationDate && (
                    <span className="inline-flex items-center gap-1.5 flex-shrink-0">
                      <Calendar className="w-3.5 h-3.5 text-brand-light flex-shrink-0" />
                      {formatDate(studentProfile.registrationDate)}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:items-end gap-1 flex-shrink-0">
              <div className="text-[11px] uppercase tracking-wider text-brand-light font-bold">
                Priority Sport
              </div>
              <div className="text-base sm:text-lg font-display font-bold text-[#FFF4E8] uppercase">
                {getSportName(studentProfile?.selectedSport, sports)}
              </div>
              <div className="text-xs text-[#FFF4E8]/75 inline-flex items-center gap-1.5">
                {sportData?.participationModel === 'team' ? (
                  <>
                    <Users className="w-3.5 h-3.5 text-brand-light" /> Team · {sportData.teamCapacity} Players
                  </>
                ) : (
                  <>
                    <UserCheck className="w-3.5 h-3.5 text-brand-light" /> Individual Entry
                  </>
                )}
              </div>
            </div>
          </div>
        </motion.div>

        {/* Unified Contact & Sport Controls */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {studentProfile && (
            <form onSubmit={handleSaveDetails} className="lg:col-span-8 card border-stone shadow-sm space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-forest uppercase">
                  Contact Details
                </h2>
                <p className="text-xs text-charcoal-muted">
                  Keep your full name and 10-digit mobile number updated for your Virtual E-Pass and event check-in.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-5">
                  <label className="label">Full Name *</label>
                  <input
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="input-field"
                    placeholder="Your full name"
                    required
                  />
                </div>
                <div className="sm:col-span-4">
                  <label className="label">Phone Number *</label>
                  <input
                    value={editMobile}
                    onChange={(e) => setEditMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    className="input-field"
                    placeholder="9876543210"
                    maxLength={10}
                    inputMode="numeric"
                    required
                  />
                </div>
                <div className="sm:col-span-3">
                  <button type="submit" disabled={savingDetails} className="btn-primary w-full py-2.5 text-xs sm:text-sm">
                    {savingDetails ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    {savingDetails ? 'Saving...' : 'Save Details'}
                  </button>
                </div>
              </div>
            </form>
          )}

          <div className="lg:col-span-4 card border-stone flex flex-col justify-between gap-4 shadow-sm">
            <div className="space-y-1.5">
              <h2 className="font-display text-lg font-bold text-forest uppercase">
                Sport Entry
              </h2>
              <div className="text-sm font-semibold text-charcoal">
                {getSportName(studentProfile?.selectedSport, sports)}
              </div>
              {extraEntries.length > 0 && (
                <div className="text-xs text-charcoal-muted pt-1">
                  {extraEntries.map(([k, v]) => `${k.replace(/_/g, ' ')}: ${v}`).join(' · ')}
                </div>
              )}
            </div>

            {studentProfile?.studentQrCredentialId ? (
              <div className="text-xs text-charcoal-muted pt-2 border-t border-stone">
                Sport locked with your issued E-Pass.
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setChangeSportOpen(true)}
                className="btn-secondary text-xs py-2.5 px-4 w-full"
              >
                <Edit2 className="w-3.5 h-3.5" />
                {studentProfile?.selectedSport ? 'Change Priority Sport' : 'Select Priority Sport'}
              </button>
            )}
          </div>
        </div>

        {/* One-Time Meal Selection & Downloadable Official E-Pass */}
        <section id="goods-qr-generator" className="card border-stone p-4 sm:p-6 shadow-sm">
          <QrAndGoodsContent />
        </section>

        {studentProfile && (
          <ChangeSportModal
            open={changeSportOpen}
            onClose={() => setChangeSportOpen(false)}
            student={studentProfile}
            sports={sports}
          />
        )}
      </div>
    </StudentLayout>
  );
}
