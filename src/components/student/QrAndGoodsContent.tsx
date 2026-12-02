import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import QRCode from 'react-qr-code';
import { issueImmutableStudentGoodsQR } from '../../lib/firestore';
import {
  OFFICIAL_GOODS_CATALOG,
  type PurchasedGoodItem,
} from '../../data/officialGoods';
import { useAppStore } from '../../store/appStore';
import {
  formatDateTime,
  formatStudentAcademic,
  formatStudentPassId,
  getDisplayEventTitle,
  getSportById,
} from '../../utils/helpers';
import {
  QrCode,
  Download,
  CheckCircle,
  Loader2,
  Lock,
  Utensils,
  ShieldCheck,
  AlertCircle,
  Dumbbell,
  ArrowRight,
} from 'lucide-react';
import BrandLogos from '../ui/BrandLogos';

export default function QrAndGoodsContent() {
  const { studentProfile, sports, eventSettings } = useAppStore();
  const mealCatalog = OFFICIAL_GOODS_CATALOG[0];
  const [mealVariant, setMealVariant] = useState<'Veg' | 'Non-Veg'>('Veg');
  const [purchaseRef, setPurchaseRef] = useState('');
  const [issuingPersonalQr, setIssuingPersonalQr] = useState(false);
  const [downloadingPersonal, setDownloadingPersonal] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const personalPassRef = useRef<HTMLDivElement>(null);

  const personalSport = getSportById(studentProfile?.selectedSport, sports);
  const { title: eventTitle } = getDisplayEventTitle(eventSettings);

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
      const canvas = await html2canvas(node, {
        backgroundColor: '#FAF4E6',
        scale: 2,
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
    if (!studentProfile) return;
    setActionError(null);

    if (!studentProfile.selectedSport) {
      setActionError('Select your Priority Sport first before generating your QR E-Pass.');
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
        `Generate QR Pass for ${personalSport?.name || studentProfile.selectedSport} + ${mealVariant} Meal? Once generated, your Meal choice and QR pass are permanently locked to your profile.`
      )
    ) {
      return;
    }

    setIssuingPersonalQr(true);
    try {
      await issueImmutableStudentGoodsQR(studentProfile.uid, chosen, purchaseRef);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Could not issue Student QR Pass.');
    } finally {
      setIssuingPersonalQr(false);
    }
  };

  const hasPersonalQr = Boolean(
    studentProfile?.studentQrCredentialId &&
      studentProfile?.studentQrHash &&
      studentProfile?.purchasedGoods?.length
  );

  const personalQrPayload =
    hasPersonalQr && studentProfile
      ? JSON.stringify({
          ver: 2,
          kind: 'student',
          credId: studentProfile.studentQrCredentialId,
          uid: studentProfile.uid,
          hash: studentProfile.studentQrHash,
        })
      : '';

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-gold-ink">
            Individual Pass &amp; Hospitality
          </div>
          <h2 className="font-display text-2xl font-bold text-forest uppercase">
            Virtual QR E-Pass &amp; Meal Order
          </h2>
        </div>
        {hasPersonalQr && (
          <span className="badge badge-green text-[11px] inline-flex items-center gap-1">
            <CheckCircle className="w-3 h-3" /> Active Pass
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
            className="rounded-2xl overflow-hidden bg-cream-surface border-2 border-forest/50 shadow-xl shadow-charcoal/15"
          >
            <div className="bg-forest border-b border-gold/40 px-5 py-3 flex flex-wrap items-center justify-between gap-2">
              <BrandLogos variant="pass" />
              <div className="bg-cream text-forest border border-gold px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-success" />
                {studentProfile.goodsDelivered ? 'MEAL DELIVERED' : 'READY FOR PICKUP'}
              </div>
            </div>

            <div className="bg-gradient-to-r from-forest to-[#215241] px-5 py-2.5 text-cream border-b-2 border-gold flex items-center justify-between gap-2">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-[0.22em] text-gold">
                  {eventTitle} · Individual Pass
                </div>
                <div className="font-display text-lg font-bold uppercase tracking-wide leading-tight">
                  Participant &amp; Meal Pass
                </div>
              </div>
              <span className="font-mono text-xs font-bold text-gold bg-black/25 px-2.5 py-1 rounded-lg border border-gold/35">
                {formatStudentPassId(studentProfile.rollNumber, studentProfile.studentQrCredentialId)}
              </span>
            </div>

            <div className="p-5 sm:p-6">
              <div className="flex flex-col sm:flex-row items-center gap-5">
                <div className="p-3.5 bg-white rounded-2xl border border-stone shadow-sm flex-shrink-0">
                  <QRCode
                    value={personalQrPayload}
                    size={160}
                    level="H"
                    bgColor="#FFFFFF"
                    fgColor="#173F32"
                  />
                </div>
                <div className="flex-1 min-w-0 text-center sm:text-left space-y-1.5">
                  <div className="text-[11px] font-bold uppercase tracking-widest text-gold-ink">
                    {personalSport?.name || studentProfile.selectedSport || 'Participant'} · Individual
                  </div>
                  <h3 className="font-display text-2xl font-bold text-forest uppercase truncate">
                    {studentProfile.name}
                  </h3>
                  <div className="text-xs font-mono text-charcoal font-semibold">
                    Roll No: {studentProfile.rollNumber}
                  </div>
                  <div className="text-xs text-charcoal-muted truncate">
                    {formatStudentAcademic(studentProfile)}
                  </div>
                  {studentProfile.goodsPurchaseRef && (
                    <div className="text-[11px] font-mono text-forest bg-forest/10 inline-block px-2 py-0.5 rounded">
                      Ref: {studentProfile.goodsPurchaseRef}
                    </div>
                  )}
                </div>
              </div>

              {/* Chosen Sport & Meal Order */}
              <div className="mt-5 pt-4 border-t border-stone">
                <div className="flex items-center justify-between text-xs mb-2.5">
                  <span className="font-bold uppercase tracking-wider text-forest flex items-center gap-1.5">
                    <Utensils className="w-3.5 h-3.5 text-gold-ink" /> Order
                  </span>
                  <span className="text-[11px] text-charcoal-muted">
                    {studentProfile.goodsLockedAt
                      ? formatDateTime(studentProfile.goodsLockedAt)
                      : 'Confirmed'}
                  </span>
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-cream border border-stone text-xs">
                    <span className="font-semibold text-charcoal">
                      Sport: {personalSport?.name || studentProfile.selectedSport || 'Unselected'}
                    </span>
                    <span className="font-semibold text-forest">Individual</span>
                  </div>
                  {(studentProfile.purchasedGoods || []).map((g) => (
                    <div
                      key={`${g.id}-${g.variant}`}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-cream border border-stone text-xs"
                    >
                      <span className="font-semibold text-charcoal">
                        {g.name}
                        {g.variant && g.variant !== 'Standard' ? (
                          <span className="ml-1.5 text-[11px] font-bold text-gold-ink">
                            ({g.variant})
                          </span>
                        ) : null}
                      </span>
                      <span className="font-mono font-bold text-forest">×{g.quantity}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-stone/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-charcoal-muted">
                <span className="font-mono font-semibold text-forest">
                  Pass ID: {formatStudentPassId(studentProfile.rollNumber, studentProfile.studentQrCredentialId)}
                </span>
                <span>Show at Meal &amp; Entry Desk</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              exportElementPng(
                personalPassRef.current,
                `${studentProfile.rollNumber}-RETRO26-QR-Pass.png`,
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
            Download Virtual QR E-Pass
          </button>
        </div>
      ) : (
        <div className="card border-gold/50 space-y-4 shadow-md">
          <div className="flex items-start gap-3 p-3.5 rounded-xl bg-gold/15 border border-gold/40 text-xs text-gold-ink">
            <Lock className="w-4 h-4 flex-shrink-0 mt-0.5" />
            <div>
              <div className="font-bold uppercase tracking-wider mb-0.5">
                One-Time Meal &amp; QR Pass Registration
              </div>
              Confirm your chosen sport, select your <strong>Meal preference (Veg or Non-Veg)</strong>, and tap <strong>Generate QR</strong> to create your Virtual E-Pass.
            </div>
          </div>

          {/* Chosen Sport Summary */}
          <div className="p-3.5 rounded-xl bg-cream border border-stone flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-forest/10 border border-forest/25 flex items-center justify-center flex-shrink-0">
                <Dumbbell className="w-4 h-4 text-forest" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-charcoal-muted">
                  Chosen Sport (Individual Entry)
                </div>
                <div className="text-sm font-bold text-forest truncate">
                  {personalSport?.name || studentProfile?.selectedSport || 'Not Selected Yet'}
                </div>
                {personalSport?.equipmentRequirements && (
                  <div className="text-[11px] text-charcoal-muted truncate">
                    Kit: {personalSport.equipmentRequirements}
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

          {/* Meal Preference (Only Official Good: Veg / Non-Veg) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-forest flex items-center gap-1.5">
                <Utensils className="w-3.5 h-3.5 text-gold-ink" /> Meal Option (Qty 1 · Fixed)
              </span>
              <span className="text-[11px] text-charcoal-muted">Included Hospitality</span>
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

          <div>
            <label className="label">Order Note / Reference (Optional)</label>
            <input
              value={purchaseRef}
              onChange={(e) => setPurchaseRef(e.target.value)}
              placeholder="e.g. RCPT-2026-1042 or Dining Note"
              maxLength={80}
              className="input-field font-mono text-sm"
            />
          </div>

          <button
            type="button"
            onClick={handleIssueStudentGoodsQr}
            disabled={issuingPersonalQr || !studentProfile?.selectedSport}
            className="btn-primary w-full py-3 text-sm"
          >
            {issuingPersonalQr ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <QrCode className="w-4 h-4" />
            )}
            {issuingPersonalQr ? 'Generating QR...' : 'Generate QR'}
          </button>
        </div>
      )}
    </div>
  );
}
