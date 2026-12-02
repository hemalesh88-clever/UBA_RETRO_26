import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  CheckCircle2,
  CreditCard,
  ShoppingBag,
  Sparkles,
  Users,
} from 'lucide-react';
import { subscribeTeam } from '../../lib/firestore';
import {
  formatDateTime,
  formatStudentAcademic,
  formatStudentPassId,
  getDisplayEventTitle,
  getSportById,
  getSportName,
} from '../../utils/helpers';
import { useAppStore, type SportData, type StudentProfile, type TeamData } from '../../store/appStore';
import BrandLogos from '../ui/BrandLogos';

interface StudentEPassCardProps {
  student: StudentProfile | null;
  sports: SportData[];
  team?: TeamData | null;
  variant?: 'dashboard' | 'profile';
  onGenerateClick?: () => void;
}

/**
 * Concise Virtual Championship E-Pass card combining student identity, squad summary,
 * and confirmed official goods purchases. Shown on both Student Dashboard and My Profile.
 */
export default function StudentEPassCard({
  student,
  sports,
  team: teamProp,
  variant = 'dashboard',
  onGenerateClick,
}: StudentEPassCardProps) {
  const { eventSettings } = useAppStore();
  const { title: eventTitle } = getDisplayEventTitle(eventSettings);
  const [fetchedTeam, setFetchedTeam] = useState<TeamData | null>(null);
  const teamIdToFetch = teamProp === undefined ? student?.teamId || null : null;

  useEffect(() => {
    if (!teamIdToFetch) return;
    return subscribeTeam(teamIdToFetch, setFetchedTeam);
  }, [teamIdToFetch]);

  const resolvedTeam =
    teamProp !== undefined ? teamProp : teamIdToFetch ? fetchedTeam : null;

  if (!student) return null;

  const purchased = student.purchasedGoods || [];
  const hasEPass = Boolean(
    student.studentQrCredentialId && student.studentQrHash && purchased.length > 0
  );
  const totalUnits = purchased.reduce((sum, g) => sum + (Number(g.quantity) || 1), 0);
  const sportData = getSportById(student.selectedSport, sports);
  const sportLabel = getSportName(student.selectedSport, sports);
  const isIndividual = sportData?.participationModel === 'individual' || sportData?.teamCapacity === 1;
  const passId = hasEPass
    ? formatStudentPassId(student.rollNumber, student.studentQrCredentialId)
    : null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="relative overflow-hidden rounded-2xl bg-cream-surface text-charcoal border-2 border-forest/45 shadow-xl shadow-charcoal/15"
    >
      {/* Unified Header: Event Name + RIT Logo + Pass Label + Status */}
      <div className="bg-forest border-b border-gold/40 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <BrandLogos variant="pass" />
          <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-gold inline-flex items-center gap-1.5 bg-white/10 border border-gold/40 px-2.5 py-1 rounded-full">
            <CreditCard className="w-3 h-3" /> Participant E-Pass
          </span>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider border ${
            !hasEPass
              ? 'bg-cream/90 border-stone text-charcoal'
              : student.goodsDelivered
                ? 'bg-success text-white border-success'
                : 'bg-cream text-forest border-gold shadow-sm'
          }`}
        >
          {!hasEPass ? (
            <>
              <Sparkles className="w-3 h-3 text-gold-ink" /> Order Pending
            </>
          ) : student.goodsDelivered ? (
            <>
              <CheckCircle2 className="w-3.5 h-3.5" /> Order Delivered
            </>
          ) : (
            <>
              <CheckCircle2 className="w-3 h-3 text-success" /> Active Pass
            </>
          )}
        </span>
      </div>

      {/* Beige Body (Matches Contrast of Other Passes): Identity Summary + Order */}
      <div className="p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
        {/* Participant Identity Summary */}
        <div className="lg:col-span-6 space-y-3 min-w-0">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-forest text-gold border-2 border-gold/60 font-display text-2xl font-bold flex items-center justify-center flex-shrink-0 shadow-sm">
              {(student.name || 'S').charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-widest text-gold-ink font-bold">
                {eventTitle} Digital ID
              </div>
              <div className="font-display text-xl sm:text-2xl font-bold text-forest uppercase truncate">
                {student.name}
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-charcoal-muted">
                <span className="font-mono font-bold text-forest">Roll No: {student.rollNumber}</span>
                <span className="truncate">{formatStudentAcademic(student)}</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-xl bg-cream border border-stone px-3 py-2">
              <div className="text-[10px] uppercase tracking-wider text-charcoal-muted">Registered Sport</div>
              <div className="font-semibold text-forest truncate mt-0.5">{sportLabel}</div>
            </div>
            <div className="rounded-xl bg-cream border border-stone px-3 py-2">
              <div className="text-[10px] uppercase tracking-wider text-charcoal-muted">Participation</div>
              <div className="font-semibold text-charcoal truncate mt-0.5 inline-flex items-center gap-1 max-w-full">
                <Users className="w-3 h-3 text-forest flex-shrink-0" />
                <span className="truncate">
                  {resolvedTeam
                    ? `${resolvedTeam.name} (${resolvedTeam.code})`
                    : isIndividual
                      ? 'Individual Entry'
                      : student.teamId
                        ? 'In Squad'
                        : 'Not in Squad Yet'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Simple Order Summary Box */}
        <div className="lg:col-span-6 rounded-xl bg-cream border border-stone p-3.5 sm:p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-forest inline-flex items-center gap-1.5">
              <ShoppingBag className="w-3.5 h-3.5 text-gold-ink" /> Order
            </span>
            {hasEPass && (
              <span className="text-[11px] font-mono text-charcoal-muted">
                {purchased.length} item{purchased.length === 1 ? '' : 's'} · {totalUnits} unit{totalUnits === 1 ? '' : 's'}
              </span>
            )}
          </div>

          {hasEPass ? (
            <>
              <div className="space-y-1.5">
                {purchased.map((g) => (
                  <div
                    key={`${g.id}-${g.variant}`}
                    className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-cream-surface border border-stone text-xs"
                  >
                    <div className="min-w-0 truncate">
                      <span className="font-semibold text-charcoal">{g.name}</span>
                      {g.variant && g.variant !== 'Standard' && (
                        <span className="ml-1.5 text-[11px] text-charcoal-muted">({g.variant})</span>
                      )}
                    </div>
                    <span className="font-mono font-bold text-forest flex-shrink-0">×{g.quantity}</span>
                  </div>
                ))}
              </div>

              <div className="pt-2 border-t border-stone flex flex-wrap items-center justify-between gap-2 text-[11px] text-charcoal-muted">
                <span className="font-mono font-semibold text-forest">
                  Pass ID: {passId}
                </span>
                <span>
                  {student.goodsPurchaseRef
                    ? `Ref: ${student.goodsPurchaseRef}`
                    : student.goodsLockedAt
                      ? formatDateTime(student.goodsLockedAt)
                      : 'Active'}
                </span>
              </div>

              {variant === 'dashboard' && (
                <div className="pt-1 flex justify-end">
                  <Link
                    to="/profile"
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-forest hover:text-gold-ink transition-colors"
                  >
                    Open My QR Passes <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              )}
            </>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-1">
              <p className="text-xs text-charcoal-muted leading-relaxed">
                Select your kit and items in My Profile and tap <strong>Generate QR</strong> to create your pickup order pass.
              </p>
              {variant === 'dashboard' ? (
                <Link
                  to="/profile"
                  className="inline-flex items-center justify-center gap-1.5 bg-forest hover:bg-forest-hover text-cream font-bold text-xs py-2 px-3.5 rounded-xl flex-shrink-0 transition-colors"
                >
                  Open My Profile <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={onGenerateClick}
                  className="inline-flex items-center justify-center gap-1.5 bg-forest hover:bg-forest-hover text-cream font-bold text-xs py-2 px-3.5 rounded-xl flex-shrink-0 transition-colors"
                >
                  Select Order Items <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
