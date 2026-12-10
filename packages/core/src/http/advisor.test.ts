import type { KyInstance } from 'ky'
import { describe, expect, it, vi } from 'vitest'

import {
  askAdvisor,
  commentSimulation,
  createSimulation,
  decideSimulation,
  getAdvisorSuggestions,
  listSimulations,
  setSimulationAlert,
  updateAdvisorProfile,
} from './advisor'
import { configureApi } from './client'

const post = vi.fn()
const get = vi.fn()
const patch = vi.fn()
configureApi({ post, get, patch } as unknown as KyInstance)
const json = (value: unknown = {}) => ({ json: async () => value })

// A API espera o Gemini até 60 s (duas vezes em 503): os 10 s padrão do ky cortariam antes.
describe('askAdvisor', () => {
  it('espera mais que as duas tentativas da API', async () => {
    post.mockReturnValue({ json: async () => ({ answer: 'ok' }) })

    await askAdvisor('oi')

    expect(post).toHaveBeenCalledWith('advisor/questions', {
      json: { question: 'oi' },
      timeout: 130_000,
    })
  })
})

describe('purchase simulations', () => {
  it.each([
    [
      'createSimulation',
      () =>
        createSimulation({
          description: 'TV',
          totalCents: 1,
          installments: 1,
          paymentMethod: 'CASH',
        }),
      post,
      [
        'advisor/simulations',
        {
          json: {
            description: 'TV',
            totalCents: 1,
            installments: 1,
            paymentMethod: 'CASH',
          },
        },
      ],
    ],
    ['listSimulations', () => listSimulations(), get, ['advisor/simulations']],
    [
      'decideSimulation',
      () => decideSimulation('s1', 'BOUGHT', 'a1'),
      patch,
      [
        'advisor/simulations/s1/decision',
        { json: { decision: 'BOUGHT', accountId: 'a1' } },
      ],
    ],
    [
      'setSimulationAlert',
      () => setSimulationAlert('s1', false),
      patch,
      ['advisor/simulations/s1/alert', { json: { active: false } }],
    ],
    [
      'commentSimulation',
      () => commentSimulation('s1'),
      post,
      ['advisor/simulations/s1/comment', { timeout: 130_000 }],
    ],
    [
      'getAdvisorSuggestions',
      () => getAdvisorSuggestions(),
      get,
      ['advisor/suggestions'],
    ],
    [
      'updateAdvisorProfile',
      () => updateAdvisorProfile(2),
      patch,
      ['advisor/profile', { json: { dependents: 2 } }],
    ],
  ] as const)('%s calls the API', async (_name, run, method, args) => {
    method.mockReset().mockReturnValue(json())
    await run()
    expect(method).toHaveBeenCalledWith(...args)
  })
})
