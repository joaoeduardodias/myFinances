import type { MobileSessionTokens } from '@myfinances/core/http/mobile-auth'
import { useQueryClient } from '@tanstack/react-query'
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'

import type { MobileSession } from './session'

/**
 * `unavailable`: havia sessão guardada, mas a API não respondeu ao renová-la.
 * O cofre continua com ela para a próxima tentativa.
 */
export type AuthStatus = 'restoring' | 'signedOut' | 'signedIn' | 'unavailable'

interface AuthContextValue {
  status: AuthStatus
  signIn(tokens: MobileSessionTokens): Promise<void>
  signOut(): Promise<void>
  retry(): void
}

const AuthContext = createContext<AuthContextValue | null>(null)

interface AuthProviderProps {
  session: MobileSession
  children: ReactNode
}

export function AuthProvider({ session, children }: AuthProviderProps) {
  const [status, setStatus] = useState<AuthStatus>('restoring')
  const [restoreAttempt, setRestoreAttempt] = useState(0)
  const queryClient = useQueryClient()

  // biome-ignore lint/correctness/useExhaustiveDependencies: restoreAttempt re-runs the restore on retry
  useEffect(() => {
    let cancelled = false
    setStatus('restoring')
    session
      .restore()
      .then((restored) => {
        if (!cancelled) setStatus(restored ? 'signedIn' : 'signedOut')
      })
      .catch((error: unknown) => {
        console.warn('Failed to restore the mobile session', error)
        if (!cancelled) setStatus('unavailable')
      })
    return () => {
      cancelled = true
    }
  }, [session, restoreAttempt])

  // O cache é do usuário que saiu: o próximo a entrar não pode vê-lo.
  useEffect(
    () =>
      session.onEnd(() => {
        queryClient.clear()
        setStatus('signedOut')
      }),
    [session, queryClient],
  )

  const signIn = useCallback(
    async (tokens: MobileSessionTokens) => {
      await session.start(tokens)
      setStatus('signedIn')
    },
    [session],
  )

  const signOut = useCallback(async () => {
    await session.end()
    queryClient.clear()
    setStatus('signedOut')
  }, [session, queryClient])

  const retry = useCallback(() => setRestoreAttempt((n) => n + 1), [])

  const value = useMemo(
    () => ({ status, signIn, signOut, retry }),
    [status, signIn, signOut, retry],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
