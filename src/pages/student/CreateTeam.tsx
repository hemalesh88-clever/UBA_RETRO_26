import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { createTeam, getTeam } from '../../lib/firestore';
import { useAppStore } from '../../store/appStore';
import { getSportById } from '../../utils/helpers';
import toast from 'react-hot-toast';
import { Trophy, Loader2, ArrowLeft, Copy, Check, QrCode, Users, ShieldCheck, Edit2, Sparkles } from 'lucide-react';
import Navbar from '../../components/layout/Navbar';
import StudentMobileNav from '../../components/layout/StudentMobileNav';
import ChangeSportModal from '../../components/student/ChangeSportModal';
import PortalStage3D from '../../components/three/PortalStage3D';
import Tilt3DCard from '../../components/ui/Tilt3DCard';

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
      <div className="min-h-screen bg-navy relative overflow-hidden">
        <PortalStage3D accent={created.status === 'full' ? 'emerald' : 'orange'} />
        <Navbar />
        <div className="relative z-10 max-w-lg mx-auto px-4 py-28 text-center">
          <motion.div initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }}>
            <div className="w-20 h-20 bg-emerald/20 border border-emerald/40 rounded-2xl flex items-center justify-center mx-auto mb-6 shadow-xl shadow-emerald/15">
              <Trophy className="w-10 h-10 text-emerald" />
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-white uppercase mb-2">
              Squad Created!
            </h1>
            <p className="text-gray-cool text-sm mb-8">
              {created.status === 'full'
                ? 'Your roster is full and your official Team QR credential is ready!'
                : 'Share this unique auto-generated team code with your teammates to fill remaining slots.'}
            </p>

            <Tilt3DCard maxTilt={6} glowColor="rgba(255, 107, 26, 0.24)" className="rounded-xl mb-6">
              <div className="card border-orange/35">
                <div className="text-gray-cool text-xs uppercase tracking-wider mb-1">Team Name</div>
                <div style={{ transform: 'translateZ(18px)' }} className="font-display text-2xl font-bold text-white uppercase mb-5">
                  {teamName}
                </div>

                <div className="text-gray-cool text-xs uppercase tracking-wider mb-2">
                  Unique Team Code
                </div>
                <div style={{ transform: 'translateZ(22px)' }} className="bg-navy border border-orange/40 rounded-xl p-4 flex items-center justify-between gap-4">
                  <span className="font-mono font-bold text-orange text-2xl tracking-[0.2em]">
                    {created.code}
                  </span>
                  <button
                    type="button"
                    onClick={copyCode}
                    className="p-2.5 bg-orange/15 hover:bg-orange/25 rounded-lg transition-all"
                    title="Copy Team Code"
                  >
                    {copied ? (
                      <Check className="w-5 h-5 text-emerald" />
                    ) : (
                      <Copy className="w-5 h-5 text-orange" />
                    )}
                  </button>
                </div>

                <div className="text-gray-cool text-xs mt-4 flex items-center justify-center gap-3">
                  <span>
                    Sport: <strong className="text-white">{sport?.name}</strong>
                  </span>
                  <span>•</span>
                  <span>
                    Capacity: <strong className="text-amber">{sport?.teamCapacity}</strong>
                  </span>
                </div>
              </div>
            </Tilt3DCard>

            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Link to="/my-team" className="btn-primary px-6">
                <Users className="w-4 h-4" /> Open My Team
              </Link>
              {created.status === 'full' && (
                <Link to="/team-qr" className="btn-secondary px-6 border-emerald/60 text-emerald">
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
    <div className="min-h-screen bg-navy relative overflow-hidden">
      <PortalStage3D accent={sport?.teamCapacity === 1 ? 'emerald' : 'orange'} />
      {sport?.imageUrl && (
        <div className="fixed inset-0 z-0 pointer-events-none">
          <img src={sport.imageUrl} alt="" className="w-full h-full object-cover opacity-20" />
          <div className="absolute inset-0 bg-gradient-to-b from-navy/85 via-navy/70 to-navy/90" />
        </div>
      )}
      <Navbar />
      <div className="relative z-10 max-w-lg mx-auto px-4 pt-24 pb-24 md:pb-16">
        <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}>
          <Link to="/dashboard" className="btn-ghost text-sm mb-6 inline-flex">
            <ArrowLeft className="w-4 h-4" /> Back to Dashboard
          </Link>

          <div className="mb-6">
            <div className="text-orange text-xs font-bold uppercase tracking-[0.2em] mb-2">
              Team Creation
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-white uppercase">
              Create Your Team
            </h1>
            <p className="text-gray-cool text-sm mt-1">
              Start an official team for your registered sport and receive an automatic team code.
            </p>
          </div>

          {!studentProfile?.teamId && sport && (
            <Tilt3DCard maxTilt={6} glowColor="rgba(255, 107, 26, 0.22)" className="rounded-xl mb-5">
              <div className="p-4 rounded-xl bg-gradient-to-br from-midnight/95 via-navy/95 to-midnight border border-orange/35 shadow-xl">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-amber">
                    <Sparkles className="w-3 h-3" /> Live 3D Squad Preview
                  </span>
                  <span className={`badge ${sport.teamCapacity === 1 ? 'badge-green' : 'badge-orange'} text-[10px]`}>
                    {sport.teamCapacity === 1 ? 'Solo Instant QR' : `Leader · 1/${sport.teamCapacity}`}
                  </span>
                </div>
                <div style={{ transform: 'translateZ(18px)' }} className="font-display text-2xl font-bold text-white uppercase truncate">
                  {teamName.trim() || 'Your Squad Name'}
                </div>
                <div className="text-xs text-gray-cool mt-1 flex items-center justify-between">
                  <span>{sport.name}</span>
                  <span className="font-mono text-orange">Code: AUTO-GEN</span>
                </div>
              </div>
            </Tilt3DCard>
          )}

          {studentProfile?.teamId ? (
            <div className="card text-center py-10 border-amber/30">
              <div className="text-amber text-lg font-semibold mb-2">Already Assigned to a Team</div>
              <p className="text-gray-cool text-sm mb-5">
                Students can belong to only one team at a time. Visit My Team or switch teams from Join Team.
              </p>
              <Link to="/my-team" className="btn-primary inline-flex">
                Go to My Team
              </Link>
            </div>
          ) : (
            <Tilt3DCard maxTilt={2.5} scale={1.004} glowColor="rgba(255, 107, 26, 0.14)" className="rounded-xl">
              <div className="card">
              {sport && (
                <div className="flex items-center justify-between gap-3.5 p-3.5 bg-navy/80 border border-orange/25 rounded-xl mb-6">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <img
                      src={sport.imageUrl}
                      alt={sport.name}
                      className="w-14 h-14 rounded-lg object-cover border border-white/10 flex-shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-white font-display text-lg uppercase truncate">{sport.name}</div>
                      <div className="text-amber text-xs font-semibold">
                        Required Team Capacity: {sport.teamCapacity}{' '}
                        {sport.teamCapacity === 1 ? 'Player (Solo Valid)' : 'Members'}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setChangeSportOpen(true)}
                    className="btn-ghost text-xs py-1.5 px-2.5 border border-orange/35 text-orange hover:bg-orange/10 flex-shrink-0"
                  >
                    <Edit2 className="w-3.5 h-3.5" /> Change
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
                  <div className="text-gray-cool text-xs mt-1 text-right">
                    {teamName.length}/40
                  </div>
                </div>

                <div className="p-4 bg-navy/70 border border-white/10 rounded-xl text-xs text-gray-cool space-y-2">
                  <div className="flex items-center gap-2 text-white font-semibold mb-1">
                    <ShieldCheck className="w-4 h-4 text-orange" /> Automatic Team Rules
                  </div>
                  <div>• A unique, unpredictable team code is generated automatically.</div>
                  <div>• You are automatically assigned as the Team Leader.</div>
                  {sport?.teamCapacity === 1 ? (
                    <div className="text-emerald">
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
            </Tilt3DCard>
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
