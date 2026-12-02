import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Dumbbell,
  Users,
  CheckCircle,
  Lock,
  Sparkles,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';
import StudentLayout from '../../components/layout/StudentLayout';
import ChangeSportModal from '../../components/student/ChangeSportModal';
import StructuredSearchInput from '../../components/ui/StructuredSearchInput';
import ArenaBackdrop3D from '../../components/three/ArenaBackdrop3D';
import { useAppStore, type SportData } from '../../store/appStore';
import {
  getPublicActiveSports,
  getSportCategoryLabel,
  getSportFallbackImage,
  getSportImage,
  getSportName,
} from '../../utils/helpers';

export default function StudentSports() {
  const { studentProfile, sports } = useAppStore();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'outdoor' | 'indoor' | 'solo'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [modalSportId, setModalSportId] = useState<string | undefined>(undefined);

  const activeSports = useMemo(() => getPublicActiveSports(sports), [sports]);
  const hasTeam = Boolean(studentProfile?.teamId);
  const currentSportId = studentProfile?.selectedSport || '';

  const counts = useMemo(
    () => ({
      all: activeSports.length,
      outdoor: activeSports.filter((s) => s.category !== 'indoor').length,
      indoor: activeSports.filter((s) => s.category === 'indoor').length,
      solo: activeSports.filter((s) => s.teamCapacity === 1).length,
    }),
    [activeSports]
  );

  const filteredSports = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeSports.filter((s) => {
      if (categoryFilter === 'outdoor' && s.category === 'indoor') return false;
      if (categoryFilter === 'indoor' && s.category !== 'indoor') return false;
      if (categoryFilter === 'solo' && s.teamCapacity !== 1) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        (s.description || '').toLowerCase().includes(q) ||
        getSportCategoryLabel(s.category).toLowerCase().includes(q)
      );
    });
  }, [activeSports, categoryFilter, search]);

  const handleChooseSport = (sport: SportData) => {
    if (!studentProfile || hasTeam) return;
    setModalSportId(sport.id);
    setModalOpen(true);
  };

  return (
    <StudentLayout>
      <div className="space-y-6 max-w-6xl mx-auto">
        {/* Top Banner */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative overflow-hidden rounded-2xl p-5 sm:p-6 bg-forest text-cream border border-gold/40 shadow-lg shadow-charcoal/15 flex flex-col md:flex-row md:items-center justify-between gap-4"
        >
          <ArenaBackdrop3D variant="panel" accent="emerald" />
          <div className="relative z-10 min-w-0">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gold mb-1.5">
              <Sparkles className="w-3.5 h-3.5" /> Interactive Sports Catalog
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-cream uppercase">
              Discover &amp; Choose Your Sport
            </h1>
            <p className="text-cream/80 text-xs sm:text-sm mt-1 max-w-2xl">
              Explore all {activeSports.length} official events, check squad capacities &amp; kit rules, and lock your priority sport to unlock squad creation or join requests.
            </p>
          </div>

          <div className="relative z-10 flex flex-wrap items-center gap-2.5 flex-shrink-0">
            {currentSportId ? (
              <div className="px-4 py-2 rounded-xl bg-white/10 border border-gold/45 text-xs font-semibold text-cream flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-gold" />
                <span>Selected: <strong className="text-gold">{getSportName(currentSportId, sports)}</strong></span>
              </div>
            ) : (
              <div className="px-4 py-2 rounded-xl bg-gold/20 border border-gold/55 text-xs font-semibold text-gold flex items-center gap-2">
                <Dumbbell className="w-4 h-4" />
                <span>No Sport Selected Yet</span>
              </div>
            )}
            {currentSportId && !hasTeam && (
              <Link
                to="/join-team"
                className="inline-flex items-center gap-1.5 bg-gold hover:bg-[#d6ab56] text-forest-deep font-bold text-xs py-2.5 px-4 rounded-xl shadow-sm transition-colors"
              >
                Find Squad <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            )}
          </div>
        </motion.div>

        {hasTeam && (
          <div className="p-4 rounded-2xl bg-gold/15 border border-gold/45 text-gold-ink text-xs flex flex-wrap items-center justify-between gap-3">
            <span className="flex items-center gap-2 font-medium">
              <Lock className="w-4 h-4 flex-shrink-0" />
              You are already assigned to a squad for <strong>{getSportName(currentSportId, sports)}</strong>. Leave or disband your squad before switching sports.
            </span>
            <Link to="/my-team" className="underline text-forest font-semibold whitespace-nowrap">
              Open My Team →
            </Link>
          </div>
        )}

        {/* Filter & Structured Search Toolbar */}
        <div className="card p-3 sm:p-4 space-y-3 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: `All (${counts.all})` },
                  { id: 'outdoor', label: `Outdoor (${counts.outdoor})` },
                  { id: 'indoor', label: `Indoor (${counts.indoor})` },
                  { id: 'solo', label: `Solo Events (${counts.solo})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategoryFilter(tab.id)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
                    categoryFilter === tab.id
                      ? 'bg-forest text-cream shadow-sm'
                      : 'bg-cream border border-stone text-charcoal-muted hover:text-forest hover:border-forest/45'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="w-full sm:w-72">
              <StructuredSearchInput
                value={search}
                onChange={setSearch}
                placeholder="Search sport or discipline..."
                ariaLabel="Search sports"
              />
            </div>
          </div>
        </div>

        {/* 2 cards/row on mobile & small screens, 4 cards/row on large screens */}
        {filteredSports.length === 0 ? (
          <div className="card text-center py-14 text-charcoal-muted text-sm">
            No active sports match &ldquo;{search}&rdquo;.
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {filteredSports.map((sport, i) => {
              const isSelected = currentSportId === sport.id;
              return (
                <motion.div
                  key={sport.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.03 }}
                  className={`card p-0 overflow-hidden flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg ${
                    isSelected
                      ? 'border-2 border-forest ring-2 ring-gold/45 shadow-md shadow-forest/10'
                      : 'border-stone hover:border-forest/45 shadow-sm'
                  }`}
                >
                  <div>
                    <div className="relative h-28 sm:h-36 bg-forest-deep overflow-hidden">
                      <img
                        src={getSportImage(sport, 480)}
                        alt={sport.name}
                        loading="lazy"
                        decoding="async"
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = getSportFallbackImage(sport, 480);
                        }}
                        className="w-full h-full object-cover object-center opacity-85"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-forest-deep via-forest-deep/25 to-transparent" />
                      <div className="absolute top-2 left-2">
                        <span className="px-2 py-0.5 rounded bg-forest/95 border border-gold/40 text-[9px] sm:text-[10px] font-semibold uppercase tracking-wider text-cream">
                          {getSportCategoryLabel(sport.category).replace(' Sports', '')}
                        </span>
                      </div>
                      <div className="absolute top-2 right-2">
                        {isSelected ? (
                          <span className="badge badge-green text-[9px] sm:text-[10px] bg-cream-surface">
                            <CheckCircle className="w-2.5 h-2.5" /> Selected
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-cream-surface/95 text-forest text-[9px] sm:text-[10px] font-bold">
                            {sport.teamCapacity === 1 ? 'Solo' : `${sport.teamCapacity} Players`}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="p-3 sm:p-4">
                      <div className="flex items-start justify-between gap-2 mb-1">
                        <h3 className="font-display text-sm sm:text-lg font-bold text-forest uppercase truncate">
                          {sport.name}
                        </h3>
                        <span className="inline-flex items-center gap-1 text-[10px] sm:text-xs font-semibold text-gold-ink flex-shrink-0">
                          <Users className="w-3 h-3" /> {sport.teamCapacity}
                        </span>
                      </div>
                      <p className="text-[11px] sm:text-xs text-charcoal-muted line-clamp-2 leading-relaxed">
                        {sport.description || 'Official campus championship event.'}
                      </p>
                      {sport.equipmentRequirements && (
                        <div className="mt-2 text-[10px] text-forest/85 bg-cream border border-stone rounded-lg px-2 py-1 line-clamp-1">
                          Kit: {sport.equipmentRequirements}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="px-3 sm:px-4 pb-3 sm:pb-4 pt-1 border-t border-stone/60">
                    {isSelected ? (
                      <Link
                        to={hasTeam ? '/my-team' : sport.teamCapacity === 1 ? '/create-team' : '/join-team'}
                        className="btn-secondary w-full text-[11px] sm:text-xs py-2 border-success/55 text-success hover:bg-success/10"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        {hasTeam
                          ? 'Open My Team'
                          : sport.teamCapacity === 1
                          ? 'Activate Solo Entry'
                          : 'Create / Join Squad'}
                      </Link>
                    ) : hasTeam ? (
                      <button
                        type="button"
                        disabled
                        className="w-full py-2 rounded-xl bg-[#E4DCCB] text-[#6E7B73] text-[11px] font-medium cursor-not-allowed"
                      >
                        Leave Current Team First
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleChooseSport(sport)}
                        className="btn-primary w-full text-[11px] sm:text-xs py-2"
                      >
                        {currentSportId ? 'Switch to Sport' : 'Select Sport'}
                      </button>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>

      {studentProfile && !hasTeam && (
        <ChangeSportModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          student={studentProfile}
          sports={sports}
          initialSportId={modalSportId}
        />
      )}
    </StudentLayout>
  );
}
