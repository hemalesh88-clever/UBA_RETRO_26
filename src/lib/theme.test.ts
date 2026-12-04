import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  THEME_STORAGE_KEY,
  applyThemeToDocument,
  getStoredTheme,
  resolveInitialTheme,
  useThemeStore,
} from './theme';

describe('Saravana Orange Heritage Theme Persistence & Switching', () => {
  const store = new Map<string, string>();
  let prefersDark = false;
  let attrs = new Map<string, string>();
  let classes = new Set<string>();
  let metaThemeColor = '#FFF4E8';

  beforeEach(() => {
    store.clear();
    prefersDark = false;
    attrs = new Map<string, string>();
    classes = new Set<string>();
    metaThemeColor = '#FFF4E8';

    const storageMock = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    };

    const windowMock = {
      localStorage: storageMock,
      matchMedia: vi.fn().mockImplementation((query: string) => ({
        matches: query.includes('prefers-color-scheme: dark') ? prefersDark : false,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
      setTimeout: globalThis.setTimeout.bind(globalThis),
    };

    const docMock = {
      documentElement: {
        style: { colorScheme: 'light' },
        setAttribute: (k: string, v: string) => attrs.set(k, v),
        getAttribute: (k: string) => attrs.get(k) ?? null,
        classList: {
          add: (c: string) => classes.add(c),
          remove: (c: string) => classes.delete(c),
          contains: (c: string) => classes.has(c),
        },
      },
      querySelector: () => ({
        setAttribute: (_k: string, v: string) => {
          metaThemeColor = v;
        },
      }),
    };

    Object.defineProperty(globalThis, 'localStorage', { value: storageMock, configurable: true });
    Object.defineProperty(globalThis, 'window', { value: windowMock, configurable: true });
    Object.defineProperty(globalThis, 'document', { value: docMock, configurable: true });
  });

  it('defaults to OS preferred color scheme on first visit when no saved theme exists', () => {
    prefersDark = false;
    expect(getStoredTheme()).toBeNull();
    expect(resolveInitialTheme()).toBe('light');

    prefersDark = true;
    expect(resolveInitialTheme()).toBe('dark');
  });

  it('prefers saved localStorage theme over OS color scheme and ignores invalid values', () => {
    prefersDark = true;
    store.set(THEME_STORAGE_KEY, 'light');
    expect(resolveInitialTheme()).toBe('light');

    store.set(THEME_STORAGE_KEY, 'invalid-mode');
    expect(getStoredTheme()).toBeNull();
    expect(resolveInitialTheme()).toBe('dark');
  });

  it('toggles between light and dark modes, updates DOM attributes/classes, and persists cleanly', () => {
    useThemeStore.getState().setTheme('light', { persist: true, animate: false });
    expect(attrs.get('data-theme')).toBe('light');
    expect(classes.has('dark')).toBe(false);
    expect(store.get(THEME_STORAGE_KEY)).toBe('light');
    expect(metaThemeColor).toBe('#FFF4E8');

    useThemeStore.getState().toggleTheme();
    expect(useThemeStore.getState().theme).toBe('dark');
    expect(attrs.get('data-theme')).toBe('dark');
    expect(classes.has('dark')).toBe(true);
    expect(store.get(THEME_STORAGE_KEY)).toBe('dark');
    expect(metaThemeColor).toBe('#0B0F14');

    applyThemeToDocument('light', false);
    expect(attrs.get('data-theme')).toBe('light');
    expect(classes.has('dark')).toBe(false);
    expect(metaThemeColor).toBe('#FFF4E8');
  });
});
