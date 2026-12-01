import React, { useEffect, useRef, useState, useCallback } from 'react';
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
} from 'lucide-react';
import AdminLayout from '../../components/layout/AdminLayout';
import ArenaBackdrop3D from '../../components/three/ArenaBackdrop3D';
import Tilt3DCard from '../../components/ui/Tilt3DCard';
import { verifyQRToken } from '../../lib/firestore';
import { useAppStore, type TeamData, type StudentProfile } from '../../store/appStore';
import { formatDateTime, formatStudentAcademic, getSportName } from '../../utils/helpers';
import toast from 'react-hot-toast';

interface VerificationResult {
  valid: boolean;
  statusType: 'valid' | 'revoked' | 'invalid';
  team?: TeamData;
  members?: StudentProfile[];
  credentialId?: string;
  issuedAt?: Date;
  message: string;
}

interface ScanHistoryItem {
  id: string;
  scannedAt: Date;
  valid: boolean;
  statusType: 'valid' | 'revoked' | 'invalid';
  teamName: string;
  teamCode: string;
  message: string;
}

type ScanStatus = 'idle' | 'starting' | 'scanning' | 'processing' | 'done' | 'error';

export default function AdminQRScanner() {
  const { user, sports } = useAppStore();
  const videoRef = useRef<HTMLVideoElement>(null);
  const scannerRef = useRef<QrScanner | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const processingLockRef = useRef(false);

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
    setHistory((prev) => [
      {
        id: `${Date.now()}-${Math.random()}`,
        scannedAt: new Date(),
        valid: res.valid,
        statusType: res.statusType,
        teamName: res.team?.name || 'Unknown Credential',
        teamCode: res.team?.code || raw.slice(0, 14),
        message: res.message,
      },
      ...prev.slice(0, 9),
    ]);
  }, []);

  const verifierUid = user?.uid;

  const processQRData = useCallback(
    async (rawData: string) => {
      if (processingLockRef.current) return;
      processingLockRef.current = true;
      setStatus('processing');
      try {
        const verification = await verifyQRToken(rawData, verifierUid);
        recordScanResult(verification, rawData);
        if (verification.valid) {
          toast.success(`Verified: ${verification.team?.name}`);
        } else {
          toast.error(verification.message);
        }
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
    [verifierUid, recordScanResult, stopCamera]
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

      try {
        const hasCam = await QrScanner.hasCamera().catch(() => true);
        if (!hasCam) {
          throw new Error('No camera device found on this phone or laptop.');
        }

        // Ensure video attributes are configured before QrScanner attaches stream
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
            preferredCamera: targetCamera,
            highlightScanRegion: false,
            highlightCodeOutline: false,
            maxScansPerSecond: 8,
            returnDetailedScanResult: true,
          }
        );

        scanner.setInversionMode('both');
        scannerRef.current = scanner;
        await scanner.start();

        // Explicitly ensure mobile Chrome/Safari plays the unhidden video track cleanly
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
      const verification = await verifyQRToken(manualInput.trim(), user?.uid);
      recordScanResult(verification, manualInput.trim());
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
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 bg-orange/15 border border-orange/35 rounded-xl flex items-center justify-center flex-shrink-0">
              <QrCode className="w-6 h-6 text-orange" />
            </div>
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-white uppercase">
                Team QR Verification Scanner
              </h1>
              <p className="text-gray-cool text-sm">
                Scan team QR passes, upload pass screenshots, or verify by credential ID / team code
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

        <div className="grid lg:grid-cols-12 gap-6">
          {/* Left Column: Live Camera Scanner + Manual Input */}
          <div className="lg:col-span-7 space-y-6">
            <div className="card p-4 sm:p-5">
              <div className="relative bg-navy rounded-2xl overflow-hidden border border-white/10 aspect-square sm:aspect-[4/3] max-h-[420px] w-full">
                {/* Keep video element continuously rendered in layout so mobile browsers never freeze black frames */}
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="block w-full h-full object-cover"
                />

                {!cameraActive && status !== 'processing' && (
                  <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-midnight/95 p-6 text-center overflow-hidden">
                    <ArenaBackdrop3D variant="subtle" accent="emerald" />
                    <div className="relative z-10 flex flex-col items-center">
                      {status === 'starting' ? (
                        <>
                          <Loader2 className="w-11 h-11 text-orange animate-spin mb-3" />
                          <div className="text-white font-semibold">Starting Camera...</div>
                          <p className="text-gray-cool text-xs mt-1">Allow camera permission if prompted</p>
                        </>
                      ) : status === 'error' && cameraError ? (
                        <>
                          <AlertCircle className="w-12 h-12 text-amber mb-3" />
                          <div className="text-amber font-semibold mb-1.5">Camera Unavailable</div>
                          <p className="text-gray-cool text-sm max-w-sm">{cameraError}</p>
                        </>
                      ) : (
                        <>
                          <div className="w-20 h-20 rounded-2xl bg-orange/15 border border-orange/35 flex items-center justify-center mb-4 shadow-lg shadow-orange/15">
                            <QrCode className="w-10 h-10 text-orange" />
                          </div>
                          <div className="text-white font-semibold">Ready to Scan Team QR Pass</div>
                          <p className="text-gray-cool text-xs mt-1 max-w-xs">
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
                      <div className="absolute top-0 left-0 w-9 h-9 border-t-4 border-l-4 border-emerald rounded-tl-xl" />
                      <div className="absolute top-0 right-0 w-9 h-9 border-t-4 border-r-4 border-emerald rounded-tr-xl" />
                      <div className="absolute bottom-0 left-0 w-9 h-9 border-b-4 border-l-4 border-emerald rounded-bl-xl" />
                      <div className="absolute bottom-0 right-0 w-9 h-9 border-b-4 border-r-4 border-emerald rounded-br-xl" />
                      <div className="scanner-line" />
                    </div>
                    <div className="absolute top-3 left-1/2 -translate-x-1/2 bg-navy/85 border border-emerald/40 rounded-full px-3.5 py-1 flex items-center gap-2 backdrop-blur-md">
                      <span className="w-2 h-2 bg-emerald rounded-full animate-pulse" />
                      <span className="text-xs font-semibold text-white">Scanning QR...</span>
                    </div>
                  </div>
                )}

                {status === 'processing' && (
                  <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-navy/90 backdrop-blur-sm">
                    <Loader2 className="w-12 h-12 text-orange animate-spin mb-3" />
                    <div className="text-white font-semibold">Verifying with Backend...</div>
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
                      className="btn-ghost flex-1 py-2.5 text-sm border border-white/15"
                    >
                      <XCircle className="w-4 h-4" /> Stop Camera
                    </button>
                    <button
                      type="button"
                      onClick={switchCamera}
                      className="btn-ghost py-2.5 px-3.5 border border-white/15"
                      title="Switch camera lens"
                    >
                      <RotateCcw className="w-4 h-4" />
                    </button>
                    {hasTorch && (
                      <button
                        type="button"
                        onClick={toggleTorch}
                        className={`btn-ghost py-2.5 px-3.5 border ${
                          torchOn ? 'border-amber text-amber bg-amber/10' : 'border-white/15'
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
              <h2 className="text-white font-semibold text-base mb-1.5 flex items-center gap-2">
                <Shield className="w-4 h-4 text-orange" />
                Manual Credential / Team Code Check
              </h2>
              <p className="text-gray-cool text-xs mb-4">
                Enter a QR credential ID, raw QR JSON payload, or Team Code (e.g. UBA-XXXXXX).
              </p>
              <form onSubmit={handleManualVerify} className="flex flex-col sm:flex-row gap-3">
                <input
                  value={manualInput}
                  onChange={(e) => setManualInput(e.target.value)}
                  className="input-field flex-1 font-mono text-sm"
                  placeholder="UBA-XXXXXX or Credential ID"
                />
                <button
                  type="submit"
                  disabled={manualLoading || !manualInput.trim()}
                  className="btn-primary px-6 py-3 text-sm whitespace-nowrap"
                >
                  {manualLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Shield className="w-4 h-4" />}
                  Verify Team
                </button>
              </form>
            </div>
          </div>

          {/* Right Column: Live Verification Result + Shift Log */}
          <div className="lg:col-span-5 space-y-6">
            <AnimatePresence mode="wait">
              {result ? (
                <Tilt3DCard
                  key={result.credentialId || result.message}
                  maxTilt={4}
                  glowColor={result.valid ? 'rgba(34, 197, 94, 0.25)' : 'rgba(239, 68, 68, 0.2)'}
                  className="rounded-xl"
                >
                  <motion.div
                    initial={{ opacity: 0, scale: 0.96, y: 12 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    className={`card border-2 ${
                      result.valid
                        ? 'border-emerald/60 bg-emerald/5'
                        : result.statusType === 'revoked'
                        ? 'border-amber/60 bg-amber/5'
                        : 'border-red-500/60 bg-red-500/5'
                    }`}
                  >
                  <div
                    className={`flex items-center gap-3 p-4 rounded-xl mb-5 ${
                      result.valid
                        ? 'bg-emerald/20'
                        : result.statusType === 'revoked'
                        ? 'bg-amber/20'
                        : 'bg-red-500/20'
                    }`}
                  >
                    {result.valid ? (
                      <CheckCircle className="w-7 h-7 text-emerald flex-shrink-0" />
                    ) : result.statusType === 'revoked' ? (
                      <AlertCircle className="w-7 h-7 text-amber flex-shrink-0" />
                    ) : (
                      <XCircle className="w-7 h-7 text-red-400 flex-shrink-0" />
                    )}
                    <div>
                      <div
                        className={`font-display font-bold text-xl tracking-wide uppercase ${
                          result.valid
                            ? 'text-emerald'
                            : result.statusType === 'revoked'
                            ? 'text-amber'
                            : 'text-red-400'
                        }`}
                      >
                        {result.valid
                          ? 'VALID TEAM PASS'
                          : result.statusType === 'revoked'
                          ? 'CREDENTIAL REVOKED'
                          : 'INVALID CREDENTIAL'}
                      </div>
                      <div className="text-white/85 text-xs mt-0.5">{result.message}</div>
                    </div>
                  </div>

                  {result.team && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-2 gap-2.5 text-sm">
                        <div className="p-3 bg-navy/80 border border-white/10 rounded-xl">
                          <div className="text-[10px] text-gray-cool uppercase">Team Name</div>
                          <div className="text-white font-semibold truncate">{result.team.name}</div>
                        </div>
                        <div className="p-3 bg-navy/80 border border-white/10 rounded-xl">
                          <div className="text-[10px] text-gray-cool uppercase">Sport</div>
                          <div className="text-orange font-semibold truncate">
                            {getSportName(result.team.sportId, sports)}
                          </div>
                        </div>
                        <div className="p-3 bg-navy/80 border border-white/10 rounded-xl">
                          <div className="text-[10px] text-gray-cool uppercase">Team Code</div>
                          <div className="text-amber font-mono font-bold">{result.team.code}</div>
                        </div>
                        <div className="p-3 bg-navy/80 border border-white/10 rounded-xl">
                          <div className="text-[10px] text-gray-cool uppercase">Completion</div>
                          <div className="text-white font-semibold capitalize">
                            {result.team.status} ({result.team.memberCount}/{result.team.capacity})
                          </div>
                        </div>
                      </div>

                      {result.valid && result.members && result.members.length > 0 && (
                        <div>
                          <div className="flex items-center gap-2 mb-2.5">
                            <Users className="w-4 h-4 text-orange" />
                            <span className="text-white font-semibold text-xs uppercase tracking-wider">
                              Verified Roster ({result.members.length})
                            </span>
                          </div>
                          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                            {result.members.map((m, i) => (
                              <div
                                key={m.uid}
                                className="flex items-center gap-3 p-2.5 bg-navy/75 border border-white/10 rounded-xl"
                              >
                                <div className="w-7 h-7 bg-orange/20 rounded-full flex items-center justify-center text-xs font-bold text-orange flex-shrink-0">
                                  {i + 1}
                                </div>
                                <div className="flex-1 min-w-0">
                                  <div className="text-white text-xs font-semibold flex items-center gap-1.5">
                                    <span className="truncate">{m.name}</span>
                                    {m.uid === result.team?.leaderId && (
                                      <Crown className="w-3.5 h-3.5 text-amber flex-shrink-0" />
                                    )}
                                  </div>
                                  <div className="text-gray-cool text-[11px] truncate">
                                    {formatStudentAcademic(m)} · {m.rollNumber} · {m.mobile}
                                  </div>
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
                    className={`btn-primary w-full mt-5 py-2.5 text-sm ${
                      result.valid ? 'bg-emerald hover:bg-emerald/90' : ''
                    }`}
                  >
                    <Camera className="w-4 h-4" /> {result.valid ? 'Scan Next Team' : 'Scan Again'}
                  </button>
                  </motion.div>
                </Tilt3DCard>
              ) : (
                <Tilt3DCard maxTilt={4} className="rounded-xl">
                  <div className="card text-center py-12">
                    <QrCode className="w-12 h-12 text-gray-cool/40 mx-auto mb-3" />
                    <div className="text-white font-semibold">Awaiting Scan</div>
                    <p className="text-gray-cool text-xs mt-1 max-w-xs mx-auto">
                      Verified team details and member rosters will appear here instantly after scanning.
                    </p>
                  </div>
                </Tilt3DCard>
              )}
            </AnimatePresence>

            {/* Session Scan History */}
            <div className="card">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-white font-semibold text-sm flex items-center gap-2">
                  <Clock className="w-4 h-4 text-amber" /> Recent Verifications
                </h3>
                <span className="text-xs text-gray-cool">{history.length} scans</span>
              </div>
              {history.length === 0 ? (
                <div className="text-xs text-gray-cool/70 py-4 text-center">
                  No scans recorded in this session yet
                </div>
              ) : (
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {history.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-navy/70 border border-white/10 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="text-white font-medium truncate">{item.teamName}</div>
                        <div className="text-gray-cool text-[11px] truncate">
                          {item.teamCode} · {formatDateTime(item.scannedAt)}
                        </div>
                      </div>
                      <span
                        className={`badge ${
                          item.valid
                            ? 'badge-green'
                            : item.statusType === 'revoked'
                            ? 'badge-amber'
                            : 'badge-red'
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
