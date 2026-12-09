import { z } from 'zod'

import { toDbDate } from '@/lib/db-date'
import { parseSearchAmount } from '@/lib/finance/search-amount'
import type { Prisma } from '@/prisma/generated/client'

import { isoDate } from './transaction-schema'

export const TRANSACTION_SORTS = {
  date: (order) => ({ date: order }),
  description: (order) => ({ description: order }),
  account: (order) => ({ account: { name: order } }),
  category: (order) => ({ category: { sort: order, nulls: 'last' } }),
  amount: (order) => ({ amountCents: order }),
} satisfies Record<string, (order: Prisma.SortOrder) => Prisma.TransactionOrderByWithRelationInput>

export const transactionSortQuery = {
  sort: z.enum(Object.keys(TRANSACTION_SORTS) as [keyof typeof TRANSACTION_SORTS]).default('date'),
  order: z.enum(['asc', 'desc']).default('desc'),
}

/** Same order for the list and the export; the tie-breakers keep pagination from repeating or skipping rows. */
export function transactionOrderBy(
  sort: keyof typeof TRANSACTION_SORTS,
  order: Prisma.SortOrder,
): Prisma.TransactionOrderByWithRelationInput[] {
  return [TRANSACTION_SORTS[sort](order), { date: 'desc' }, { id: 'asc' }]
}

/** Unrefined, so callers can `extend` it (e.g. to require `from`/`to`) and then apply `withValidDateRange`. */
export const transactionFiltersShape = z.object({
    from: isoDate.optional(),
    to: isoDate.optional(),
    accountId: z
      .union([z.uuid(), z.array(z.uuid()).max(50)])
      .transform((value) => [value].flat())
      .optional(),
    accountType: z.enum(['BANK', 'CREDIT', 'WALLET']).optional(),
    category: z.string().min(1).optional(),
    kind: z.enum(['income', 'expense', 'transfer']).optional(),
    source: z.enum(['PLUGGY', 'MANUAL']).optional(),
    q: z.string().trim().max(100).optional(),
  })

export function withValidDateRange<T extends z.ZodType<{ from?: string; to?: string }>>(schema: T) {
  return schema.refine(({ from, to }) => !from || !to || from <= to, {
    message: 'A data inicial deve ser antes da final.',
  })
}

export const transactionFiltersQuery = withValidDateRange(transactionFiltersShape)

export type TransactionFilters = z.infer<typeof transactionFiltersQuery>

/** Same shape as `descriptionKey` (lowercase, no accents), keeping digits and punctuation. */
function normalizeSearch(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Prisma passes `contains` to LIKE as is, so `%`, `_` and `\\` must be escaped to match literally. */
function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, '\\$&')
}

function searchCondition(q: string): Prisma.TransactionWhereInput {
  const normalized = normalizeSearch(q)
  const cents = parseSearchAmount(q)
  return {
    OR: [
      { description: { contains: escapeLike(q), mode: 'insensitive' } },
      ...(normalized ? [{ descriptionKey: { contains: escapeLike(normalized) } }] : []),
      ...(cents ? [{ amountCents: { in: [cents, -cents] } }] : []),
    ],
  }
}

/** Every condition goes inside `AND`, so callers can add more without overwriting a field. */
export function buildTransactionWhere(userId: string, filters: TransactionFilters): Prisma.TransactionWhereInput {
  const { from, to, accountId, accountType, category, kind, source, q } = filters
  const and: Prisma.TransactionWhereInput[] = [{ userId }]

  if (from || to) {
    and.push({ date: { ...(from ? { gte: toDbDate(from) } : {}), ...(to ? { lte: toDbDate(to) } : {}) } })
  }
  if (accountId) and.push({ accountId: { in: accountId } })
  if (accountType) and.push({ account: { type: accountType } })
  if (category) and.push({ category: category === 'none' ? null : category })
  if (kind === 'income') and.push({ amountCents: { gt: 0 }, isTransfer: false })
  if (kind === 'expense') and.push({ amountCents: { lt: 0 }, isTransfer: false })
  // Sem filtro de tipo, transferência entre contas fica de fora: o dinheiro não sai do bolso.
  if (kind === 'transfer') and.push({ isTransfer: true })
  if (!kind) and.push({ isTransfer: false })
  if (source) and.push({ source: source === 'PLUGGY' ? { in: ['PLUGGY', 'SYSTEM'] } : source })
  if (q) and.push(searchCondition(q))

  return { AND: and }
}
