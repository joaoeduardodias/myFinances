import { configureApi, createApiClient } from '@myfinances/core/http/client'
import ky from 'ky'

import { endSession } from '@/auth/end-session'
import { getToken, setToken } from '@/lib/cookies'

const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3333'

export const api = createApiClient({
  baseUrl: API_URL,
  // Para o navegador guardar o cookie `httpOnly` do refresh token que login devolve, e mandá-lo no logout. Ele só viaja para
  // `/sessions`; o resto da API se autentica pelo header Authorization.
  credentials: 'include',
  isRefreshRequest: (url) => url.pathname.endsWith('/sessions/refresh'),
  session: {
    getAccessToken: getToken,
    // O refresh token vai no cookie `httpOnly` da API, que o navegador manda
    // sozinho e a API rotaciona na resposta.
    refreshAccessToken: async () => {
      const { token } = await ky
        .post(`${API_URL}/sessions/refresh`, { credentials: 'include' })
        .json<{ token: string }>()
      setToken(token)
      return token
    },
    onSessionEnded: endSession,
  },
})

configureApi(api)
