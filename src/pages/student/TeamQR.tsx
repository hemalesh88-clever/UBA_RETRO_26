import { useEffect, useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import QRCode from 'react-qr-code';
import html2canvas from 'html2canvas';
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
      const canvas = await html2canvas(passRef.current, {
        backgroundColor: '#07111F',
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
    <div className="min-h-screen bg-navy relative overflow-hidden">
      <PortalStage3D accent={isEligible ? 'emerald' : 'amber'} />
      <Navbar />
      <div className="relative z-10 max-w-lg mx-auto px-4 pt-24 pb-24 md:pb-16">
        <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}>
          <Link to="/my-team" className="btn-ghost text-sm mb-6 inline-flex">
            <ArrowLeft className="w-4 h-4" /> Back to My Team
          </Link>

          {effectiveLoading ? (
            <div className="flex items-center justify-center py-20">
              <Loader2 className="w-8 h-8 animate-spin text-orange" />
            </div>
          ) : !team ? (
            <div className="card text-center py-12">
              <AlertCircle className="w-12 h-12 text-gray-cool mx-auto mb-4" />
              <h2 className="text-white font-semibold text-xl mb-2">No Team Found</h2>
              <Link to="/dashboard" className="btn-primary inline-flex mt-4">
                Return to Dashboard
              </Link>
            </div>
          ) : !isEligible ? (
            <Tilt3DCard maxTilt={5} glowColor="rgba(255, 176, 0, 0.2)" className="rounded-xl">
              <div className="card text-center py-12 border-amber/30">
                <QrCode className="w-16 h-16 text-amber mx-auto mb-4" />
                <h2 className="font-display text-2xl font-bold text-white uppercase mb-2">
                  Team QR Locked
                </h2>
                <p className="text-gray-cool text-sm mb-4 max-w-sm mx-auto">
                  A Team QR credential is generated strictly when all team slots are filled.
                </p>
                <div className="text-orange font-display text-2xl font-bold mb-4">
                  {team.memberCount} / {team.capacity} Members
                </div>
                <div className="h-2.5 bg-white/10 rounded-full overflow-hidden max-w-xs mx-auto mb-6">
                  <div
                    className="h-full bg-gradient-to-r from-orange to-amber rounded-full transition-all"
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
              {/* Interactive 3D Holographic Digital Match Pass */}
              <Tilt3DCard maxTilt={8} glowColor="rgba(34, 197, 94, 0.26)" className="rounded-2xl">
                <div
                  ref={passRef}
                  className="rounded-2xl overflow-hidden bg-gradient-to-b from-midnight to-navy border-2 border-orange/40 shadow-2xl shadow-orange/15"
                >
                {/* Pass Header */}
                <div className="bg-navy border-b border-white/10 px-5 py-3 flex items-center justify-between">
                  <BrandLogos variant="pass" />
                  <div className="bg-emerald/20 border border-emerald/40 text-emerald px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1">
                    <CheckCircle className="w-3.5 h-3.5" /> VALID
                  </div>
                </div>
                <div className="bg-gradient-to-r from-orange to-amber px-6 py-3 text-navy">
                  <div className="text-[10px] font-bold uppercase tracking-[0.25em] opacity-85">
                    {eventTitle} · Official Pass
                  </div>
                  <div className="font-display text-xl font-bold uppercase tracking-wide">
                    Verified Team Credential
                  </div>
                </div>

                {/* Team Metadata */}
                <div className="p-6 text-center">
                  <div className="text-orange text-xs font-bold uppercase tracking-widest mb-1">
                    {sport?.name}
                  </div>
                  <h1 className="font-display text-3xl font-bold text-white uppercase">
                    {team.name}
                  </h1>
                  <div className="text-gray-cool text-xs mt-1 font-mono">{team.code}</div>

                  {/* QR Container */}
                  <div className="relative inline-block my-5">
                    <div className="p-4 sm:p-5 bg-white rounded-2xl shadow-xl">
                      <QRCode value={qrPayload} size={188} level="H" bgColor="#FFFFFF" fgColor="#07111F" />
                    </div>
                    <div className="absolute -top-2 -left-2 w-6 h-6 border-t-4 border-l-4 border-orange rounded-tl" />
                    <div className="absolute -top-2 -right-2 w-6 h-6 border-t-4 border-r-4 border-orange rounded-tr" />
                    <div className="absolute -bottom-2 -left-2 w-6 h-6 border-b-4 border-l-4 border-orange rounded-bl" />
                    <div className="absolute -bottom-2 -right-2 w-6 h-6 border-b-4 border-r-4 border-orange rounded-br" />
                  </div>

                  {/* Perforation divider */}
                  <div className="relative border-t border-dashed border-white/20 my-4 pt-4 grid grid-cols-3 gap-2 text-left bg-navy/60 rounded-xl p-3.5 border border-white/10">
                    <div>
                      <div className="text-[10px] text-gray-cool uppercase">Roster</div>
                      <div className="text-white font-bold text-sm">
                        {team.memberCount}/{team.capacity} Full
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-gray-cool uppercase">Credential</div>
                      <div className="text-amber font-mono text-xs truncate">
                        {team.qrCredentialId}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-gray-cool uppercase">Issued</div>
                      <div className="text-white text-xs">
                        {issuedAt ? formatDateTime(issuedAt) : 'Active'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-center gap-2 text-[11px] text-gray-cool mt-2">
                    <Shield className="w-3.5 h-3.5 text-orange" />
                    Present this pass at the UBA Event check-in scanner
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

              <div className="p-3 bg-amber/10 border border-amber/25 rounded-xl text-xs text-amber text-center">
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
