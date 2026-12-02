import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useColorScheme } from 'react-native';

import { normalizeHex, withAccent } from '../lib/accent';
import { setPalette } from '../theme';
import { paletteForMode, type Palette, type ThemeMode } from './palettes';

const STORAGE_KEY = 'finance-theme/v1';

interface ThemeContextValue {
  mode: ThemeMode;
  palette: Palette;
  /** Растёт при каждой смене палитры: можно перемонтировать поддерево. */
  version: number;
  /** Выбранный пользователем акцент (null — цвет по умолчанию). */
  accent: string | null;
  setMode: (mode: ThemeMode) => void;
  setAccent: (hex: string | null) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>('light');
  const [accent, setAccentState] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  const palette = useMemo(
    () => withAccent(paletteForMode(mode, systemScheme), accent),
    [mode, systemScheme, accent],
  );

  // Применяем палитру до отрисовки детей: стили и цвета читают её синхронно.
  setPalette(palette);

  // Каждая новая палитра увеличивает версию: AppShell перемонтирует поддерево,
  // поэтому смена акцента применяется сразу на всех экранах, чипах и кнопках.
  useEffect(() => {
    setVersion((v) => v + 1);
  }, [palette]);

  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((stored) => {
        if (!alive || !stored) return;
        if (stored === 'dark' || stored === 'light' || stored === 'system') {
          setModeState(stored);
        }
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    AsyncStorage.setItem(STORAGE_KEY, next).catch(() => undefined);
  }, []);

  const setAccent = useCallback((hex: string | null) => {
    setAccentState(hex ? normalizeHex(hex) : null);
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({ mode, palette, version, accent, setMode, setAccent }),
    [mode, palette, version, accent, setMode, setAccent],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme должен использоваться внутри ThemeProvider');
  return ctx;
}
