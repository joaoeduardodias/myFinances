import type { FastifyInstance } from 'fastify'
import type { ZodTypeProvider } from 'fastify-type-provider-zod'
import { z } from 'zod'

import { auth } from '@/http/middlewares/auth'
import { toDbDate } from '@/lib/db-date'
import { addDays } from '@/lib/finance/business-days'
import { prisma } from '@/lib/prisma'
import { todayIso } from '@/lib/today'
import { recurrenceViewSelect, toRecurrenceView } from '@/services/recurrence-view'

import { recurrenceSchema } from '../recurrences/recurrence-schema'
import { serializeTransaction, transactionSchema, transactionSelect } from './transaction-schema'

const REVIEW_WINDOW_DAYS = 90
const REVIEW_ITEMS_PER_GROUP = 50

const group = <T extends z.ZodType>(item: T) => z.object({ total: z.number().int(), items: z.array(item) })

export async function getTransactionReview(app: FastifyInstance) {
  app
    .withTypeProvider<ZodTypeProvider>()
    .register(auth)
    .get(
      '/transactions/review',
      {
        schema: {
          tags: ['Transactions'],
          summary: 'Review queue: suggested recurrences, unpaired transfers and uncategorized transactions.',
          operationId: 'getTransactionReview',
          security: [{ bearerAuth: [] }],
          response: {
            200: z.object({
              recurrences: group(recurrenceSchema),
              transfers: group(transactionSchema),
              uncategorized: group(transactionSchema),
            }),
          },
        },
      },
      async (request, reply) => {
        const userId = await request.getCurrentUserId()
        const today = todayIso()
        const since = toDbDate(addDays(today, -REVIEW_WINDOW_DAYS))

        const recurrenceWhere = { userId, status: 'SUGGESTED' } as const
        const transferWhere = {
          userId,
          isTransfer: true,
          transferPairId: null,
          transferPairOf: null,
          transferLocked: false,
          date: { gte: since },
        } as const
        const uncategorizedWhere = { userId, category: null, isTransfer: false, date: { gte: since } } as const

        const [recurrenceTotal, recurrences, transferTotal, transfers, uncategorizedTotal, uncategorized] =
          await Promise.all([
            prisma.recurrence.count({ where: recurrenceWhere }),
            prisma.recurrence.findMany({
              select: recurrenceViewSelect,
              where: recurrenceWhere,
              orderBy: { createdAt: 'desc' },
              take: REVIEW_ITEMS_PER_GROUP,
            }),
            prisma.transaction.count({ where: transferWhere }),
            prisma.transaction.findMany({
              select: transactionSelect,
              where: transferWhere,
              orderBy: { date: 'desc' },
              take: REVIEW_ITEMS_PER_GROUP,
            }),
            prisma.transaction.count({ where: uncategorizedWhere }),
            prisma.transaction.findMany({
              select: transactionSelect,
              where: uncategorizedWhere,
              orderBy: { date: 'desc' },
              take: REVIEW_ITEMS_PER_GROUP,
            }),
          ])

        // Suggestions have no month status or payroll source, so no transactions or incomes are needed.
        return reply.send({
          recurrences: {
            total: recurrenceTotal,
            items: recurrences.map((row) => toRecurrenceView(row, today, [], [])),
          },
          transfers: { total: transferTotal, items: transfers.map(serializeTransaction) },
          uncategorized: { total: uncategorizedTotal, items: uncategorized.map(serializeTransaction) },
        })
      },
    )
}
