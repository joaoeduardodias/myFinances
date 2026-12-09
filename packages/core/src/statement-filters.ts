import type {
  TransactionKind,
  TransactionSortColumn,
} from './http/transactions'
import type { Sort } from './sort'
import type { IsoDate } from './types'

export type AccountTypeFilter = 'BANK' | 'CREDIT' | 'WALLET'
export type SourceFilter = 'PLUGGY' | 'MANUAL'

export interface StatementFilters {
  from: IsoDate
  to: IsoDate
  accountIds: string[]
  accountType?: AccountTypeFilter
  /** Nome da categoria, ou 'none' para as sem categoria. */
  category?: string
  source?: SourceFilter
  kind?: TransactionKind
  q?: string
  page: number
  sort: Sort<TransactionSortColumn>
}

const ACCOUNT_TYPES: AccountTypeFilter[] = ['BANK', 'CREDIT', 'WALLET']
const SOURCES: SourceFilter[] = ['PLUGGY', 'MANUAL']
const KINDS: TransactionKind[] = ['income', 'expense', 'transfer']
const SORT_COLUMNS: TransactionSortColumn[] = [
  'date',
  'description',
  'account',
  'category',
  'amount',
]
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

function pick<T extends string>(options: T[], value: string | null) {
  return options.find((option) => option === value)
}

function monthRange(year: number, month: number) {
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const mm = String(month).padStart(2, '0')
  return {
    from: `${year}-${mm}-01`,
    to: `${year}-${mm}-${String(lastDay).padStart(2, '0')}`,
  }
}

function monthRangeOf(date: IsoDate) {
  const [year, month] = date.split('-').map(Number)
  return monthRange(year, month)
}

function readDate(value: string | null, fallback: IsoDate): IsoDate {
  return value && ISO_DATE.test(value) ? value : fallback
}

export function parseStatementFilters(
  params: URLSearchParams,
  today: IsoDate,
): StatementFilters {
  const month = monthRangeOf(today)
  const first = readDate(params.get('from'), month.from)
  const last = readDate(params.get('to'), month.to)
  const [from, to] = first <= last ? [first, last] : [last, first]
  const filters: StatementFilters = {
    from,
    to,
    accountIds: params.getAll('accountId').filter(Boolean),
    page: Math.max(1, Math.trunc(Number(params.get('page'))) || 1),
    sort: {
      column: pick(SORT_COLUMNS, params.get('sort')) ?? 'date',
      order: params.get('order') === 'asc' ? 'asc' : 'desc',
    },
  }
  const accountType = pick(ACCOUNT_TYPES, params.get('accountType'))
  if (accountType) filters.accountType = accountType
  const source = pick(SOURCES, params.get('source'))
  if (source) filters.source = source
  const kind = pick(KINDS, params.get('kind'))
  if (kind) filters.kind = kind
  const category = params.get('category')
  if (category) filters.category = category
  const q = params.get('q')?.trim()
  if (q) filters.q = q
  return filters
}

/** Todos os filtros, com período e ordenação explícitos: é o que a API recebe. */
export function statementFiltersToApiParams(f: StatementFilters) {
  const params = new URLSearchParams({ from: f.from, to: f.to })
  for (const id of f.accountIds) params.append('accountId', id)
  if (f.accountType) params.set('accountType', f.accountType)
  if (f.category) params.set('category', f.category)
  if (f.source) params.set('source', f.source)
  if (f.kind) params.set('kind', f.kind)
  if (f.q) params.set('q', f.q)
  params.set('page', String(f.page))
  params.set('sort', f.sort.column)
  params.set('order', f.sort.order)
  return params
}

/** Como a API, mas sem o que é padrão (mês corrente, página 1, data decrescente): URL limpa. */
export function statementFiltersToParams(
  f: StatementFilters,
  today: IsoDate,
): URLSearchParams {
  const params = statementFiltersToApiParams(f)
  const month = monthRangeOf(today)
  if (f.from === month.from && f.to === month.to) {
    params.delete('from')
    params.delete('to')
  }
  if (f.page === 1) params.delete('page')
  if (f.sort.column === 'date' && f.sort.order === 'desc') {
    params.delete('sort')
    params.delete('order')
  }
  return params
}

/** Mês inteiro anterior (-1) ou seguinte (+1) ao de `from`, na página 1. */
export function shiftMonth(
  f: StatementFilters,
  delta: number,
): StatementFilters {
  const [year, month] = f.from.split('-').map(Number)
  const shifted = new Date(Date.UTC(year, month - 1 + delta, 1))
  return {
    ...f,
    ...monthRange(shifted.getUTCFullYear(), shifted.getUTCMonth() + 1),
    page: 1,
  }
}
