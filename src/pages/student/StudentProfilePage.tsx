import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Dumbbell,
  Edit2,
  Mail,
  Phone,
  ShieldCheck,
  Sparkles,
  Users,
  Calendar,
  Hash,
  GraduationCap,
} from 'lucide-react';
import StudentLayout from '../../components/layout/StudentLayout';
import ChangeSportModal from '../../components/student/ChangeSportModal';
import QrAndGoodsContent from '../../components/student/QrAndGoodsContent';
import StudentEPassCard from '../../components/student/StudentEPassCard';
import ArenaBackdrop3D from '../../components/three/ArenaBackdrop3D';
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
          className="relative overflow-hidden rounded-2xl p-6 bg-forest text-cream border border-gold/45 shadow-xl shadow-forest/20"
        >
          <div className="absolute top-0 inset-x-0 h-[2px] bg-gradient-to-r from-transparent via-gold to-transparent opacity-80" />
          <ArenaBackdrop3D variant="panel" accent={studentProfile?.studentQrCredentialId ? 'emerald' : 'orange'} />

          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="flex items-center gap-4 min-w-0">
              {user?.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={studentProfile?.name || 'Student'}
                  className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border-2 border-gold shadow-md flex-shrink-0"
                />
              ) : (
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-forest-deep text-gold border-2 border-gold flex items-center justify-center font-display text-3xl font-bold shadow-md flex-shrink-0">
                  {(studentProfile?.name || user?.email || 'S').charAt(0).toUpperCase()}
                </div>
              )}

              <div className="min-w-0">
                <div className="inline-flex items-center gap-1.5 bg-white/10 border border-gold/45 rounded-full px-3 py-0.5 mb-2">
                  <Sparkles className="w-3 h-3 text-gold" />
                  <span className="text-gold text-[10px] font-bold uppercase tracking-wider">
                    Personalised Participant Profile
                  </span>
                </div>
                <h1 className="font-display text-2xl sm:text-4xl font-bold text-cream uppercase truncate">
                  {studentProfile?.name || user?.displayName || 'Participant'}
                </h1>
                <div className="flex flex-wrap items-center gap-3 text-xs text-cream/85 mt-1">
                  <span className="inline-flex items-center gap-1 truncate">
                    <Mail className="w-3.5 h-3.5 text-gold" /> {studentProfile?.email || user?.email}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Phone className="w-3.5 h-3.5 text-gold" /> {studentProfile?.mobile || '—'}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 flex-shrink-0">
              <span className="px-3.5 py-2 rounded-xl bg-white/10 border border-white/20 text-xs font-semibold text-cream inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-gold" />
                Status: <strong className="uppercase text-gold">{studentProfile?.status || 'active'}</strong>
              </span>
              {studentProfile?.teamId ? (
                <Link
                  to="/my-team"
                  className="inline-flex items-center gap-2 bg-gold hover:bg-[#d6ab56] text-forest-deep font-bold text-xs sm:text-sm py-2.5 px-4 rounded-xl shadow-sm transition-colors"
                >
                  <Users className="w-4 h-4" /> My Team ({studentProfile.teamRole || 'Member'})
                </Link>
              ) : (
                <Link
                  to="/squads"
                  className="inline-flex items-center gap-2 bg-gold hover:bg-[#d6ab56] text-forest-deep font-bold text-xs sm:text-sm py-2.5 px-4 rounded-xl shadow-sm transition-colors"
                >
                  <Users className="w-4 h-4" />
                  {sportData?.participationModel === 'individual' || sportData?.teamCapacity === 1
                    ? 'Solo Entry Pass'
                    : 'Join / Create Squad'}
                </Link>
              )}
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
                ? sportData.participationModel === 'individual' || sportData.teamCapacity === 1
                  ? 'Individual participation'
                  : `${sportData.teamCapacity} per squad`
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
                : 'No goods locked yet',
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

        {(!studentProfile?.teamId || extraEntries.length > 0) && (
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
            {!studentProfile?.teamId && (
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

        {/* Personalised Student + Goods QR & Team Entry QR Passes */}
        <div id="goods-qr-generator">
          <QrAndGoodsContent />
        </div>
      </div>

      {studentProfile && !studentProfile.teamId && (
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
