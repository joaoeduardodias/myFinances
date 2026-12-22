import AsyncStorage from '@react-native-async-storage/async-storage'
import * as LocalAuthentication from 'expo-local-authentication'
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
import { AppState } from 'react-native'

import { shouldLockOnReturn } from './lock-rules'

// Not a secret: only whether to ask for the device unlock, like the theme.
export const APP_LOCK_STORAGE_KEY = 'myfinances-app-lock'

interface AppLockContextValue {
  /** The "Bloquear ao abrir" preference. */
  enabled: boolean
  /** True while the app must stay covered (also before the preference is read). */
  locked: boolean
  /** Covered without asking: away from the screen with the option on. */
  covered: boolean
  /** Whether the device has a passcode or biometrics; null until known. */
  available: boolean | null
  unlock(): Promise<void>
  /** Turning it on asks for the unlock first; resolves whether it is now on. */
  setEnabled(next: boolean): Promise<boolean>
}

// Without a provider (isolated renders) nothing is locked.
const DEFAULT_VALUE: AppLockContextValue = {
  enabled: false,
  locked: false,
  covered: false,
  available: null,
  unlock: async () => {},
  setEnabled: async () => false,
}

const AppLockContext = createContext<AppLockContextValue>(DEFAULT_VALUE)

async function authenticate(): Promise<boolean> {
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: 'Desbloquear o FINORA',
      cancelLabel: 'Cancelar',
    })
    return result.success
  } catch (error: unknown) {
    console.warn('Failed to ask for the device unlock', error)
    return false
  }
}

function persist(enabled: boolean) {
  AsyncStorage.setItem(APP_LOCK_STORAGE_KEY, String(enabled)).catch(
    (error: unknown) => {
      console.warn('Failed to persist the app lock preference', error)
    },
  )
}

export function AppLockProvider({ children }: { children: ReactNode }) {
  const [loaded, setLoaded] = useState(false)
  const [enabled, setEnabledState] = useState(false)
  // A cold start begins locked; an unlock lasts until the next long trip away.
  const [lockedUntilUnlock, setLockedUntilUnlock] = useState(true)
  const [available, setAvailable] = useState<boolean | null>(null)
  // Leaving the screen covers it at once, so the app switcher snapshot and the
  // first frame back never show values; whether to ask is decided on return.
  const [covered, setCovered] = useState(false)
  const enabledRef = useRef(false)
  // The system prompt itself sends the app to the background on iOS: while it
  // is open, leaving and coming back must not count as a trip away.
  const promptOpen = useRef(false)
  const backgroundedAt = useRef<number | null>(null)

  useEffect(() => {
    AsyncStorage.getItem(APP_LOCK_STORAGE_KEY)
      .then((stored) => {
        enabledRef.current = stored === 'true'
        setEnabledState(enabledRef.current)
      })
      .catch((error: unknown) => {
        // Unreadable preference: the default applies (off).
        console.warn('Failed to read the app lock preference', error)
      })
      .finally(() => setLoaded(true))

    LocalAuthentication.getEnrolledLevelAsync()
      .then((level) =>
        setAvailable(level !== LocalAuthentication.SecurityLevel.NONE),
      )
      .catch((error: unknown) => {
        console.warn('Failed to read the device security level', error)
        setAvailable(false)
      })
  }, [])

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (promptOpen.current) return
      if (state === 'background' || state === 'inactive') {
        if (state === 'background') backgroundedAt.current = Date.now()
        if (enabledRef.current) setCovered(true)
        return
      }
      if (state !== 'active') return
      const lock =
        enabledRef.current &&
        shouldLockOnReturn(backgroundedAt.current, Date.now())
      backgroundedAt.current = null
      if (lock) setLockedUntilUnlock(true)
      setCovered(false)
    })
    return () => subscription.remove()
  }, [])

  const askUnlock = useCallback(async (): Promise<boolean | null> => {
    if (promptOpen.current) return null
    promptOpen.current = true
    try {
      return await authenticate()
    } finally {
      promptOpen.current = false
    }
  }, [])

  const unlock = useCallback(async () => {
    if (await askUnlock()) setLockedUntilUnlock(false)
  }, [askUnlock])

  const setEnabled = useCallback(
    async (next: boolean) => {
      if (next) {
        if (!(await askUnlock())) return false
        setLockedUntilUnlock(false)
      }
      enabledRef.current = next
      setEnabledState(next)
      persist(next)
      return next
    },
    [askUnlock],
  )

  const value = useMemo<AppLockContextValue>(
    () => ({
      enabled,
      locked: !loaded || (enabled && lockedUntilUnlock),
      covered,
      available,
      unlock,
      setEnabled,
    }),
    [
      enabled,
      loaded,
      lockedUntilUnlock,
      covered,
      available,
      unlock,
      setEnabled,
    ],
  )

  return (
    <AppLockContext.Provider value={value}>{children}</AppLockContext.Provider>
  )
}

export function useAppLock(): AppLockContextValue {
  return useContext(AppLockContext)
}
