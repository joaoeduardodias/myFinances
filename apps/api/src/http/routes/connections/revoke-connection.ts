import type { FastifyInstance } from 'fastify'
import type { ZodTypeProvider } from 'fastify-type-provider-zod'
import { z } from 'zod'

import { auth } from '@/http/middlewares/auth'
import { prisma } from '@/lib/prisma'
import { revokeConnection } from '@/services/revoke-connection'

import { NotFoundError } from '../_errors/not-found-error'
import { asPluggyHttpError } from './pluggy-failure'

export async function revokeConnectionRoute(app: FastifyInstance) {
  app
    .withTypeProvider<ZodTypeProvider>()
    .register(auth)
    .post(
      '/connections/:id/revoke',
      {
        schema: {
          tags: ['Connections'],
          summary: 'Revoke the Pluggy access of a connection, keeping its data.',
          operationId: 'revokeConnection',
          security: [{ bearerAuth: [] }],
          params: z.object({ id: z.uuid() }),
          response: { 204: z.null() },
        },
      },
      async (request, reply) => {
        const userId = await request.getCurrentUserId()
        const connection = await prisma.connection.findFirst({
          select: { id: true, pluggyItemId: true, status: true },
          where: { id: request.params.id, userId },
        })
        if (!connection) throw new NotFoundError('Conexão não encontrada.')

        await revokeConnection(connection).catch((error) => {
          throw asPluggyHttpError(error)
        })
        return reply.status(204).send(null)
      },
    )
}
