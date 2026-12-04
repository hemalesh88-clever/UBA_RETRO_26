import { create } from 'zustand';

export type ThemeMode = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'retro_theme';

export function getStoredTheme(): ThemeMode | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    return raw === 'light' || raw === 'dark' ? raw : null;
  } catch {
    return null;
  }
}

export function getSystemTheme(): ThemeMode {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'light';
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function resolveInitialTheme(): ThemeMode {
  return getStoredTheme() ?? getSystemTheme();
}

export function applyThemeToDocument(theme: ThemeMode, withTransition = false): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;

  let timer: number | undefined;
  const reducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (withTransition && !reducedMotion) {
    root.classList.add('theme-transition');
    timer = window.setTimeout(() => {
      root.classList.remove('theme-transition');
    }, 340);
  }

  root.setAttribute('data-theme', theme);
  root.style.colorScheme = theme;
  if (theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', theme === 'dark' ? '#0B0F14' : '#FFF4E8');
  }

  if (timer && typeof window !== 'undefined') {
    // Cleanup handled safely via timeout
  }
}

export function persistTheme(theme: ThemeMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage restrictions
  }
}

interface ThemeStoreState {
  theme: ThemeMode;
  setTheme: (theme: ThemeMode, options?: { persist?: boolean; animate?: boolean }) => void;
  toggleTheme: () => void;
  syncFromEnvironment: () => void;
}

const initialTheme = resolveInitialTheme();
applyThemeToDocument(initialTheme, false);

export const useThemeStore = create<ThemeStoreState>((set, get) => ({
  theme: initialTheme,
  setTheme: (theme, options) => {
    const shouldPersist = options?.persist ?? true;
    const shouldAnimate = options?.animate ?? true;
    if (shouldPersist) persistTheme(theme);
    applyThemeToDocument(theme, shouldAnimate);
    set({ theme });
  },
  toggleTheme: () => {
    const next: ThemeMode = get().theme === 'dark' ? 'light' : 'dark';
    get().setTheme(next, { persist: true, animate: true });
  },
  syncFromEnvironment: () => {
    const resolved = resolveInitialTheme();
    applyThemeToDocument(resolved, false);
    set({ theme: resolved });
  },
}));

export function useTheme() {
  const theme = useThemeStore((s) => s.theme);
  const setTheme = useThemeStore((s) => s.setTheme);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);
  return {
    theme,
    isDark: theme === 'dark',
    setTheme,
    toggleTheme,
  };
}
