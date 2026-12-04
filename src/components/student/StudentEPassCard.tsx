import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import QRCode from 'react-qr-code';
import {
  ArrowRight,
  CheckCircle2,
  CreditCard,
  QrCode,
  Sparkles,
  UserCheck,
  Users,
  Utensils,
} from 'lucide-react';
import { getOfficialSportAllocationSpec } from '../../data/officialSports';
import {
  buildStudentQrPayload,
  formatDateTime,
  formatStudentPassId,
  getDisplayEventTitle,
  getSportById,
  getSportName,
} from '../../utils/helpers';
import { useAppStore, type SportData, type StudentProfile } from '../../store/appStore';
import BrandLogos from '../ui/BrandLogos';
import SportIcon from '../ui/SportIcon';

interface StudentEPassCardProps {
  student: StudentProfile | null;
  sports: SportData[];
  variant?: 'dashboard' | 'profile';
  onGenerateClick?: () => void;
}

/**
 * Individual Virtual Championship E-Pass card combining participant identity,
 * chosen sport, Meal preference (Veg / Non-Veg), and embedded QR code.
 */
export default function StudentEPassCard({
  student,
  sports,
  variant = 'dashboard',
  onGenerateClick,
}: StudentEPassCardProps) {
  const { eventSettings } = useAppStore();
  const { title: eventTitle } = getDisplayEventTitle(eventSettings);

  if (!student) return null;

  const purchased = student.purchasedGoods || [];
  const hasEPass = Boolean(
    student.studentQrCredentialId && student.studentQrHash && purchased.length > 0
  );
  const sportData = getSportById(student.selectedSport, sports);
  const sportLabel = getSportName(student.selectedSport, sports);
  const passId = hasEPass
    ? formatStudentPassId(student.rollNumber, student.studentQrCredentialId, student.uid)
    : null;
  const qrPayload = hasEPass ? buildStudentQrPayload(student) : '';
  const mealOrder = purchased.find((g) => g.id === 'athlete-meal-pass') || purchased[0];

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="relative overflow-hidden rounded-2xl bg-cream-surface text-charcoal border border-brand/40 shadow-theme-lg"
    >
      {/* Unified Header */}
      <div className="relative bg-shell border-b-2 border-brand px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-brand via-brand-light to-brand-amber" />
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <BrandLogos variant="pass" />
          <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-light inline-flex items-center gap-1.5">
            <CreditCard className="w-3.5 h-3.5" /> Official E-Pass · Non-Shareable
          </span>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold uppercase tracking-wider border ${
            !hasEPass
              ? 'bg-[#FFF4E8] border-brand-light/40 text-[#1F1F1F]'
              : student.goodsDelivered
                ? 'bg-[#22C55E] text-white border-[#22C55E]'
                : 'bg-[#FFF4E8] text-[#1F1F1F] border-brand-light shadow-sm'
          }`}
        >
          {!hasEPass ? (
            <>
              <Sparkles className="w-3 h-3 text-gold-ink" /> Consent Pending
            </>
          ) : student.goodsDelivered ? (
            <>
              <CheckCircle2 className="w-3.5 h-3.5" /> Verified &amp; Delivered
            </>
          ) : (
            <>
              <CheckCircle2 className="w-3 h-3 text-success" /> Active E-Pass
            </>
          )}
        </span>
      </div>

      {/* Body: Structured QR + Identity Grid + Allocation Summary */}
      <div className="p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
        {/* Embedded Live QR Code inside Virtual E-Pass */}
        <div className="lg:col-span-3 flex flex-col items-center justify-center">
          {hasEPass ? (
            <div className="p-3 bg-white rounded-2xl border border-stone shadow-sm">
              <QRCode
                value={qrPayload}
                size={124}
                level="H"
                bgColor="#FFFFFF"
                fgColor="#1F1F1F"
              />
            </div>
          ) : (
            <div className="w-32 h-32 rounded-2xl bg-cream border-2 border-dashed border-stone-dark flex flex-col items-center justify-center text-center p-3 text-charcoal-muted">
              <QrCode className="w-8 h-8 text-forest/45 mb-1.5" />
              <span className="text-[11px] font-medium leading-tight">
                QR unlocks after Consent Form
              </span>
            </div>
          )}
          {passId && (
            <div className="mt-2 font-mono text-[11px] font-bold text-forest bg-cream px-2.5 py-0.5 rounded-lg border border-stone">
              {passId}
            </div>
          )}
        </div>

        {/* Participant Identity & Chosen Sport */}
        <div className="lg:col-span-5 space-y-3 min-w-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-brand text-white border-2 border-brand-light/60 font-display text-xl font-bold flex items-center justify-center flex-shrink-0 shadow-theme-accent">
              {(student.name || 'S').charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-widest text-gold-ink font-bold">
                {eventTitle} Digital ID
              </div>
              <div className="font-display text-xl sm:text-2xl font-bold text-forest uppercase leading-snug pb-0.5 break-words">
                {student.name}
              </div>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-charcoal-muted">
                <span className="truncate">{student.email}</span>
                {student.mobile && (
                  <>
                    <span>·</span>
                    <span className="font-mono font-semibold text-forest">{student.mobile}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-xl bg-cream border border-stone px-3 py-2">
              <div className="text-[10px] uppercase tracking-wider text-charcoal-muted">Chosen Sport</div>
              <div className="font-semibold text-forest mt-0.5 flex items-center gap-1.5">
                <SportIcon sportId={student.selectedSport} className="w-3.5 h-3.5 text-gold-ink flex-shrink-0" />
                <span>{sportLabel}</span>
              </div>
            </div>
            <div className="rounded-xl bg-cream border border-stone px-3 py-2">
              <div className="text-[10px] uppercase tracking-wider text-charcoal-muted">Participation</div>
              <div className="font-semibold text-charcoal mt-0.5 inline-flex items-center gap-1 max-w-full">
                {sportData?.participationModel === 'team' ? (
                  <>
                    <Users className="w-3 h-3 text-brand flex-shrink-0" />
                    <span>Team · {sportData.teamCapacity}</span>
                  </>
                ) : (
                  <>
                    <UserCheck className="w-3 h-3 text-success flex-shrink-0" />
                    <span>Individual</span>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Sport Allocation + Locked Selections Box */}
        <div className="lg:col-span-4 rounded-xl bg-cream border border-stone p-3.5 sm:p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-forest inline-flex items-center gap-1.5">
              <Utensils className="w-3.5 h-3.5 text-gold-ink" /> Allocation &amp; Order
            </span>
            {hasEPass && (
              <span className="badge badge-green text-[10px]">Confirmed</span>
            )}
          </div>

          {hasEPass ? (
            <>
              <div className="space-y-1.5">
                {sportData && (
                  <div className="px-3 py-2 rounded-lg bg-cream-surface border border-stone text-[11px] space-y-0.5">
                    <div className="flex items-center justify-between gap-2 font-semibold text-charcoal">
                      <span>{sportData.name}</span>
                      <span className="text-brand-ink">
                        {sportData.participationModel === 'team'
                          ? `Team · ${sportData.teamCapacity}`
                          : 'Individual'}
                      </span>
                    </div>
                    <div className="text-charcoal-muted leading-snug">
                      {getOfficialSportAllocationSpec(sportData.id)?.summary ||
                        sportData.equipmentRequirements}
                    </div>
                  </div>
                )}
                {purchased.map((g) => (
                  <div
                    key={`${g.id}-${g.variant}`}
                    className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-cream-surface border border-stone text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-charcoal">{g.name}</span>
                      {g.variant && g.variant !== 'Standard' && (
                        <span className="ml-1.5 text-[11px] font-bold text-gold-ink">
                          ({g.variant})
                        </span>
                      )}
                    </div>
                    <span className="font-mono font-bold text-forest flex-shrink-0">×{g.quantity}</span>
                  </div>
                ))}
              </div>

              <div className="pt-2 border-t border-stone flex flex-wrap items-center justify-between gap-2 text-[11px] text-charcoal-muted">
                <span className="font-semibold text-forest">
                  {mealOrder?.variant || 'Verified'} · Non-Shareable
                </span>
                <span>
                  {student.goodsLockedAt
                    ? formatDateTime(student.goodsLockedAt)
                    : 'One-Time Locked'}
                </span>
              </div>

              {variant === 'dashboard' && (
                <div className="pt-1 flex justify-end">
                  <Link
                    to="/profile"
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-forest hover:text-gold-ink transition-colors"
                  >
                    Download / View Consent in Profile <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-2.5 py-0.5">
              <p className="text-xs text-charcoal-muted leading-relaxed">
                Complete your one-time <strong>Consent Form</strong> &amp; pick your Meal (<strong>Veg</strong> or <strong>Non-Veg</strong>) inside My Profile to unlock your unique non-shareable QR E-Pass.
              </p>
              {variant === 'dashboard' ? (
                <Link
                  to="/profile"
                  className="inline-flex items-center justify-center gap-1.5 bg-forest hover:bg-forest-hover text-cream font-bold text-xs py-2 px-3.5 rounded-xl w-full transition-colors"
                >
                  Open Profile to Finalize Pass <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={onGenerateClick}
                  className="inline-flex items-center justify-center gap-1.5 bg-forest hover:bg-forest-hover text-cream font-bold text-xs py-2 px-3.5 rounded-xl w-full transition-colors"
                >
                  Complete Consent Form Below <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
