import type { FastifyInstance } from 'fastify'
import type { ZodTypeProvider } from 'fastify-type-provider-zod'
import { z } from 'zod'

import { UnauthorizedError } from '../_errors/unauthorized-error'
import { rotateUserSession } from './issue-user-session'
import {
  assertTrustedOrigin,
  readSessionCookie,
  setSessionCookie,
} from './session-cookie'

export async function refreshSession(app: FastifyInstance) {
  app.withTypeProvider<ZodTypeProvider>().post(
    '/sessions/refresh',
    {
      schema: {
        tags: ['Auth'],
        summary: 'Rotate the user session kept in the refresh token cookie.',
        operationId: 'refreshSession',
        response: {
          201: z.object({ token: z.string() }),
        },
      },
    },
    async (request, reply) => {
      assertTrustedOrigin(request)
      const refreshToken = readSessionCookie(request)
      if (!refreshToken) {
        throw new UnauthorizedError('Sessão expirada. Entre novamente.')
      }
      // Numa falha, sem apagar o cookie: com duas abas renovando juntas, a que
      // perde a corrida cai no 401, e apagar levaria o cookie novo da outra.
      const rotated = await rotateUserSession(reply, refreshToken)
      setSessionCookie(reply, rotated.refreshToken, rotated.expiresAt)
      return reply.status(201).send({ token: rotated.token })
    },
  )
}
