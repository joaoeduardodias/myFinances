import type { FastifyInstance } from 'fastify'
import type { ZodTypeProvider } from 'fastify-type-provider-zod'
import { z } from 'zod'

import { auth } from '@/http/middlewares/auth'
import { fromDbDate } from '@/lib/db-date'
import { prisma } from '@/lib/prisma'

import { buildTransactionWhere, TRANSACTION_SORTS, transactionFiltersQuery } from './transaction-filters'
import { isoDate, serializeTransaction, transactionSchema, transactionSelect } from './transaction-schema'

const PAGE_SIZE = 50

export async function getTransactions(app: FastifyInstance) {
  app
    .withTypeProvider<ZodTypeProvider>()
    .register(auth)
    .get(
      '/transactions',
      {
        schema: {
          tags: ['Transactions'],
          summary: 'List the transactions of the authenticated user, cards included (50 per page).',
          operationId: 'getTransactions',
          security: [{ bearerAuth: [] }],
          querystring: transactionFiltersQuery.extend({
            page: z.coerce.number().int().min(1).default(1),
            sort: z.enum(Object.keys(TRANSACTION_SORTS) as [keyof typeof TRANSACTION_SORTS]).default('date'),
            order: z.enum(['asc', 'desc']).default('desc'),
          }),
          response: {
            200: z.object({
              transactions: z.array(transactionSchema),
              page: z.number().int(),
              totalPages: z.number().int(),
              totals: z.object({
                incomeCents: z.number().int(),
                expenseCents: z.number().int(),
                netCents: z.number().int(),
              }),
              days: z.array(z.object({ date: isoDate, netCents: z.number().int() })),
            }),
          },
        },
      },
      async (request, reply) => {
        const userId = await request.getCurrentUserId()
        const { page, sort, order, ...filters } = request.query
        const where = buildTransactionWhere(userId, filters)

        const sumOf = async (sign: 'gt' | 'lt') => {
          const { _sum } = await prisma.transaction.aggregate({
            where: { AND: [where, { isTransfer: false, amountCents: { [sign]: 0 } }] },
            _sum: { amountCents: true },
          })
          return _sum.amountCents ?? 0
        }

        const [count, rows, incomeCents, expenseCents] = await Promise.all([
          prisma.transaction.count({ where }),
          prisma.transaction.findMany({
            select: transactionSelect,
            where,
            // Desempate estável para a paginação não repetir nem pular linhas.
            orderBy: [TRANSACTION_SORTS[sort](order), { date: 'desc' }, { id: 'asc' }],
            skip: (page - 1) * PAGE_SIZE,
            take: PAGE_SIZE,
          }),
          sumOf('gt'),
          sumOf('lt'),
        ])

        // Líquido do dia inteiro (não só da página), para o cabeçalho do dia não mentir quando a página corta o dia.
        const pageDates = [...new Map(rows.map((row) => [fromDbDate(row.date), row.date])).values()]
        const dayGroups = pageDates.length
          ? await prisma.transaction.groupBy({
              by: ['date'],
              where: { AND: [where, { isTransfer: false, date: { in: pageDates } }] },
              _sum: { amountCents: true },
            })
          : []
        const netByDate = new Map(dayGroups.map((group) => [fromDbDate(group.date), group._sum.amountCents ?? 0]))

        return reply.send({
          transactions: rows.map(serializeTransaction),
          page,
          totalPages: Math.max(1, Math.ceil(count / PAGE_SIZE)),
          totals: { incomeCents, expenseCents, netCents: incomeCents + expenseCents },
          days: pageDates.map((date) => ({ date: fromDbDate(date), netCents: netByDate.get(fromDbDate(date)) ?? 0 })),
        })
      },
    )
}
