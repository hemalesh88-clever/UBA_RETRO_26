import { afterEach, describe, expect, it, vi } from 'vitest';
import { playUiSound } from './soundEffects';

describe('soundEffects synchronous Web Audio scheduler', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('calls resume() and schedules oscillator synchronously even when AudioContext starts suspended', () => {
    const startMock = vi.fn();
    const stopMock = vi.fn();
    const connectMock = vi.fn();
    const resumeMock = vi.fn().mockResolvedValue(undefined);

    class FakeAudioContext {
      state = 'suspended';
      currentTime = 0;
      destination = {};
      resume = resumeMock;
      createOscillator() {
        return {
          type: 'sine',
          frequency: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
          connect: connectMock,
          start: startMock,
          stop: stopMock,
        };
      }
      createGain() {
        return {
          gain: {
            setValueAtTime: vi.fn(),
            linearRampToValueAtTime: vi.fn(),
            exponentialRampToValueAtTime: vi.fn(),
          },
          connect: connectMock,
        };
      }
    }

    vi.stubGlobal('window', { AudioContext: FakeAudioContext });

    playUiSound('primary');

    expect(resumeMock).toHaveBeenCalledTimes(1);
    expect(startMock).toHaveBeenCalled();
    expect(stopMock).toHaveBeenCalled();
    expect(connectMock).toHaveBeenCalled();
  });
});
