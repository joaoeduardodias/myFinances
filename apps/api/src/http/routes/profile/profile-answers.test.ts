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
  adviceStyle: null,
  worry: null,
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
      answers: { incomeType: null, dependents: [], mainGoal: null },
      completedAt: null,
      dismissedAt: null,
      reserve: { targetMonths: 6, reasons: ['DEFAULT'], savedCents: 500_000, essentialMedianCents: 0 },
    })
    expect(prismaMock.dependent.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: userA }, orderBy: { position: 'asc' } }),
    )
  })

  it('returns the stored dependents for an old user without a profile', async () => {
    prismaMock.dependent.findMany.mockResolvedValue([
      { name: null, kind: 'OTHER', birthYear: null, monthlyCostCents: null },
      { name: null, kind: 'OTHER', birthYear: null, monthlyCostCents: null },
    ])
    prismaMock.dependent.count.mockResolvedValue(2)

    const res = await call('GET')

    expect(res.json().answers.dependents).toHaveLength(2)
    expect(res.json().reserve.targetMonths).toBe(8)
  })
})

describe('PATCH /profile', () => {
  it('saves only the answers that came', async () => {
    const res = await call('PATCH', { incomeType: 'CLT' })

    expect(res.statusCode).toBe(200)
    expect(prismaMock.userProfile.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: userA },
        create: expect.objectContaining({ userId: userA, incomeType: 'CLT', maritalStatus: null }),
        update: expect.objectContaining({ incomeType: 'CLT' }),
      }),
    )
    expect(prismaMock.dependent.deleteMany).not.toHaveBeenCalled()
  })

  it('clears hidden answers on PATCH', async () => {
    prismaMock.userProfile.findUnique.mockResolvedValue({ ...storedRow, maritalStatus: 'PARTNERED', billSplit: 'EQUAL' })

    await call('PATCH', { maritalStatus: 'SINGLE', billSplit: 'EQUAL' })

    expect(prismaMock.userProfile.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ update: expect.objectContaining({ maritalStatus: 'SINGLE', billSplit: null }) }),
    )
  })

  it('replaces the whole dependents list inside the transaction', async () => {
    await call('PATCH', {
      dependents: [
        { name: 'Mateus', kind: 'CHILD', birthYear: 2022, monthlyCostCents: 185_000 },
        { name: null, kind: 'PARENT', birthYear: null, monthlyCostCents: null },
      ],
    })

    expect(prismaMock.$transaction).toHaveBeenCalled()
    expect(prismaMock.dependent.deleteMany).toHaveBeenCalledWith({ where: { userId: userA } })
    expect(prismaMock.dependent.createMany).toHaveBeenCalledWith({
      data: [
        { userId: userA, name: 'Mateus', kind: 'CHILD', birthYear: 2022, monthlyCostCents: 185_000, position: 0 },
        { userId: userA, name: null, kind: 'PARENT', birthYear: null, monthlyCostCents: null, position: 1 },
      ],
    })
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

  it('turns blank free text into null', async () => {
    await call('PATCH', { mainGoal: '   ', worry: ' dívida do cartão ' })
    expect(prismaMock.userProfile.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ update: expect.objectContaining({ mainGoal: null, worry: 'dívida do cartão' }) }),
    )
  })

  it.each([
    ['21 dependents', { dependents: Array(21).fill({ name: null, kind: 'OTHER', birthYear: null, monthlyCostCents: null }) }, 'Informe de 0 a 20 dependentes.'],
    ['a 281-character goal', { mainGoal: 'a'.repeat(281) }, 'Use até 280 caracteres.'],
    ['an invalid deadline', { mainGoalDeadline: '2026-13' }, 'Mês inválido.'],
    ['a birth year before 1900', { dependents: [{ name: null, kind: 'CHILD', birthYear: 1899, monthlyCostCents: null }] }, 'Ano de nascimento inválido.'],
    ['a zero cost', { dependents: [{ name: null, kind: 'CHILD', birthYear: null, monthlyCostCents: 0 }] }, 'Informe um valor entre R$ 0,01 e R$ 1.000.000,00.'],
    ['an unknown income type', { incomeType: 'LOTTERY' }, null],
  ])('rejects %s', async (_, payload, message) => {
    const res = await call('PATCH', payload)
    expect(res.statusCode).toBe(400)
    if (message) expect(res.json().message).toContain(message)
    expect(prismaMock.userProfile.upsert).not.toHaveBeenCalled()
  })
})
