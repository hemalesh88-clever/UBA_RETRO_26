import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';

// Tracks whether the intro already ran during the current SPA session
let introCompletedThisLoad = false;

export default function IntroOverlay() {
  const shouldShowOnMount =
    typeof window !== 'undefined' &&
    !introCompletedThisLoad &&
    window.location.pathname === '/' &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const [visible, setVisible] = useState(shouldShowOnMount);
  const [fadingOut, setFadingOut] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const dismissedRef = useRef(false);

  const finishIntro = useCallback(() => {
    if (dismissedRef.current) return;
    dismissedRef.current = true;
    introCompletedThisLoad = true;
    setFadingOut(true);

    setTimeout(() => {
      const video = videoRef.current;
      if (video) {
        video.pause();
        video.removeAttribute('src');
        video.load();
      }
      setVisible(false);
    }, 500);
  }, []);

  useEffect(() => {
    if (!visible) return;

    const video = videoRef.current;
    if (!video) {
      finishIntro();
      return;
    }

    // Attempt playback with sound on by default
    video.muted = false;
    video.volume = 1;

    const unlockSound = () => {
      const vid = videoRef.current;
      if (!vid) return;
      vid.muted = false;
      vid.volume = 1;
      vid.play().catch(() => {});
      setAudioBlocked(false);
    };

    const playPromise = video.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        // If browser autoplay policy blocks audio before first gesture, start playback cleanly
        // and immediately unmute on the first click/tap/keypress without blocking the flow.
        video.muted = true;
        setAudioBlocked(true);
        video.play().catch(() => {
          setTimeout(finishIntro, 1800);
        });
        window.addEventListener('pointerdown', unlockSound, { once: true });
        window.addEventListener('keydown', unlockSound, { once: true });
      });
    }

    const hardTimeout = setTimeout(finishIntro, 8000);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') {
        finishIntro();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      clearTimeout(hardTimeout);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', unlockSound);
      window.removeEventListener('keydown', unlockSound);
    };
  }, [visible, finishIntro]);

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-label="UBA Event Intro"
      className={`fixed inset-0 z-[100] flex items-center justify-center overflow-hidden select-none transition-all duration-500 ease-out ${
        fadingOut ? 'opacity-0 scale-[1.03] pointer-events-none' : 'opacity-100 scale-100'
      }`}
      style={{
        background:
          'radial-gradient(circle at center, #1b1c1d 0%, #11151b 55%, #07111F 100%)',
      }}
    >
      {/* Top college badge */}
      <div className="absolute top-4 sm:top-5 left-4 sm:left-6 z-10 pointer-events-none">
        <img
          src="/logos/rit-logo.png"
          alt="Rajalakshmi Institute of Technology"
          className="h-7 sm:h-9 w-auto object-contain opacity-90"
        />
      </div>

      {/* Full-height blended video stage — maximized on laptop while keeping emblem uncropped */}
      <div className="relative w-full h-full flex items-center justify-center">
        <video
          ref={videoRef}
          src="/intro.mp4"
          autoPlay
          playsInline
          preload="metadata"
          onEnded={finishIntro}
          onError={finishIntro}
          className="h-[100dvh] w-auto max-w-full object-contain md:scale-[1.12] transition-transform"
          style={{
            WebkitMaskImage:
              'linear-gradient(to right, transparent 0%, black 12%, black 88%, transparent 100%)',
            maskImage:
              'linear-gradient(to right, transparent 0%, black 12%, black 88%, transparent 100%)',
          }}
        />
      </div>

      {/* Subtle tap-for-sound hint only if browser blocked unmuted autoplay */}
      {audioBlocked && (
        <div className="absolute bottom-7 left-1/2 -translate-x-1/2 z-10 pointer-events-none text-[11px] text-gray-cool/85 bg-black/50 px-3 py-1 rounded-full">
          Tap anywhere for sound
        </div>
      )}

      {/* Skip control */}
      <div className="absolute bottom-6 right-5 sm:bottom-8 sm:right-8 z-10">
        <button
          type="button"
          onClick={finishIntro}
          className="px-5 py-2.5 min-h-[42px] rounded-full bg-orange/90 hover:bg-orange text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-lg shadow-orange/25 transition-colors"
        >
          <span>Skip Intro</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
