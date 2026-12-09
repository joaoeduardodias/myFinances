import { describe, expect, it } from 'vitest'

import {
  parseStatementFilters,
  type StatementFilters,
  shiftMonth,
  statementFiltersToParams,
} from './statement-filters'

const TODAY = '2026-12-09'

function parse(query: string) {
  return parseStatementFilters(new URLSearchParams(query), TODAY)
}

describe('parseStatementFilters', () => {
  it('defaults to the current month, page 1, newest first', () => {
    expect(parse('')).toEqual({
      from: '2026-12-01',
      to: '2026-12-31',
      accountIds: [],
      page: 1,
      sort: { column: 'date', order: 'desc' },
    })
  })

  it('reads repeated accountId', () => {
    expect(parse('accountId=a&accountId=b').accountIds).toEqual(['a', 'b'])
  })

  it('ignores unknown kind, source and accountType', () => {
    const filters = parse('kind=x&source=SYSTEM&accountType=NOPE&sort=zzz')
    expect(filters.kind).toBeUndefined()
    expect(filters.source).toBeUndefined()
    expect(filters.accountType).toBeUndefined()
    expect(filters.sort).toEqual({ column: 'date', order: 'desc' })
  })

  it('swaps an inverted period', () => {
    const filters = parse('from=2026-10-20&to=2026-10-05')
    expect(filters.from).toBe('2026-10-05')
    expect(filters.to).toBe('2026-10-20')
  })
})

describe('statementFiltersToParams', () => {
  const full: StatementFilters = {
    from: '2026-10-05',
    to: '2026-10-20',
    accountIds: ['a', 'b'],
    accountType: 'CREDIT',
    category: 'none',
    source: 'MANUAL',
    kind: 'expense',
    q: 'uber',
    page: 3,
    sort: { column: 'amount', order: 'asc' },
  }

  it('round-trips every field through params', () => {
    const params = statementFiltersToParams(full, TODAY)
    expect(params.getAll('accountId')).toEqual(['a', 'b'])
    expect(parseStatementFilters(params, TODAY)).toEqual(full)
  })

  it('omits defaults from params', () => {
    expect(statementFiltersToParams(parse(''), TODAY).toString()).toBe('')
  })
})

describe('shiftMonth', () => {
  it('goes to the whole previous month from a custom period', () => {
    const shifted = shiftMonth(
      { ...parse(''), from: '2026-10-15', to: '2026-10-20', page: 4 },
      -1,
    )
    expect(shifted.from).toBe('2026-09-01')
    expect(shifted.to).toBe('2026-09-30')
    expect(shifted.page).toBe(1)
  })

  it('crosses the year', () => {
    const january = { ...parse(''), from: '2026-01-10', to: '2026-01-31' }
    expect(shiftMonth(january, -1).from).toBe('2025-12-01')
    const december = parse('')
    const next = shiftMonth(december, 1)
    expect(next.from).toBe('2027-01-01')
    expect(next.to).toBe('2027-01-31')
  })
})
