import type { FastifyInstance } from 'fastify'
import type { ZodTypeProvider } from 'fastify-type-provider-zod'
import { z } from 'zod'

import { auth } from '@/http/middlewares/auth'
import { accountsOverview } from '@/lib/finance/accounts-overview'
import { monthLeft } from '@/lib/finance/month-left'
import { monthlyFlow } from '@/lib/finance/monthly-flow'
import { computeProjection } from '@/lib/finance/projection'
import { todayIso } from '@/lib/today'
import { loadFinanceSnapshot } from '@/services/load-finance-snapshot'
import { loadInvestmentsCents } from '@/services/reserve'

import { cardsMissingCycleSchema } from '../cards/card-schema'

const accountLineSchema = z.object({
  id: z.string(),
  name: z.string(),
  number: z.string().nullable(),
  balanceCents: z.number().int(),
})

const dashboardSchema = z.object({
  today: z.string(),
  balanceCents: z.number().int(),
  nextIncome: z
    .object({
      recurrenceId: z.string(),
      description: z.string(),
      date: z.string(),
      amountCents: z.number().int(),
    })
    .nullable(),
  windowEnd: z.string(),
  days: z.number().int(),
  noIncomeConfigured: z.boolean(),
  payables: z.array(
    z.object({
      kind: z.enum(['BILL', 'RECURRENCE']),
      refId: z.string(),
      description: z.string(),
      dueDate: z.string(),
      amountCents: z.number().int(),
    }),
  ),
  payableTotalCents: z.number().int(),
  availableCents: z.number().int(),
  perDayCents: z.number().int(),
  /** Cash plus investments minus card bills and the month's unpaid bills. */
  monthLeft: z.object({
    totalCents: z.number().int(),
    cashCents: z.number().int(),
    investmentsCents: z.number().int(),
    cardBillsCents: z.number().int(),
    billsCents: z.number().int(),
    billsCount: z.number().int(),
  }),
  cardsMissingCycle: cardsMissingCycleSchema,
  banks: z.object({
    totalCents: z.number().int(),
    groups: z.array(
      z.object({
        key: z.string(),
        kind: z.enum(['BANK', 'WALLET']),
        name: z.string(),
        logoUrl: z.string().nullable(),
        balanceCents: z.number().int(),
        accounts: z.array(accountLineSchema),
      }),
    ),
  }),
  cards: z.object({
    totalCents: z.number().int(),
    limitCents: z.number().int().nullable(),
    limitUsedCents: z.number().int(),
    items: z.array(accountLineSchema.extend({ creditLimitCents: z.number().int().nullable() })),
  }),
  flow: z.array(
    z.object({
      month: z.string(),
      creditCents: z.number().int(),
      debitCents: z.number().int(),
      cardCents: z.number().int(),
    }),
  ),
})

export async function getDashboard(app: FastifyInstance) {
  app
    .withTypeProvider<ZodTypeProvider>()
    .register(auth)
    .get(
      '/dashboard',
      {
        schema: {
          tags: ['Dashboard'],
          summary: 'How much can be spent until the next income, the accounts and cards, and the monthly flow.',
          operationId: 'getDashboard',
          security: [{ bearerAuth: [] }],
          response: { 200: dashboardSchema },
        },
      },
      async (request, reply) => {
        const userId = await request.getCurrentUserId()
        const today = todayIso()
        const [{ accounts, cardBills, cardsMissingCycle, recurrences, transactions }, investmentsCents] =
          await Promise.all([loadFinanceSnapshot(userId, today), loadInvestmentsCents(userId)])

        const cardNames = Object.fromEntries(
          accounts.filter((a) => a.type === 'CREDIT').map((a) => [a.id, a.name]),
        )
        const projection = computeProjection({
          today,
          accounts,
          recurrences,
          transactions,
          cardBills,
          cardNames,
        })
        const overview = accountsOverview(accounts)
        return reply.send({
          ...projection,
          cardsMissingCycle,
          ...overview,
          monthLeft: monthLeft({ today, accounts, investmentsCents, recurrences, transactions }),
          flow: monthlyFlow({ today, accounts, transactions }),
        })
      },
    )
}
