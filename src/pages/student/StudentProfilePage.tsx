import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Dumbbell,
  Edit2,
  Mail,
  Phone,
  ShieldCheck,
  UserCheck,
  Users,
  Calendar,
  Hash,
  GraduationCap,
} from 'lucide-react';
import StudentLayout from '../../components/layout/StudentLayout';
import ChangeSportModal from '../../components/student/ChangeSportModal';
import QrAndGoodsContent from '../../components/student/QrAndGoodsContent';
import StudentEPassCard from '../../components/student/StudentEPassCard';
import { useAppStore } from '../../store/appStore';
import {
  formatDate,
  formatStudentAcademic,
  getSportById,
  getSportName,
} from '../../utils/helpers';
import { formatGoodsSummary } from '../../data/officialGoods';

export default function StudentProfilePage() {
  const { user, studentProfile, sports } = useAppStore();
  const [changeSportOpen, setChangeSportOpen] = useState(false);

  const sportData = getSportById(studentProfile?.selectedSport, sports);
  const extraEntries = Object.entries(studentProfile?.extraFields || {}).filter(([, val]) => val);

  return (
    <StudentLayout>
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Personalised Identity Banner */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative overflow-hidden rounded-2xl p-4 sm:p-6 bg-shell text-[#FFF4E8] border border-brand-light/40 shadow-theme-lg"
        >
          <div className="absolute top-0 inset-x-0 h-[2px] bg-gradient-to-r from-transparent via-brand to-transparent opacity-90" />

          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="flex items-center gap-4 min-w-0">
              {user?.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={studentProfile?.name || 'Participant'}
                  className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border-2 border-brand-light shadow-theme-md flex-shrink-0"
                />
              ) : (
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-shell-deep text-brand-light border-2 border-brand-light flex items-center justify-center font-display text-3xl font-bold shadow-theme-md flex-shrink-0">
                  {(studentProfile?.name || user?.email || 'P').charAt(0).toUpperCase()}
                </div>
              )}

              <div className="min-w-0">
                <div className="text-brand-light text-[11px] font-bold uppercase tracking-[0.18em] mb-1">
                  Participant Profile
                </div>
                <h1 className="font-display text-2xl sm:text-4xl font-bold text-[#FFF4E8] uppercase truncate">
                  {studentProfile?.name || user?.displayName || 'Participant'}
                </h1>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#FFF4E8]/85 mt-1 min-w-0">
                  <span className="inline-flex items-center gap-1 min-w-0 break-all">
                    <Mail className="w-3.5 h-3.5 text-brand-light flex-shrink-0" /> {studentProfile?.email || user?.email}
                  </span>
                  <span className="inline-flex items-center gap-1 flex-shrink-0">
                    <Phone className="w-3.5 h-3.5 text-brand-light flex-shrink-0" /> {studentProfile?.mobile || '—'}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 flex-shrink-0">
              <span className="px-3.5 py-2 rounded-xl bg-white/10 border border-white/20 text-xs font-semibold text-[#FFF4E8] inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-brand-light" />
                Status: <strong className="uppercase text-brand-light">{studentProfile?.status || 'active'}</strong>
              </span>
              <span className="px-3.5 py-2 rounded-xl bg-brand text-white font-bold text-xs sm:text-sm shadow-theme-accent inline-flex items-center gap-1.5">
                {sportData?.participationModel === 'team' ? (
                  <>
                    <Users className="w-4 h-4" /> Team · {sportData.teamCapacity} Players
                  </>
                ) : (
                  <>
                    <UserCheck className="w-4 h-4" /> Individual Track
                  </>
                )}
              </span>
            </div>
          </div>
        </motion.div>

        {/* Personal & Academic Identity Details (2/4 grid matching Admin) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {[
            {
              icon: GraduationCap,
              label: 'Academic Class',
              value: formatStudentAcademic(studentProfile),
              sub: `Dept: ${studentProfile?.department || '—'}`,
            },
            {
              icon: Hash,
              label: 'Roll Number',
              value: studentProfile?.rollNumber || '—',
              sub: `Section ${studentProfile?.section || '—'}`,
            },
            {
              icon: Dumbbell,
              label: 'Priority Sport',
              value: getSportName(studentProfile?.selectedSport, sports),
              sub: sportData
                ? sportData.participationModel === 'team'
                  ? `Team Sport (${sportData.teamCapacity} members)`
                  : 'Individual Track'
                : 'Unselected',
            },
            {
              icon: Calendar,
              label: 'Registered On',
              value: studentProfile?.registrationDate
                ? formatDate(studentProfile.registrationDate)
                : '—',
              sub: studentProfile?.purchasedGoods?.length
                ? formatGoodsSummary(studentProfile.purchasedGoods)
                : 'Pending Consent Lock',
            },
          ].map((tile) => (
            <div key={tile.label} className="stat-card shadow-sm">
              <div className="w-9 h-9 rounded-xl bg-forest/10 border border-forest/20 flex items-center justify-center">
                <tile.icon className="w-4 h-4 text-forest" />
              </div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-charcoal-muted mt-1">
                {tile.label}
              </div>
              <div className="font-display text-lg sm:text-xl font-bold text-forest truncate">
                {tile.value}
              </div>
              <div className="text-[11px] text-charcoal-muted truncate">{tile.sub}</div>
            </div>
          ))}
        </div>

        {(studentProfile || extraEntries.length > 0) && (
          <div className="card border-stone flex flex-wrap items-center justify-between gap-4 shadow-sm">
            <div className="space-y-1">
              <div className="text-xs font-bold uppercase tracking-wider text-forest">
                Sport Registration &amp; Specifications
              </div>
              <div className="text-xs text-charcoal-muted">
                {extraEntries.length > 0
                  ? extraEntries.map(([k, v]) => `${k.replace(/_/g, ' ')}: ${v}`).join(' · ')
                  : `Currently registered under: ${getSportName(studentProfile?.selectedSport, sports)}`}
              </div>
            </div>
            {!studentProfile?.studentQrCredentialId && (
              <button
                type="button"
                onClick={() => setChangeSportOpen(true)}
                className="btn-secondary text-xs py-2 px-4"
              >
                <Edit2 className="w-3.5 h-3.5" />
                {studentProfile?.selectedSport ? 'Change Priority Sport' : 'Select Priority Sport'}
              </button>
            )}
          </div>
        )}

        {/* Virtual E-Pass Card (Concise Purchase & Identity Summary) */}
        <StudentEPassCard
          student={studentProfile}
          sports={sports}
          variant="profile"
          onGenerateClick={() => {
            document.getElementById('goods-qr-generator')?.scrollIntoView({ behavior: 'smooth' });
          }}
        />

        {/* Personalised Participant & Meal QR Pass */}
        <div id="goods-qr-generator">
          <QrAndGoodsContent />
        </div>
      </div>

      {studentProfile && (
        <ChangeSportModal
          open={changeSportOpen}
          onClose={() => setChangeSportOpen(false)}
          student={studentProfile}
          sports={sports}
        />
      )}
    </StudentLayout>
  );
}
