import type { KyInstance } from 'ky'
import { describe, expect, it, vi } from 'vitest'

import { configureApi } from './client'
import {
  getProfileAnswers,
  profileAnswersQueryKey,
  updateProfileAnswers,
} from './profile'

const json = (body: unknown) => ({ json: async () => body })
const api = { get: vi.fn(), patch: vi.fn() }
configureApi(api as unknown as KyInstance)

describe('profile answers http', () => {
  it('reads GET /profile/answers', async () => {
    api.get.mockReturnValue(json({ answers: {} }))
    expect(await getProfileAnswers()).toEqual({ answers: {} })
    expect(api.get).toHaveBeenCalledWith('profile/answers')
  })

  it('sends one step with PATCH /profile/answers', async () => {
    api.patch.mockReturnValue(json({ answers: {} }))
    await updateProfileAnswers({ incomeRange: 'UP_TO_3500', complete: true })
    expect(api.patch).toHaveBeenCalledWith('profile/answers', {
      json: { incomeRange: 'UP_TO_3500', complete: true },
    })
  })

  it('has a stable query key', () => {
    expect(profileAnswersQueryKey).toEqual(['profile-answers'])
  })
})
