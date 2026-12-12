import type { KyInstance } from 'ky'
import { describe, expect, it, vi } from 'vitest'

import { configureApi } from './client'
import {
  createContribution,
  createGoal,
  deleteGoal,
  getGoal,
  listGoalSources,
  listGoals,
  updateGoal,
} from './goals'

const json = (body: unknown) => ({ json: async () => body })
const api = { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() }
configureApi(api as unknown as KyInstance)

describe('goals http', () => {
  it('listGoals reads GET /goals with the free surplus', async () => {
    api.get.mockReturnValue(json({ goals: [], freeSurplusCents: 1_000 }))
    expect(await listGoals()).toEqual({ goals: [], freeSurplusCents: 1_000 })
    expect(api.get).toHaveBeenCalledWith('goals')
  })

  it('getGoal and listGoalSources read their routes', async () => {
    api.get.mockReturnValue(json({}))
    await getGoal('g1')
    await listGoalSources()
    expect(api.get).toHaveBeenCalledWith('goals/g1')
    expect(api.get).toHaveBeenCalledWith('goal-sources')
  })

  it('writes go to their routes', async () => {
    api.post.mockReturnValue(json({ id: 'x' }))
    const input = {
      name: 'Viagem',
      category: 'TRAVEL' as const,
      targetCents: 1,
      deadlineMonth: null,
      monthlyCents: 0,
      annualRate: null,
      mode: 'MANUAL' as const,
    }
    expect(await createGoal(input)).toEqual({ id: 'x' })
    expect(api.post).toHaveBeenCalledWith('goals', { json: input })
    await createContribution('g1', {
      kind: 'DEPOSIT',
      amountCents: 5,
      date: '2026-12-12',
    })
    expect(api.post).toHaveBeenCalledWith('goals/g1/contributions', {
      json: { kind: 'DEPOSIT', amountCents: 5, date: '2026-12-12' },
    })
    await updateGoal('g1', { status: 'PAUSED' })
    expect(api.patch).toHaveBeenCalledWith('goals/g1', {
      json: { status: 'PAUSED' },
    })
    await deleteGoal('g1')
    expect(api.delete).toHaveBeenCalledWith('goals/g1')
  })
})
