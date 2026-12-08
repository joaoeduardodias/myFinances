import type { FastifyInstance } from 'fastify'
import type { ZodTypeProvider } from 'fastify-type-provider-zod'
import { z } from 'zod'

import { rotateUserSession } from './issue-user-session'

/**
 * Renovação do app nativo: o refresh token vem no corpo, não num cookie. Sem
 * `assertTrustedOrigin` de propósito: a checagem de origem existe porque o
 * navegador anexa o cookie sozinho a uma requisição forjada; um token no corpo
 * não viaja sem quem o guarda, e o app nativo nem manda `Origin`.
 */
export async function mobileRefreshSession(app: FastifyInstance) {
  app.withTypeProvider<ZodTypeProvider>().post(
    '/mobile/sessions/refresh',
    {
      schema: {
        tags: ['Auth'],
        summary: 'Rotate a native app session sent in the request body.',
        operationId: 'mobileRefreshSession',
        body: z.object({
          refreshToken: z.string().min(1, 'Informe o refresh token.'),
        }),
        response: {
          201: z.object({ token: z.string(), refreshToken: z.string() }),
        },
      },
    },
    async (request, reply) => {
      const rotated = await rotateUserSession(reply, request.body.refreshToken)
      return reply
        .status(201)
        .send({ token: rotated.token, refreshToken: rotated.refreshToken })
    },
  )
}
