import type { SessionAdapter } from '@myfinances/core/http/client'
import { getErrorStatus } from '@myfinances/core/http/get-error-status'
import {
  logoutMobile,
  type MobileSessionTokens,
  refreshMobileSession,
} from '@myfinances/core/http/mobile-auth'

export const REFRESH_TOKEN_KEY = 'myfinances-refresh-token'

/** Cofre do aparelho (`expo-secure-store` em produção). */
export interface KeyValueStore {
  get(key: string): Promise<string | null>
  set(key: string, value: string): Promise<void>
  delete(key: string): Promise<void>
}

export interface MobileSession extends SessionAdapter {
  start(tokens: MobileSessionTokens): Promise<void>
  /** `false` sem sessão guardada ou com ela recusada; lança se a API não respondeu. */
  restore(): Promise<boolean>
  end(): Promise<void>
  /** Avisa quando a API recusou a sessão no meio do uso. Devolve o cancelamento. */
  onEnd(listener: () => void): () => void
}

function isSessionRefused(error: unknown) {
  const status = getErrorStatus(error)
  return status === 400 || status === 401
}

/**
 * O refresh token mora só no cofre; o access token, só na memória: fechar o
 * app esquece o access token e a próxima abertura renova pelo cofre.
 */
export function createMobileSession(
  store: KeyValueStore,
  baseUrl: string,
): MobileSession {
  let accessToken: string | undefined
  let pendingRefresh: Promise<string> | null = null
  // Sair ou a API encerrar a sessão muda a geração: uma renovação que começou
  // antes não pode guardar o token dela depois disso.
  let generation = 0
  let ending = false
  const endListeners = new Set<() => void>()

  async function clear() {
    accessToken = undefined
    await store.delete(REFRESH_TOKEN_KEY)
  }

  async function revokeDiscarded(refreshToken: string) {
    try {
      await logoutMobile(refreshToken)
    } catch (error) {
      console.warn(
        'Failed to revoke a refresh token rotated after sign-out',
        error,
      )
    }
  }

  async function rotate() {
    const startedAt = generation
    const refreshToken = await store.get(REFRESH_TOKEN_KEY)
    if (!refreshToken) throw new Error('No refresh token stored')
    const tokens = await refreshMobileSession(baseUrl, refreshToken)
    if (ending || generation !== startedAt) {
      await revokeDiscarded(tokens.refreshToken)
      throw new Error('Session ended during refresh')
    }
    // A API já invalidou o token antigo: guardar o novo antes de usar o
    // access token, senão a próxima abertura do app levaria um token morto.
    await store.set(REFRESH_TOKEN_KEY, tokens.refreshToken)
    accessToken = tokens.token
    return tokens.token
  }

  // Cada renovação rotaciona o refresh token, então chamadas simultâneas
  // (restore na abertura + 401 de uma tela) compartilham a mesma.
  function refreshAccessToken() {
    if (!pendingRefresh) {
      pendingRefresh = rotate().finally(() => {
        pendingRefresh = null
      })
    }
    return pendingRefresh
  }

  return {
    getAccessToken: () => accessToken,
    refreshAccessToken,

    onSessionEnded() {
      generation += 1
      clear().catch((error: unknown) => {
        console.warn('Failed to clear the stored session', error)
      })
      for (const listener of endListeners) listener()
    },

    async start(tokens) {
      await store.set(REFRESH_TOKEN_KEY, tokens.refreshToken)
      accessToken = tokens.token
    },

    async restore() {
      if (!(await store.get(REFRESH_TOKEN_KEY))) return false
      try {
        await refreshAccessToken()
        return true
      } catch (error) {
        // Sem rede ou com a API fora o token ainda pode valer: fica no cofre.
        if (!isSessionRefused(error)) throw error
        await clear()
        return false
      }
    },

    async end() {
      // A renovação em andamento já trocou o token na API: esperar que ela o
      // guarde para revogar o token atual, não o antigo (que a API não acha).
      await pendingRefresh?.catch(() => undefined)
      generation += 1
      ending = true
      try {
        const refreshToken = await store.get(REFRESH_TOKEN_KEY)
        if (refreshToken) await logoutMobile(refreshToken)
      } catch (error) {
        // Sair do aparelho vale mesmo sem a API: a sessão expira sozinha lá.
        console.warn('Failed to revoke the mobile session on the API', error)
      } finally {
        try {
          await clear()
        } finally {
          // A renovação que começou durante a saída não pode guardar o token
          // dela depois que `ending` volta a false.
          generation += 1
          ending = false
        }
      }
    },

    onEnd(listener) {
      endListeners.add(listener)
      return () => {
        endListeners.delete(listener)
      }
    },
  }
}
