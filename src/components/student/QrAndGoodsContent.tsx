import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import QRCode from 'react-qr-code';
import { issueImmutableStudentGoodsQR } from '../../lib/firestore';
import {
  OFFICIAL_GOODS_CATALOG,
  type PurchasedGoodItem,
} from '../../data/officialGoods';
import { getOfficialSportAllocationSpec } from '../../data/officialSports';
import { useAppStore } from '../../store/appStore';
import {
  buildStudentQrPayload,
  formatDateTime,
  formatStudentPassId,
  getDisplayEventTitle,
  getSportById,
  validateIndianMobile,
} from '../../utils/helpers';
import {
  QrCode,
  DownloadSimple as Download,
  SpinnerGap as Loader2,
  Lock,
  ForkKnife as Utensils,
  ShieldCheck,
  WarningCircle as AlertCircle,
  Barbell as Dumbbell,
  ArrowRight,
  ShieldWarning as ShieldAlert,
} from '@phosphor-icons/react';
import BrandLogos from '../ui/BrandLogos';

export default function QrAndGoodsContent() {
  const { studentProfile, sports, eventSettings, setStudentProfile } = useAppStore();
  const mealCatalog = OFFICIAL_GOODS_CATALOG[0];

  const [mealVariant, setMealVariant] = useState<'Veg' | 'Non-Veg'>('Veg');
  const [issuingPersonalQr, setIssuingPersonalQr] = useState(false);
  const [downloadingPersonal, setDownloadingPersonal] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const personalPassRef = useRef<HTMLDivElement>(null);
  const issuingQrRef = useRef(false);

  const personalSport = getSportById(studentProfile?.selectedSport, sports);
  const { title: eventTitle } = getDisplayEventTitle(eventSettings);
  const hasPhoneSaved = Boolean(validateIndianMobile(studentProfile?.mobile || ''));

  const exportElementPng = async (
    node: HTMLDivElement | null,
    filename: string,
    setBusy: (b: boolean) => void
  ) => {
    if (!node) return;
    setBusy(true);
    setActionError(null);
    try {
      const { default: html2canvas } = await import('html2canvas');
      const isDark = document.documentElement.classList.contains('dark');
      const canvas = await html2canvas(node, {
        backgroundColor: isDark ? '#0B0F14' : '#FFF4E8',
        scale: 2,
        scrollX: 0,
        scrollY: 0,
        useCORS: true,
      });
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = filename;
      a.click();
    } catch {
      setActionError('Unable to export pass image. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleIssueStudentGoodsQr = async () => {
    if (!studentProfile || issuingQrRef.current) return;
    setActionError(null);

    if (!studentProfile.selectedSport) {
      setActionError('Select your Priority Sport first before generating your Unique QR Pass.');
      return;
    }
    if (!hasPhoneSaved) {
      setActionError('Save your 10-digit Phone Number in Contact Details above before locking your QR Pass.');
      return;
    }

    const chosen: PurchasedGoodItem[] = [
      {
        id: mealCatalog.id,
        name: mealCatalog.name,
        quantity: 1,
        variant: mealVariant,
      },
    ];

    if (
      !window.confirm(
        `FINALIZE ONE-TIME PASS: Lock ${personalSport?.name || studentProfile.selectedSport} + ${mealVariant} Meal? This is a one-time selection and your unique QR cannot be modified or shared.`
      )
    ) {
      return;
    }

    issuingQrRef.current = true;
    setIssuingPersonalQr(true);
    try {
      const res = await issueImmutableStudentGoodsQR(studentProfile.uid, chosen, '');
      setStudentProfile({
        ...studentProfile,
        purchasedGoods: chosen,
        goodsLockedAt: new Date(),
        studentQrCredentialId: res.credentialId,
        studentQrHash: res.hash,
      });
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Could not lock Meal & generate QR Pass.');
    } finally {
      issuingQrRef.current = false;
      setIssuingPersonalQr(false);
    }
  };

  const hasPersonalQr = Boolean(
    studentProfile?.studentQrCredentialId &&
      studentProfile?.studentQrHash &&
      studentProfile?.purchasedGoods?.length
  );

  const personalQrPayload =
    hasPersonalQr && studentProfile ? buildStudentQrPayload(studentProfile) : '';

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-gold-ink">
            One-Time Finalization · Meal &amp; QR Pass
          </div>
          <h2 className="font-display text-2xl font-bold text-forest uppercase">
            Meal Selection &amp; Unique E-Pass
          </h2>
        </div>
        {hasPersonalQr && (
          <span className="text-xs font-semibold text-success inline-flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5" /> One-Time Locked · Non-Shareable
          </span>
        )}
      </div>

      {actionError && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-terracotta/12 border border-terracotta/40 text-terracotta-dark text-xs font-medium flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {hasPersonalQr && studentProfile ? (
        <div className="space-y-3">
          <div
            ref={personalPassRef}
            className="relative rounded-2xl overflow-hidden bg-cream-surface border-2 border-brand/50 shadow-theme-lg text-charcoal"
          >
            {/* Unified Single Official Header */}
            <div className="relative bg-shell text-[#FFF4E8] px-4 sm:px-5 py-3.5 border-b-2 border-brand">
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-brand via-brand-light to-brand-amber" />
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-3 min-w-0">
                  <BrandLogos variant="pass" />
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-brand-light leading-normal">
                      {eventTitle} · Non-Shareable Pass
                    </div>
                    <div className="font-display text-base sm:text-lg font-bold uppercase tracking-wide text-[#FFF4E8] leading-snug pb-0.5">
                      Official Entry &amp; Meal Pass
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold text-brand-light bg-black/35 px-2.5 py-1 rounded-lg border border-brand-light/35">
                    {formatStudentPassId(studentProfile.rollNumber, studentProfile.studentQrCredentialId, studentProfile.uid)}
                  </span>
                  <span
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 ${
                      studentProfile.goodsDelivered
                        ? 'bg-[#22C55E] text-white'
                        : 'bg-[#FFF4E8] text-[#1F1F1F]'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5 flex-shrink-0" />
                    {studentProfile.goodsDelivered ? 'Delivered' : 'Verified Ready'}
                  </span>
                </div>
              </div>
            </div>

            {/* Structured Card Body: QR Frame + 2x2 Identity Grid */}
            <div className="p-4 sm:p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 sm:gap-5 items-center">
                {/* Crisp High-Contrast QR Frame */}
                <div className="sm:col-span-5 flex flex-col items-center justify-center">
                  <div className="p-3 bg-white rounded-2xl border border-stone shadow-theme-sm">
                    <QRCode
                      value={personalQrPayload}
                      size={156}
                      level="H"
                      bgColor="#FFFFFF"
                      fgColor="#1F1F1F"
                    />
                  </div>
                  <div className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-terracotta-dark">
                    <ShieldAlert className="w-3.5 h-3.5 flex-shrink-0" />
                    Non-Shareable Personal QR
                  </div>
                </div>

                {/* Participant & Sport Details Grid */}
                <div className="sm:col-span-7 space-y-3 min-w-0">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-brand-ink leading-normal">
                      Participant Identity
                    </div>
                    <h3 className="font-display text-2xl font-bold text-charcoal uppercase leading-snug pb-0.5 break-words">
                      {studentProfile.name}
                    </h3>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div className="rounded-xl bg-cream border border-stone px-3 py-2">
                      <div className="text-[10px] uppercase tracking-wider text-charcoal-muted">
                        Phone Number
                      </div>
                      <div className="font-mono font-bold text-charcoal mt-0.5 break-all">
                        {studentProfile.mobile || '—'}
                      </div>
                    </div>
                    <div className="rounded-xl bg-cream border border-stone px-3 py-2">
                      <div className="text-[10px] uppercase tracking-wider text-charcoal-muted">
                        Email Address
                      </div>
                      <div className="font-semibold text-charcoal mt-0.5 leading-snug truncate">
                        {studentProfile.email}
                      </div>
                    </div>
                    <div className="rounded-xl bg-cream border border-stone px-3 py-2">
                      <div className="text-[10px] uppercase tracking-wider text-charcoal-muted">
                        Chosen Sport
                      </div>
                      <div className="font-semibold text-brand-ink mt-0.5 leading-snug">
                        {personalSport?.name || studentProfile.selectedSport || 'Unselected'}
                      </div>
                    </div>
                    <div className="rounded-xl bg-cream border border-stone px-3 py-2">
                      <div className="text-[10px] uppercase tracking-wider text-charcoal-muted">
                        Track Type
                      </div>
                      <div className="font-semibold text-charcoal mt-0.5 leading-snug">
                        {personalSport?.participationModel === 'team'
                          ? `Team · ${personalSport.teamCapacity} Players`
                          : 'Individual Track'}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Equipment Rule & Locked Order Summary */}
              <div className="pt-4 border-t border-stone space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold uppercase tracking-wider text-charcoal flex items-center gap-1.5">
                    <Utensils className="w-3.5 h-3.5 text-brand" /> Locked Allocation &amp; Selections
                  </span>
                  <span className="text-[11px] font-mono text-charcoal-muted">
                    {studentProfile.goodsLockedAt
                      ? formatDateTime(studentProfile.goodsLockedAt)
                      : 'Confirmed One-Time'}
                  </span>
                </div>

                {personalSport && (
                  <div className="rounded-xl bg-cream border border-stone p-3 text-xs space-y-0.5">
                    <div className="flex items-center justify-between gap-2 font-semibold text-charcoal">
                      <span>{personalSport.name} Kit Allocation</span>
                      <span className="text-brand-ink">
                        {personalSport.participationModel === 'team'
                          ? `Team · ${personalSport.teamCapacity}`
                          : 'Individual'}
                      </span>
                    </div>
                    <p className="text-charcoal-muted leading-snug">
                      {getOfficialSportAllocationSpec(personalSport.id)?.summary ||
                        personalSport.equipmentRequirements}
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(studentProfile.purchasedGoods || []).map((g) => (
                    <div
                      key={`${g.id}-${g.variant}`}
                      className="flex items-center justify-between rounded-xl bg-cream border border-stone px-3 py-2 text-xs"
                    >
                      <span className="font-semibold text-charcoal">
                        {g.name}
                        {g.variant && g.variant !== 'Standard' ? ` (${g.variant})` : ''}
                      </span>
                      <span className="font-mono font-bold text-charcoal">×{g.quantity}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-2 border-t border-stone/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-charcoal-muted">
                <span>Strictly Non-Shareable · Present at Entry &amp; Allocation Desk</span>
                <span className="font-mono font-semibold text-brand-ink">
                  {eventTitle} Official Credential
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              exportElementPng(
                personalPassRef.current,
                `${(studentProfile.name || 'Participant').replace(/[^a-zA-Z0-9_-]+/g, '-')}-RETRO-QR-Pass.png`,
                setDownloadingPersonal
              )
            }
            disabled={downloadingPersonal}
            className="btn-primary w-full py-3 text-sm"
          >
            {downloadingPersonal ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            Download Non-Shareable QR E-Pass
          </button>
        </div>
      ) : (
        <div className="card border-gold/50 space-y-5 shadow-md">
          {/* Strictly One-Time Process Warning */}
          <div className="flex items-start gap-3 p-3.5 rounded-xl bg-gold/15 border border-gold/45 text-xs text-gold-ink">
            <Lock className="w-4 h-4 flex-shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-bold uppercase tracking-wider">
                Strictly One-Time Process · Non-Shareable Pass
              </div>
              <p className="leading-relaxed text-charcoal">
                Confirm your sport and meal preference carefully (some event goods are in <strong>limited stock</strong>). Once locked, your sport selection, meal order, and <strong>unique non-shareable QR</strong> cannot be edited or transferred.
              </p>
            </div>
          </div>

          {/* Step 1: Chosen Sport Summary */}
          <div className="p-3.5 rounded-xl bg-cream border border-stone flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-forest/10 border border-forest/25 flex items-center justify-center flex-shrink-0">
                <Dumbbell className="w-4 h-4 text-forest" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-charcoal-muted">
                  Step 1 · Chosen Sport (
                  {personalSport?.participationModel === 'team'
                    ? `Team · ${personalSport.teamCapacity}`
                    : 'Individual'}
                  )
                </div>
                <div className="text-sm font-bold text-forest truncate">
                  {personalSport?.name || studentProfile?.selectedSport || 'Not Selected Yet'}
                </div>
                {personalSport && (
                  <div className="text-[11px] text-charcoal-muted">
                    Kit:{' '}
                    {getOfficialSportAllocationSpec(personalSport.id)?.summary ||
                      personalSport.equipmentRequirements}
                  </div>
                )}
              </div>
            </div>
            <Link
              to="/sports"
              className="btn-secondary text-xs py-1.5 px-3 inline-flex items-center gap-1"
            >
              {studentProfile?.selectedSport ? 'Change Sport' : 'Select Sport'}{' '}
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {/* Step 2: Meal Selection (Limited Stock Notice + Veg / Non-Veg) */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-forest flex items-center gap-1.5">
                <Utensils className="w-3.5 h-3.5 text-gold-ink" /> Step 2 · Meal Option (Qty 1 · Fixed)
              </span>
              <span className="text-[11px] font-semibold text-gold-ink">Limited Stock · Pick Carefully</span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {(['Veg', 'Non-Veg'] as const).map((opt) => {
                const selected = mealVariant === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setMealVariant(opt)}
                    aria-pressed={selected}
                    className={`p-3.5 rounded-xl border-2 text-left transition-all flex items-center justify-between gap-2 min-h-[56px] ${
                      selected
                        ? 'bg-cream-elevated border-forest ring-2 ring-gold/40 shadow-sm'
                        : 'bg-cream border-stone hover:border-forest/45'
                    }`}
                  >
                    <div>
                      <div className="text-sm font-bold text-forest">{opt} Meal</div>
                      <div className="text-[11px] text-charcoal-muted">
                        {opt === 'Veg' ? 'Pure Vegetarian' : 'Non-Vegetarian'}
                      </div>
                    </div>
                    <span
                      className={`w-4 h-4 rounded-full border-2 flex items-center justify-center flex-shrink-0 ${
                        selected ? 'border-forest bg-forest' : 'border-stone-dark'
                      }`}
                    >
                      {selected && <span className="w-1.5 h-1.5 rounded-full bg-cream" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {!hasPhoneSaved && (
            <div className="text-[11px] text-gold-ink bg-gold/10 px-3 py-2 rounded-xl border border-gold/40">
              Save your <strong>Phone Number</strong> in the Contact Details card above before generating your QR E-Pass.
            </div>
          )}

          <button
            type="button"
            onClick={handleIssueStudentGoodsQr}
            disabled={issuingPersonalQr || !studentProfile?.selectedSport || !hasPhoneSaved}
            className="btn-primary w-full py-3.5 text-sm"
          >
            {issuingPersonalQr ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <QrCode className="w-4 h-4" />
            )}
            {issuingPersonalQr
              ? 'Locking One-Time Pass & Generating QR...'
              : 'Lock Meal & Generate Unique QR E-Pass'}
          </button>
        </div>
      )}
    </div>
  );
}
