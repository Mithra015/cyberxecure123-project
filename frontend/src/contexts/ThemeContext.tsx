import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

export type ThemeMode = 'midnight' | 'deep-navy'
export type AccentColor = 'cyan' | 'blue' | 'purple'
export type Density = 'comfortable' | 'compact'

export interface Appearance {
  theme: ThemeMode
  accent: AccentColor
  density: Density
  reducedMotion: boolean
}

interface ThemeContextValue extends Appearance {
  setTheme: (theme: ThemeMode) => void
  setAccent: (accent: AccentColor) => void
  setDensity: (density: Density) => void
  setReducedMotion: (value: boolean) => void
  reset: () => void
}

const STORAGE_KEY = 'cyberguard.appearance'
const DEFAULT_APPEARANCE: Appearance = {
  theme: 'midnight',
  accent: 'cyan',
  density: 'comfortable',
  reducedMotion: false,
}

const ThemeContext = createContext<ThemeContextValue | null>(null)

function loadAppearance(): Appearance {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_APPEARANCE
    return { ...DEFAULT_APPEARANCE, ...(JSON.parse(raw) as Partial<Appearance>) }
  } catch {
    return DEFAULT_APPEARANCE
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [appearance, setAppearance] = useState<Appearance>(loadAppearance)

  useEffect(() => {
    const root = document.documentElement
    root.dataset.theme = appearance.theme
    root.dataset.accent = appearance.accent
    root.dataset.density = appearance.density
    root.dataset.motion = appearance.reducedMotion ? 'reduced' : 'full'
    localStorage.setItem(STORAGE_KEY, JSON.stringify(appearance))
  }, [appearance])

  const setTheme = useCallback(
    (theme: ThemeMode) => setAppearance((current) => ({ ...current, theme })),
    [],
  )
  const setAccent = useCallback(
    (accent: AccentColor) => setAppearance((current) => ({ ...current, accent })),
    [],
  )
  const setDensity = useCallback(
    (density: Density) => setAppearance((current) => ({ ...current, density })),
    [],
  )
  const setReducedMotion = useCallback(
    (reducedMotion: boolean) => setAppearance((current) => ({ ...current, reducedMotion })),
    [],
  )
  const reset = useCallback(() => setAppearance(DEFAULT_APPEARANCE), [])

  const value = useMemo<ThemeContextValue>(
    () => ({
      ...appearance,
      setTheme,
      setAccent,
      setDensity,
      setReducedMotion,
      reset,
    }),
    [appearance, setTheme, setAccent, setDensity, setReducedMotion, reset],
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext)
  if (!context) throw new Error('useTheme must be used inside ThemeProvider')
  return context
}
