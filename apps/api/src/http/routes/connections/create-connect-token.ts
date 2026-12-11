import type { FastifyInstance } from 'fastify'
import type { ZodTypeProvider } from 'fastify-type-provider-zod'
import { z } from 'zod'

import { auth } from '@/http/middlewares/auth'
import { pluggy } from '@/lib/pluggy/client'
import { prisma } from '@/lib/prisma'
import { REVOKED_STATUS } from '@/services/revoke-connection'

import { ConflictError } from '../_errors/conflict-error'
import { NotFoundError } from '../_errors/not-found-error'

/** Id do conector MeuPluggy na Pluggy (GET /connectors?name=MeuPluggy). */
export const MEU_PLUGGY_CONNECTOR_ID = 200

export async function createConnectToken(app: FastifyInstance) {
  app
    .withTypeProvider<ZodTypeProvider>()
    .register(auth)
    .post(
      '/connections/connect-token',
      {
        schema: {
          tags: ['Connections'],
          summary: 'Create a short-lived Pluggy Connect token, to connect or to renew a connection.',
          operationId: 'createConnectToken',
          security: [{ bearerAuth: [] }],
          body: z.object({ connectionId: z.uuid().optional() }).nullish(),
          response: {
            200: z.object({
              accessToken: z.string(),
              connectorId: z.number(),
              /** Só ao renovar: o widget recebe em `updateItem`. */
              itemId: z.string().optional(),
            }),
          },
        },
      },
      async (request, reply) => {
        const userId = await request.getCurrentUserId()
        const connectionId = request.body?.connectionId
        if (!connectionId) {
          const accessToken = await pluggy.createConnectToken(userId)
          return reply.send({ accessToken, connectorId: MEU_PLUGGY_CONNECTOR_ID })
        }

        const connection = await prisma.connection.findFirst({
          select: { pluggyItemId: true, status: true },
          where: { id: connectionId, userId },
        })
        if (!connection) throw new NotFoundError('Conexão não encontrada.')
        // O item revogado não existe mais na Pluggy: só conectando de novo.
        if (connection.status === REVOKED_STATUS) {
          throw new ConflictError('Esta conexão foi revogada. Conecte o banco de novo.')
        }
        const accessToken = await pluggy.createConnectToken(userId, connection.pluggyItemId)
        return reply.send({
          accessToken,
          connectorId: MEU_PLUGGY_CONNECTOR_ID,
          itemId: connection.pluggyItemId,
        })
      },
    )
}
