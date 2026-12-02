import introSoundUrl from '../assets/audio/uba-intro-sound.wav';
import { resumeAudioSync } from './soundEffects';

let sharedLoaderAudio: HTMLAudioElement | null = null;
let lastStartedMs = 0;
let unlockListenersAttached = false;
let playbackCompletedForCurrentMount = false;

function getLoaderAudio(): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  if (!sharedLoaderAudio) {
    try {
      const el = new Audio(introSoundUrl);
      el.preload = 'auto';
      el.volume = 1.0;
      el.muted = false;
      sharedLoaderAudio = el;
    } catch {
      return null;
    }
  }
  return sharedLoaderAudio;
}

function detachUnlockListeners(handler: () => void): void {
  if (!unlockListenersAttached || typeof window === 'undefined') return;
  unlockListenersAttached = false;
  window.removeEventListener('pointerdown', handler, { capture: true });
  window.removeEventListener('touchstart', handler, { capture: true });
  window.removeEventListener('keydown', handler, { capture: true });
}

function attemptPlayElement(): Promise<boolean> {
  const audio = getLoaderAudio();
  if (!audio) return Promise.resolve(false);
  try {
    resumeAudioSync();
    audio.muted = false;
    audio.volume = 1.0;
    if (!audio.paused && !audio.ended) {
      return Promise.resolve(true);
    }
    audio.currentTime = 0;
    const p = audio.play();
    if (p && typeof p.then === 'function') {
      return p
        .then(() => {
          playbackCompletedForCurrentMount = true;
          return true;
        })
        .catch(() => false);
    }
    playbackCompletedForCurrentMount = true;
    return Promise.resolve(true);
  } catch {
    return Promise.resolve(false);
  }
}

const handleGestureUnlock = () => {
  detachUnlockListeners(handleGestureUnlock);
  if (playbackCompletedForCurrentMount) return;
  if (performance.now() - lastStartedMs > 3500) return;
  void attemptPlayElement();
};

/**
 * Plays the official UBA RETRO 26 loading chime every time a loading screen or intro renders.
 * Deduplicates simultaneous mounts (e.g. IntroOverlay + Suspense LoadingScreen) within 1.4s.
 * If the browser blocks cold-tab unmuted autoplay before any user gesture, arms one-shot
 * gesture unlock listeners so the immediate interaction starts playback seamlessly.
 */
export function playLoadingScreenSound(): void {
  if (typeof window === 'undefined') return;
  const now = performance.now();
  if (now - lastStartedMs < 1400) return;

  lastStartedMs = now;
  playbackCompletedForCurrentMount = false;

  void attemptPlayElement().then((started) => {
    if (started || playbackCompletedForCurrentMount || unlockListenersAttached) return;
    unlockListenersAttached = true;
    window.addEventListener('pointerdown', handleGestureUnlock, { capture: true, passive: true });
    window.addEventListener('touchstart', handleGestureUnlock, { capture: true, passive: true });
    window.addEventListener('keydown', handleGestureUnlock, { capture: true, passive: true });
  });
}

/**
 * Pre-warms audio permission silently on user interaction without emitting any click sound,
 * allowing loading screens on subsequent navigations or refreshes to play cleanly.
 */
export function attachSilentAudioWarmup(): () => void {
  if (typeof window === 'undefined') return () => {};
  let warmed = false;
  const warmup = () => {
    if (warmed) return;
    warmed = true;
    resumeAudioSync();
    getLoaderAudio();
    window.removeEventListener('pointerdown', warmup, { capture: true });
    window.removeEventListener('keydown', warmup, { capture: true });
  };
  window.addEventListener('pointerdown', warmup, { capture: true, passive: true });
  window.addEventListener('keydown', warmup, { capture: true, passive: true });
  return () => {
    window.removeEventListener('pointerdown', warmup, { capture: true });
    window.removeEventListener('keydown', warmup, { capture: true });
  };
}
