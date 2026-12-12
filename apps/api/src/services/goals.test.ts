import { describe, expect, it, vi } from 'vitest'

import { makePrismaMock } from '@/test/helpers'

const prismaMock = makePrismaMock()
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))

const { syncGoalsSafely } = await import('./goals')

describe('syncGoalsSafely', () => {
  it('logs and resolves when the goals cannot be updated, so the sync goes on', async () => {
    prismaMock.savingsGoal.findMany.mockRejectedValue(new Error('db down'))
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})

    await expect(syncGoalsSafely('user-1', '2026-12')).resolves.toBeUndefined()

    expect(log).toHaveBeenCalledWith('Failed to update savings goals after sync', expect.anything())
  })
})
