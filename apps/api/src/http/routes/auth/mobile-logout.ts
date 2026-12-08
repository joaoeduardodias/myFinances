import type { FastifyInstance } from 'fastify'
import type { ZodTypeProvider } from 'fastify-type-provider-zod'
import { z } from 'zod'

import { prismaUserSessionStore } from './prisma-user-session-store'
import { createUserSessionService } from './user-session-service'

/**
 * Logout do app nativo: revoga a sessão do refresh token enviado no corpo.
 * Idempotente como o do web (token desconhecido também é 204) e, pelo mesmo
 * motivo da renovação mobile, sem `assertTrustedOrigin`.
 */
export async function mobileLogout(app: FastifyInstance) {
  app.withTypeProvider<ZodTypeProvider>().post(
    '/mobile/sessions/logout',
    {
      schema: {
        tags: ['Auth'],
        summary: 'Revoke a native app session sent in the request body.',
        operationId: 'mobileLogout',
        body: z.object({
          refreshToken: z.string().min(1, 'Informe o refresh token.'),
        }),
        response: { 204: z.null() },
      },
    },
    async (request, reply) => {
      const service = createUserSessionService(prismaUserSessionStore)
      await service.logout(request.body.refreshToken)
      return reply.status(204).send(null)
    },
  )
}
