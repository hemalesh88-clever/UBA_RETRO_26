import { useEffect, useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import QRCode from 'react-qr-code';
import { getQRCredential, subscribeTeam } from '../../lib/firestore';
import { useAppStore, type TeamData } from '../../store/appStore';
import { formatDateTime, getDisplayEventTitle, getSportById } from '../../utils/helpers';
import {
  QrCode,
  Download,
  ArrowLeft,
  Shield,
  CheckCircle,
  AlertCircle,
  Loader2,
  Users,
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
  const passRef = useRef<HTMLDivElement>(null);

  const teamId = studentProfile?.teamId;
  const team = teamId ? rawTeam : null;
  const effectiveLoading = Boolean(teamId) && loading;

  const sport = getSportById(team?.sportId, sports);
  const { title: eventTitle } = getDisplayEventTitle(eventSettings);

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

  const downloadPass = async () => {
    if (!passRef.current || !team) return;
    setDownloading(true);
    try {
      const { default: html2canvas } = await import('html2canvas');
      const canvas = await html2canvas(passRef.current, {
        backgroundColor: '#FAF4E6',
        scale: 2,
        useCORS: true,
      });
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = `${team.code}-${team.name.replace(/\s+/g, '-')}-QR-Pass.png`;
      a.click();
      toast.success('Official Team QR Pass downloaded!');
    } catch {
      toast.error('Unable to export pass image');
    } finally {
      setDownloading(false);
    }
  };

  const isEligible = Boolean(
    team &&
      team.status === 'full' &&
      team.qrCredentialId &&
      credStatus === 'active'
  );

  // Encodes only non-PII credential reference
  const qrPayload =
    isEligible && team?.qrCredentialId
      ? JSON.stringify({ credId: team.qrCredentialId, teamId: team.id, ver: 1 })
      : '';

  return (
    <div className="min-h-screen bg-cream relative overflow-hidden">
      <PortalStage3D accent={isEligible ? 'emerald' : 'amber'} />
      <Navbar />
      <div className="relative z-10 max-w-lg mx-auto px-4 pt-24 pb-24 md:pb-16">
        <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}>
          <Link to="/my-team" className="btn-ghost text-sm mb-6 inline-flex">
            <ArrowLeft className="w-4 h-4" /> Back to My Team
          </Link>

          {effectiveLoading ? (
            <div className="flex items-center justify-center py-20">
              <Loader2 className="w-8 h-8 animate-spin text-forest" />
            </div>
          ) : !team ? (
            <div className="card text-center py-12">
              <AlertCircle className="w-12 h-12 text-charcoal-muted mx-auto mb-4" />
              <h2 className="text-forest font-semibold text-xl mb-2">No Team Found</h2>
              <Link to="/dashboard" className="btn-primary inline-flex mt-4">
                Return to Dashboard
              </Link>
            </div>
          ) : !isEligible ? (
            <Tilt3DCard maxTilt={4} glowColor="rgba(198, 154, 69, 0.2)" className="rounded-2xl">
              <div className="card text-center py-12 border-gold/45">
                <QrCode className="w-16 h-16 text-gold-ink mx-auto mb-4" />
                <h2 className="font-display text-2xl font-bold text-forest uppercase mb-2">
                  Team QR Locked
                </h2>
                <p className="text-charcoal-muted text-sm mb-4 max-w-sm mx-auto">
                  A Team QR credential is generated strictly when all team slots are filled.
                </p>
                <div className="text-forest font-display text-2xl font-bold mb-4">
                  {team.memberCount} / {team.capacity} Members
                </div>
                <div className="h-2.5 bg-stone/60 rounded-full overflow-hidden max-w-xs mx-auto mb-6">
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
              {/* Institutional Heritage Digital Match Pass */}
              <Tilt3DCard maxTilt={5} glowColor="rgba(198, 154, 69, 0.2)" className="rounded-2xl">
                <div
                  ref={passRef}
                  className="rounded-2xl overflow-hidden bg-cream-surface border-2 border-forest/45 shadow-xl shadow-charcoal/15"
                >
                {/* Pass Header */}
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

                {/* Team Metadata */}
                <div className="p-6 text-center">
                  <div className="text-gold-ink text-xs font-bold uppercase tracking-widest mb-1">
                    {sport?.name}
                  </div>
                  <h1 className="font-display text-3xl font-bold text-forest uppercase">
                    {team.name}
                  </h1>
                  <div className="text-charcoal-muted text-xs mt-1 font-mono">{team.code}</div>

                  {/* QR Container */}
                  <div className="relative inline-block my-5">
                    <div className="p-4 sm:p-5 bg-white rounded-2xl border border-stone shadow-md">
                      <QRCode value={qrPayload} size={188} level="H" bgColor="#FFFFFF" fgColor="#173F32" />
                    </div>
                    <div className="absolute -top-2 -left-2 w-6 h-6 border-t-4 border-l-4 border-forest rounded-tl" />
                    <div className="absolute -top-2 -right-2 w-6 h-6 border-t-4 border-r-4 border-forest rounded-tr" />
                    <div className="absolute -bottom-2 -left-2 w-6 h-6 border-b-4 border-l-4 border-forest rounded-bl" />
                    <div className="absolute -bottom-2 -right-2 w-6 h-6 border-b-4 border-r-4 border-forest rounded-br" />
                  </div>

                  {/* Perforation divider */}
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
                  onClick={downloadPass}
                  disabled={downloading}
                  className="btn-primary py-3 text-sm"
                >
                  {downloading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  Download QR Pass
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
        </motion.div>
      </div>
      <StudentMobileNav />
    </div>
  );
}
