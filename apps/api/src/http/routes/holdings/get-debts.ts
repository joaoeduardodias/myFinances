import type { FastifyInstance } from 'fastify'
import type { ZodTypeProvider } from 'fastify-type-provider-zod'
import { z } from 'zod'

import { auth } from '@/http/middlewares/auth'
import { todayIso } from '@/lib/today'
import { listDebts } from '@/services/debts'

const debtSchema = z.object({
  id: z.string(),
  source: z.enum(['PLUGGY', 'MANUAL']),
  name: z.string(),
  institution: z.string().nullable(),
  balanceCents: z.number().int().nullable(),
  balanceEstimated: z.boolean(),
  annualRate: z.number().nullable(),
  monthlyPaymentCents: z.number().int().nullable(),
  paidInstallments: z.number().int().nullable(),
  totalInstallments: z.number().int().nullable(),
  remainingInstallments: z.number().int().nullable(),
  endsOn: z.string().nullable(),
  contractedOn: z.string().nullable(),
  overdueInstallments: z.number().int().nullable(),
  payrollDeduction: z.boolean(),
})

export async function getDebts(app: FastifyInstance) {
  app
    .withTypeProvider<ZodTypeProvider>()
    .register(auth)
    .get(
      '/debts',
      {
        schema: {
          tags: ['Holdings'],
          summary: 'List Pluggy loan contracts and manually entered loans of the authenticated user.',
          operationId: 'getDebts',
          security: [{ bearerAuth: [] }],
          response: { 200: z.object({ debts: z.array(debtSchema) }) },
        },
      },
      async (request, reply) => {
        const userId = await request.getCurrentUserId()
        return reply.send({ debts: await listDebts(userId, todayIso()) })
      },
    )
}
