import type { KyInstance } from 'ky'
import { describe, expect, it, vi } from 'vitest'

import { configureApi } from './client'
import { confirmRecurrence, getTransactionReview } from './review'

describe('review calls', () => {
  it('getTransactionReview calls GET transactions/review', async () => {
    const body = {
      recurrences: { total: 0, items: [] },
      transfers: { total: 0, items: [] },
      uncategorized: { total: 0, items: [] },
    }
    const get = vi.fn(() => ({ json: async () => body }))
    configureApi({ get } as unknown as KyInstance)

    await expect(getTransactionReview()).resolves.toBe(body)
    expect(get).toHaveBeenCalledWith('transactions/review')
  })

  it('confirmRecurrence patches the status', async () => {
    const patch = vi.fn(async () => new Response())
    configureApi({ patch } as unknown as KyInstance)

    await confirmRecurrence('r1')

    expect(patch).toHaveBeenCalledWith('recurrences/r1', {
      json: { status: 'CONFIRMED' },
    })
  })
})
