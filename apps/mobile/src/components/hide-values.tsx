import Ionicons from '@expo/vector-icons/Ionicons'
import { formatBRL } from '@myfinances/core'
import { themes } from '@myfinances/tokens'
import AsyncStorage from '@react-native-async-storage/async-storage'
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
import { Pressable } from 'react-native'

import { useTheme } from '@/theme/theme-provider'

// Not a secret: the choice lives in AsyncStorage, like the theme.
export const HIDE_VALUES_STORAGE_KEY = 'myfinances-hide-values'

interface HideValuesContextValue {
  hidden: boolean
  toggle: () => void
  money: (cents: number) => string
}

// Without a provider (isolated renders) values are shown and toggle is a no-op.
const DEFAULT_VALUE: HideValuesContextValue = {
  hidden: false,
  toggle: () => {},
  money: (cents) => formatBRL(cents),
}

const HideValuesContext = createContext<HideValuesContextValue>(DEFAULT_VALUE)

export function HideValuesProvider({ children }: { children: ReactNode }) {
  const [hidden, setHidden] = useState(false)
  // A choice made before storage answers must not be overwritten by it.
  const hasUserChosen = useRef(false)
  // Lets `toggle` stay stable and keep the state updater free of side effects.
  const hiddenRef = useRef(false)

  useEffect(() => {
    AsyncStorage.getItem(HIDE_VALUES_STORAGE_KEY)
      .then((stored) => {
        if (!hasUserChosen.current && stored === 'true') {
          hiddenRef.current = true
          setHidden(true)
        }
      })
      .catch((error: unknown) => {
        console.warn('Failed to read the hide values preference', error)
      })
  }, [])

  const toggle = useCallback(() => {
    hasUserChosen.current = true
    const next = !hiddenRef.current
    hiddenRef.current = next
    setHidden(next)
    AsyncStorage.setItem(HIDE_VALUES_STORAGE_KEY, String(next)).catch(
      (error: unknown) => {
        console.warn('Failed to persist the hide values preference', error)
      },
    )
  }, [])

  const value = useMemo<HideValuesContextValue>(
    () => ({
      hidden,
      toggle,
      money: (cents) => formatBRL(cents, { hidden }),
    }),
    [hidden, toggle],
  )

  return (
    <HideValuesContext.Provider value={value}>
      {children}
    </HideValuesContext.Provider>
  )
}

export function useHideValues(): HideValuesContextValue {
  return useContext(HideValuesContext)
}

export function HideValuesToggle() {
  const { hidden, toggle } = useHideValues()
  const { resolved } = useTheme()

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={hidden ? 'Mostrar valores' : 'Esconder valores'}
      accessibilityState={{ selected: hidden }}
      onPress={toggle}
      hitSlop={8}
      className="size-11 items-center justify-center rounded-full"
    >
      <Ionicons
        name={hidden ? 'eye-off-outline' : 'eye-outline'}
        size={22}
        color={themes[resolved].foreground}
      />
    </Pressable>
  )
}
