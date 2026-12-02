import { useCallback, useEffect, useRef, type MutableRefObject } from 'react';
import introSoundUrl from '../../assets/audio/uba-intro-sound.wav';
import { resumeAudioSync } from '../../lib/soundEffects';

interface IntroAudioProps {
  visible: boolean;
  prefersReducedMotion: boolean;
  startTimeRef: MutableRefObject<number>;
}

/**
 * Unmuted automatic intro audio controller backed by a mounted `<audio autoPlay>` element.
 * - Starts unmuted at full volume immediately on mount whenever permitted by the browser.
 * - Without any mute toggles or on-screen prompts, quietly catches strict cold-load browser
 *   autoplay blocks and starts seamlessly on the user's first natural interaction during load.
 * - Preserves the 2-second intro resonance cleanly past overlay exit instead of clipping mid-decay.
 */
export default function IntroAudio({
  visible,
  prefersReducedMotion,
  startTimeRef,
}: IntroAudioProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const hasStartedRef = useRef(false);

  const attemptPlay = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio || hasStartedRef.current) return false;
    try {
      audio.muted = false;
      audio.volume = 1.0;
      // Keep seek capped near 0 so the golden peak around 0.5s always rings out
      const elapsedSec = Math.max(0, (performance.now() - startTimeRef.current) / 1000);
      if (elapsedSec > 0.04 && elapsedSec < 0.35 && audio.readyState >= 1 && audio.currentTime === 0) {
        audio.currentTime = elapsedSec;
      }
      await audio.play();
      hasStartedRef.current = true;
      return true;
    } catch {
      return false;
    }
  }, [startTimeRef]);

  useEffect(() => {
    if (!visible || prefersReducedMotion) return;

    let cancelled = false;
    const handleFirstInteraction = () => {
      if (cancelled) return;
      resumeAudioSync();
      void attemptPlay();
    };

    const audio = audioRef.current;
    const handlePlaying = () => {
      hasStartedRef.current = true;
    };
    const handleCanPlay = () => {
      if (!cancelled && !hasStartedRef.current) {
        void attemptPlay();
      }
    };
    audio?.addEventListener('playing', handlePlaying, { once: true });
    audio?.addEventListener('canplay', handleCanPlay, { once: true });

    void attemptPlay().then((started) => {
      if (started || cancelled || typeof window === 'undefined') return;
      window.addEventListener('pointerdown', handleFirstInteraction, { capture: true, passive: true, once: true });
      window.addEventListener('touchstart', handleFirstInteraction, { capture: true, passive: true, once: true });
      window.addEventListener('keydown', handleFirstInteraction, { capture: true, passive: true, once: true });
      window.addEventListener('click', handleFirstInteraction, { capture: true, passive: true, once: true });
    });

    return () => {
      cancelled = true;
      audio?.removeEventListener('playing', handlePlaying);
      audio?.removeEventListener('canplay', handleCanPlay);
      if (typeof window !== 'undefined') {
        window.removeEventListener('pointerdown', handleFirstInteraction, { capture: true });
        window.removeEventListener('touchstart', handleFirstInteraction, { capture: true });
        window.removeEventListener('keydown', handleFirstInteraction, { capture: true });
        window.removeEventListener('click', handleFirstInteraction, { capture: true });
      }
    };
  }, [visible, prefersReducedMotion, attemptPlay]);

  // Allow active intro playback to finish its natural 2-second decay across overlay exit
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || visible) return;

    const release = () => {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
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

  if (prefersReducedMotion) return null;

  return (
    <audio
      ref={audioRef}
      src={introSoundUrl}
      autoPlay
      playsInline
      preload="auto"
      aria-hidden="true"
    />
  );
}
