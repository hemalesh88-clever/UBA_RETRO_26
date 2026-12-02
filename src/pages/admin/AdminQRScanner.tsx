import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import QrScanner from 'qr-scanner';
import {
  QrCode,
  Camera,
  CheckCircle,
  XCircle,
  AlertCircle,
  Loader2,
  RefreshCw,
  Users,
  Shield,
  RotateCcw,
  Upload,
  Zap,
  Crown,
  Clock,
  Trophy,
  UserCheck,
  ShoppingBag,
  ShieldCheck,
} from 'lucide-react';
import AdminLayout from '../../components/layout/AdminLayout';
import StructuredSearchInput from '../../components/ui/StructuredSearchInput';
import ArenaBackdrop3D from '../../components/three/ArenaBackdrop3D';
import {
  confirmStudentGoodsDelivery,
  setTeamCheckInStatus,
  subscribeAllTeams,
  verifyQRToken,
} from '../../lib/firestore';
import { formatGoodsSummary } from '../../data/officialGoods';
import { useAppStore, type PurchasedGoodItem, type TeamData, type StudentProfile } from '../../store/appStore';
import { formatDateTime, formatStudentAcademic, getSportName } from '../../utils/helpers';
import toast from 'react-hot-toast';

interface VerificationResult {
  valid: boolean;
  verificationKind?: 'team' | 'student';
  statusType: 'valid' | 'revoked' | 'invalid';
  team?: TeamData;
  members?: StudentProfile[];
  student?: StudentProfile;
  purchasedGoods?: PurchasedGoodItem[];
  purchaseRef?: string;
  goodsDelivered?: boolean;
  deliveredAt?: Date | null;
  crossMatch?: {
    profileMatch: boolean;
    hashMatch: boolean;
    goodsMatch: boolean;
  };
  credentialId?: string;
  issuedAt?: Date;
  alreadyCheckedIn?: boolean;
  checkedInAt?: Date | null;
  message: string;
}

interface ScanHistoryItem {
  id: string;
  scannedAt: Date;
  valid: boolean;
  verificationKind?: 'team' | 'student';
  statusType: 'valid' | 'revoked' | 'invalid';
  teamName: string;
  teamCode: string;
  alreadyCheckedIn?: boolean;
  message: string;
}

type ScanStatus = 'idle' | 'starting' | 'scanning' | 'processing' | 'done' | 'error';

