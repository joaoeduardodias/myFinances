import type { FastifyInstance } from 'fastify'
import type { ZodTypeProvider } from 'fastify-type-provider-zod'
import { z } from 'zod'

import { auth } from '@/http/middlewares/auth'
import { todayIso } from '@/lib/today'
import { buildMonthReport } from '@/services/month-report'

import { assertMonthInWindow, monthQuerySchema } from '../analysis/month-query'

const cents = z.number().int()

const monthReportSchema = z.object({
  month: z.string(),
  previousMonth: z.string().nullable(),
  partial: z.boolean(),
  score: z.object({
    total: z.number().int().nullable(),
    parts: z.array(
      z.object({
        key: z.enum(['SURPLUS', 'DEBTS', 'LIMITS', 'RESERVE']),
        points: z.number().nullable(),
        ratio: z.number().nullable(),
        missing: z.enum(['NO_INCOME', 'NO_LIMITS', 'NO_ESSENTIAL']).nullable(),
        asOfToday: z.boolean(),
      }),
    ),
  }),
  split: z.object({
    incomeCents: cents,
    needsCents: cents,
    wantsCents: cents,
    futureCents: cents,
    unclassifiedCents: cents,
  }),
  categories: z.array(
    z.object({
      category: z.string().nullable(),
      group: z.enum(['essential', 'avoidable', 'emergency', 'debt', 'unclassified']),
      totalCents: cents,
      previousCents: cents.nullable(),
    }),
  ),
  /** Alvo da parte Reserva, em meses de essencial. */
  reserveTargetMonths: z.number().int(),
})

export async function getMonthReport(app: FastifyInstance) {
  app
    .withTypeProvider<ZodTypeProvider>()
    .register(auth)
    .get(
      '/reports/month',
      {
        schema: {
          tags: ['Reports'],
          summary: 'Health score, 50/30/20 split and top categories against the previous month, for one month of the last 12.',
          operationId: 'getMonthReport',
          security: [{ bearerAuth: [] }],
          querystring: z.object({ month: monthQuerySchema.optional() }),
          response: { 200: monthReportSchema },
        },
      },
      async (request, reply) => {
        const userId = await request.getCurrentUserId()
        const today = todayIso()
        const { month } = request.query
        assertMonthInWindow(month, today)
        return reply.send(await buildMonthReport(userId, today, month ?? today.slice(0, 7)))
      },
    )
}
