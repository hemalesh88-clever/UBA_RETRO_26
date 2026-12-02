import { useCallback, useEffect, useRef, type MutableRefObject } from 'react';
import introSoundUrl from '../../assets/audio/uba-intro-sound.wav';
import { unlockAudioContext } from '../../lib/soundEffects';

interface IntroAudioProps {
  visible: boolean;
  prefersReducedMotion: boolean;
  startTimeRef: MutableRefObject<number>;
}

/**
 * Synchronized, UI-free intro audio controller backed by the extracted reference sound asset.
 * - Attempts audible unmuted playback immediately on mount.
 * - If browser autoplay policy defers audio before the first interaction, silently unlocks
 *   and starts synced playback on the first pointer/key event while the intro is visible.
 * - Stops and releases all audio resources cleanly on completion or unmount.
 */
export default function IntroAudio({
  visible,
  prefersReducedMotion,
  startTimeRef,
}: IntroAudioProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const hasPlayedRef = useRef(false);

  const cleanupAudio = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
      audio.src = '';
    }
    audioRef.current = null;
    hasPlayedRef.current = false;
  }, []);

  const ensureAudioElement = useCallback((): HTMLAudioElement | null => {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
    if (!audioRef.current) {
      const audio = new Audio(introSoundUrl);
      audio.preload = 'auto';
      audio.muted = false;
      audio.volume = 0.88;
      audioRef.current = audio;
    }
    return audioRef.current;
  }, []);

  const playSynced = useCallback(async () => {
    const audio = ensureAudioElement();
    if (!audio || hasPlayedRef.current) return false;
    try {
      const elapsedSec = Math.max(0, (performance.now() - startTimeRef.current) / 1000);
      const maxOffset = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration - 0.15 : 1.75;
      audio.currentTime = elapsedSec < maxOffset ? elapsedSec : 0;
      audio.muted = false;
      audio.volume = 0.88;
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
      void unlockAudioContext();
      void playSynced();
    };

    void playSynced().then((started) => {
      if (!started && !cancelled && typeof window !== 'undefined') {
        window.addEventListener('pointerdown', handleUnlockGesture, { capture: true, passive: true, once: true });
        window.addEventListener('touchstart', handleUnlockGesture, { capture: true, passive: true, once: true });
        window.addEventListener('keydown', handleUnlockGesture, { capture: true, passive: true, once: true });
      }
    });

    return () => {
      cancelled = true;
      if (typeof window !== 'undefined') {
        window.removeEventListener('pointerdown', handleUnlockGesture, { capture: true });
        window.removeEventListener('touchstart', handleUnlockGesture, { capture: true });
        window.removeEventListener('keydown', handleUnlockGesture, { capture: true });
      }
    };
  }, [visible, prefersReducedMotion, playSynced]);

  useEffect(() => {
    if (!visible) {
      cleanupAudio();
    }
    return cleanupAudio;
  }, [visible, cleanupAudio]);

  return null;
}
