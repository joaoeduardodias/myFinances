import type { FastifyInstance } from 'fastify'
import type { ZodTypeProvider } from 'fastify-type-provider-zod'
import { z } from 'zod'

import { auth } from '@/http/middlewares/auth'
import { fromDbDate } from '@/lib/db-date'
import { rateLabel } from '@/lib/finance/loan-terms'
import { institutionName } from '@/services/debts'
import { listGoalSources } from '@/services/goal-commands'

export async function listGoalSourcesRoute(app: FastifyInstance) {
  app
    .withTypeProvider<ZodTypeProvider>()
    .register(auth)
    .get(
      '/goal-sources',
      {
        schema: {
          tags: ['Goals'],
          summary: 'Lists the investments and bank accounts that can back a savings goal.',
          operationId: 'listGoalSources',
          security: [{ bearerAuth: [] }],
          response: {
            200: z.object({
              investments: z.array(
                z.object({
                  id: z.string(),
                  name: z.string(),
                  institution: z.string().nullable(),
                  issuer: z.string().nullable(),
                  balanceCents: z.number().int(),
                  investedCents: z.number().int().nullable(),
                  rateLabel: z.string().nullable(),
                  dueDate: z.string().nullable(),
                  goalId: z.string().nullable(),
                }),
              ),
              accounts: z.array(
                z.object({ id: z.string(), name: z.string(), balanceCents: z.number().int(), goalId: z.string().nullable() }),
              ),
            }),
          },
        },
      },
      async (request, reply) => {
        const userId = await request.getCurrentUserId()
        const { investments, accounts } = await listGoalSources(userId)
        return reply.send({
          investments: investments.map((row) => ({
            id: row.id,
            name: row.name,
            institution: institutionName(row.connection.institutionCode),
            issuer: row.issuer,
            balanceCents: row.balanceCents,
            investedCents: row.investedCents,
            rateLabel: rateLabel(row.rate, row.rateType),
            dueDate: row.dueDate ? fromDbDate(row.dueDate) : null,
            goalId: row.goalSource?.goalId ?? null,
          })),
          accounts: accounts.map((row) => ({
            id: row.id,
            name: row.name,
            balanceCents: row.balanceCents,
            goalId: row.goalSource?.goalId ?? null,
          })),
        })
      },
    )
}
