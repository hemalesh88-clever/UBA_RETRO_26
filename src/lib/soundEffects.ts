/**
 * Lightweight Web Audio tactile sound synthesizer & buffer player for UBA RETRO'26.
 * Schedules oscillator nodes synchronously inside user-gesture handlers (without
 * blocking on Promise callbacks or dropping clicks while AudioContext resumes)
 * so every button, link, tab, card, and carousel swipe produces a clear, warm acoustic click.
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

export function resumeAudioSync(): AudioContext | null {
  const ctx = getAudioContext();
  if (!ctx) return null;
  if (ctx.state === 'suspended') {
    try {
      void ctx.resume();
    } catch {
      // Ignore resume errors when called outside gesture
    }
  }
  return ctx;
}

export async function unlockAudioContext(): Promise<boolean> {
  const ctx = resumeAudioSync();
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
  const ctx = resumeAudioSync();
  if (!ctx) return;

  const nowMs = performance.now();
  if (nowMs - lastPlayMs < 40) return;
  lastPlayMs = nowMs;

  const t = ctx.currentTime;

  try {
    if (variant === 'primary') {
      // Warm resonant heritage chord click for primary CTA buttons
      const osc = ctx.createOscillator();
      const harm = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      harm.type = 'sine';

      osc.frequency.setValueAtTime(523.25, t);
      osc.frequency.exponentialRampToValueAtTime(784, t + 0.06);

      harm.frequency.setValueAtTime(1046.5, t);
      harm.frequency.exponentialRampToValueAtTime(1318.5, t + 0.075);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.06, t + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.115);

      osc.connect(gain);
      harm.connect(gain);
      gain.connect(ctx.destination);

      osc.start(t);
      harm.start(t);
      osc.stop(t + 0.125);
      harm.stop(t + 0.125);
      return;
    }

    if (variant === 'slide') {
      // Crisp percussive slide/carousel selection tap
      const osc = ctx.createOscillator();
      const body = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      body.type = 'triangle';

      osc.frequency.setValueAtTime(420, t);
      osc.frequency.exponentialRampToValueAtTime(680, t + 0.055);

      body.frequency.setValueAtTime(240, t);
      body.frequency.exponentialRampToValueAtTime(180, t + 0.045);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.05, t + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.085);

      osc.connect(gain);
      body.connect(gain);
      gain.connect(ctx.destination);

      osc.start(t);
      body.start(t);
      osc.stop(t + 0.095);
      body.stop(t + 0.095);
      return;
    }

    if (variant === 'success') {
      const notes = [523.25, 659.25, 783.99];
      notes.forEach((freq, idx) => {
        const start = t + idx * 0.06;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.065, start + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.16);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.17);
      });
      return;
    }

    // Default crisp wood/marimba UI click ('soft')
    const osc = ctx.createOscillator();
    const click = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    click.type = 'sine';

    osc.frequency.setValueAtTime(760, t);
    osc.frequency.exponentialRampToValueAtTime(320, t + 0.055);

    click.frequency.setValueAtTime(1480, t);
    click.frequency.exponentialRampToValueAtTime(620, t + 0.028);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.045, t + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);

    osc.connect(gain);
    click.connect(gain);
    gain.connect(ctx.destination);

    osc.start(t);
    click.start(t);
    osc.stop(t + 0.088);
    click.stop(t + 0.088);
  } catch {
    // Ignore transient Web Audio errors cleanly
  }
}

const CLICK_TARGET_SELECTOR =
  'button:not(:disabled), a[href], [role="button"], summary, label[for], input[type="checkbox"], input[type="radio"]';

export function attachGlobalClickSounds(): () => void {
  if (typeof document === 'undefined') return () => {};

  const handleFirstGesture = () => {
    resumeAudioSync();
  };

  const handleClick = (event: MouseEvent) => {
    const rawTarget = event.target;
    if (!(rawTarget instanceof Element)) return;
    const interactive = rawTarget.closest(CLICK_TARGET_SELECTOR);
    if (!interactive) return;
    if (interactive.hasAttribute('data-no-sound') || interactive.getAttribute('aria-disabled') === 'true') {
      return;
    }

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
