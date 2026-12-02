import { useEffect, useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import QRCode from 'react-qr-code';
import {
  getQRCredential,
  issueImmutableStudentGoodsQR,
  subscribeTeam,
} from '../../lib/firestore';
import {
  OFFICIAL_GOODS_CATALOG,
  type PurchasedGoodItem,
} from '../../data/officialGoods';
import { useAppStore, type TeamData } from '../../store/appStore';
import {
  formatDateTime,
  formatStudentAcademic,
  getDisplayEventTitle,
  getSportById,
  getTimeUntil,
} from '../../utils/helpers';
import {
  QrCode,
  Download,
  ArrowLeft,
  Shield,
  CheckCircle,
  AlertCircle,
  Loader2,
  Users,
  Lock,
  ShoppingBag,
  Plus,
  Minus,
  ShieldCheck,
} from 'lucide-react';
import Navbar from '../../components/layout/Navbar';
import StudentMobileNav from '../../components/layout/StudentMobileNav';
import BrandLogos from '../../components/ui/BrandLogos';
import PortalStage3D from '../../components/three/PortalStage3D';
import Tilt3DCard from '../../components/ui/Tilt3DCard';
import toast from 'react-hot-toast';

export default function TeamQRPage() {
  const { studentProfile, sports, eventSettings } = useAppStore();
  const [loading, setLoading] = useState(true);
  const [rawTeam, setRawTeam] = useState<TeamData | null>(null);
  const [credStatus, setCredStatus] = useState<'active' | 'revoked' | null>(null);
  const [issuedAt, setIssuedAt] = useState<Date | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadingPersonal, setDownloadingPersonal] = useState(false);

  // Personal Student + Purchased Goods immutable QR state
  const [selectedMap, setSelectedMap] = useState<
    Record<string, { selected: boolean; quantity: number; variant: string }>
  >(() =>
    Object.fromEntries(
      OFFICIAL_GOODS_CATALOG.map((item, i) => [
        item.id,
        { selected: i === 0, quantity: 1, variant: item.variants[0] || 'Standard' },
      ])
    )
  );
  const [purchaseRef, setPurchaseRef] = useState('');
  const [issuingPersonalQr, setIssuingPersonalQr] = useState(false);

  const personalPassRef = useRef<HTMLDivElement>(null);
  const passRef = useRef<HTMLDivElement>(null);

  const teamId = studentProfile?.teamId;
  const team = teamId ? rawTeam : null;
  const effectiveLoading = Boolean(teamId) && loading;

  const sport = getSportById(team?.sportId, sports);
  const personalSport = getSportById(studentProfile?.selectedSport, sports);
  const { title: eventTitle } = getDisplayEventTitle(eventSettings);
  const countdownTarget = eventSettings?.countdownTarget || '2026-12-06T08:00:00+05:30';
  const _kickoff = getTimeUntil(countdownTarget);

  useEffect(() => {
    if (!teamId) return;

    const unsub = subscribeTeam(teamId, async (t) => {
      setRawTeam(t);
      if (t?.qrCredentialId && t.status === 'full') {
        try {
          const cred = await getQRCredential(t.qrCredentialId);
          setCredStatus((cred as { status?: 'active' | 'revoked' } | null)?.status || null);
          setIssuedAt((cred as { createdAt?: Date } | null)?.createdAt || null);
        } catch {
          setCredStatus(null);
        }
      } else {
        setCredStatus(null);
      }
      setLoading(false);
    });

    return unsub;
  }, [teamId]);

  const exportElementPng = async (
    node: HTMLDivElement | null,
    filename: string,
    setBusy: (b: boolean) => void
  ) => {
    if (!node) return;
    setBusy(true);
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
      toast.success('Official QR Pass downloaded!');
    } catch {
      toast.error('Unable to export pass image');
    } finally {
      setBusy(false);
    }
  };

  const handleIssueStudentGoodsQr = async () => {
    if (!studentProfile) return;
    const chosen: PurchasedGoodItem[] = OFFICIAL_GOODS_CATALOG.filter(
      (item) => selectedMap[item.id]?.selected
    ).map((item) => ({
      id: item.id,
      name: item.name,
      quantity: selectedMap[item.id]?.quantity || 1,
      variant: selectedMap[item.id]?.variant || item.variants[0] || 'Standard',
    }));

    if (chosen.length === 0) {
      toast.error('Select at least one item purchased to lock your unique QR pass.');
      return;
    }

    if (
      !window.confirm(
        `Lock ${chosen.length} purchased item(s) permanently to your profile and generate your unique unchangeable QR pass?`
      )
    ) {
      return;
    }

    setIssuingPersonalQr(true);
    try {
      await issueImmutableStudentGoodsQR(studentProfile.uid, chosen, purchaseRef);
      toast.success('Unique Student & Goods QR Pass permanently locked to your profile!');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Could not issue Student QR Pass');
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

  const isTeamEligible = Boolean(
    team && team.status === 'full' && team.qrCredentialId && credStatus === 'active'
  );

  const teamQrPayload =
    isTeamEligible && team?.qrCredentialId
      ? JSON.stringify({ credId: team.qrCredentialId, teamId: team.id, ver: 1 })
      : '';

  return (
    <div className="min-h-screen bg-cream relative overflow-hidden">
      <PortalStage3D accent={hasPersonalQr || isTeamEligible ? 'emerald' : 'amber'} />
      <Navbar />
      <div className="relative z-10 max-w-xl mx-auto px-4 pt-24 pb-24 md:pb-16 space-y-6">
        <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}>
          <Link to="/dashboard" className="btn-ghost text-sm mb-4 inline-flex">
            <ArrowLeft className="w-4 h-4" /> Back to Dashboard
          </Link>

          {/* ── 1. IMMUTABLE STUDENT PROFILE + PURCHASED GOODS QR PASS ── */}
          <section className="mb-8">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-gold-ink">
                  Personal Identity &amp; Purchases
                </div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-forest uppercase">
                  Student &amp; Goods QR Pass
                </h1>
              </div>
              {hasPersonalQr && (
                <span className="badge badge-green text-[11px] inline-flex items-center gap-1">
                  <Lock className="w-3 h-3" /> Immutable
                </span>
              )}
            </div>

            {hasPersonalQr && studentProfile ? (
              <div className="space-y-3">
                <Tilt3DCard maxTilt={4} glowColor="rgba(31, 107, 67, 0.2)" className="rounded-2xl">
                  <div
                    ref={personalPassRef}
                    className="rounded-2xl overflow-hidden bg-cream-surface border-2 border-forest/50 shadow-xl shadow-charcoal/15"
                  >
                    <div className="bg-forest border-b border-gold/40 px-5 py-3 flex items-center justify-between gap-2">
                      <BrandLogos variant="pass" />
                      <div className="bg-cream text-forest border border-gold px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5 text-success" />
                        {studentProfile.goodsDelivered ? 'DELIVERED' : 'LOCKED & VALID'}
                      </div>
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
                            {personalSport?.name || studentProfile.selectedSport}
                          </div>
                          <h2 className="font-display text-2xl font-bold text-forest uppercase truncate">
                            {studentProfile.name}
                          </h2>
                          <div className="text-xs font-mono text-charcoal font-semibold">
                            Roll: {studentProfile.rollNumber}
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

                      {/* Locked Purchased Goods Breakdown */}
                      <div className="mt-5 pt-4 border-t border-stone">
                        <div className="flex items-center justify-between text-xs mb-2.5">
                          <span className="font-bold uppercase tracking-wider text-forest flex items-center gap-1.5">
                            <ShoppingBag className="w-3.5 h-3.5 text-gold-ink" /> Verified Goods Purchased
                          </span>
                          <span className="text-[11px] text-charcoal-muted">
                            {studentProfile.goodsLockedAt
                              ? formatDateTime(studentProfile.goodsLockedAt)
                              : 'Locked'}
                          </span>
                        </div>
                        <div className="space-y-1.5">
                          {(studentProfile.purchasedGoods || []).map((g) => (
                            <div
                              key={`${g.id}-${g.variant}`}
                              className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-cream border border-stone text-xs"
                            >
                              <span className="font-semibold text-charcoal">
                                {g.name}
                                {g.variant && g.variant !== 'Standard' ? (
                                  <span className="ml-1.5 text-[11px] text-charcoal-muted">
                                    ({g.variant})
                                  </span>
                                ) : null}
                              </span>
                              <span className="font-mono font-bold text-forest">×{g.quantity}</span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="mt-4 pt-3 border-t border-stone/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-charcoal-muted font-mono">
                        <span className="truncate max-w-[200px]">
                          ID: {studentProfile.studentQrCredentialId}
                        </span>
                        <span className="truncate max-w-[200px]">
                          Hash: {studentProfile.studentQrHash?.slice(0, 14)}…
                        </span>
                      </div>
                    </div>
                  </div>
                </Tilt3DCard>

                <button
                  type="button"
                  onClick={() =>
                    exportElementPng(
                      personalPassRef.current,
                      `${studentProfile.rollNumber}-Goods-QR-Pass.png`,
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
                  Download Student &amp; Goods QR Pass
                </button>
              </div>
            ) : (
              <div className="card border-gold/50 space-y-4">
                <div className="flex items-start gap-3 p-3.5 rounded-xl bg-gold/15 border border-gold/40 text-xs text-gold-ink">
                  <Lock className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold uppercase tracking-wider mb-0.5">
                      One-Time Permanent Goods &amp; QR Registration
                    </div>
                    Select every good/kit item you purchased and confirm. Once generated, your purchase list and QR pass are cryptographically hashed, saved permanently to your profile, and cannot be changed.
                  </div>
                </div>

                <div className="space-y-2.5">
                  {OFFICIAL_GOODS_CATALOG.map((item) => {
                    const st = selectedMap[item.id] || {
                      selected: false,
                      quantity: 1,
                      variant: item.variants[0] || 'Standard',
                    };
                    return (
                      <div
                        key={item.id}
                        className={`p-3.5 rounded-xl border transition-colors ${
                          st.selected
                            ? 'bg-cream-elevated border-forest/55 shadow-sm'
                            : 'bg-cream border-stone'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <label className="flex items-start gap-2.5 cursor-pointer flex-1">
                            <input
                              type="checkbox"
                              checked={st.selected}
                              onChange={(e) =>
                                setSelectedMap((prev) => ({
                                  ...prev,
                                  [item.id]: { ...st, selected: e.target.checked },
                                }))
                              }
                              className="mt-1 rounded border-stone-dark text-forest focus:ring-forest"
                            />
                            <div>
                              <div className="text-sm font-semibold text-forest">{item.name}</div>
                              <div className="text-xs text-charcoal-muted">{item.description}</div>
                            </div>
                          </label>
                          <span className="badge badge-stone text-[10px]">{item.category}</span>
                        </div>

                        {st.selected && (
                          <div className="mt-3 pt-2.5 border-t border-stone/70 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] font-medium text-charcoal-muted uppercase">
                                Option:
                              </span>
                              <select
                                value={st.variant}
                                onChange={(e) =>
                                  setSelectedMap((prev) => ({
                                    ...prev,
                                    [item.id]: { ...st, variant: e.target.value },
                                  }))
                                }
                                aria-label={`${item.name} option`}
                                className="input-field py-1 px-2.5 text-xs w-auto"
                              >
                                {item.variants.map((v) => (
                                  <option key={v} value={v}>
                                    {v}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="flex items-center gap-2">
                              <span className="text-[11px] font-medium text-charcoal-muted uppercase">
                                Qty:
                              </span>
                              <button
                                type="button"
                                aria-label={`Decrease ${item.name} quantity`}
                                onClick={() =>
                                  setSelectedMap((prev) => ({
                                    ...prev,
                                    [item.id]: { ...st, quantity: Math.max(1, st.quantity - 1) },
                                  }))
                                }
                                className="w-7 h-7 rounded-lg bg-cream border border-stone flex items-center justify-center hover:border-forest"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="font-mono text-sm font-bold text-forest w-5 text-center">
                                {st.quantity}
                              </span>
                              <button
                                type="button"
                                aria-label={`Increase ${item.name} quantity`}
                                onClick={() =>
                                  setSelectedMap((prev) => ({
                                    ...prev,
                                    [item.id]: {
                                      ...st,
                                      quantity: Math.min(item.maxQuantity, st.quantity + 1),
                                    },
                                  }))
                                }
                                className="w-7 h-7 rounded-lg bg-cream border border-stone flex items-center justify-center hover:border-forest"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div>
                  <label className="label">Purchase / Receipt Reference (Optional)</label>
                  <input
                    value={purchaseRef}
                    onChange={(e) => setPurchaseRef(e.target.value)}
                    placeholder="e.g. RCPT-2026-1042 or UPI Ref"
                    maxLength={80}
                    className="input-field font-mono text-sm"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleIssueStudentGoodsQr}
                  disabled={issuingPersonalQr}
                  className="btn-primary w-full py-3 text-sm"
                >
                  {issuingPersonalQr ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <QrCode className="w-4 h-4" />
                  )}
                  {issuingPersonalQr
                    ? 'Locking Goods & Issuing Unique QR...'
                    : 'Confirm Purchase & Generate Immutable QR'}
                </button>
              </div>
            )}
          </section>

          {/* ── 2. OFFICIAL FULL TEAM GATE PASS QR ── */}
          <section className="pt-4 border-t border-stone">
            <div className="mb-3">
              <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-gold-ink">
                Squad Check-In Credential
              </div>
              <h2 className="font-display text-2xl font-bold text-forest uppercase">
                Team Entry QR Pass
              </h2>
            </div>

            {effectiveLoading ? (
              <div className="flex items-center justify-center py-14">
                <Loader2 className="w-8 h-8 animate-spin text-forest" />
              </div>
            ) : !team ? (
              <div className="card text-center py-10">
                <AlertCircle className="w-10 h-10 text-charcoal-muted mx-auto mb-3" />
                <h3 className="text-forest font-semibold text-lg mb-1">No Team Joined Yet</h3>
                <p className="text-charcoal-muted text-xs mb-4">
                  {_kickoff.expired ? 'Event active' : 'Create or join a squad to unlock team QR check-in.'}
                </p>
                <Link to="/dashboard" className="btn-secondary inline-flex text-sm">
                  Return to Dashboard
                </Link>
              </div>
            ) : !isTeamEligible ? (
              <Tilt3DCard maxTilt={4} glowColor="rgba(198, 154, 69, 0.2)" className="rounded-2xl">
                <div className="card text-center py-10 border-gold/45">
                  <QrCode className="w-14 h-14 text-gold-ink mx-auto mb-3" />
                  <h3 className="font-display text-2xl font-bold text-forest uppercase mb-1.5">
                    Team QR Locked
                  </h3>
                  <p className="text-charcoal-muted text-sm mb-4 max-w-sm mx-auto">
                    A Team QR credential is generated strictly when all team slots are filled.
                  </p>
                  <div className="text-forest font-display text-2xl font-bold mb-3">
                    {team.memberCount} / {team.capacity} Members
                  </div>
                  <div className="h-2.5 bg-stone/60 rounded-full overflow-hidden max-w-xs mx-auto mb-5">
                    <div
                      className="h-full bg-gradient-to-r from-forest to-gold rounded-full transition-all"
                      style={{ width: `${Math.min(100, (team.memberCount / team.capacity) * 100)}%` }}
                    />
                  </div>
                  <Link to="/my-team" className="btn-secondary inline-flex">
                    <Users className="w-4 h-4" /> Manage Squad
                  </Link>
                </div>
              </Tilt3DCard>
            ) : (
              <div className="space-y-4">
                <Tilt3DCard maxTilt={5} glowColor="rgba(198, 154, 69, 0.2)" className="rounded-2xl">
                  <div
                    ref={passRef}
                    className="rounded-2xl overflow-hidden bg-cream-surface border-2 border-forest/45 shadow-xl shadow-charcoal/15"
                  >
                    <div className="bg-forest border-b border-gold/40 px-5 py-3 flex items-center justify-between">
                      <BrandLogos variant="pass" />
                      <div className="bg-cream text-forest border border-gold px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1">
                        <CheckCircle className="w-3.5 h-3.5 text-success" /> VALID
                      </div>
                    </div>
                    <div className="bg-gradient-to-r from-forest to-[#215241] px-6 py-3 text-cream border-b-2 border-gold">
                      <div className="text-[10px] font-bold uppercase tracking-[0.25em] text-gold">
                        {eventTitle} · Official Pass
                      </div>
                      <div className="font-display text-xl font-bold uppercase tracking-wide">
                        Verified Team Pass
                      </div>
                    </div>

                    <div className="p-6 text-center">
                      <div className="text-gold-ink text-xs font-bold uppercase tracking-widest mb-1">
                        {sport?.name}
                      </div>
                      <h3 className="font-display text-3xl font-bold text-forest uppercase">
                        {team.name}
                      </h3>
                      <div className="text-charcoal-muted text-xs mt-1 font-mono">{team.code}</div>

                      <div className="relative inline-block my-5">
                        <div className="p-4 sm:p-5 bg-white rounded-2xl border border-stone shadow-md">
                          <QRCode value={teamQrPayload} size={188} level="H" bgColor="#FFFFFF" fgColor="#173F32" />
                        </div>
                        <div className="absolute -top-2 -left-2 w-6 h-6 border-t-4 border-l-4 border-forest rounded-tl" />
                        <div className="absolute -top-2 -right-2 w-6 h-6 border-t-4 border-r-4 border-forest rounded-tr" />
                        <div className="absolute -bottom-2 -left-2 w-6 h-6 border-b-4 border-l-4 border-forest rounded-bl" />
                        <div className="absolute -bottom-2 -right-2 w-6 h-6 border-b-4 border-r-4 border-forest rounded-br" />
                      </div>

                      <div className="relative my-4 grid grid-cols-3 gap-2 text-left bg-cream rounded-xl p-3.5 border border-stone">
                        <div>
                          <div className="text-[10px] text-charcoal-muted uppercase">Roster</div>
                          <div className="text-forest font-bold text-sm">
                            {team.memberCount}/{team.capacity} Full
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-charcoal-muted uppercase">Credential</div>
                          <div className="text-gold-ink font-mono text-xs truncate font-semibold">
                            {team.qrCredentialId}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-charcoal-muted uppercase">Issued</div>
                          <div className="text-charcoal text-xs font-medium">
                            {issuedAt ? formatDateTime(issuedAt) : 'Active'}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-center gap-2 text-[11px] text-charcoal-muted mt-2">
                        <Shield className="w-3.5 h-3.5 text-forest" />
                        Present this pass at the RETRO 26 check-in scanner
                      </div>
                    </div>
                  </div>
                </Tilt3DCard>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      exportElementPng(
                        passRef.current,
                        `${team.code}-${team.name.replace(/\s+/g, '-')}-QR-Pass.png`,
                        setDownloading
                      )
                    }
                    disabled={downloading}
                    className="btn-primary py-3 text-sm"
                  >
                    {downloading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Download className="w-4 h-4" />
                    )}
                    Download Team QR Pass
                  </button>
                  <Link to="/my-team" className="btn-secondary py-3 text-sm">
                    <Users className="w-4 h-4" /> View Members
                  </Link>
                </div>

                <div className="p-3 bg-gold/15 border border-gold/40 rounded-xl text-xs text-gold-ink font-medium text-center">
                  This QR pass is automatically revoked if any member leaves or is removed from the team.
                </div>
              </div>
            )}
          </section>
        </motion.div>
      </div>
      <StudentMobileNav />
    </div>
  );
}
