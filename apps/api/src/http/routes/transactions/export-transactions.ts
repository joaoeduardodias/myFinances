import type { FastifyInstance } from 'fastify'
import type { ZodTypeProvider } from 'fastify-type-provider-zod'

import { auth } from '@/http/middlewares/auth'
import { toCsv } from '@/lib/csv'
import { fromDbDate } from '@/lib/db-date'
import { prisma } from '@/lib/prisma'

import { BadRequestError } from '../_errors/bad-request-error'
import {
  buildTransactionWhere,
  transactionFiltersShape,
  transactionOrderBy,
  transactionSortQuery,
  withValidDateRange,
} from './transaction-filters'
import { isoDate } from './transaction-schema'

const MAX_EXPORT_ROWS = 10_000

const ACCOUNT_TYPE_LABEL = { BANK: 'Conta', CREDIT: 'Cartão', WALLET: 'Carteira' } as const

const AMOUNT_COLUMN = 6
const HEADER = ['Data', 'Descrição', 'Conta', 'Tipo de conta', 'Categoria', 'Origem', 'Valor', 'Transferência']

function formatDate(isoValue: string): string {
  const [year, month, day] = isoValue.split('-')
  return `${day}/${month}/${year}`
}

/** Signed, comma decimal, no currency symbol or thousands separator (`-1234,56`). */
function formatAmount(cents: number): string {
  const sign = cents < 0 ? '-' : ''
  const abs = Math.abs(cents)
  return `${sign}${Math.floor(abs / 100)},${String(abs % 100).padStart(2, '0')}`
}

export async function exportTransactions(app: FastifyInstance) {
  app
    .withTypeProvider<ZodTypeProvider>()
    .register(auth)
    .get(
      '/transactions/export',
      {
        schema: {
          tags: ['Transactions'],
          summary: 'Export the filtered transactions as CSV (up to 10,000 rows).',
          operationId: 'exportTransactions',
          security: [{ bearerAuth: [] }],
          querystring: withValidDateRange(
            transactionFiltersShape.extend({ from: isoDate, to: isoDate, ...transactionSortQuery }),
          ),
        },
      },
      async (request, reply) => {
        const userId = await request.getCurrentUserId()
        const { sort, order, ...filters } = request.query
        const where = buildTransactionWhere(userId, filters)

        if ((await prisma.transaction.count({ where })) > MAX_EXPORT_ROWS) {
          throw new BadRequestError('Período grande demais para exportar. Escolha um período menor.')
        }

        const rows = await prisma.transaction.findMany({
          where,
          orderBy: transactionOrderBy(sort, order),
          select: {
            date: true,
            description: true,
            amountCents: true,
            category: true,
            isTransfer: true,
            source: true,
            account: { select: { name: true, type: true } },
          },
        })

        const csv = toCsv(
          HEADER,
          rows.map((row) => [
            formatDate(fromDbDate(row.date)),
            row.description,
            row.account.name,
            ACCOUNT_TYPE_LABEL[row.account.type],
            row.category ?? '',
            row.source === 'MANUAL' ? 'Lançado à mão' : 'Pluggy',
            formatAmount(row.amountCents),
            row.isTransfer ? 'Sim' : 'Não',
          ]),
          [AMOUNT_COLUMN],
        )

        return reply
          .header('Content-Type', 'text/csv; charset=utf-8')
          .header('Content-Disposition', `attachment; filename="extrato-${filters.from}-a-${filters.to}.csv"`)
          .send(csv)
      },
    )
}
