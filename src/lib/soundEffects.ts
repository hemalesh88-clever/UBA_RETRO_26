/**
 * Lightweight Web Audio tactile sound synthesizer for UBA RETRO'26.
 * Unlocks cleanly on the first user gesture and produces subtle, earthy
 * acoustic clicks on buttons, links, cards, and carousel interactions.
 */

export type UiSoundVariant = 'soft' | 'primary' | 'slide' | 'success';

let sharedCtx: AudioContext | null = null;
let lastPlayMs = 0;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedCtx) {
    try {
      sharedCtx = new AudioCtx();
    } catch {
      return null;
    }
  }
  return sharedCtx;
}

export async function unlockAudioContext(): Promise<boolean> {
  const ctx = getAudioContext();
  if (!ctx) return false;
  if (ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      return false;
    }
  }
  return ctx.state === 'running';
}

export function playUiSound(variant: UiSoundVariant = 'soft'): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }
  if (ctx.state !== 'running') return;

  const nowMs = performance.now();
  if (nowMs - lastPlayMs < 35) return;
  lastPlayMs = nowMs;

  const t = ctx.currentTime;

  try {
    if (variant === 'primary') {
      const osc = ctx.createOscillator();
      const harm = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      harm.type = 'sine';

      osc.frequency.setValueAtTime(520, t);
      osc.frequency.exponentialRampToValueAtTime(760, t + 0.045);

      harm.frequency.setValueAtTime(1040, t);
      harm.frequency.exponentialRampToValueAtTime(1320, t + 0.055);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.16, t + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);

      osc.connect(gain);
      harm.connect(gain);
      gain.connect(ctx.destination);

      osc.start(t);
      harm.start(t);
      osc.stop(t + 0.075);
      harm.stop(t + 0.075);
      return;
    }

    if (variant === 'slide') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(380, t);
      osc.frequency.exponentialRampToValueAtTime(620, t + 0.042);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.12, t + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.055);
      return;
    }

    if (variant === 'success') {
      const notes = [523.25, 659.25];
      notes.forEach((freq, idx) => {
        const start = t + idx * 0.065;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.13, start + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.14);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.15);
      });
      return;
    }

    // Default crisp wooden/tactile UI click ('soft')
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(640, t);
    osc.frequency.exponentialRampToValueAtTime(290, t + 0.036);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.14, t + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.042);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.046);
  } catch {
    // Ignore transient Web Audio errors cleanly
  }
}

const CLICK_TARGET_SELECTOR =
  'button:not(:disabled), a[href], [role="button"], summary, label[for], input[type="checkbox"], input[type="radio"]';

export function attachGlobalClickSounds(): () => void {
  if (typeof document === 'undefined') return () => {};

  const handleFirstGesture = () => {
    void unlockAudioContext();
  };

  const handleClick = (event: MouseEvent) => {
    const rawTarget = event.target;
    if (!(rawTarget instanceof Element)) return;
    const interactive = rawTarget.closest(CLICK_TARGET_SELECTOR);
    if (!interactive) return;
    if (interactive.hasAttribute('data-no-sound') || interactive.getAttribute('aria-disabled') === 'true') {
      return;
    }

    void unlockAudioContext().then(() => {
      const explicitVariant = interactive.getAttribute('data-sound') as UiSoundVariant | null;
      if (explicitVariant) {
        playUiSound(explicitVariant);
        return;
      }

      const isPrimary =
        interactive.classList.contains('btn-primary') ||
        interactive.getAttribute('type') === 'submit' ||
        interactive.classList.contains('bg-gold');

      playUiSound(isPrimary ? 'primary' : 'soft');
    });
  };

  document.addEventListener('pointerdown', handleFirstGesture, { capture: true, passive: true });
  document.addEventListener('keydown', handleFirstGesture, { capture: true, passive: true });
  document.addEventListener('click', handleClick, { capture: true });

  return () => {
    document.removeEventListener('pointerdown', handleFirstGesture, { capture: true });
    document.removeEventListener('keydown', handleFirstGesture, { capture: true });
    document.removeEventListener('click', handleClick, { capture: true });
  };
}