export default function AdminQRScanner() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, sports } = useAppStore();
  const videoRef = useRef<HTMLVideoElement>(null);
  const scannerRef = useRef<QrScanner | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const processingLockRef = useRef(false);
  const [deliveringGoods, setDeliveringGoods] = useState(false);

  const [status, setStatus] = useState<ScanStatus>('idle');
  const [result, setResult] = useState<VerificationResult | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualInput, setManualInput] = useState('');
  const [manualLoading, setManualLoading] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameras, setCameras] = useState<QrScanner.Camera[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string | null>(null);
  const [torchOn, setTorchOn] = useState(false);
  const [hasTorch, setHasTorch] = useState(false);
  const [history, setHistory] = useState<ScanHistoryItem[]>([]);

  const [allTeams, setAllTeams] = useState<TeamData[]>([]);
  const [loadingTeams, setLoadingTeams] = useState(true);
  const [sportFilter, setSportFilter] = useState<string>('all');
  const [arrivalTab, setArrivalTab] = useState<'came' | 'waiting' | 'all'>('came');
  const [teamSearch, setTeamSearch] = useState('');
  const [busyTeamId, setBusyTeamId] = useState<string | null>(null);

  const verifierUid = user?.uid;

  useEffect(() => {
    const unsubscribe = subscribeAllTeams(
      (list) => {
        setAllTeams(list);
        setLoadingTeams(false);
      },
      () => {
        setLoadingTeams(false);
      }
    );
    return () => unsubscribe();
  }, []);

  const activeTeams = useMemo(
    () => allTeams.filter((t) => t.status !== 'disbanded'),
    [allTeams]
  );

  const sportBreakdown = useMemo(() => {
    const map = new Map<string, { came: number; total: number }>();
    activeTeams.forEach((team) => {
      const current = map.get(team.sportId) || { came: 0, total: 0 };
      current.total += 1;
      if (team.checkedIn) current.came += 1;
      map.set(team.sportId, current);
    });
    return Array.from(map.entries())
      .map(([sportId, counts]) => ({
        sportId,
        name: getSportName(sportId, sports),
        ...counts,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [activeTeams, sports]);

  const scopedTeams = useMemo(
    () =>
      sportFilter === 'all'
        ? activeTeams
        : activeTeams.filter((t) => t.sportId === sportFilter),
    [activeTeams, sportFilter]
  );

  const attendance = useMemo(() => {
    const cameTeams = scopedTeams.filter((t) => t.checkedIn === true);
    const waitingTeams = scopedTeams.filter((t) => t.checkedIn !== true);
    const readyQrTotal = scopedTeams.filter((t) => t.status === 'full').length;
    const readyWaiting = waitingTeams.filter((t) => t.status === 'full').length;
    const incompleteTotal = scopedTeams.filter((t) => t.status === 'incomplete').length;
    const totalTeams = scopedTeams.length;
    const cameCount = cameTeams.length;
    const waitingCount = waitingTeams.length;
    const camePlayers = cameTeams.reduce((sum, t) => sum + (t.memberCount || 0), 0);
    const totalPlayers = scopedTeams.reduce((sum, t) => sum + (t.memberCount || 0), 0);
    const arrivalPct = totalTeams > 0 ? Math.round((cameCount / totalTeams) * 100) : 0;

    return {
      cameTeams,
      waitingTeams,
      totalTeams,
      cameCount,
      waitingCount,
      readyQrTotal,
      readyWaiting,
      incompleteTotal,
      camePlayers,
      totalPlayers,
      arrivalPct,
    };
  }, [scopedTeams]);

  const filteredArrivalList = useMemo(() => {
    const base =
      arrivalTab === 'came'
        ? attendance.cameTeams
        : arrivalTab === 'waiting'
        ? attendance.waitingTeams
        : scopedTeams;

    const q = teamSearch.trim().toLowerCase();
    const matched = q
      ? base.filter(
          (t) =>
            t.name.toLowerCase().includes(q) ||
            t.code.toLowerCase().includes(q) ||
            getSportName(t.sportId, sports).toLowerCase().includes(q)
        )
      : base;

    return [...matched].sort((a, b) => {
      if (arrivalTab === 'came') {
        const at = a.checkedInAt ? a.checkedInAt.getTime() : 0;
        const bt = b.checkedInAt ? b.checkedInAt.getTime() : 0;
        return bt - at;
      }
      if (arrivalTab === 'waiting') {
        if (a.status === 'full' && b.status !== 'full') return -1;
        if (a.status !== 'full' && b.status === 'full') return 1;
      }
      return b.createdAt.getTime() - a.createdAt.getTime();
    });
  }, [arrivalTab, attendance.cameTeams, attendance.waitingTeams, scopedTeams, sports, teamSearch]);

  const stopCamera = useCallback(() => {
    const activeScanner = scannerRef.current;
    scannerRef.current = null;
    if (activeScanner) {
      try {
        activeScanner.stop();
        activeScanner.destroy();
      } catch {
        // Ignore cleanup errors during camera teardown
      }
    }
    const videoEl = videoRef.current;
    if (videoEl?.srcObject) {
      const stream = videoEl.srcObject as MediaStream;
      stream.getTracks().forEach((track) => track.stop());
      videoEl.srcObject = null;
    }
    setCameraActive(false);
    setTorchOn(false);
    setHasTorch(false);
  }, []);

  const recordScanResult = useCallback((res: VerificationResult, raw: string) => {
    setResult(res);
    setStatus('done');
    const displayLabel =
      res.verificationKind === 'student'
        ? res.student?.name || 'Student QR Pass'
        : res.team?.name || 'Unknown Credential';
    const displayCode =
      res.verificationKind === 'student'
        ? res.student?.rollNumber || raw.slice(0, 14)
        : res.team?.code || raw.slice(0, 14);
    setHistory((prev) => [
      {
        id: `${Date.now()}-${Math.random()}`,
        scannedAt: new Date(),
        valid: res.valid,
        verificationKind: res.verificationKind,
        statusType: res.statusType,
        teamName: displayLabel,
        teamCode: displayCode,
        alreadyCheckedIn: res.alreadyCheckedIn,
        message: res.message,
      },
      ...prev.slice(0, 9),
    ]);
  }, []);

  const announceVerificationToast = useCallback((verification: VerificationResult) => {
    if (!verification.valid) {
      toast.error(verification.message);
      return;
    }
    if (verification.verificationKind === 'student') {
      toast.success(
        verification.goodsDelivered
          ? `Cross-matched ${verification.student?.name} (Goods already delivered)`
          : `Cross-matched ${verification.student?.name} · ${verification.purchasedGoods?.length || 0} item(s)`
      );
      return;
    }
    toast.success(
      verification.alreadyCheckedIn
        ? `${verification.team?.name} already checked in`
        : `Checked in: ${verification.team?.name}`
    );
  }, []);

  const processQRData = useCallback(
    async (rawData: string) => {
      if (processingLockRef.current) return;
      processingLockRef.current = true;
      setStatus('processing');
      try {
        const verification = await verifyQRToken(rawData, verifierUid);
        recordScanResult(verification, rawData);
        announceVerificationToast(verification);
      } catch {
        const failRes: VerificationResult = {
          valid: false,
          statusType: 'invalid',
          message: 'Verification request failed. Check network connection.',
        };
        recordScanResult(failRes, rawData);
      } finally {
        stopCamera();
        processingLockRef.current = false;
      }
    },
    [verifierUid, recordScanResult, announceVerificationToast, stopCamera]
  );

  const startCameraWithTarget = useCallback(
    async (targetCamera: 'environment' | 'user' | string) => {
      stopCamera();
      processingLockRef.current = false;
      setCameraError(null);
      setResult(null);

      if (typeof window !== 'undefined' && !window.isSecureContext) {
        setCameraError('Live camera scanning requires HTTPS. Use https://uba-event.web.app or upload a QR image below.');
        setStatus('error');
        return;
      }

      const videoEl = videoRef.current;
      if (!videoEl) return;

      setStatus('starting');

      const launchWithPreference = async (preferred?: string) => {
        videoEl.setAttribute('playsinline', 'true');
        videoEl.setAttribute('autoplay', 'true');
        videoEl.muted = true;
        videoEl.playsInline = true;

        const scanner = new QrScanner(
          videoEl,
          (decoded) => {
            if (decoded?.data && !processingLockRef.current) {
              try {
                scanner.pause();
              } catch {
                // Ignore pause errors
              }
              processQRData(decoded.data);
            }
          },
          {
            ...(preferred ? { preferredCamera: preferred } : {}),
            highlightScanRegion: false,
            highlightCodeOutline: false,
            maxScansPerSecond: 8,
            returnDetailedScanResult: true,
          }
        );

        scanner.setInversionMode('both');
        scannerRef.current = scanner;
        await scanner.start();
        return scanner;
      };

      try {
        let scanner: QrScanner;
        try {
          scanner = await launchWithPreference(targetCamera);
        } catch {
          stopCamera();
          scanner = await launchWithPreference(undefined);
        }

        setCameraActive(true);
        setStatus('scanning');
        if (videoEl.paused) {
          await videoEl.play().catch(() => {});
        }

        const [torchSupported, detectedCameras] = await Promise.all([
          scanner.hasFlash().catch(() => false),
          QrScanner.listCameras(true).catch(() => []),
        ]);
        setHasTorch(torchSupported);
        if (detectedCameras.length > 0) {
          setCameras(detectedCameras);
        }
      } catch (err: unknown) {
        stopCamera();
        const rawMsg = err instanceof Error ? err.message : String(err ?? '');
        let friendly =
          'Camera permission denied or no camera detected. You can upload a QR image or verify manually below.';
        if (/notallowed|permission/i.test(rawMsg)) {
          friendly =
            'Camera permission was denied. Allow camera access in your browser site settings, then tap Start Camera Scanner.';
        } else if (/notreadable|trackstart|in use/i.test(rawMsg)) {
          friendly =
            'Camera is currently busy in another app or tab. Close other camera apps and retry.';
        } else if (/notfound|no camera/i.test(rawMsg)) {
          friendly = 'No usable camera lens was found on this device.';
        }
        setCameraError(friendly);
        setStatus('error');
      }
    },
    [processQRData, stopCamera]
  );

  const startCamera = useCallback(() => {
    startCameraWithTarget(selectedCameraId || facingMode);
  }, [selectedCameraId, facingMode, startCameraWithTarget]);

  const autostartTrigger = searchParams.get('autostart');
  const autostartTs = searchParams.get('t');
  useEffect(() => {
    if (autostartTrigger !== '1') return;
    const timer = window.setTimeout(() => {
      startCamera();
      setSearchParams({}, { replace: true });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [autostartTrigger, autostartTs, startCamera, setSearchParams]);

  const toggleTorch = async () => {
    if (!scannerRef.current || !hasTorch) return;
    try {
      await scannerRef.current.toggleFlash();
      setTorchOn(scannerRef.current.isFlashOn());
    } catch {
      toast.error('Flashlight not supported on this device');
    }
  };

  const switchCamera = async () => {
    if (cameras.length > 1) {
      const currentIdx = cameras.findIndex((c) => c.id === selectedCameraId);
      const nextCam = cameras[(currentIdx + 1) % cameras.length];
      setSelectedCameraId(nextCam.id);
      toast(`Switching to ${nextCam.label || 'next camera'}`);
      await startCameraWithTarget(nextCam.id);
      return;
    }
    const next = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(next);
    setSelectedCameraId(null);
    await startCameraWithTarget(next);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    stopCamera();
    processingLockRef.current = false;
    setStatus('processing');
    setResult(null);
    try {
      const decoded = await QrScanner.scanImage(file, {
        returnDetailedScanResult: true,
        alsoTryWithoutScanRegion: true,
      });
      if (decoded?.data) {
        await processQRData(decoded.data);
      } else {
        setResult({
          valid: false,
          statusType: 'invalid',
          message: 'No readable QR code found in the uploaded image.',
        });
        setStatus('done');
      }
    } catch {
      setResult({
        valid: false,
        statusType: 'invalid',
        message: 'Could not detect a valid QR code in that image. Try cropping closer to the QR square.',
      });
      setStatus('done');
    } finally {
      e.target.value = '';
    }
  };

  const handleManualVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualInput.trim()) return;
    setManualLoading(true);
    try {
      const verification = await verifyQRToken(manualInput.trim(), verifierUid);
      recordScanResult(verification, manualInput.trim());
      announceVerificationToast(verification);
    } catch {
      setResult({
        valid: false,
        statusType: 'invalid',
        message: 'Manual verification failed.',
      });
      setStatus('done');
    } finally {
      setManualLoading(false);
    }
  };

  const handleToggleCheckIn = async (team: TeamData, nextCheckedIn: boolean) => {
    if (!verifierUid || busyTeamId) return;
    setBusyTeamId(team.id);
    try {
      const updated = await setTeamCheckInStatus(team.id, nextCheckedIn, verifierUid);
      setResult((prev) =>
        prev?.team?.id === team.id
          ? {
              ...prev,
              alreadyCheckedIn: updated.checkedIn,
              checkedInAt: updated.checkedInAt,
              team: {
                ...prev.team,
                checkedIn: updated.checkedIn,
                checkedInAt: updated.checkedInAt,
              },
              message: updated.checkedIn
                ? 'Verified complete team — gate check-in recorded.'
                : 'Gate check-in cleared by organizer.',
            }
          : prev
      );
      toast.success(
        nextCheckedIn
          ? `Checked in: ${team.name} (${team.code})`
          : `Cleared check-in: ${team.name} (${team.code})`
      );
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to update team check-in.');
    } finally {
      setBusyTeamId(null);
    }
  };

  const handleConfirmStudentGoods = async (credId: string) => {
    if (!verifierUid || deliveringGoods) return;
    setDeliveringGoods(true);
    try {
      const { deliveredAt } = await confirmStudentGoodsDelivery(credId, verifierUid);
      setResult((prev) =>
        prev && prev.credentialId === credId
          ? {
              ...prev,
              goodsDelivered: true,
              deliveredAt,
              alreadyCheckedIn: true,
              message: `Cross-match confirmed & purchased goods marked delivered for ${prev.student?.name}.`,
            }
          : prev
      );
      toast.success('Purchased goods handover verified and recorded!');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to mark goods delivered.');
    } finally {
      setDeliveringGoods(false);
    }
  };

  const resetScanner = () => {
    setResult(null);
    setManualInput('');
    setCameraError(null);
    setStatus('idle');
    stopCamera();
  };

  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  return (
    <AdminLayout>
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 bg-forest/10 border border-forest/25 rounded-xl flex items-center justify-center flex-shrink-0">
              <QrCode className="w-6 h-6 text-forest" />
            </div>
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-forest uppercase">
                Team QR Verification Scanner
              </h1>
              <p className="text-charcoal-muted text-sm">
                Scan team QR passes, track gate check-in turnout live, or verify by credential ID / team code
              </p>
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="btn-secondary text-sm py-2.5 px-4 self-start sm:self-auto"
          >
            <Upload className="w-4 h-4" /> Scan QR Image
          </button>
        </motion.div>

        {/* Live Teams Came / Total Teams Counter */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="card border border-stone bg-cream-elevated space-y-4"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-success mb-1">
                <span className="w-2 h-2 rounded-full bg-success animate-pulse" />
                Live Gate Turnout Counter
              </div>
              <div className="flex flex-wrap items-baseline gap-2.5">
                <span className="font-display text-3xl sm:text-4xl font-bold text-forest tracking-tight">
                  {attendance.cameCount}{' '}
                  <span className="text-charcoal-muted text-xl sm:text-2xl font-semibold">
                    / {attendance.totalTeams}
                  </span>
                </span>
                <span className="text-sm sm:text-base font-semibold text-charcoal">
                  Teams Came
                </span>
                <span className="badge badge-green text-xs">
                  {attendance.arrivalPct}% Arrived
                </span>
              </div>
              <p className="text-xs text-charcoal-muted mt-1">
                {loadingTeams
                  ? 'Syncing live team registry...'
                  : `${attendance.cameCount} arrived out of ${attendance.totalTeams} active teams · ${attendance.waitingCount} yet to arrive`}
              </p>
            </div>

            <div className="w-full md:w-72">
              <label className="block text-[11px] uppercase tracking-wider text-charcoal-muted font-semibold mb-1">
                Filter by Sport Category
              </label>
              <select
                value={sportFilter}
                onChange={(e) => setSportFilter(e.target.value)}
                className="input-field py-2 text-xs"
                aria-label="Filter team attendance by sport"
              >
                <option value="all">
                  All Sports ({activeTeams.filter((t) => t.checkedIn).length}/{activeTeams.length} came)
                </option>
                {sportBreakdown.map((sb) => (
                  <option key={sb.sportId} value={sb.sportId}>
                    {sb.name} ({sb.came}/{sb.total} came)
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="w-full h-2.5 rounded-full bg-stone/60 border border-stone-dark/40 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-success via-forest to-gold transition-all duration-500"
              style={{ width: `${attendance.arrivalPct}%` }}
            />
          </div>

          {/* 4 KPI Mini-Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-3 rounded-xl bg-success/10 border border-success/25">
              <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-success font-semibold">
                <span>Teams Came</span>
                <UserCheck className="w-3.5 h-3.5" />
              </div>
              <div className="font-display text-2xl font-bold text-charcoal mt-1">
                {attendance.cameCount}
              </div>
              <div className="text-[11px] text-charcoal-muted mt-0.5">
                Out of {attendance.totalTeams} total teams
              </div>
            </div>

            <div className="p-3 rounded-xl bg-cream border border-stone">
              <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-forest font-semibold">
                <span>Total Teams</span>
                <Trophy className="w-3.5 h-3.5 text-forest" />
              </div>
              <div className="font-display text-2xl font-bold text-charcoal mt-1">
                {attendance.totalTeams}
              </div>
              <div className="text-[11px] text-charcoal-muted mt-0.5">
                {attendance.readyQrTotal} QR-ready · {attendance.incompleteTotal} forming
              </div>
            </div>

            <div className="p-3 rounded-xl bg-gold/10 border border-gold/30">
              <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-gold-ink font-semibold">
                <span>Yet to Arrive</span>
                <Clock className="w-3.5 h-3.5" />
              </div>
              <div className="font-display text-2xl font-bold text-charcoal mt-1">
                {attendance.waitingCount}
              </div>
              <div className="text-[11px] text-charcoal-muted mt-0.5">
                {attendance.readyWaiting} QR-ready pending
              </div>
            </div>

            <div className="p-3 rounded-xl bg-forest/10 border border-forest/25">
              <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-forest font-semibold">
                <span>Players Arrived</span>
                <Users className="w-3.5 h-3.5" />
              </div>
              <div className="font-display text-2xl font-bold text-charcoal mt-1">
                {attendance.camePlayers}
                <span className="text-sm font-normal text-charcoal-muted"> / {attendance.totalPlayers}</span>
              </div>
              <div className="text-[11px] text-charcoal-muted mt-0.5">
                Verified squad headcount
              </div>
            </div>
          </div>
        </motion.div>

        <div className="grid lg:grid-cols-12 gap-6">
          {/* Left Column: Live Camera Scanner + Manual Input */}
          <div className="lg:col-span-7 space-y-6">
            <div className="card p-4 sm:p-5">
              <div className="relative bg-forest-deep rounded-2xl overflow-hidden border border-forest/30 aspect-square sm:aspect-[4/3] max-h-[420px] w-full">
                {/* Keep video element continuously rendered in layout so mobile browsers never freeze black frames */}
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="block w-full h-full object-cover"
                />

                {!cameraActive && status !== 'processing' && (
                  <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-forest-deep/95 p-6 text-center overflow-hidden">
                    <ArenaBackdrop3D variant="subtle" accent="emerald" />
                    <div className="relative z-10 flex flex-col items-center">
                      {status === 'starting' ? (
                        <>
                          <Loader2 className="w-11 h-11 text-gold animate-spin mb-3" />
                          <div className="text-cream font-semibold">Starting Camera...</div>
                          <p className="text-cream/75 text-xs mt-1">Allow camera permission if prompted</p>
                        </>
                      ) : status === 'error' && cameraError ? (
                        <>
                          <AlertCircle className="w-12 h-12 text-gold mb-3" />
                          <div className="text-gold font-semibold mb-1.5">Camera Unavailable</div>
                          <p className="text-cream/80 text-sm max-w-sm">{cameraError}</p>
                        </>
                      ) : (
                        <>
                          <div className="w-20 h-20 rounded-2xl bg-gold/15 border border-gold/40 flex items-center justify-center mb-4 shadow-lg shadow-forest-deep/40">
                            <QrCode className="w-10 h-10 text-gold" />
                          </div>
                          <div className="text-cream font-semibold">Ready to Scan Team QR Pass</div>
                          <p className="text-cream/75 text-xs mt-1 max-w-xs">
                            Tap &ldquo;Start Camera&rdquo; below to scan a student team&apos;s QR code live
                          </p>
                        </>
                      )}
                    </div>
                  </div>
                )}

                {/* Live Reticle Overlay */}
                {cameraActive && status === 'scanning' && (
                  <div className="absolute inset-0 z-10 pointer-events-none flex items-center justify-center bg-black/15">
                    <div className="relative w-48 h-48 sm:w-56 sm:h-56">
                      <div className="absolute top-0 left-0 w-9 h-9 border-t-4 border-l-4 border-gold rounded-tl-xl" />
                      <div className="absolute top-0 right-0 w-9 h-9 border-t-4 border-r-4 border-gold rounded-tr-xl" />
                      <div className="absolute bottom-0 left-0 w-9 h-9 border-b-4 border-l-4 border-gold rounded-bl-xl" />
                      <div className="absolute bottom-0 right-0 w-9 h-9 border-b-4 border-r-4 border-gold rounded-br-xl" />
                      <div className="scanner-line" />
                    </div>
                    <div className="absolute top-3 left-1/2 -translate-x-1/2 bg-forest-deep/90 border border-gold/50 rounded-full px-3.5 py-1 flex items-center gap-2 backdrop-blur-md">
                      <span className="w-2 h-2 bg-gold rounded-full animate-pulse" />
                      <span className="text-xs font-semibold text-cream">Scanning QR...</span>
                    </div>
                  </div>
                )}

                {status === 'processing' && (
                  <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-forest-deep/90 backdrop-blur-sm">
                    <Loader2 className="w-12 h-12 text-gold animate-spin mb-3" />
                    <div className="text-cream font-semibold">Verifying with Backend...</div>
                  </div>
                )}
              </div>

              {/* Camera Selector when multi-lens phone detected */}
              {cameraActive && cameras.length > 1 && (
                <div className="mt-3">
                  <select
                    value={selectedCameraId || ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedCameraId(val || null);
                      if (val) startCameraWithTarget(val);
                    }}
                    className="input-field py-2 text-xs"
                    aria-label="Select camera lens"
                  >
                    <option value="">Default Rear Camera (Auto)</option>
                    {cameras.map((cam, idx) => (
                      <option key={cam.id} value={cam.id}>
                        {cam.label || `Camera ${idx + 1}`}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Camera Controls */}
              <div className="flex flex-wrap gap-3 mt-4">
                {!cameraActive && status !== 'processing' && status !== 'starting' && (
                  <button type="button" onClick={startCamera} className="btn-primary flex-1 py-2.5 text-sm">
                    <Camera className="w-4 h-4" /> Start Camera Scanner
                  </button>
                )}
                {(cameraActive || status === 'starting') && (
                  <>
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="btn-secondary flex-1 py-2.5 text-sm"
                    >
                      <XCircle className="w-4 h-4" /> Stop Camera
                    </button>
                    <button
                      type="button"
                      onClick={switchCamera}
                      aria-label="Switch camera lens"
                      className="btn-secondary py-2.5 px-3.5"
                      title="Switch camera lens"
                    >
                      <RotateCcw className="w-4 h-4" />
                    </button>
                    {hasTorch && (
                      <button
                        type="button"
                        onClick={toggleTorch}
                        aria-label={torchOn ? 'Turn off flashlight' : 'Turn on flashlight'}
                        className={`btn-secondary py-2.5 px-3.5 ${
                          torchOn ? 'border-gold text-gold-ink bg-gold/15' : ''
                        }`}
                        title="Toggle flash"
                      >
                        <Zap className="w-4 h-4" />
                      </button>
                    )}
                  </>
                )}
                {status === 'done' && (
                  <button type="button" onClick={resetScanner} className="btn-secondary py-2.5 px-4 text-sm">
                    <RefreshCw className="w-4 h-4" /> Reset
                  </button>
                )}
              </div>
            </div>

            {/* Manual Fallback */}
            <div className="card">
              <h2 className="text-forest font-semibold text-base mb-1.5 flex items-center gap-2">
                <Shield className="w-4 h-4 text-forest" />
                Manual Credential / Team Code / Roll Number Check
              </h2>
              <p className="text-charcoal-muted text-xs mb-4">
                Enter a QR credential ID, raw QR JSON payload, Team Code (UBA-XXXXXX), or 13-digit Student Roll Number.
              </p>
              <form onSubmit={handleManualVerify} className="flex flex-col sm:flex-row gap-3">
                <input
                  value={manualInput}
                  onChange={(e) => setManualInput(e.target.value)}
                  className="input-field flex-1 font-mono text-sm"
                  placeholder="UBA-XXXXXX, 13-digit Roll Number, or Credential ID"
                />
                <button
                  type="submit"
                  disabled={manualLoading || !manualInput.trim()}
                  className="btn-primary px-6 py-3 text-sm whitespace-nowrap"
                >
                  {manualLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Shield className="w-4 h-4" />}
                  Verify QR / Code
                </button>
              </form>
            </div>
          </div>

          {/* Right Column: Live Verification Result + Shift Log */}
          <div className="lg:col-span-5 space-y-6">
            <AnimatePresence mode="wait">
              {result ? (
                <div key={result.credentialId || result.message} className="rounded-2xl">
                  <motion.div
                    initial={{ opacity: 0, scale: 0.96, y: 12 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    className={`card border-2 ${
                      result.valid
                        ? 'border-success/60 bg-cream-surface'
                        : result.statusType === 'revoked'
                        ? 'border-gold/70 bg-cream-surface'
                        : 'border-terracotta/70 bg-cream-surface'
                    }`}
                  >
                  <div
                    className={`flex items-center gap-3 p-4 rounded-xl mb-5 ${
                      result.valid
                        ? 'bg-success/10 border border-success/25'
                        : result.statusType === 'revoked'
                        ? 'bg-gold/15 border border-gold/35'
                        : 'bg-terracotta/10 border border-terracotta/30'
                    }`}
                  >
                    {result.valid ? (
                      <CheckCircle className="w-7 h-7 text-success flex-shrink-0" />
                    ) : result.statusType === 'revoked' ? (
                      <AlertCircle className="w-7 h-7 text-gold-ink flex-shrink-0" />
                    ) : (
                      <XCircle className="w-7 h-7 text-terracotta flex-shrink-0" />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <div
                          className={`font-display font-bold text-xl tracking-wide uppercase ${
                            result.valid
                              ? 'text-success'
                              : result.statusType === 'revoked'
                              ? 'text-gold-ink'
                              : 'text-terracotta-dark'
                          }`}
                        >
                          {result.valid
                            ? result.verificationKind === 'student'
                              ? 'VERIFIED STUDENT & GOODS'
                              : 'VALID TEAM PASS'
                            : result.statusType === 'revoked'
                            ? 'CREDENTIAL REVOKED'
                            : 'INVALID / MISMATCH'}
                        </div>
                        {result.valid && (
                          <span
                            className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                              result.alreadyCheckedIn
                                ? 'bg-gold/15 text-gold-ink border-gold/40'
                                : 'bg-success/15 text-success border-success/35'
                            }`}
                          >
                            {result.verificationKind === 'student'
                              ? result.goodsDelivered
                                ? 'Goods Delivered'
                                : 'Cross-Match OK'
                              : result.alreadyCheckedIn
                              ? 'Already Checked In'
                              : 'Check-In Recorded'}
                          </span>
                        )}
                      </div>
                      <div className="text-charcoal text-xs mt-0.5">{result.message}</div>
                      {result.valid && result.checkedInAt && (
                        <div className="text-[11px] text-charcoal-muted mt-1">
                          {result.verificationKind === 'student' ? 'Delivered' : 'Arrived'}:{' '}
                          {formatDateTime(result.checkedInAt)}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* ── Student Profile + Purchased Goods Cross-Match View ── */}
                  {result.verificationKind === 'student' && result.student && (
                    <div className="space-y-4">
                      {result.crossMatch && (
                        <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
                          {[
                            { label: 'Profile Match', ok: result.crossMatch.profileMatch },
                            { label: 'SHA-256 Hash', ok: result.crossMatch.hashMatch },
                            { label: 'Goods Match', ok: result.crossMatch.goodsMatch },
                          ].map((chk) => (
                            <div
                              key={chk.label}
                              className={`p-2 rounded-xl border font-semibold ${
                                chk.ok
                                  ? 'bg-success/10 border-success/30 text-success'
                                  : 'bg-terracotta/10 border-terracotta/30 text-terracotta-dark'
                              }`}
                            >
                              <div className="flex items-center justify-center gap-1">
                                <ShieldCheck className="w-3.5 h-3.5" />
                                {chk.ok ? 'MATCH' : 'FAIL'}
                              </div>
                              <div className="text-[10px] opacity-85 mt-0.5">{chk.label}</div>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Structured Student Details */}
                      <div className="rounded-xl bg-cream border border-stone overflow-hidden">
                        <div className="px-3.5 py-2 bg-forest text-cream text-[11px] font-bold uppercase tracking-wider flex items-center justify-between">
                          <span>Participant Identity</span>
                          <span className="text-gold font-mono">{result.student.rollNumber}</span>
                        </div>
                        <div className="divide-y divide-stone/70 text-xs">
                          <div className="flex items-center justify-between gap-3 px-3.5 py-2">
                            <span className="text-charcoal-muted">Full Name</span>
                            <span className="font-semibold text-forest text-right truncate">
                              {result.student.name}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-3 px-3.5 py-2">
                            <span className="text-charcoal-muted">Academic</span>
                            <span className="font-medium text-charcoal text-right truncate">
                              {formatStudentAcademic(result.student)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-3 px-3.5 py-2">
                            <span className="text-charcoal-muted">Priority Sport</span>
                            <span className="font-semibold text-forest text-right truncate">
                              {getSportName(result.student.selectedSport, sports)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-3 px-3.5 py-2">
                            <span className="text-charcoal-muted">Squad</span>
                            <span className="font-medium text-charcoal text-right truncate">
                              {result.team
                                ? `${result.team.name} (${result.team.code})`
                                : 'Solo / Unassigned'}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-3 px-3.5 py-2">
                            <span className="text-charcoal-muted">Mobile</span>
                            <span className="font-mono text-charcoal text-right">
                              {result.student.mobile}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-3 px-3.5 py-2">
                            <span className="text-charcoal-muted">Email</span>
                            <span className="text-charcoal text-right truncate">
                              {result.student.email}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Structured Purchased Goods Table */}
                      {result.purchasedGoods && result.purchasedGoods.length > 0 && (
                        <div className="rounded-xl bg-cream border border-stone overflow-hidden">
                          <div className="px-3.5 py-2 bg-stone/40 border-b border-stone flex items-center justify-between gap-2">
                            <span className="text-forest font-bold text-[11px] uppercase tracking-wider flex items-center gap-1.5">
                              <ShoppingBag className="w-3.5 h-3.5 text-gold-ink" /> Ordered Goods Breakdown
                            </span>
                            {result.purchaseRef && (
                              <span className="font-mono text-[10px] font-semibold text-forest bg-cream px-2 py-0.5 rounded border border-stone">
                                Ref: {result.purchaseRef}
                              </span>
                            )}
                          </div>
                          <div className="grid grid-cols-[1fr_auto_auto] gap-2 px-3.5 py-1.5 bg-cream-surface border-b border-stone text-[10px] font-bold uppercase tracking-wider text-charcoal-muted">
                            <span>Item</span>
                            <span className="text-center">Option</span>
                            <span className="text-right">Qty</span>
                          </div>
                          <div className="divide-y divide-stone/60">
                            {result.purchasedGoods.map((item) => (
                              <div
                                key={`${item.id}-${item.variant}`}
                                className="grid grid-cols-[1fr_auto_auto] items-center gap-2 px-3.5 py-2 text-xs"
                              >
                                <span className="font-semibold text-charcoal truncate">{item.name}</span>
                                <span className="px-2 py-0.5 rounded bg-stone/45 text-[11px] font-medium text-charcoal text-center">
                                  {item.variant || 'Standard'}
                                </span>
                                <span className="font-mono font-bold text-forest text-right min-w-[28px]">
                                  ×{item.quantity}
                                </span>
                              </div>
                            ))}
                          </div>
                          <div className="px-3.5 py-2 bg-cream-surface border-t border-stone flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <span className="font-semibold text-charcoal-muted">
                              Total:{' '}
                              <strong className="text-forest">
                                {result.purchasedGoods.reduce((s, g) => s + g.quantity, 0)} unit(s)
                              </strong>{' '}
                              across {result.purchasedGoods.length} item(s)
                            </span>
                            <span
                              className={`font-bold ${
                                result.goodsDelivered ? 'text-success' : 'text-gold-ink'
                              }`}
                            >
                              {result.goodsDelivered ? 'Handed Over' : 'Pending Handover'}
                            </span>
                          </div>
                        </div>
                      )}

                      {result.valid && result.credentialId && (
                        <button
                          type="button"
                          disabled={deliveringGoods || result.goodsDelivered}
                          onClick={() => handleConfirmStudentGoods(result.credentialId!)}
                          className={`w-full py-2.5 text-xs font-bold rounded-xl border transition-colors flex items-center justify-center gap-2 ${
                            result.goodsDelivered
                              ? 'bg-success/15 border-success/40 text-success cursor-default'
                              : 'bg-gold hover:bg-[#d6ab56] text-forest-deep border-gold shadow-sm'
                          }`}
                        >
                          {deliveringGoods ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <CheckCircle className="w-4 h-4" />
                          )}
                          {result.goodsDelivered
                            ? `Goods Handed Over (${result.deliveredAt ? formatDateTime(result.deliveredAt) : 'Verified'})`
                            : 'Confirm Purchased Goods Handover'}
                        </button>
                      )}
                    </div>
                  )}

                  {result.verificationKind !== 'student' && result.team && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-2 gap-2.5 text-sm">
                        <div className="p-3 bg-cream border border-stone rounded-xl">
                          <div className="text-[10px] text-charcoal-muted uppercase">Team Name</div>
                          <div className="text-charcoal font-semibold truncate">{result.team.name}</div>
                        </div>
                        <div className="p-3 bg-cream border border-stone rounded-xl">
                          <div className="text-[10px] text-charcoal-muted uppercase">Sport</div>
                          <div className="text-forest font-semibold truncate">
                            {getSportName(result.team.sportId, sports)}
                          </div>
                        </div>
                        <div className="p-3 bg-cream border border-stone rounded-xl">
                          <div className="text-[10px] text-charcoal-muted uppercase">Team Code</div>
                          <div className="text-gold-ink font-mono font-bold">{result.team.code}</div>
                        </div>
                        <div className="p-3 bg-cream border border-stone rounded-xl">
                          <div className="text-[10px] text-charcoal-muted uppercase">Completion</div>
                          <div className="text-charcoal font-semibold capitalize">
                            {result.team.status} ({result.team.memberCount}/{result.team.capacity})
                          </div>
                        </div>
                      </div>

                      {result.valid && (
                        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-cream border border-stone text-xs">
                          <span className="text-charcoal-muted">
                            {result.team.checkedIn
                              ? 'Counted in Teams Came turnout'
                              : 'Not counted in Teams Came yet'}
                          </span>
                          <button
                            type="button"
                            disabled={busyTeamId === result.team.id}
                            onClick={() => handleToggleCheckIn(result.team!, !result.team?.checkedIn)}
                            className="text-xs font-semibold text-forest hover:text-gold-ink transition-colors disabled:opacity-50"
                          >
                            {busyTeamId === result.team.id
                              ? 'Updating...'
                              : result.team.checkedIn
                              ? 'Undo Check-In'
                              : 'Mark Checked In'}
                          </button>
                        </div>
                      )}

                      {result.valid && result.members && result.members.length > 0 && (
                        <div>
                          <div className="flex items-center gap-2 mb-2.5">
                            <Users className="w-4 h-4 text-forest" />
                            <span className="text-forest font-semibold text-xs uppercase tracking-wider">
                              Verified Roster ({result.members.length})
                            </span>
                          </div>
                          <div className="space-y-2">
                            {result.members.map((m, i) => (
                              <div
                                key={m.uid}
                                className="flex items-center gap-3 p-2.5 bg-cream border border-stone rounded-xl"
                              >
                                <div className="w-7 h-7 bg-forest/10 rounded-full flex items-center justify-center text-xs font-bold text-forest flex-shrink-0">
                                  {i + 1}
                                </div>
                                <div className="flex-1 min-w-0">
                                  <div className="text-charcoal text-xs font-semibold flex items-center gap-1.5">
                                    <span className="truncate">{m.name}</span>
                                    {m.uid === result.team?.leaderId && (
                                      <Crown className="w-3.5 h-3.5 text-gold-ink flex-shrink-0" />
                                    )}
                                  </div>
                                  <div className="text-charcoal-muted text-[11px] truncate">
                                    {formatStudentAcademic(m)} · {m.rollNumber} · {m.mobile}
                                  </div>
                                  {m.purchasedGoods && m.purchasedGoods.length > 0 && (
                                    <div className="text-[10px] text-forest font-medium truncate mt-0.5">
                                      Goods: {formatGoodsSummary(m.purchasedGoods)}
                                    </div>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={startCamera}
                    className="btn-primary w-full mt-5 py-2.5 text-sm"
                  >
                    <Camera className="w-4 h-4" /> {result.valid ? 'Scan Next Team' : 'Scan Again'}
                  </button>
                  </motion.div>
                </div>
              ) : (
                <div className="rounded-2xl">
                  <div className="card text-center py-12">
                    <QrCode className="w-12 h-12 text-charcoal-muted/45 mx-auto mb-3" />
                    <div className="text-forest font-semibold">Awaiting Scan</div>
                    <p className="text-charcoal-muted text-xs mt-1 max-w-xs mx-auto">
                      Verified team details and member rosters will appear here instantly after scanning.
                    </p>
                  </div>
                </div>
              )}
            </AnimatePresence>

            {/* Team Arrival Breakdown List */}
            <div className="card space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-forest font-semibold text-sm flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-success" />
                  Team Arrival List ({attendance.cameCount}/{attendance.totalTeams})
                </h3>
                <span className="text-[11px] text-charcoal-muted">
                  {attendance.arrivalPct}% checked in
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-cream border border-stone">
                <button
                  type="button"
                  onClick={() => setArrivalTab('came')}
                  className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition-all ${
                    arrivalTab === 'came'
                      ? 'bg-success/15 text-success border border-success/35'
                      : 'text-charcoal-muted hover:text-charcoal'
                  }`}
                >
                  Came ({attendance.cameCount})
                </button>
                <button
                  type="button"
                  onClick={() => setArrivalTab('waiting')}
                  className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition-all ${
                    arrivalTab === 'waiting'
                      ? 'bg-gold/15 text-gold-ink border border-gold/40'
                      : 'text-charcoal-muted hover:text-charcoal'
                  }`}
                >
                  Waiting ({attendance.waitingCount})
                </button>
                <button
                  type="button"
                  onClick={() => setArrivalTab('all')}
                  className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition-all ${
                    arrivalTab === 'all'
                      ? 'bg-forest/15 text-forest border border-forest/35'
                      : 'text-charcoal-muted hover:text-charcoal'
                  }`}
                >
                  All ({attendance.totalTeams})
                </button>
              </div>

              <StructuredSearchInput
                value={teamSearch}
                onChange={setTeamSearch}
                placeholder="Search team name, UBA-code, or sport..."
                ariaLabel="Search checked-in or waiting teams"
                compact
              />

              {loadingTeams ? (
                <div className="py-6 flex items-center justify-center gap-2 text-xs text-charcoal-muted">
                  <Loader2 className="w-4 h-4 animate-spin text-forest" />
                  Loading live teams...
                </div>
              ) : filteredArrivalList.length === 0 ? (
                <div className="text-xs text-charcoal-muted py-5 text-center">
                  {arrivalTab === 'came'
                    ? 'No teams have checked in yet.'
                    : arrivalTab === 'waiting'
                    ? 'All matching teams have arrived!'
                    : 'No matching active teams found.'}
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredArrivalList.slice(0, 15).map((team) => (
                    <div
                      key={team.id}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-cream border border-stone text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-charcoal font-medium truncate flex items-center gap-1.5">
                          <span className="truncate">{team.name}</span>
                          {team.checkedIn ? (
                            <span className="badge badge-green text-[10px]">Came</span>
                          ) : team.status === 'full' ? (
                            <span className="badge badge-gold text-[10px]">QR Ready</span>
                          ) : (
                            <span className="badge badge-stone text-[10px]">
                              {team.memberCount}/{team.capacity}
                            </span>
                          )}
                        </div>
                        <div className="text-charcoal-muted text-[11px] truncate">
                          {getSportName(team.sportId, sports)} · {team.code}
                          {team.checkedIn && team.checkedInAt
                            ? ` · ${formatDateTime(team.checkedInAt)}`
                            : ''}
                        </div>
                      </div>

                      {team.checkedIn ? (
                        <button
                          type="button"
                          disabled={busyTeamId === team.id}
                          onClick={() => handleToggleCheckIn(team, false)}
                          className="text-[11px] font-semibold px-2.5 py-1 rounded-lg border border-stone-dark/70 text-charcoal-muted hover:text-charcoal hover:bg-stone/35 disabled:opacity-50 flex-shrink-0"
                        >
                          Undo
                        </button>
                      ) : team.status === 'full' ? (
                        <button
                          type="button"
                          disabled={busyTeamId === team.id}
                          onClick={() => handleToggleCheckIn(team, true)}
                          className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-success/10 border border-success/35 text-success hover:bg-success/20 disabled:opacity-50 flex-shrink-0"
                        >
                          Check In
                        </button>
                      ) : (
                        <span className="text-[10px] text-charcoal-muted flex-shrink-0">Incomplete</span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Session Scan History */}
            <div className="card">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-forest font-semibold text-sm flex items-center gap-2">
                  <Clock className="w-4 h-4 text-gold-ink" /> Recent Verifications
                </h3>
                <span className="text-xs text-charcoal-muted">{history.length} scans</span>
              </div>
              {history.length === 0 ? (
                <div className="text-xs text-charcoal-muted py-4 text-center">
                  No scans recorded in this session yet
                </div>
              ) : (
                <div className="space-y-2">
                  {history.slice(0, 12).map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-cream border border-stone text-xs"
                    >
                      <div className="min-w-0">
                        <div className="text-charcoal font-medium truncate">
                          {item.teamName}
                          {item.valid && item.alreadyCheckedIn ? (
                            <span className="ml-1.5 text-[10px] text-gold-ink">(repeat)</span>
                          ) : null}
                        </div>
                        <div className="text-charcoal-muted text-[11px] truncate">
                          {item.teamCode} · {formatDateTime(item.scannedAt)}
                        </div>
                      </div>
                      <span
                        className={`badge ${
                          item.valid
                            ? 'badge-green'
                            : item.statusType === 'revoked'
                            ? 'badge-gold'
                            : 'badge-terracotta'
                        }`}
                      >
                        {item.statusType}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}
