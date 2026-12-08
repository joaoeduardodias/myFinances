import ky from 'ky'

import { getApi } from './client'

/** Par de tokens do app nativo: a API não usa cookie para ele. */
export interface MobileSessionTokens {
  token: string
  refreshToken: string
}

interface Credentials {
  email: string
  password: string
}

export function signInMobile(credentials: Credentials) {
  return getApi()
    .post('sessions/password', { json: { ...credentials, client: 'mobile' } })
    .json<MobileSessionTokens>()
}

export function signUpMobile(data: Credentials & { name: string }) {
  return getApi()
    .post('users', { json: { ...data, client: 'mobile' } })
    .json<MobileSessionTokens>()
}

/**
 * Fica fora do cliente autenticado: ele renova sozinho em 401, e a recusa do
 * próprio refresh não pode disparar outra renovação. Sem retry, porque o ky
 * repete POST em erro de rede e a API rotaciona o token a cada chamada aceita.
 */
export function refreshMobileSession(baseUrl: string, refreshToken: string) {
  return ky
    .post(`${baseUrl}/mobile/sessions/refresh`, {
      json: { refreshToken },
      retry: 0,
    })
    .json<MobileSessionTokens>()
}

export async function logoutMobile(refreshToken: string) {
  await getApi().post('mobile/sessions/logout', { json: { refreshToken } })
}
