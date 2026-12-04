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
  Shield,
  RotateCcw,
  Upload,
  Zap,
  Clock,
  Utensils,
  UserCheck,
  ShieldCheck,
} from 'lucide-react';
import AdminLayout from '../../components/layout/AdminLayout';
import StructuredSearchInput from '../../components/ui/StructuredSearchInput';
import {
  confirmStudentGoodsDelivery,
  getAllStudents,
  verifyQRToken,
} from '../../lib/firestore';
import { getOfficialSportAllocationSpec } from '../../data/officialSports';
import {
  useAppStore,
  type PurchasedGoodItem,
  type StudentProfile,
  type TeamData,
} from '../../store/appStore';
import { formatDateTime, getSportName } from '../../utils/helpers';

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
  statusType: 'valid' | 'revoked' | 'invalid';
  studentName: string;
  subtitle: string;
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
  const manualVerifyLockRef = useRef(false);
  const deliverLockRef = useRef(false);
  const lastProcessedRef = useRef<{ raw: string; at: number } | null>(null);
  const [deliveringGoods, setDeliveringGoods] = useState(false);

  const [status, setStatus] = useState<ScanStatus>('idle');
  const [result, setResult] = useState<VerificationResult | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [inlineNotice, setInlineNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [manualInput, setManualInput] = useState('');
  const [manualLoading, setManualLoading] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameras, setCameras] = useState<QrScanner.Camera[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string | null>(null);
  const [torchOn, setTorchOn] = useState(false);
  const [hasTorch, setHasTorch] = useState(false);
  const [history, setHistory] = useState<ScanHistoryItem[]>([]);

  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [loadingStudents, setLoadingStudents] = useState(true);
  const [studentsError, setStudentsError] = useState<string | null>(null);
  const [sportFilter, setSportFilter] = useState<string>('all');
  const [studentSearch, setStudentSearch] = useState('');

  const verifierUid = user?.uid;

  const refreshStudents = useCallback(async () => {
    setLoadingStudents(true);
    setStudentsError(null);
    try {
      const res = await getAllStudents(2000, undefined, true);
      setStudents(res.students);
    } catch {
      setStudentsError('Unable to load issued student E-Passes. Tap Refresh to retry.');
    } finally {
      setLoadingStudents(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    getAllStudents(2000, undefined, true)
      .then((res) => {
        if (!active) return;
        setStudents(res.students);
        setStudentsError(null);
      })
      .catch(() => {
        if (active) {
          setStudentsError('Unable to load issued student E-Passes. Tap Refresh to retry.');
        }
      })
      .finally(() => {
        if (active) setLoadingStudents(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const mealStats = useMemo(() => {
    const scoped =
      sportFilter === 'all'
        ? students
        : students.filter((s) => s.selectedSport === sportFilter);
    const issued = scoped.filter((s) => Boolean(s.studentQrCredentialId));
    const delivered = issued.filter((s) => s.goodsDelivered === true);
    const waiting = issued.filter((s) => !s.goodsDelivered);
    const vegIssued = issued.filter((s) =>
      s.purchasedGoods?.some((g) => g.variant === 'Veg' || g.variant === 'Vegetarian')
    ).length;
    const nonVegIssued = issued.filter((s) =>
      s.purchasedGoods?.some((g) => g.variant === 'Non-Veg' || g.variant === 'Non-Vegetarian')
    ).length;
    const pct = issued.length > 0 ? Math.round((delivered.length / issued.length) * 100) : 0;

    return {
      totalStudents: scoped.length,
      issuedCount: issued.length,
      deliveredCount: delivered.length,
      waitingCount: waiting.length,
      vegIssued,
      nonVegIssued,
      pct,
      issued,
    };
  }, [students, sportFilter]);

  const filteredStudentQueue = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    const list = q
      ? mealStats.issued.filter(
          (s) =>
            s.name.toLowerCase().includes(q) ||
            s.email.toLowerCase().includes(q) ||
            (s.mobile || '').includes(q) ||
            getSportName(s.selectedSport, sports).toLowerCase().includes(q)
        )
      : mealStats.issued;
    return list.slice(0, 12);
  }, [mealStats.issued, studentSearch, sports]);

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
    const studentName = res.student?.name || res.team?.name || 'Unknown Credential';
    const subtitle = res.student?.mobile || res.student?.email || res.team?.code || raw.slice(0, 14);
    setHistory((prev) => [
      {
        id: `${Date.now()}-${Math.random()}`,
        scannedAt: new Date(),
        valid: res.valid,
        statusType: res.statusType,
        studentName,
        subtitle,
        alreadyCheckedIn: res.alreadyCheckedIn,
        message: res.message,
      },
      ...prev.slice(0, 9),
    ]);
  }, []);

  const processQRData = useCallback(
    async (rawData: string) => {
      const cleanRaw = String(rawData || '').trim();
      if (!cleanRaw || processingLockRef.current) return;
      const now = Date.now();
      if (
        lastProcessedRef.current &&
        lastProcessedRef.current.raw === cleanRaw &&
        now - lastProcessedRef.current.at < 2500
      ) {
        return;
      }
      lastProcessedRef.current = { raw: cleanRaw, at: now };
      processingLockRef.current = true;
      setStatus('processing');
      setInlineNotice(null);
      try {
        const verification = await verifyQRToken(cleanRaw, verifierUid);
        recordScanResult(verification, cleanRaw);
      } catch (err: unknown) {
        const failRes: VerificationResult = {
          valid: false,
          statusType: 'invalid',
          message:
            err instanceof Error && err.message
              ? err.message
              : 'Verification request failed. Check network connection.',
        };
        recordScanResult(failRes, cleanRaw);
      } finally {
        stopCamera();
        processingLockRef.current = false;
      }
    },
    [verifierUid, recordScanResult, stopCamera]
  );

  const startCameraWithTarget = useCallback(
    async (targetCamera: 'environment' | 'user' | string) => {
      stopCamera();
      processingLockRef.current = false;
      setCameraError(null);
      setResult(null);
      setInlineNotice(null);

      if (typeof window !== 'undefined' && !window.isSecureContext) {
        setCameraError('Live camera scanning requires HTTPS or localhost. Open via HTTPS or upload a QR image below.');
        setStatus('error');
        return;
      }

      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Camera API unavailable in this browser. Use QR image upload or manual Roll Number lookup.');
        setStatus('error');
        return;
      }

      setStatus('starting');
      const videoEl = videoRef.current;
      if (!videoEl) {
        setCameraError('Camera viewport unavailable. Please retry.');
        setStatus('error');
        return;
      }

      try {
        const scanner = new QrScanner(
          videoEl,
          (scanResult) => {
            if (scanResult?.data) {
              void processQRData(scanResult.data);
            }
          },
          {
            preferredCamera: targetCamera,
            maxScansPerSecond: 12,
            highlightScanRegion: true,
            highlightCodeOutline: true,
            returnDetailedScanResult: true,
          }
        );

        scannerRef.current = scanner;
        await scanner.start();

        setCameraActive(true);
        setStatus('scanning');

        try {
          const list = await QrScanner.listCameras(true);
          setCameras(list);
          const torchSupported = await scanner.hasFlash();
          setHasTorch(torchSupported);
        } catch {
          // Optional camera metadata checks
        }
      } catch (err: unknown) {
        stopCamera();
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('notallowed')) {
          setCameraError('Camera permission denied. Allow camera access in browser settings or upload a QR image.');
        } else if (msg.toLowerCase().includes('notfound') || msg.toLowerCase().includes('no camera')) {
          setCameraError('No camera detected on this device. Use Roll Number lookup or upload QR image.');
        } else {
          setCameraError(`Unable to start camera (${msg || 'unknown error'}). Try switching camera or image upload.`);
        }
        setStatus('error');
      }
    },
    [processQRData, stopCamera]
  );

  const startCamera = useCallback(() => {
    void startCameraWithTarget(selectedCameraId || facingMode);
  }, [facingMode, selectedCameraId, startCameraWithTarget]);

  useEffect(() => {
    if (searchParams.get('autostart') === '1') {
      const next = new URLSearchParams(searchParams);
      next.delete('autostart');
      next.delete('t');
      setSearchParams(next, { replace: true });
      const timer = setTimeout(() => startCamera(), 80);
      return () => clearTimeout(timer);
    }
  }, [searchParams, setSearchParams, startCamera]);

  const switchCamera = () => {
    if (cameras.length > 1 && selectedCameraId) {
      const idx = cameras.findIndex((c) => c.id === selectedCameraId);
      const nextCam = cameras[(idx + 1) % cameras.length];
      setSelectedCameraId(nextCam.id);
      void startCameraWithTarget(nextCam.id);
      return;
    }
    const nextMode = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(nextMode);
    setSelectedCameraId(null);
    void startCameraWithTarget(nextMode);
  };

  const toggleTorch = async () => {
    const scanner = scannerRef.current;
    if (!scanner || !hasTorch) return;
    try {
      const next = !torchOn;
      if (next) {
        await scanner.turnFlashOn();
      } else {
        await scanner.turnFlashOff();
      }
      setTorchOn(next);
    } catch {
      setInlineNotice({ type: 'err', text: 'Flashlight not supported on this device.' });
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    stopCamera();
    setStatus('processing');
    setInlineNotice(null);
    try {
      const decoded = await QrScanner.scanImage(file, { returnDetailedScanResult: true });
      if (decoded?.data) {
        await processQRData(decoded.data);
      } else {
        throw new Error('No QR found');
      }
    } catch {
      setResult({
        valid: false,
        statusType: 'invalid',
        message: 'Could not read a valid QR code from that image.',
      });
      setStatus('done');
    }
  };

  const handleManualVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = manualInput.trim();
    if (!clean || manualVerifyLockRef.current || manualLoading) return;
    manualVerifyLockRef.current = true;
    setManualLoading(true);
    setInlineNotice(null);
    try {
      const verification = await verifyQRToken(clean, verifierUid);
      recordScanResult(verification, clean);
    } catch (err: unknown) {
      setResult({
        valid: false,
        statusType: 'invalid',
        message:
          err instanceof Error && err.message
            ? err.message
            : 'Manual verification failed. Check your connection and retry.',
      });
      setStatus('done');
    } finally {
      manualVerifyLockRef.current = false;
      setManualLoading(false);
    }
  };

  const handleConfirmStudentGoods = async (credId: string) => {
    if (!verifierUid || deliverLockRef.current || deliveringGoods) return;
    deliverLockRef.current = true;
    setDeliveringGoods(true);
    setInlineNotice(null);
    try {
      const { deliveredAt, alreadyDelivered } = await confirmStudentGoodsDelivery(credId, verifierUid);
      setResult((prev) =>
        prev && prev.credentialId === credId
          ? {
              ...prev,
              goodsDelivered: true,
              deliveredAt,
              alreadyCheckedIn: true,
              message: alreadyDelivered
                ? `Meal Pass was already marked delivered earlier for ${prev.student?.name}.`
                : `Cross-match confirmed & Meal Pass marked delivered for ${prev.student?.name}.`,
            }
          : prev
      );
      setInlineNotice({
        type: 'ok',
        text: alreadyDelivered
          ? 'Already handed over earlier (not double-counted).'
          : 'Meal handover verified and recorded.',
      });
      void refreshStudents();
    } catch (err: unknown) {
      setInlineNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to mark meal delivered.',
      });
    } finally {
      deliverLockRef.current = false;
      setDeliveringGoods(false);
    }
  };

  const resetScanner = () => {
    setResult(null);
    setManualInput('');
    setCameraError(null);
    setInlineNotice(null);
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
                Virtual E-Pass &amp; Meal QR Scanner
              </h1>
              <p className="text-charcoal-muted text-sm">
                Scan Participant Virtual E-Passes or Qualifying Team Passes (RETRO-XXXXXX), verify Meal / Kit handovers, or look up by Mobile Number / Email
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

        {/* Live Meal & E-Pass Delivery Counter */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="card border border-stone bg-cream-elevated space-y-4"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-success mb-1">
                <span className="w-2 h-2 rounded-full bg-success animate-pulse" />
                Live Meal &amp; E-Pass Counter
              </div>
              <div className="flex flex-wrap items-baseline gap-2.5">
                <span className="font-display text-3xl sm:text-4xl font-bold text-forest tracking-tight">
                  {mealStats.deliveredCount}{' '}
                  <span className="text-charcoal-muted text-xl sm:text-2xl font-semibold">
                    / {mealStats.issuedCount}
                  </span>
                </span>
                <span className="text-sm sm:text-base font-semibold text-charcoal">
                  Meals Delivered
                </span>
                <span className="badge badge-green text-xs">{mealStats.pct}% Served</span>
              </div>
              <p className="text-xs text-charcoal-muted mt-1">
                {loadingStudents
                  ? 'Syncing live student E-Passes...'
                  : `${mealStats.vegIssued} Veg · ${mealStats.nonVegIssued} Non-Veg · ${mealStats.waitingCount} awaiting handover`}
              </p>
            </div>

            <div className="w-full md:w-72">
              <label className="block text-[11px] uppercase tracking-wider text-charcoal-muted font-semibold mb-1">
                Filter by Sport
              </label>
              <select
                value={sportFilter}
                onChange={(e) => setSportFilter(e.target.value)}
                className="input-field py-2 text-xs"
                aria-label="Filter E-Passes by sport"
              >
                <option value="all">All Sports ({students.length} students)</option>
                {sports.map((sp) => (
                  <option key={sp.id} value={sp.id}>
                    {sp.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="w-full h-2.5 rounded-full bg-stone/60 border border-stone-dark/40 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-success via-forest to-gold transition-all duration-500"
              style={{ width: `${mealStats.pct}%` }}
            />
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
            <div className="p-3 rounded-xl bg-success/10 border border-success/25">
              <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-success font-semibold">
                <span>Delivered</span>
                <UserCheck className="w-3.5 h-3.5" />
              </div>
              <div className="font-display text-2xl font-bold text-charcoal mt-1">
                {mealStats.deliveredCount}
              </div>
              <div className="text-[11px] text-charcoal-muted mt-0.5">
                Verified at counter
              </div>
            </div>

            <div className="p-3 rounded-xl bg-cream border border-stone">
              <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-forest font-semibold">
                <span>QR Active</span>
                <QrCode className="w-3.5 h-3.5 text-forest" />
              </div>
              <div className="font-display text-2xl font-bold text-charcoal mt-1">
                {mealStats.issuedCount}
              </div>
              <div className="text-[11px] text-charcoal-muted mt-0.5">
                Out of {mealStats.totalStudents} students
              </div>
            </div>

            <div className="p-3 rounded-xl bg-gold/10 border border-gold/30">
              <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-gold-ink font-semibold">
                <span>Veg Meals</span>
                <Utensils className="w-3.5 h-3.5" />
              </div>
              <div className="font-display text-2xl font-bold text-charcoal mt-1">
                {mealStats.vegIssued}
              </div>
              <div className="text-[11px] text-charcoal-muted mt-0.5">Active Veg passes</div>
            </div>

            <div className="p-3 rounded-xl bg-forest/10 border border-forest/25">
              <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-forest font-semibold">
                <span>Non-Veg Meals</span>
                <Utensils className="w-3.5 h-3.5" />
              </div>
              <div className="font-display text-2xl font-bold text-charcoal mt-1">
                {mealStats.nonVegIssued}
              </div>
              <div className="text-[11px] text-charcoal-muted mt-0.5">Active Non-Veg passes</div>
            </div>
          </div>
        </motion.div>

        <div className="grid lg:grid-cols-12 gap-6">
          {/* Left Column: Live Camera Scanner + Manual Input */}
          <div className="lg:col-span-7 space-y-6">
            <div className="card p-4 sm:p-5">
              <div className="relative bg-shell-deep rounded-2xl overflow-hidden border border-brand/35 aspect-square sm:aspect-[4/3] max-h-[62dvh] sm:max-h-[420px] w-full shadow-theme-md">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="block w-full h-full object-cover"
                />

                {!cameraActive && status !== 'processing' && (
                  <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-shell-deep/92 p-6 text-center overflow-hidden">
                    <div className="relative z-10 flex flex-col items-center">
                      {status === 'starting' ? (
                        <>
                          <Loader2 className="w-11 h-11 text-brand-light animate-spin mb-3" />
                          <div className="text-[#FFF4E8] font-semibold">Starting Camera...</div>
                          <p className="text-[#FFF4E8]/75 text-xs mt-1">Allow camera permission if prompted</p>
                        </>
                      ) : status === 'error' && cameraError ? (
                        <>
                          <AlertCircle className="w-12 h-12 text-brand-light mb-3" />
                          <div className="text-brand-light font-semibold mb-1.5">Camera Unavailable</div>
                          <p className="text-[#FFF4E8]/80 text-sm max-w-sm">{cameraError}</p>
                        </>
                      ) : (
                        <>
                          <div className="w-20 h-20 rounded-2xl bg-brand/15 border border-brand-light/40 flex items-center justify-center mb-4 shadow-theme-accent">
                            <QrCode className="w-10 h-10 text-brand-light" />
                          </div>
                          <div className="text-[#FFF4E8] font-semibold mb-1.5">Camera Ready</div>
                          <p className="text-[#FFF4E8]/75 text-xs max-w-xs">
                            Start the live camera to scan an individual Participant Virtual E-Pass QR
                          </p>
                        </>
                      )}
                    </div>
                  </div>
                )}

                {cameraActive && status === 'scanning' && (
                  <div className="absolute inset-0 pointer-events-none flex items-center justify-center z-10">
                    <div className="relative w-56 h-56 sm:w-64 sm:h-64">
                      <div className="absolute top-0 left-0 w-9 h-9 border-t-4 border-l-4 border-brand rounded-tl-xl" />
                      <div className="absolute top-0 right-0 w-9 h-9 border-t-4 border-r-4 border-brand rounded-tr-xl" />
                      <div className="absolute bottom-0 left-0 w-9 h-9 border-b-4 border-l-4 border-brand rounded-bl-xl" />
                      <div className="absolute bottom-0 right-0 w-9 h-9 border-b-4 border-r-4 border-brand rounded-br-xl" />
                      <motion.div
                        className="absolute inset-x-3 h-0.5 bg-gradient-to-r from-transparent via-brand to-transparent"
                        animate={{ top: ['10%', '90%', '10%'] }}
                        transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                      />
                    </div>
                  </div>
                )}

                {status === 'processing' && (
                  <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-shell-deep/85 backdrop-blur-sm">
                    <Loader2 className="w-11 h-11 text-brand-light animate-spin mb-3" />
                    <div className="text-[#FFF4E8] font-semibold">Verifying E-Pass...</div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-2.5 mt-4">
                {!cameraActive ? (
                  <button
                    type="button"
                    onClick={startCamera}
                    disabled={status === 'starting'}
                    className="btn-primary flex-1 text-sm py-3"
                  >
                    {status === 'starting' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Camera className="w-4 h-4" />
                    )}
                    {status === 'done' ? 'Scan Next Pass' : 'Start Camera'}
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="btn-destructive flex-1 text-sm py-2.5"
                    >
                      Stop Camera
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
                Manual Participant / Team Code / Credential Lookup
              </h2>
              <p className="text-charcoal-muted text-xs mb-4">
                Enter a 10-digit Mobile Number, Email Address, Team Code (RETRO-XXXXXX), QR credential ID, or raw QR JSON payload.
              </p>
              <form onSubmit={handleManualVerify} className="flex flex-col sm:flex-row gap-3">
                <input
                  value={manualInput}
                  onChange={(e) => setManualInput(e.target.value)}
                  className="input-field flex-1 font-mono text-sm"
                  placeholder="Mobile, Email, RETRO-XXXXXX, Credential ID, or JSON"
                />
                <button
                  type="submit"
                  disabled={manualLoading || !manualInput.trim()}
                  className="btn-primary px-6 py-3 text-sm whitespace-nowrap"
                >
                  {manualLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Shield className="w-4 h-4" />}
                  Verify E-Pass
                </button>
              </form>
            </div>
          </div>

          {/* Right Column: Live Verification Result + Issued Student Queue */}
          <div className="lg:col-span-5 space-y-6">
            {inlineNotice && (
              <div
                role="status"
                className={`p-3 rounded-xl border text-xs font-medium ${
                  inlineNotice.type === 'ok'
                    ? 'bg-success/10 border-success/35 text-success'
                    : 'bg-terracotta/12 border-terracotta/40 text-terracotta-dark'
                }`}
              >
                {inlineNotice.text}
              </div>
            )}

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
                              ? 'VERIFIED E-PASS'
                              : result.statusType === 'revoked'
                              ? 'CREDENTIAL REVOKED'
                              : 'INVALID / MISMATCH'}
                          </div>
                          {result.valid && (
                            <span
                              className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                                result.goodsDelivered
                                  ? 'bg-gold/15 text-gold-ink border-gold/40'
                                  : 'bg-success/15 text-success border-success/35'
                              }`}
                            >
                              {result.goodsDelivered ? 'Meal Delivered' : 'Cross-Match OK'}
                            </span>
                          )}
                        </div>
                        <div className="text-charcoal text-xs mt-0.5">{result.message}</div>
                      </div>
                    </div>

                    {result.verificationKind === 'team' && result.team && (
                      <div className="space-y-4">
                        <div className="rounded-xl bg-cream border border-stone overflow-hidden">
                          <div className="px-3.5 py-2 bg-shell text-[#FFF4E8] text-[11px] font-bold uppercase tracking-wider flex items-center justify-between">
                            <span>Qualifying Team Pass</span>
                            <span className="text-brand-light font-mono">{result.team.code}</span>
                          </div>
                          <div className="divide-y divide-stone/70 text-xs">
                            <div className="flex items-center justify-between gap-3 px-3.5 py-2">
                              <span className="text-charcoal-muted">Team Name</span>
                              <span className="font-semibold text-forest">{result.team.name}</span>
                            </div>
                            <div className="flex items-center justify-between gap-3 px-3.5 py-2">
                              <span className="text-charcoal-muted">Sport</span>
                              <span className="font-semibold text-charcoal">
                                {getSportName(result.team.sportId, sports)}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-3 px-3.5 py-2">
                              <span className="text-charcoal-muted">Roster Size</span>
                              <span className="font-mono font-bold text-forest">
                                {result.team.memberCount}/{result.team.capacity} Members
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-3 px-3.5 py-2">
                              <span className="text-charcoal-muted">Kit Eligibility</span>
                              <span className="font-semibold text-success text-right">
                                {getOfficialSportAllocationSpec(result.team.sportId)?.summary || '1 Team Kit'}
                              </span>
                            </div>
                          </div>
                        </div>

                        {result.members && result.members.length > 0 && (
                          <div className="rounded-xl bg-cream border border-stone overflow-hidden">
                            <div className="px-3.5 py-2 bg-stone/40 border-b border-stone text-[11px] font-bold text-forest uppercase tracking-wider">
                              Verified Roster ({result.members.length})
                            </div>
                            <div className="divide-y divide-stone/60 max-h-52 overflow-y-auto">
                              {result.members.map((m) => (
                                <div key={m.uid} className="flex items-center justify-between px-3.5 py-2 text-xs">
                                  <span className="font-medium text-charcoal truncate">{m.name}</span>
                                  <span className="font-mono text-charcoal-muted text-[11px] flex-shrink-0">
                                    {m.mobile || m.email}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {result.student && (
                      <div className="space-y-4">
                        {result.crossMatch && (
                          <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
                            {[
                              { label: 'Profile Match', ok: result.crossMatch.profileMatch },
                              { label: 'SHA-256 Hash', ok: result.crossMatch.hashMatch },
                              { label: 'Order Match', ok: result.crossMatch.goodsMatch },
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

                        <div className="rounded-xl bg-cream border border-stone overflow-hidden">
                          <div className="px-3.5 py-2 bg-shell text-[#FFF4E8] text-[11px] font-bold uppercase tracking-wider flex items-center justify-between gap-2">
                            <span>Participant Identity</span>
                            <span className="text-brand-light font-mono truncate">{result.student.email}</span>
                          </div>
                          <div className="divide-y divide-stone/70 text-xs">
                            <div className="flex items-center justify-between gap-3 px-3.5 py-2">
                              <span className="text-charcoal-muted">Full Name</span>
                              <span className="font-semibold text-forest text-right truncate">
                                {result.student.name}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-3 px-3.5 py-2">
                              <span className="text-charcoal-muted">Email</span>
                              <span className="font-medium text-charcoal text-right truncate">
                                {result.student.email}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-3 px-3.5 py-2">
                              <span className="text-charcoal-muted">Sport</span>
                              <span className="font-semibold text-forest text-right truncate">
                                {getSportName(result.student.selectedSport, sports)}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-3 px-3.5 py-2">
                              <span className="text-charcoal-muted">Mobile</span>
                              <span className="font-mono text-charcoal text-right">
                                {result.student.mobile || 'Not added'}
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

                        {result.purchasedGoods && result.purchasedGoods.length > 0 && (
                          <div className="rounded-xl bg-cream border border-stone overflow-hidden">
                            <div className="px-3.5 py-2 bg-stone/40 border-b border-stone flex items-center justify-between gap-2">
                              <span className="text-forest font-bold text-[11px] uppercase tracking-wider flex items-center gap-1.5">
                                <Utensils className="w-3.5 h-3.5 text-gold-ink" /> Ordered Meal &amp; Pass
                              </span>
                              {result.purchaseRef && (
                                <span className="font-mono text-[10px] font-semibold text-forest bg-cream px-2 py-0.5 rounded border border-stone">
                                  Ref: {result.purchaseRef}
                                </span>
                              )}
                            </div>
                            <div className="divide-y divide-stone/60">
                              {result.purchasedGoods.map((item) => (
                                <div
                                  key={`${item.id}-${item.variant}`}
                                  className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                                >
                                  <span className="font-semibold text-charcoal truncate">{item.name}</span>
                                  <div className="flex items-center gap-2">
                                    <span className="px-2.5 py-0.5 rounded bg-brand text-white text-[11px] font-bold">
                                      {item.variant || 'Veg'}
                                    </span>
                                    <span className="font-mono font-bold text-forest">
                                      ×{item.quantity}
                                    </span>
                                  </div>
                                </div>
                              ))}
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
                                : 'bg-brand hover:bg-brand-deep text-white shadow-theme-accent'
                            }`}
                          >
                            {deliveringGoods ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <CheckCircle className="w-4 h-4" />
                            )}
                            {result.goodsDelivered
                              ? `Meal Delivered (${result.deliveredAt ? formatDateTime(result.deliveredAt) : 'Verified'})`
                              : 'Confirm Meal Handover'}
                          </button>
                        )}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={startCamera}
                      className="btn-primary w-full mt-5 py-2.5 text-sm"
                    >
                      <Camera className="w-4 h-4" /> {result.valid ? 'Scan Next Student' : 'Scan Again'}
                    </button>
                  </motion.div>
                </div>
              ) : (
                <div className="rounded-2xl">
                  <div className="card text-center py-12">
                    <QrCode className="w-12 h-12 text-charcoal-muted/45 mx-auto mb-3" />
                    <div className="text-forest font-semibold">Awaiting Scan</div>
                    <p className="text-charcoal-muted text-xs mt-1 max-w-xs mx-auto">
                      Verified student details and Meal preferences will appear here immediately after scanning.
                    </p>
                  </div>
                </div>
              )}
            </AnimatePresence>

            {/* Quick Issued Student Queue */}
            <div className="card space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-forest font-semibold text-sm flex items-center gap-2">
                  <Utensils className="w-4 h-4 text-success" />
                  Issued Student E-Passes ({mealStats.issuedCount})
                </h3>
                <button
                  type="button"
                  onClick={() => void refreshStudents()}
                  className="text-[11px] text-forest hover:underline font-semibold"
                >
                  Refresh
                </button>
              </div>

              {studentsError && (
                <div
                  role="alert"
                  className="p-2.5 rounded-xl bg-terracotta/12 border border-terracotta/40 text-terracotta-dark text-xs flex items-center justify-between gap-2"
                >
                  <span>{studentsError}</span>
                  <button
                    type="button"
                    onClick={() => void refreshStudents()}
                    className="font-semibold underline whitespace-nowrap"
                  >
                    Retry
                  </button>
                </div>
              )}

              <StructuredSearchInput
                value={studentSearch}
                onChange={setStudentSearch}
                placeholder="Search student name, roll, or sport..."
                ariaLabel="Search issued E-Passes"
                compact
              />

              {loadingStudents ? (
                <div className="py-4 text-center text-xs text-charcoal-muted">
                  Loading E-Passes...
                </div>
              ) : filteredStudentQueue.length === 0 ? (
                <div className="text-xs text-charcoal-muted py-4 text-center">
                  No issued E-Passes match your filter.
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredStudentQueue.map((st) => (
                    <button
                      key={st.uid}
                      type="button"
                      onClick={() => {
                        const lookupId = st.studentQrCredentialId || st.uid;
                        setManualInput(lookupId);
                        void verifyQRToken(lookupId, verifierUid).then((res) =>
                          recordScanResult(res, lookupId)
                        );
                      }}
                      className="w-full text-left flex items-center justify-between gap-2 p-2.5 rounded-lg bg-cream hover:bg-cream-elevated border border-stone text-xs transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-charcoal font-medium truncate">{st.name}</div>
                        <div className="text-charcoal-muted text-[11px] truncate">
                          {(st.mobile || st.email)} · {getSportName(st.selectedSport, sports)}
                        </div>
                      </div>
                      <span
                        className={`badge flex-shrink-0 ${
                          st.goodsDelivered ? 'badge-green' : 'badge-gold'
                        }`}
                      >
                        {st.goodsDelivered
                          ? 'Delivered'
                          : st.purchasedGoods?.[0]?.variant || 'QR Ready'}
                      </span>
                    </button>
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
                          {item.studentName}
                        </div>
                        <div className="text-charcoal-muted text-[11px] truncate">
                          {item.subtitle} · {formatDateTime(item.scannedAt)}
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
