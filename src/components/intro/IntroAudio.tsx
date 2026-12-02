import { useLayoutEffect, type MutableRefObject } from 'react';
import { playLoadingScreenSound } from '../../lib/loadingAudio';

interface IntroAudioProps {
  visible: boolean;
  prefersReducedMotion: boolean;
  startTimeRef: MutableRefObject<number>;
}

/**
 * Triggers the shared loading/intro sound cleanly whenever the intro overlay appears.
 * Shares playback state with LoadingScreen so audio is never duplicated or clipped on exit.
 */
export default function IntroAudio({
  visible,
  prefersReducedMotion,
}: IntroAudioProps) {
  useLayoutEffect(() => {
    if (!visible || prefersReducedMotion) return;
    playLoadingScreenSound();
  }, [visible, prefersReducedMotion]);

  return null;
}
