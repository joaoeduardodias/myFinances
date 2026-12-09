import type { KyInstance } from 'ky'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StatementFilters } from '../statement-filters'
import { configureApi } from './client'
import { exportTransactions, listTransactions } from './transactions'

const filters: StatementFilters = {
  from: '2026-12-01',
  to: '2026-12-31',
  accountIds: ['a', 'b'],
  accountType: 'BANK',
  category: 'none',
  source: 'PLUGGY',
  kind: 'income',
  q: 'pix',
  page: 2,
  sort: { column: 'amount', order: 'asc' },
}

function useGet(response: unknown) {
  const get = vi.fn(() => response)
  configureApi({ get } as unknown as KyInstance)
  return get
}

function searchParamsOf(get: ReturnType<typeof useGet>) {
  const options = get.mock.calls[0] as unknown as [
    string,
    { searchParams: URLSearchParams },
  ]
  return options
}

afterEach(() => vi.restoreAllMocks())

describe('listTransactions', () => {
  it('sends repeated accountId and every filter', async () => {
    const page = { transactions: [], page: 2, totalPages: 3 }
    const get = useGet({ json: async () => page })

    await expect(listTransactions(filters)).resolves.toBe(page)

    const [path, { searchParams }] = searchParamsOf(get)
    expect(path).toBe('transactions')
    expect(searchParams.getAll('accountId')).toEqual(['a', 'b'])
    expect(Object.fromEntries(searchParams)).toMatchObject({
      from: '2026-12-01',
      to: '2026-12-31',
      accountType: 'BANK',
      category: 'none',
      source: 'PLUGGY',
      kind: 'income',
      q: 'pix',
      page: '2',
      sort: 'amount',
      order: 'asc',
    })
  })
})

describe('exportTransactions', () => {
  const bom = [0xef, 0xbb, 0xbf]

  function csvResponse(disposition: string | null) {
    const headers = new Headers()
    if (disposition) headers.set('content-disposition', disposition)
    return new Response(new Uint8Array([...bom, 0x61]), { headers })
  }

  it('keeps the BOM and reads the file name', async () => {
    const get = useGet(
      csvResponse('attachment; filename="extrato-2026-12-01-a-2026-12-31.csv"'),
    )

    const file = await exportTransactions(filters)

    expect(file.fileName).toBe('extrato-2026-12-01-a-2026-12-31.csv')
    expect([...file.bytes]).toEqual([...bom, 0x61])
    const [path, { searchParams }] = searchParamsOf(get)
    expect(path).toBe('transactions/export')
    expect(searchParams.get('page')).toBeNull()
  })

  it('falls back to extrato.csv', async () => {
    useGet(csvResponse(null))
    await expect(exportTransactions(filters)).resolves.toMatchObject({
      fileName: 'extrato.csv',
    })
  })
})
