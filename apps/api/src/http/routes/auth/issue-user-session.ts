import type { FastifyReply } from 'fastify'
import { z } from 'zod'

import { UnauthorizedError } from '../_errors/unauthorized-error'
import { prismaUserSessionStore } from './prisma-user-session-store'
import { setSessionCookie } from './session-cookie'
import {
  createUserSessionService,
  UserSessionError,
} from './user-session-service'

/**
 * Quem pede a sessão. O web guarda o refresh token num cookie `httpOnly`
 * (ver `session-cookie.ts`); o app nativo não tem cookie de navegador e o
 * guarda no armazenamento seguro do aparelho, então recebe o token no corpo.
 * Ausente vale web, para o cliente atual não mudar.
 */
export const sessionClientSchema = z.enum(['web', 'mobile']).optional()
export type SessionClient = z.infer<typeof sessionClientSchema>

export const issuedSessionResponseSchema = z.object({
  token: z.string(),
  refreshToken: z.string().optional(),
})

function signAccessToken(reply: FastifyReply, userId: string) {
  return reply.jwtSign({ sub: userId }, { sign: { expiresIn: '15m' } })
}

/** Abre a sessão depois do login ou do cadastro e entrega o par ao cliente. */
export async function issueUserSession(
  reply: FastifyReply,
  userId: string,
  client: SessionClient = 'web',
): Promise<{ token: string; refreshToken?: string }> {
  const service = createUserSessionService(prismaUserSessionStore)
  const issuedSession = await service.create({ userId })
  const token = await signAccessToken(reply, userId)

  if (client === 'mobile') {
    return { token, refreshToken: issuedSession.refreshToken }
  }
  setSessionCookie(
    reply,
    issuedSession.refreshToken,
    issuedSession.session.expiresAt,
  )
  return { token }
}

/**
 * Rotação comum ao web e ao app: a mesma detecção de reuso e revogação de
 * `rotateSession`. Quem chama decide onde o refresh token novo vai.
 */
export async function rotateUserSession(
  reply: FastifyReply,
  refreshToken: string,
) {
  const service = createUserSessionService(prismaUserSessionStore)
  try {
    const rotated = await service.refresh(refreshToken)
    const token = await signAccessToken(reply, rotated.session.userId)
    return {
      token,
      refreshToken: rotated.refreshToken,
      expiresAt: rotated.session.expiresAt,
    }
  } catch (error) {
    if (error instanceof UserSessionError) {
      throw new UnauthorizedError(error.message)
    }
    throw error
  }
}
