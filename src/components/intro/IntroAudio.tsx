import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import introSoundUrl from '../../assets/audio/uba-intro-sound.wav';

interface IntroAudioProps {
  visible: boolean;
  prefersReducedMotion: boolean;
  startTimeRef: MutableRefObject<number>;
}

/**
 * Synchronized intro audio controller backed by the extracted reference sound asset.
 * - Attempts playback when browser autoplay policy allows.
 * - Gracefully handles autoplay rejection without blocking or errors.
 * - Provides accessible Enable Sound / Mute toggle synced to elapsed timeline progress.
 * - Stops and cleans up all audio resources on completion or unmount.
 */
export default function IntroAudio({
  visible,
  prefersReducedMotion,
  startTimeRef,
}: IntroAudioProps) {
  const [soundEnabled, setSoundEnabled] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const soundEnabledRef = useRef(false);
  const hasUserToggledRef = useRef(false);

  const cleanupAudio = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
      audio.src = '';
    }
    audioRef.current = null;
    soundEnabledRef.current = false;
  }, []);

  const ensureAudioElement = useCallback((): HTMLAudioElement | null => {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
    if (!audioRef.current) {
      const audio = new Audio(introSoundUrl);
      audio.preload = 'auto';
      audio.volume = 0.65;
      audioRef.current = audio;
    }
    return audioRef.current;
  }, []);

  // Attempt respectful autoplay on mount when motion is enabled; fall back quietly if blocked
  useEffect(() => {
    if (!visible || prefersReducedMotion) return;

    let cancelled = false;
    const audio = ensureAudioElement();
    if (!audio) return;

    const tryAutoplay = async () => {
      try {
        audio.muted = false;
        audio.currentTime = 0;
        await audio.play();
        if (!cancelled && !hasUserToggledRef.current) {
          soundEnabledRef.current = true;
          setSoundEnabled(true);
        }
      } catch {
        // Browser blocked unmuted autoplay: keep control ready for explicit interaction
        if (!cancelled && !hasUserToggledRef.current) {
          soundEnabledRef.current = false;
          setSoundEnabled(false);
        }
      }
    };

    void tryAutoplay();

    return () => {
      cancelled = true;
    };
  }, [visible, prefersReducedMotion, ensureAudioElement]);

  // Stop & release audio when intro closes or unmounts
  useEffect(() => {
    if (!visible) {
      cleanupAudio();
    }
    return cleanupAudio;
  }, [visible, cleanupAudio]);

  const toggleSound = useCallback(async () => {
    hasUserToggledRef.current = true;
    const audio = ensureAudioElement();
    if (soundEnabledRef.current) {
      if (audio) {
        audio.pause();
      }
      soundEnabledRef.current = false;
      setSoundEnabled(false);
      return;
    }

    soundEnabledRef.current = true;
    setSoundEnabled(true);

    if (!audio) {
      return;
    }

    try {
      const elapsedSec = Math.max(0, (performance.now() - startTimeRef.current) / 1000);
      const maxOffset = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration - 0.15 : 1.75;
      if (elapsedSec < maxOffset) {
        audio.currentTime = elapsedSec;
      } else {
        audio.currentTime = 0;
      }
      audio.muted = false;
      audio.volume = 0.68;
      await audio.play();
    } catch (err) {
      const isPolicyBlock = err instanceof DOMException && err.name === 'NotAllowedError';
      if (isPolicyBlock) {
        soundEnabledRef.current = false;
        setSoundEnabled(false);
      }
    }
  }, [ensureAudioElement, startTimeRef]);

  return (
    <div
      className="fixed left-1/2 -translate-x-1/2 z-[110] pointer-events-auto"
      style={{ bottom: 'max(18px, env(safe-area-inset-bottom))' }}
    >
      <button
        type="button"
        data-testid="intro-audio-toggle"
        onClick={() => {
          void toggleSound();
        }}
        aria-pressed={soundEnabled}
        aria-label={soundEnabled ? 'Mute intro sound' : 'Enable intro sound'}
        className="inline-flex items-center gap-2 min-h-[44px] min-w-[44px] px-4 py-2 rounded-full bg-[#1B1A16]/90 hover:bg-[#26241E] border border-[#C69A45]/60 text-[#FFF9E9] text-xs font-semibold backdrop-blur-md shadow-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C66A]"
      >
        {soundEnabled ? (
          <>
            <Volume2 className="w-4 h-4 text-[#F5C66A]" />
            <span>Sound On · Mute</span>
          </>
        ) : (
          <>
            <VolumeX className="w-4 h-4 text-[#F5C66A]" />
            <span>Enable Sound</span>
          </>
        )}
      </button>
    </div>
  );
}
