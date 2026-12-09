import { create } from 'zustand';

export type Theme = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

/**
 * Where the chosen theme is saved. The inline script in index.html reads it too, to apply the
 * theme before the first paint (no flash of the wrong theme). Keep both in sync.
 */
const STORAGE_KEY = 'snapretro-theme';

const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');

function readStoredTheme(): Theme {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value === 'light' || value === 'dark' ? value : 'system';
  } catch {
    return 'system';
  }
}

function resolveTheme(theme: Theme): ResolvedTheme {
  if (theme === 'system') {
    return darkQuery.matches ? 'dark' : 'light';
  }
  return theme;
}

/** Toggles `.dark` on <html> without animating every color transition on the page. */
function applyTheme(resolvedTheme: ResolvedTheme) {
  const root = document.documentElement;
  if (root.classList.contains('dark') === (resolvedTheme === 'dark')) {
    return;
  }

  const style = document.createElement('style');
  style.textContent = '*,*::before,*::after{transition:none!important}';
  document.head.appendChild(style);

  root.classList.toggle('dark', resolvedTheme === 'dark');

  // Force a style recalculation with transitions off, then restore them.
  void window.getComputedStyle(document.body).opacity;
  requestAnimationFrame(() => style.remove());
}

interface ThemeState {
  /** What the user chose. */
  theme: Theme;
  /** What is on screen (`system` resolved through the OS setting). */
  resolvedTheme: ResolvedTheme;
  setTheme: (theme: Theme) => void;
}

const initialTheme = readStoredTheme();

export const useThemeStore = create<ThemeState>()((set) => ({
  theme: initialTheme,
  resolvedTheme: resolveTheme(initialTheme),
  setTheme: (theme) => {
    try {
      if (theme === 'system') {
        localStorage.removeItem(STORAGE_KEY);
      } else {
        localStorage.setItem(STORAGE_KEY, theme);
      }
    } catch {
      // Storage unavailable (private mode): the choice lasts until the page reloads.
    }

    const resolvedTheme = resolveTheme(theme);
    applyTheme(resolvedTheme);
    set({ theme, resolvedTheme });
  }
}));

applyTheme(useThemeStore.getState().resolvedTheme);

// Follow the OS setting while the user has not picked a theme.
darkQuery.addEventListener('change', () => {
  const { theme } = useThemeStore.getState();
  if (theme === 'system') {
    const resolvedTheme = resolveTheme(theme);
    applyTheme(resolvedTheme);
    useThemeStore.setState({ resolvedTheme });
  }
});

// Keep other open tabs in sync.
window.addEventListener('storage', (event) => {
  if (event.key === STORAGE_KEY) {
    const theme = readStoredTheme();
    const resolvedTheme = resolveTheme(theme);
    applyTheme(resolvedTheme);
    useThemeStore.setState({ theme, resolvedTheme });
  }
});
