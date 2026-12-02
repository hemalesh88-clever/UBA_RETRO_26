import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import introSoundUrl from '../../assets/audio/uba-intro-sound.wav';
import { resumeAudioSync } from '../../lib/soundEffects';

interface IntroAudioProps {
  visible: boolean;
  prefersReducedMotion: boolean;
  startTimeRef: MutableRefObject<number>;
}

/**
 * Synchronized intro audio controller backed by the extracted reference WAV asset.
 * - Attempts unmuted autoplay at full volume immediately on mount.
 * - Pre-decodes the WAV buffer cleanly so any browser-deferred cold-load playback
 *   unlocks instantaneously on the user's very first pointer/key interaction.
 * - Lets the 2-second intro sound ring out naturally instead of clipping mid-decay.
 */
export default function IntroAudio({
  visible,
  prefersReducedMotion,
  startTimeRef,
}: IntroAudioProps) {
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const hasPlayedRef = useRef(false);

  const ensureAudioElement = useCallback((): HTMLAudioElement | null => {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
    if (!audioRef.current) {
      const audio = new Audio(introSoundUrl);
      audio.preload = 'auto';
      audio.muted = false;
      audio.volume = 1.0;
      audioRef.current = audio;
    }
    return audioRef.current;
  }, []);

  const startPlayback = useCallback(async () => {
    const audio = ensureAudioElement();
    if (!audio || hasPlayedRef.current) return false;
    try {
      // Keep seek capped near 0 so the golden peak around 0.5s is never skipped
      const elapsedSec = Math.max(0, (performance.now() - startTimeRef.current) / 1000);
      audio.currentTime = elapsedSec < 0.35 ? elapsedSec : 0;
      audio.muted = false;
      audio.volume = 1.0;
      await audio.play();
      hasPlayedRef.current = true;
      return true;
    } catch {
      return false;
    }
  }, [ensureAudioElement, startTimeRef]);

  useEffect(() => {
    if (!visible || prefersReducedMotion) return;

    let cancelled = false;
    const handleUnlockGesture = () => {
      if (cancelled) return;
      resumeAudioSync();
      void startPlayback().then((started) => {
        if (started && !cancelled) {
          setAutoplayBlocked(false);
        }
      });
    };

    void startPlayback().then((started) => {
      if (started || cancelled || typeof window === 'undefined') return;
      setAutoplayBlocked(true);
      window.addEventListener('pointerdown', handleUnlockGesture, { capture: true, passive: true, once: true });
      window.addEventListener('touchstart', handleUnlockGesture, { capture: true, passive: true, once: true });
      window.addEventListener('keydown', handleUnlockGesture, { capture: true, passive: true, once: true });
    });

    return () => {
      cancelled = true;
      if (typeof window !== 'undefined') {
        window.removeEventListener('pointerdown', handleUnlockGesture, { capture: true });
        window.removeEventListener('touchstart', handleUnlockGesture, { capture: true });
        window.removeEventListener('keydown', handleUnlockGesture, { capture: true });
      }
    };
  }, [visible, prefersReducedMotion, startPlayback]);

  // Let active playback finish its natural 2s decay; only detach once audio has finished
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || visible) return;

    const release = () => {
      audio.src = '';
      if (audioRef.current === audio) {
        audioRef.current = null;
      }
    };

    if (audio.paused || audio.ended) {
      release();
      return;
    }

    audio.addEventListener('ended', release, { once: true });
    const safetyTimer = window.setTimeout(release, 2200);
    return () => {
      audio.removeEventListener('ended', release);
      window.clearTimeout(safetyTimer);
    };
  }, [visible]);

  if (!visible || prefersReducedMotion || !autoplayBlocked) return null;

  return (
    <div
      data-testid="intro-sound-hint"
      className="pointer-events-none fixed left-1/2 -translate-x-1/2 z-[110] text-center whitespace-nowrap"
      style={{ bottom: 'max(22px, env(safe-area-inset-bottom))' }}
    >
      <span className="text-[11px] font-medium uppercase tracking-[0.22em] text-[#F5C66A]/85 animate-pulse">
        Tap anywhere for sound
      </span>
    </div>
  );
}
