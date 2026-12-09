import type { FastifyInstance } from 'fastify'
import type { ZodTypeProvider } from 'fastify-type-provider-zod'
import { z } from 'zod'

import { auth } from '@/http/middlewares/auth'
import { accountsOverview } from '@/lib/finance/accounts-overview'
import { monthlyFlow } from '@/lib/finance/monthly-flow'
import { computeProjection } from '@/lib/finance/projection'
import { todayIso } from '@/lib/today'
import { loadFinanceSnapshot } from '@/services/load-finance-snapshot'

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
  /** Accounts plus Carteira minus what is owed on cards (card balances are positive amounts owed). */
  netWorthCents: z.number().int(),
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
        const { accounts, cardBills, cardsMissingCycle, recurrences, transactions } =
          await loadFinanceSnapshot(userId, today)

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
          netWorthCents: overview.banks.totalCents - overview.cards.totalCents,
          flow: monthlyFlow({ today, accounts, transactions }),
        })
      },
    )
}
