import { themes, toNativeVariables } from '@myfinances/tokens'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { vars } from 'nativewind'
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { StyleSheet, useColorScheme, View } from 'react-native'

export type ThemePreference = 'dark' | 'light' | 'system'
export type ResolvedTheme = 'dark' | 'light'

type ThemeContextValue = {
  theme: ThemePreference
  resolved: ResolvedTheme
  setTheme: (theme: ThemePreference) => void
}

// Not a secret: the preference lives in AsyncStorage, never in SecureStore.
export const THEME_STORAGE_KEY = 'myfinances-theme'
const DEFAULT_THEME: ThemePreference = 'dark'

const themeVariables = {
  dark: vars(toNativeVariables(themes.dark)),
  light: vars(toNativeVariables(themes.light)),
} as const

const ThemeContext = createContext<ThemeContextValue | null>(null)

function isThemePreference(value: unknown): value is ThemePreference {
  return value === 'dark' || value === 'light' || value === 'system'
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemePreference>(DEFAULT_THEME)
  // A choice made before storage answers must not be overwritten by it.
  const hasUserChosen = useRef(false)
  const deviceScheme = useColorScheme()

  useEffect(() => {
    AsyncStorage.getItem(THEME_STORAGE_KEY)
      .then((stored) => {
        if (!hasUserChosen.current && isThemePreference(stored)) {
          setThemeState(stored)
        }
      })
      .catch((error: unknown) => {
        console.warn('Failed to read the stored theme', error)
      })
  }, [])

  const setTheme = useCallback((next: ThemePreference) => {
    hasUserChosen.current = true
    setThemeState(next)
    AsyncStorage.setItem(THEME_STORAGE_KEY, next).catch((error: unknown) => {
      console.warn('Failed to persist the theme', error)
    })
  }, [])

  const resolved: ResolvedTheme =
    theme === 'system' ? (deviceScheme === 'light' ? 'light' : 'dark') : theme

  const value = useMemo(
    () => ({ theme, resolved, setTheme }),
    [theme, resolved, setTheme],
  )

  return (
    <ThemeContext.Provider value={value}>
      <View testID="theme-root" style={[styles.root, themeVariables[resolved]]}>
        {children}
      </View>
    </ThemeContext.Provider>
  )
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext)
  if (!context) throw new Error('useTheme must be used inside ThemeProvider')
  return context
}

const styles = StyleSheet.create({
  root: { flex: 1 },
})
