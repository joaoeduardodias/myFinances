import { formatBRL } from '@myfinances/core'
import { Eye, EyeOff } from 'lucide-react'
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react'

import { Button } from '@/components/ui/button'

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

function readStoredHidden(): boolean {
  try {
    return localStorage.getItem(HIDE_VALUES_STORAGE_KEY) === 'true'
  } catch {
    // Storage blocked (private window): values start visible.
    return false
  }
}

export function HideValuesProvider({ children }: { children: ReactNode }) {
  const [hidden, setHidden] = useState(readStoredHidden)

  const toggle = useCallback(() => {
    setHidden((current) => {
      const next = !current
      try {
        localStorage.setItem(HIDE_VALUES_STORAGE_KEY, String(next))
      } catch {
        // Without persistence the choice lasts for this session only.
      }
      return next
    })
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
  const Icon = hidden ? EyeOff : Eye

  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={hidden ? 'Mostrar valores' : 'Esconder valores'}
      aria-pressed={hidden}
      onClick={toggle}
    >
      <Icon className="size-4" aria-hidden />
    </Button>
  )
}
