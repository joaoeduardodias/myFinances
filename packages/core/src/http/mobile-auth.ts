import ky from 'ky'
import { z } from 'zod'

import { getApi } from './client'

const mobileSessionTokensSchema = z.object({
  token: z.string().min(1),
  refreshToken: z.string().min(1),
})

/** Par de tokens do app nativo: a API não usa cookie para ele. */
export type MobileSessionTokens = z.infer<typeof mobileSessionTokensSchema>

// O app guarda o refresh token no cofre: um par incompleto gravaria lixo lá.
function parseSessionTokens(body: unknown): MobileSessionTokens {
  const parsed = mobileSessionTokensSchema.safeParse(body)
  if (!parsed.success) throw new Error('Invalid session tokens from API')
  return parsed.data
}

interface Credentials {
  email: string
  password: string
}

export async function signInMobile(credentials: Credentials) {
  const body = await getApi()
    .post('sessions/password', { json: { ...credentials, client: 'mobile' } })
    .json<unknown>()
  return parseSessionTokens(body)
}

export async function signUpMobile(data: Credentials & { name: string }) {
  const body = await getApi()
    .post('users', { json: { ...data, client: 'mobile' } })
    .json<unknown>()
  return parseSessionTokens(body)
}

/**
 * Fica fora do cliente autenticado: ele renova sozinho em 401, e a recusa do
 * próprio refresh não pode disparar outra renovação. Sem retry, porque o ky
 * repete POST em erro de rede e a API rotaciona o token a cada chamada aceita.
 */
export async function refreshMobileSession(
  baseUrl: string,
  refreshToken: string,
) {
  const body = await ky
    .post(`${baseUrl}/mobile/sessions/refresh`, {
      json: { refreshToken },
      retry: 0,
    })
    .json<unknown>()
  return parseSessionTokens(body)
}

export async function logoutMobile(refreshToken: string) {
  await getApi().post('mobile/sessions/logout', { json: { refreshToken } })
}
