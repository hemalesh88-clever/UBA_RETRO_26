import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { createTeam, getTeam } from '../../lib/firestore';
import { useAppStore } from '../../store/appStore';
import {
  buildWhatsAppInviteUrl,
  getSportById,
  getSportFallbackImage,
  getSportImage,
} from '../../utils/helpers';
import toast from 'react-hot-toast';
import {
  Trophy,
  Loader2,
  ArrowLeft,
  Copy,
  Check,
  QrCode,
  Users,
  ShieldCheck,
  Edit2,
  Sparkles,
  MessageCircle,
} from 'lucide-react';
import Navbar from '../../components/layout/Navbar';
import StudentMobileNav from '../../components/layout/StudentMobileNav';
import ChangeSportModal from '../../components/student/ChangeSportModal';
import PortalStage3D from '../../components/three/PortalStage3D';

export default function CreateTeamPage() {
  const { studentProfile, sports } = useAppStore();
  const [teamName, setTeamName] = useState('');
  const [loading, setLoading] = useState(false);
  const [created, setCreated] = useState<{ id: string; code: string; status: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [changeSportOpen, setChangeSportOpen] = useState(false);
  const submittingRef = useRef(false);

  const sport = getSportById(studentProfile?.selectedSport, sports);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || loading) return;
    if (teamName.trim().length < 2) {
      toast.error('Team name must be at least 2 characters');
      return;
    }
    if (!studentProfile) return;
    if (studentProfile.teamId) {
      toast.error('You are already assigned to a team');
      return;
    }
    if (!sport || sport.active === false) {
      toast.error('Your selected sport is currently inactive or unavailable. Please switch to an active sport.');
      return;
    }

    submittingRef.current = true;
    setLoading(true);
    try {
      const teamId = await createTeam(
        studentProfile.uid,
        teamName.trim(),
        studentProfile.selectedSport,
        sport?.teamCapacity ?? 2
      );
      const team = await getTeam(teamId);
      setCreated({
        id: teamId,
        code: team?.code || '',
        status: team?.status || 'incomplete',
      });
      toast.success('Team created successfully!');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to create team';
      if (
        msg.includes('permission-denied') ||
        msg.toLowerCase().includes('insufficient permissions')
      ) {
        toast.error(
          'Missing or insufficient Firestore permissions. Ensure sports are initialized in Firestore and your student account is active.',
          { duration: 6000 }
        );
      } else {
        toast.error(msg);
      }
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  const copyCode = () => {
    if (!created?.code) return;
    navigator.clipboard.writeText(created.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    toast.success('Team code copied!');
  };

  if (created) {
    return (
      <div className="min-h-screen bg-cream relative overflow-hidden">
        <PortalStage3D accent={created.status === 'full' ? 'emerald' : 'orange'} />
        <Navbar />
        <div className="relative z-10 max-w-lg mx-auto px-4 py-28 text-center">
          <motion.div initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }}>
            <div className="w-20 h-20 bg-success/12 border border-success/35 rounded-2xl flex items-center justify-center mx-auto mb-6 shadow-md">
              <Trophy className="w-10 h-10 text-success" />
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-forest uppercase mb-2">
              Squad Created!
            </h1>
            <p className="text-charcoal-muted text-sm mb-8">
              {created.status === 'full'
                ? 'Your roster is full and your official Team QR credential is ready!'
                : 'Share this unique auto-generated team code with your teammates to fill remaining slots.'}
            </p>

            <div className="rounded-2xl mb-6">
              <div className="card border-stone">
                <div className="text-charcoal-muted text-xs uppercase tracking-wider mb-1">Team Name</div>
                <div className="font-display text-2xl font-bold text-forest uppercase mb-5">
                  {teamName}
                </div>

                <div className="text-charcoal-muted text-xs uppercase tracking-wider mb-2">
                  Unique Team Code
                </div>
                <div className="bg-cream-elevated border border-stone-dark rounded-xl p-4 flex items-center justify-between gap-4">
                  <span className="font-mono font-bold text-forest text-2xl tracking-[0.2em]">
                    {created.code}
                  </span>
                  <button
                    type="button"
                    onClick={copyCode}
                    aria-label="Copy team code"
                    className="p-2.5 bg-forest/10 hover:bg-forest/20 rounded-lg transition-all"
                    title="Copy Team Code"
                  >
                    {copied ? (
                      <Check className="w-5 h-5 text-success" />
                    ) : (
                      <Copy className="w-5 h-5 text-forest" />
                    )}
                  </button>
                </div>

                <div className="text-charcoal-muted text-xs mt-4 flex items-center justify-center gap-3">
                  <span>
                    Sport: <strong className="text-charcoal">{sport?.name}</strong>
                  </span>
                  <span>•</span>
                  <span>
                    Capacity: <strong className="text-gold-ink">{sport?.teamCapacity}</strong>
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Link to="/my-team" className="btn-primary px-6">
                <Users className="w-4 h-4" /> Open My Team
              </Link>
              {created.status !== 'full' && (
                <a
                  href={buildWhatsAppInviteUrl(teamName.trim(), created.code, sport?.name)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-secondary px-6 border-success/45 text-success hover:bg-success/10"
                >
                  <MessageCircle className="w-4 h-4" /> Share on WhatsApp
                </a>
              )}
              {created.status === 'full' && (
                <Link to="/team-qr" className="btn-secondary px-6 border-success/60 text-success hover:bg-success/10">
                  <QrCode className="w-4 h-4" /> View Team QR
                </Link>
              )}
            </div>
          </motion.div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-cream relative overflow-hidden">
      <PortalStage3D accent={sport?.teamCapacity === 1 ? 'emerald' : 'orange'} />
      <Navbar />
      <div className="relative z-10 max-w-lg mx-auto px-4 pt-24 pb-24 md:pb-16">
        <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}>
          <Link to="/dashboard" className="btn-ghost text-sm mb-6 inline-flex">
            <ArrowLeft className="w-4 h-4" /> Back to Dashboard
          </Link>

          <div className="mb-6">
            <div className="text-gold-ink text-xs font-bold uppercase tracking-[0.2em] mb-2">
              Team Creation
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-forest uppercase">
              Create Your Team
            </h1>
            <p className="text-charcoal-muted text-sm mt-1">
              Start an official team for your registered sport and receive an automatic team code.
            </p>
          </div>

          {!studentProfile?.teamId && sport && (
            <div className="rounded-2xl mb-5">
              <div className="p-4 rounded-2xl bg-forest text-cream border border-gold/45 shadow-md">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-gold">
                    <Sparkles className="w-3 h-3" /> Live Squad Preview
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-cream/15 text-cream border border-cream/25">
                    {sport.teamCapacity === 1 ? 'Solo Instant QR' : `Leader · 1/${sport.teamCapacity}`}
                  </span>
                </div>
                <div className="font-display text-2xl font-bold text-cream uppercase truncate">
                  {teamName.trim() || 'Your Squad Name'}
                </div>
                <div className="text-xs text-cream/80 mt-1 flex items-center justify-between">
                  <span>{sport.name}</span>
                  <span className="font-mono text-gold">Code: AUTO-GEN</span>
                </div>
              </div>
            </div>
          )}

          {studentProfile?.teamId ? (
            <div className="card text-center py-10 border-gold/45">
              <div className="text-gold-ink text-lg font-semibold mb-2">Already Assigned to a Team</div>
              <p className="text-charcoal-muted text-sm mb-5">
                Students can belong to only one team at a time. Visit My Team or switch teams from Join Team.
              </p>
              <Link to="/my-team" className="btn-primary inline-flex">
                Go to My Team
              </Link>
            </div>
          ) : (
            <div className="rounded-2xl">
              <div className="card">
              {sport ? (
                <div className="flex items-center justify-between gap-3.5 p-3.5 bg-cream border border-stone rounded-xl mb-6">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <img
                      src={getSportImage(sport, 240)}
                      alt={sport.name}
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = getSportFallbackImage(sport, 240);
                      }}
                      className="w-14 h-14 rounded-lg object-cover object-center border border-stone flex-shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-forest font-display text-lg uppercase truncate">{sport.name}</div>
                      <div className="text-gold-ink text-xs font-semibold">
                        Required Team Capacity: {sport.teamCapacity}{' '}
                        {sport.teamCapacity === 1 ? 'Player (Solo Valid)' : 'Members'}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setChangeSportOpen(true)}
                    className="btn-secondary text-xs py-1.5 px-2.5 min-h-[34px] flex-shrink-0"
                  >
                    <Edit2 className="w-3.5 h-3.5" /> Change
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-3.5 p-3.5 bg-gold/12 border border-gold/45 rounded-xl mb-6">
                  <div className="min-w-0">
                    <div className="text-forest font-display text-base uppercase">No Sport Selected</div>
                    <div className="text-charcoal-muted text-xs">
                      Choose your priority sport first before creating a team.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setChangeSportOpen(true)}
                    className="btn-primary text-xs py-2 px-3.5 min-h-[36px] flex-shrink-0"
                  >
                    Select Sport
                  </button>
                </div>
              )}

              <form onSubmit={handleCreate} className="space-y-4">
                <div>
                  <label className="label">Team Name *</label>
                  <input
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    className="input-field"
                    placeholder="Enter your squad name"
                    maxLength={40}
                    required
                  />
                  <div className="text-charcoal-muted text-xs mt-1 text-right">
                    {teamName.length}/40
                  </div>
                </div>

                <div className="p-4 bg-cream border border-stone rounded-xl text-xs text-charcoal-muted space-y-2">
                  <div className="flex items-center gap-2 text-forest font-semibold mb-1">
                    <ShieldCheck className="w-4 h-4 text-forest" /> Automatic Team Rules
                  </div>
                  <div>• A unique, unpredictable team code is generated automatically.</div>
                  <div>• You are automatically assigned as the Team Leader.</div>
                  {sport?.teamCapacity === 1 ? (
                    <div className="text-success font-medium">
                      • {sport.name} is a 1-person solo event — your team becomes valid &amp; unlocks its QR pass right away!
                    </div>
                  ) : (
                    <div>• Joining or leaving your team requires Team Leader approval; Team QR unlocks when all {sport?.teamCapacity || ''} slots are filled.</div>
                  )}
                </div>

                <button type="submit" disabled={loading} className="btn-primary w-full py-3.5">
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trophy className="w-4 h-4" />}
                  {loading ? 'Creating Team...' : 'Create Team & Generate Code'}
                </button>
              </form>
              </div>
            </div>
          )}
        </motion.div>
      </div>
      {studentProfile && !studentProfile.teamId && (
        <ChangeSportModal
          open={changeSportOpen}
          onClose={() => setChangeSportOpen(false)}
          student={studentProfile}
          sports={sports}
        />
      )}
      <StudentMobileNav />
    </div>
  );
}
