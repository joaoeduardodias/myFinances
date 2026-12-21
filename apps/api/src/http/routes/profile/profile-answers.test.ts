import { beforeEach, describe, expect, it, vi } from 'vitest'

import { authHeaders, buildTestApp, makePrismaMock, resetPrismaMocks, signToken, uuid } from '@/test/helpers'

const prismaMock = makePrismaMock()
const loadAnalysisInput = vi.fn()

vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))
vi.mock('@/services/load-analysis', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/load-analysis')>()),
  loadAnalysisInput,
}))

const { getProfileAnswersRoute } = await import('./get-profile-answers')
const { updateProfileAnswersRoute } = await import('./update-profile-answers')

const userA = uuid('user-a')

const storedRow = {
  userId: userA,
  incomeType: null,
  incomeVaries: null,
  maritalStatus: null,
  billSplit: null,
  supportsSomeone: null,
  supportWho: null,
  supportMonthlyCents: null,
  supportPayment: null,
  mainGoal: null,
  mainGoalDeadline: null,
  worry: null,
  monthlyIncomeCents: null,
  incomeRange: null,
  activities: [],
  activitiesAnswered: false,
  household: null,
  dependentsCount: null,
  mainPriority: null,
  adviceStyle: null,
  completedAt: null,
  dismissedAt: null,
  updatedAt: new Date('2026-12-17T12:00:00Z'),
}

async function call(method: 'GET' | 'PATCH', payload?: object) {
  const app = await buildTestApp(getProfileAnswersRoute, updateProfileAnswersRoute)
  const token = await signToken(app, { sub: userA })
  return app.inject({ method, url: '/profile/answers', headers: authHeaders(token), payload })
}

beforeEach(() => {
  resetPrismaMocks(prismaMock)
  prismaMock.$transaction.mockImplementation((cb: (tx: typeof prismaMock) => unknown) => cb(prismaMock))
  loadAnalysisInput.mockReset().mockResolvedValue({ transactions: [], overrides: new Map() })
  prismaMock.account.findMany.mockResolvedValue([{ balanceCents: 500_000 }])
  prismaMock.investment.findMany.mockResolvedValue([])
  prismaMock.userProfile.findUnique.mockResolvedValue(null)
  prismaMock.userProfile.upsert.mockImplementation(async ({ create }) => ({ ...storedRow, ...create }))
  prismaMock.dependent.findMany.mockResolvedValue([])
  prismaMock.dependent.count.mockResolvedValue(0)
})

describe('GET /profile', () => {
  it('returns empty answers and the default 6-month reserve without a profile', async () => {
    const res = await call('GET')

    expect(res.statusCode).toBe(200)
    expect(res.json()).toMatchObject({
      answers: {
        monthlyIncomeCents: null,
        incomeRange: null,
        activities: null,
        household: null,
        dependentsCount: null,
        mainPriority: null,
        adviceStyle: null,
      },
      completedAt: null,
      dismissedAt: null,
      reserve: { targetMonths: 6, reasons: ['DEFAULT'], savedCents: 500_000, essentialMedianCents: 0 },
    })
    expect(res.json().answers).not.toHaveProperty('dependents')
  })

  it('reads activities as null until the step is answered, and [] after "none"', async () => {
    prismaMock.userProfile.findUnique.mockResolvedValue({ ...storedRow, activities: [], activitiesAnswered: true })
    expect((await call('GET')).json().answers.activities).toEqual([])
  })
})

describe('reserve in reais', () => {
  it('estimates from the typed income without spending data', async () => {
    prismaMock.userProfile.findUnique.mockResolvedValue({ ...storedRow, monthlyIncomeCents: 1_035_000, incomeRange: 'FROM_7500_TO_15000' })

    const { reserve } = (await call('GET')).json()

    expect(reserve).toMatchObject({ targetMonths: 6, essentialMedianCents: 0, targetCents: 6_210_000, estimated: true })
  })

  it('estimates from the range midpoint when only the range came', async () => {
    prismaMock.userProfile.findUnique.mockResolvedValue({ ...storedRow, incomeRange: 'UP_TO_3500' })

    expect((await call('GET')).json().reserve).toMatchObject({ targetCents: 1_050_000, estimated: true })
  })

  it('has no amount without spending data nor income', async () => {
    expect((await call('GET')).json().reserve).toMatchObject({ targetCents: null, estimated: false })
  })

})

describe('PATCH /profile', () => {
  it('saves only the answers that came', async () => {
    const res = await call('PATCH', { household: 'ALONE', dependentsCount: 0 })

    expect(res.statusCode).toBe(200)
    const { create, update } = prismaMock.userProfile.upsert.mock.calls[0][0]
    expect(create).toEqual({ userId: userA, household: 'ALONE', dependentsCount: 0 })
    expect(update).toEqual({ household: 'ALONE', dependentsCount: 0 })
    expect(prismaMock.dependent.deleteMany).not.toHaveBeenCalled()
  })

  it('marks the activities step as answered, also with an empty list', async () => {
    await call('PATCH', { activities: [] })
    const { update } = prismaMock.userProfile.upsert.mock.calls[0][0]
    expect(update).toEqual({ activities: [], activitiesAnswered: true })
  })

  it('saves the advice style alone', async () => {
    await call('PATCH', { adviceStyle: 'EDUCATIONAL' })
    const { update } = prismaMock.userProfile.upsert.mock.calls[0][0]
    expect(update).toEqual({ adviceStyle: 'EDUCATIONAL' })
  })

  it('marks the onboarding as completed', async () => {
    await call('PATCH', { complete: true })
    const { update } = prismaMock.userProfile.upsert.mock.calls[0][0]
    expect(update.completedAt).toBeInstanceOf(Date)
  })

  it('marks the onboarding card as dismissed', async () => {
    await call('PATCH', { dismiss: true })
    const { update } = prismaMock.userProfile.upsert.mock.calls[0][0]
    expect(update.dismissedAt).toBeInstanceOf(Date)
  })

  it('accepts an income at the top of its range', async () => {
    const res = await call('PATCH', { monthlyIncomeCents: 350_000, incomeRange: 'UP_TO_3500' })
    expect(res.statusCode).toBe(200)
  })

  it.each([
    ['21 dependents', { dependentsCount: 21 }, 'Informe de 0 a 20 dependentes.'],
    ['negative dependents', { dependentsCount: -1 }, 'Informe de 0 a 20 dependentes.'],
    ['a zero income', { monthlyIncomeCents: 0 }, 'Informe um valor entre R$ 0,01 e R$ 1.000.000,00.'],
    ['a too high income', { monthlyIncomeCents: 100_000_001 }, 'Informe um valor entre R$ 0,01 e R$ 1.000.000,00.'],
    ['a repeated activity', { activities: ['FREELANCE', 'FREELANCE'] }, 'Marque cada atividade uma vez.'],
    [
      'an income outside its range',
      { monthlyIncomeCents: 1_035_000, incomeRange: 'UP_TO_3500' },
      'A renda informada não está na faixa escolhida.',
    ],
    ['an unknown range', { incomeRange: 'LOTTERY' }, null],
    ['an unknown household', { household: 'CASTLE' }, null],
    ['an unknown priority', { mainPriority: 'NOTHING' }, null],
  ])('rejects %s', async (_, payload, message) => {
    const res = await call('PATCH', payload)
    expect(res.statusCode).toBe(400)
    if (message) expect(res.json().message).toContain(message)
    expect(prismaMock.userProfile.upsert).not.toHaveBeenCalled()
  })
})
