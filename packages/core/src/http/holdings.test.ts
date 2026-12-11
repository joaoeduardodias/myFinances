import type { KyInstance } from 'ky'
import { describe, expect, it, vi } from 'vitest'

import { configureApi } from './client'
import { listDebts, listInvestments } from './holdings'

const get = vi.fn()
configureApi({ get } as unknown as KyInstance)

describe('holdings http', () => {
  it('listInvestments reads GET /investments', async () => {
    get.mockReturnValue({ json: async () => ({ investments: [{ id: 'i1' }] }) })
    expect(await listInvestments()).toEqual([{ id: 'i1' }])
    expect(get).toHaveBeenCalledWith('investments')
  })

  it('listDebts reads GET /debts', async () => {
    get.mockReturnValue({ json: async () => ({ debts: [{ id: 'd1' }] }) })
    expect(await listDebts()).toEqual([{ id: 'd1' }])
    expect(get).toHaveBeenCalledWith('debts')
  })
})
