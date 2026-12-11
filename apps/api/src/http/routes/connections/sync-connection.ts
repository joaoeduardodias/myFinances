import type { FastifyInstance } from 'fastify'
import type { ZodTypeProvider } from 'fastify-type-provider-zod'
import { z } from 'zod'

import { auth } from '@/http/middlewares/auth'
import { prisma } from '@/lib/prisma'
import { REVOKED_STATUS } from '@/services/revoke-connection'
import { syncConnection } from '@/services/sync-connection'

import { ConflictError } from '../_errors/conflict-error'
import { NotFoundError } from '../_errors/not-found-error'
import { asPluggyHttpError } from './pluggy-failure'

export async function syncConnectionRoute(app: FastifyInstance) {
  app
    .withTypeProvider<ZodTypeProvider>()
    .register(auth)
    .post(
      '/connections/:id/sync',
      {
        schema: {
          tags: ['Connections'],
          summary: 'Sync one connection now.',
          operationId: 'syncConnection',
          security: [{ bearerAuth: [] }],
          params: z.object({ id: z.uuid() }),
          response: { 204: z.null() },
        },
      },
      async (request, reply) => {
        const userId = await request.getCurrentUserId()
        const { id } = request.params

        const connection = await prisma.connection.findFirst({
          select: { id: true, status: true },
          where: { id, userId },
        })
        if (!connection) throw new NotFoundError('Conexão não encontrada.')
        if (connection.status === REVOKED_STATUS) {
          throw new ConflictError('Esta conexão foi revogada.')
        }

        await syncConnection(id).catch((error) => {
          throw asPluggyHttpError(error)
        })
        return reply.status(204).send(null)
      },
    )
}
