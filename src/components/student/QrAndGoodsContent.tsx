import { useRef, useState, type ChangeEvent } from 'react';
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
  formatStudentAcademic,
  formatStudentPassId,
  getDisplayEventTitle,
  getSportById,
  normalizeMobile,
  validateIndianMobile,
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
  FileSignature,
  Upload,
  Trash2,
  ShieldAlert,
  Phone,
} from 'lucide-react';
import BrandLogos from '../ui/BrandLogos';

const CONSENT_DECLARATION_TEXT =
  'I opt to attend this RETRO event with my own consent and with the complete knowledge and permission of my parents.';

/**
 * Compresses an uploaded signature image onto a white canvas so it stays sharp
 * while fitting comfortably well below Firestore document size limits.
 */
async function compressSignatureImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please upload an image file (PNG, JPG, or WEBP) of your signature.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Signature image file must be smaller than 5 MB.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the uploaded signature file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
    el.src = rawDataUrl;
  });

  const maxW = 460;
  const maxH = 180;
  const scale = Math.min(1, maxW / (img.width || maxW), maxH / (img.height || maxH));
  const width = Math.max(120, Math.round((img.width || maxW) * scale));
  const height = Math.max(48, Math.round((img.height || maxH) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser canvas unavailable for signature processing.');
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  let encoded = canvas.toDataURL('image/webp', 0.85);
  if (!encoded.startsWith('data:image/webp')) {
    encoded = canvas.toDataURL('image/png');
  }
  if (encoded.length > 180_000) {
    encoded = canvas.toDataURL('image/jpeg', 0.78);
  }
  if (encoded.length > 200_000) {
    throw new Error('Signature image is too large even after compression. Please upload a simpler image.');
  }
  return encoded;
}

export default function QrAndGoodsContent() {
  const { studentProfile, sports, eventSettings, setStudentProfile } = useAppStore();
  const mealCatalog = OFFICIAL_GOODS_CATALOG[0];

  const [mealVariant, setMealVariant] = useState<'Veg' | 'Non-Veg'>('Veg');
  const [consentName, setConsentName] = useState(studentProfile?.name || '');
  const [consentMobile, setConsentMobile] = useState(studentProfile?.mobile || '');
  const [fatherMobile, setFatherMobile] = useState('');
  const [motherMobile, setMotherMobile] = useState('');
  const [signatureDataUrl, setSignatureDataUrl] = useState('');
  const [signatureFileName, setSignatureFileName] = useState('');
  const [eventDateOptIn, setEventDateOptIn] = useState(false);
  const [uploadingSignature, setUploadingSignature] = useState(false);

  const [issuingPersonalQr, setIssuingPersonalQr] = useState(false);
  const [downloadingPersonal, setDownloadingPersonal] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const personalPassRef = useRef<HTMLDivElement>(null);
  const signatureInputRef = useRef<HTMLInputElement>(null);

  const personalSport = getSportById(studentProfile?.selectedSport, sports);
  const { title: eventTitle } = getDisplayEventTitle(eventSettings);

  const resolvedName = (consentName || studentProfile?.name || '').trim();
  const resolvedMobile = normalizeMobile(consentMobile || studentProfile?.mobile || '');
  const cleanFather = normalizeMobile(fatherMobile);
  const cleanMother = normalizeMobile(motherMobile);

  const isConsentComplete = Boolean(
    resolvedName.length >= 2 &&
      validateIndianMobile(resolvedMobile) &&
      studentProfile?.email &&
      studentProfile?.rollNumber &&
      validateIndianMobile(cleanFather) &&
      validateIndianMobile(cleanMother) &&
      signatureDataUrl.startsWith('data:image/') &&
      eventDateOptIn
  );

  const handleSignatureUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setActionError(null);
    setUploadingSignature(true);
    try {
      const compressed = await compressSignatureImage(file);
      setSignatureDataUrl(compressed);
      setSignatureFileName(file.name);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Unable to upload signature.');
    } finally {
      setUploadingSignature(false);
      if (signatureInputRef.current) {
        signatureInputRef.current.value = '';
      }
    }
  };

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
    if (!studentProfile) return;
    setActionError(null);

    if (!studentProfile.selectedSport) {
      setActionError('Select your Priority Sport first before completing the Consent Form and locking your QR Pass.');
      return;
    }
    if (resolvedName.length < 2) {
      setActionError('Enter your full name in the Consent Form.');
      return;
    }
    if (!validateIndianMobile(resolvedMobile)) {
      setActionError('Enter a valid 10-digit student mobile number (starts with 6–9).');
      return;
    }
    if (!validateIndianMobile(cleanFather)) {
      setActionError("Enter a valid 10-digit Father's mobile number (starts with 6–9).");
      return;
    }
    if (!validateIndianMobile(cleanMother)) {
      setActionError("Enter a valid 10-digit Mother's mobile number (starts with 6–9).");
      return;
    }
    if (!signatureDataUrl) {
      setActionError('Upload your signature image in the Consent Form to continue.');
      return;
    }
    if (!eventDateOptIn) {
      setActionError('Tick the Consent confirmation checkbox before locking your pass.');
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
        `FINALIZE ONE-TIME PASS: Lock ${personalSport?.name || studentProfile.selectedSport} + ${mealVariant} Meal with your signed Consent Form? This is a one-time process and your unique QR cannot be modified or shared.`
      )
    ) {
      return;
    }

    setIssuingPersonalQr(true);
    try {
      const consentPayload = {
        studentName: resolvedName,
        studentMobile: resolvedMobile,
        studentEmail: studentProfile.email,
        rollNumber: studentProfile.rollNumber,
        fatherMobile: cleanFather,
        motherMobile: cleanMother,
        signatureDataUrl,
        eventDateOptIn: true,
        declarationText: CONSENT_DECLARATION_TEXT,
      };
      const res = await issueImmutableStudentGoodsQR(
        studentProfile.uid,
        chosen,
        '',
        consentPayload
      );
      setStudentProfile({
        ...studentProfile,
        purchasedGoods: chosen,
        goodsLockedAt: new Date(),
        studentQrCredentialId: res.credentialId,
        studentQrHash: res.hash,
        consentForm: {
          ...consentPayload,
          submittedAt: new Date(),
        },
      });
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Could not finalize Consent Form and QR Pass.');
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
    hasPersonalQr && studentProfile ? buildStudentQrPayload(studentProfile) : '';

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-gold-ink">
            One-Time Finalization · Consent &amp; Pass
          </div>
          <h2 className="font-display text-2xl font-bold text-forest uppercase">
            Consent Form, Meal &amp; Unique E-Pass
          </h2>
        </div>
        {hasPersonalQr && (
          <span className="badge badge-green text-[11px] inline-flex items-center gap-1">
            <Lock className="w-3 h-3" /> One-Time Locked · Non-Shareable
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
                      Official Entry &amp; Consent Pass
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold text-brand-light bg-black/35 px-2.5 py-1 rounded-lg border border-brand-light/35">
                    {formatStudentPassId(studentProfile.rollNumber, studentProfile.studentQrCredentialId)}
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
                        Register No
                      </div>
                      <div className="font-mono font-bold text-charcoal mt-0.5 break-all">
                        {studentProfile.rollNumber}
                      </div>
                    </div>
                    <div className="rounded-xl bg-cream border border-stone px-3 py-2">
                      <div className="text-[10px] uppercase tracking-wider text-charcoal-muted">
                        Academic
                      </div>
                      <div className="font-semibold text-charcoal mt-0.5 leading-snug">
                        {formatStudentAcademic(studentProfile)}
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
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-3 px-3.5 py-2.5 rounded-xl bg-cream border border-stone text-xs">
                    <span className="font-semibold text-charcoal">
                      Equipment Allocation ({personalSport.name})
                    </span>
                    <span className="text-brand-ink font-semibold leading-snug">
                      {getOfficialSportAllocationSpec(personalSport.id)?.summary ||
                        personalSport.equipmentRequirements ||
                        'Official event equipment'}
                    </span>
                  </div>
                )}

                <div className="grid sm:grid-cols-2 gap-2">
                  {(studentProfile.purchasedGoods || []).map((g) => (
                    <div
                      key={`${g.id}-${g.variant}`}
                      className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-cream border border-stone text-xs"
                    >
                      <span className="font-semibold text-charcoal">
                        {g.name}
                        {g.variant && g.variant !== 'Standard' ? (
                          <span className="ml-1.5 text-[11px] font-bold text-brand-ink">
                            ({g.variant})
                          </span>
                        ) : null}
                      </span>
                      <span className="font-mono font-bold text-charcoal">×{g.quantity}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Structured Consent Verification & Parent Contact Row */}
              {studentProfile.consentForm && (
                <div className="pt-3.5 border-t border-stone">
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center rounded-xl bg-cream border border-stone p-3.5">
                    <div className="sm:col-span-4 space-y-0.5">
                      <div className="font-bold uppercase tracking-wider text-success text-xs flex items-center gap-1.5">
                        <FileSignature className="w-3.5 h-3.5 flex-shrink-0" /> Consent Verified
                      </div>
                      <div className="text-[11px] text-charcoal-muted">
                        Signed one-time submission
                      </div>
                    </div>

                    <div className="sm:col-span-5 grid grid-cols-2 gap-2 text-[11px]">
                      <div>
                        <div className="text-charcoal-muted uppercase text-[10px]">Father Mobile</div>
                        <div className="font-mono font-semibold text-charcoal">
                          {studentProfile.consentForm.fatherMobile}
                        </div>
                      </div>
                      <div>
                        <div className="text-charcoal-muted uppercase text-[10px]">Mother Mobile</div>
                        <div className="font-mono font-semibold text-charcoal">
                          {studentProfile.consentForm.motherMobile}
                        </div>
                      </div>
                    </div>

                    {studentProfile.consentForm.signatureDataUrl && (
                      <div className="sm:col-span-3 flex items-center sm:justify-end gap-2">
                        <span className="text-[10px] uppercase tracking-wider text-charcoal-muted font-semibold sm:hidden">
                          Signature:
                        </span>
                        <img
                          src={studentProfile.consentForm.signatureDataUrl}
                          alt="Student signature"
                          className="h-10 max-w-[130px] object-contain rounded-lg border border-stone bg-white px-2 py-1"
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}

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
                `${studentProfile.rollNumber}-RETRO-QR-Pass.png`,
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
                Submit the <strong>Consent Form</strong> below and pick your meal preference carefully (some event goods are in <strong>limited stock</strong>). Once locked, your sport, consent details, order, and <strong>unique non-shareable QR</strong> cannot be edited or transferred.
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

          {/* Step 2: Mandatory Consent Form */}
          <div className="p-4 sm:p-5 rounded-2xl bg-cream border border-stone-dark space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-stone">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-brand text-white flex items-center justify-center flex-shrink-0 shadow-theme-accent">
                  <FileSignature className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-display text-lg font-bold text-forest uppercase leading-none">
                    Consent Form
                  </h3>
                  <p className="text-[11px] text-charcoal-muted mt-0.5">
                    Required once before locking your goods and generating your Unique QR Pass
                  </p>
                </div>
              </div>
              <span className="badge badge-gold text-[10px]">Mandatory</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="label">Full Name *</label>
                <input
                  type="text"
                  value={consentName}
                  onChange={(e) => setConsentName(e.target.value)}
                  placeholder="Enter your full name"
                  className="input-field text-sm"
                />
              </div>

              <div>
                <label className="label">Student Mobile Number (10 Digits) *</label>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={consentMobile}
                  onChange={(e) => setConsentMobile(normalizeMobile(e.target.value))}
                  placeholder="e.g. 9876543210"
                  className="input-field font-mono text-sm"
                />
              </div>

              <div>
                <label className="label">College Email *</label>
                <input
                  type="email"
                  value={studentProfile?.email || ''}
                  readOnly
                  className="input-field text-sm bg-stone/35 text-charcoal-muted cursor-not-allowed"
                />
              </div>

              <div>
                <label className="label">Register Number (13 Digits) *</label>
                <input
                  type="text"
                  value={studentProfile?.rollNumber || ''}
                  readOnly
                  className="input-field font-mono text-sm bg-stone/35 text-charcoal-muted cursor-not-allowed"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="label">Class / Department / Section</label>
                <input
                  type="text"
                  value={formatStudentAcademic(studentProfile)}
                  readOnly
                  className="input-field text-sm bg-stone/35 text-charcoal-muted cursor-not-allowed"
                />
              </div>

              <div>
                <label className="label flex items-center gap-1">
                  <Phone className="w-3 h-3 text-forest" /> Father&apos;s Mobile Number *
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={fatherMobile}
                  onChange={(e) => setFatherMobile(normalizeMobile(e.target.value))}
                  placeholder="10-digit mobile number"
                  className="input-field font-mono text-sm"
                />
                {fatherMobile.length > 0 && !validateIndianMobile(cleanFather) && (
                  <p className="text-[11px] text-terracotta-dark mt-1">
                    Enter a valid 10-digit Indian mobile number (starts with 6–9).
                  </p>
                )}
              </div>

              <div>
                <label className="label flex items-center gap-1">
                  <Phone className="w-3 h-3 text-forest" /> Mother&apos;s Mobile Number *
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={motherMobile}
                  onChange={(e) => setMotherMobile(normalizeMobile(e.target.value))}
                  placeholder="10-digit mobile number"
                  className="input-field font-mono text-sm"
                />
                {motherMobile.length > 0 && !validateIndianMobile(cleanMother) && (
                  <p className="text-[11px] text-terracotta-dark mt-1">
                    Enter a valid 10-digit Indian mobile number (starts with 6–9).
                  </p>
                )}
              </div>
            </div>

            {/* Signature Image Upload */}
            <div className="space-y-2">
              <label className="label">Upload Student Signature (PNG / JPG / WEBP) *</label>
              <input
                ref={signatureInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => void handleSignatureUpload(e)}
                className="sr-only"
                id="student-consent-signature-upload"
              />
              {signatureDataUrl ? (
                <div className="p-3 rounded-xl bg-cream-surface border border-forest/35 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={signatureDataUrl}
                      alt="Uploaded student signature"
                      className="h-14 max-w-[180px] object-contain rounded-lg border border-stone bg-white px-2 py-1"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-success flex items-center gap-1">
                        <CheckCircle className="w-3.5 h-3.5" /> Signature Uploaded
                      </div>
                      <div className="text-[11px] text-charcoal-muted truncate max-w-[180px]">
                        {signatureFileName || 'Signature ready'}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="student-consent-signature-upload"
                      className="btn-secondary text-xs py-1.5 px-3 min-h-[34px] cursor-pointer"
                    >
                      Replace
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setSignatureDataUrl('');
                        setSignatureFileName('');
                      }}
                      className="btn-ghost text-xs py-1.5 px-2.5 min-h-[34px] text-terracotta-dark"
                      aria-label="Remove signature"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ) : (
                <label
                  htmlFor="student-consent-signature-upload"
                  className="flex flex-col items-center justify-center gap-1.5 p-4 rounded-xl border-2 border-dashed border-stone-dark hover:border-forest bg-cream-surface cursor-pointer transition-colors text-center"
                >
                  {uploadingSignature ? (
                    <Loader2 className="w-5 h-5 text-forest animate-spin" />
                  ) : (
                    <Upload className="w-5 h-5 text-forest" />
                  )}
                  <span className="text-xs font-semibold text-forest">
                    {uploadingSignature ? 'Processing signature...' : 'Tap to Upload Your Signature Image'}
                  </span>
                  <span className="text-[11px] text-charcoal-muted">
                    Clear photo or scan of your signature on white background
                  </span>
                </label>
              )}
            </div>

            {/* Parent-Approved Opt-In Consent Checkbox */}
            <label className="flex items-start gap-3 p-3.5 rounded-xl bg-cream-surface border border-stone-dark cursor-pointer hover:border-forest/60 transition-colors">
              <input
                type="checkbox"
                checked={eventDateOptIn}
                onChange={(e) => setEventDateOptIn(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-forest rounded flex-shrink-0 cursor-pointer"
              />
              <span className="text-xs text-charcoal leading-relaxed font-medium">
                {CONSENT_DECLARATION_TEXT}
              </span>
            </label>
          </div>

          {/* Step 3: Meal Selection (Limited Stock Notice + Veg / Non-Veg) */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-forest flex items-center gap-1.5">
                <Utensils className="w-3.5 h-3.5 text-gold-ink" /> Step 3 · Meal Option (Qty 1 · Fixed)
              </span>
              <span className="badge badge-gold text-[10px]">Limited Stock · Pick Carefully</span>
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

          {!isConsentComplete && (
            <div className="text-[11px] text-charcoal-muted bg-cream px-3 py-2 rounded-xl border border-stone">
              Complete all required <strong>Consent Form</strong> fields (Father&apos;s Mobile, Mother&apos;s Mobile, Signature Upload, and the Consent confirmation checkbox) to unlock finalization.
            </div>
          )}

          <button
            type="button"
            onClick={handleIssueStudentGoodsQr}
            disabled={issuingPersonalQr || !studentProfile?.selectedSport || !isConsentComplete}
            className="btn-primary w-full py-3.5 text-sm"
          >
            {issuingPersonalQr ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <QrCode className="w-4 h-4" />
            )}
            {issuingPersonalQr
              ? 'Locking One-Time Pass & Generating QR...'
              : 'Submit Consent & Lock One-Time Unique QR Pass'}
          </button>
        </div>
      )}
    </div>
  );
}
