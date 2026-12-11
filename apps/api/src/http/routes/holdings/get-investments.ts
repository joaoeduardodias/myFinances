import type { FastifyInstance } from 'fastify'
import type { ZodTypeProvider } from 'fastify-type-provider-zod'
import { z } from 'zod'

import { auth } from '@/http/middlewares/auth'
import { fromDbDate } from '@/lib/db-date'
import { rateLabel } from '@/lib/finance/loan-terms'
import { prisma } from '@/lib/prisma'
import { institutionName } from '@/services/debts'

const investmentSchema = z.object({
  id: z.string(),
  name: z.string(),
  institution: z.string().nullable(),
  issuer: z.string().nullable(),
  subtype: z.string().nullable(),
  balanceCents: z.number().int(),
  investedCents: z.number().int().nullable(),
  rateLabel: z.string().nullable(),
  dueDate: z.string().nullable(),
})

export async function getInvestments(app: FastifyInstance) {
  app
    .withTypeProvider<ZodTypeProvider>()
    .register(auth)
    .get(
      '/investments',
      {
        schema: {
          tags: ['Holdings'],
          summary: 'List the active Pluggy investments of the authenticated user.',
          operationId: 'getInvestments',
          security: [{ bearerAuth: [] }],
          response: { 200: z.object({ investments: z.array(investmentSchema) }) },
        },
      },
      async (request, reply) => {
        const userId = await request.getCurrentUserId()
        const rows = await prisma.investment.findMany({
          where: { userId },
          include: { connection: { select: { institutionCode: true } } },
          orderBy: [{ dueDate: { sort: 'asc', nulls: 'last' } }, { name: 'asc' }],
        })
        return reply.send({
          investments: rows.map((row) => ({
            id: row.id,
            name: row.name,
            institution: institutionName(row.connection.institutionCode),
            issuer: row.issuer,
            subtype: row.subtype,
            balanceCents: row.balanceCents,
            investedCents: row.investedCents,
            rateLabel: rateLabel(row.rate, row.rateType),
            dueDate: row.dueDate ? fromDbDate(row.dueDate) : null,
          })),
        })
      },
    )
}
