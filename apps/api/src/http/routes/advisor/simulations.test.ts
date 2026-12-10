import { beforeEach, describe, expect, it, vi } from 'vitest'

import { authHeaders, buildTestApp, makePrismaMock, resetPrismaMocks, signToken, uuid } from '@/test/helpers'

const prismaMock = makePrismaMock()
const loadAdvisorPack = vi.fn()
const answerQuestion = vi.fn()

vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))
vi.mock('@/services/load-advisor-pack', () => ({ loadAdvisorPack }))
vi.mock('@/lib/gemini/advisor', () => ({ answerQuestion }))

const { createSimulationRoute } = await import('./create-simulation')
const { getSimulations } = await import('./get-simulations')

const userA = uuid('user-a')
const simulationId = uuid('sim-1')

const pack = {
  today: '2026-12-10',
  spendable: { availableCents: 50_000, perDayCents: 0, untilDate: '2026-12-15', windowEnd: '2026-12-15', noIncomeConfigured: false },
  months: [
    {
      month: '2026-11',
      incomeCents: 500_000,
      otherInCents: 0,
      essentialCents: 400_000,
      avoidableCents: 0,
      emergencyCents: 0,
      debtCents: 0,
      investedCents: 0,
      unclassifiedCents: 0,
    },
  ],
  historyStartMonth: null,
}

function row(extra: Record<string, unknown> = {}) {
  return {
    id: simulationId,
    description: 'TV',
    totalCents: 320_000,
    installments: 10,
    paymentMethod: 'CARD',
    firstDueDate: null,
    decision: 'PENDING',
    alertActive: false,
    alertedAt: null,
    recurrenceId: null,
    comment: null,
    createdAt: new Date('2026-12-10T12:00:00Z'),
    ...extra,
  }
}

async function call(method: 'GET' | 'POST', url: string, payload?: object) {
  const app = await buildTestApp(createSimulationRoute, getSimulations)
  const token = await signToken(app, { sub: userA })
  return app.inject({ method, url, headers: authHeaders(token), payload })
}

const validInput = { description: 'TV', totalCents: 320_000, installments: 10, paymentMethod: 'CARD' }

beforeEach(() => {
  resetPrismaMocks(prismaMock)
  loadAdvisorPack.mockReset().mockResolvedValue(pack)
  answerQuestion.mockReset()
})

describe('POST /advisor/simulations', () => {
  it('creates the simulation and returns the computed result', async () => {
    prismaMock.purchaseSimulation.create.mockResolvedValue(row())

    const res = await call('POST', '/advisor/simulations', validInput)

    expect(res.statusCode).toBe(201)
    expect(prismaMock.purchaseSimulation.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { userId: userA, description: 'TV', totalCents: 320_000, installments: 10, paymentMethod: 'CARD', firstDueDate: null },
      }),
    )
    const { simulation } = res.json()
    expect(simulation).toMatchObject({ id: simulationId, decision: 'PENDING', firstDueDate: null })
    expect(simulation.result).toEqual({
      installmentCents: 32_000,
      spendable: { beforeCents: 50_000, afterCents: 18_000, untilDate: '2026-12-15', noIncomeConfigured: false },
      typicalSurplus: { beforeCents: 100_000, afterCents: 68_000 },
      wait: { months: 4, month: '2027-04' },
    })
  })

  it('does not call the advisor AI', async () => {
    prismaMock.purchaseSimulation.create.mockResolvedValue(row())
    await call('POST', '/advisor/simulations', validInput)
    expect(answerQuestion).not.toHaveBeenCalled()
  })

  it('stores the booklet first due date', async () => {
    prismaMock.purchaseSimulation.create.mockResolvedValue(
      row({ paymentMethod: 'BOOKLET', firstDueDate: new Date('2027-01-05T00:00:00Z') }),
    )

    const res = await call('POST', '/advisor/simulations', { ...validInput, paymentMethod: 'BOOKLET', firstDueDate: '2027-01-05' })

    expect(res.statusCode).toBe(201)
    expect(res.json().simulation.firstDueDate).toBe('2027-01-05')
  })

  it.each([
    ['cash with installments', { ...validInput, paymentMethod: 'CASH', installments: 2 }, 'À vista é em 1 parcela.'],
    ['booklet without first due date', { ...validInput, paymentMethod: 'BOOKLET' }, 'Informe a data do primeiro vencimento.'],
    ['first due date outside booklet', { ...validInput, firstDueDate: '2027-01-05' }, 'A data do primeiro vencimento é só para carnê ou boleto.'],
    ['description without letters', { ...validInput, description: '123' }, 'A descrição precisa ter ao menos uma letra.'],
    ['zero total', { ...validInput, totalCents: 0 }, undefined],
    ['601 installments', { ...validInput, installments: 601 }, undefined],
  ])('rejects %s', async (_name, payload, message) => {
    const res = await call('POST', '/advisor/simulations', payload)
    expect(res.statusCode).toBe(400)
    if (message) expect(JSON.stringify(res.json())).toContain(message)
    expect(prismaMock.purchaseSimulation.create).not.toHaveBeenCalled()
  })
})

describe('GET /advisor/simulations', () => {
  it('lists the 20 newest of the user with recomputed numbers', async () => {
    prismaMock.purchaseSimulation.findMany.mockResolvedValue([row()])

    const res = await call('GET', '/advisor/simulations')

    expect(res.statusCode).toBe(200)
    expect(prismaMock.purchaseSimulation.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: userA }, orderBy: { createdAt: 'desc' }, take: 20 }),
    )
    expect(res.json().simulations[0].result.installmentCents).toBe(32_000)
    expect(loadAdvisorPack).toHaveBeenCalledTimes(1)
  })

  it('does not load the pack without simulations', async () => {
    prismaMock.purchaseSimulation.findMany.mockResolvedValue([])
    const res = await call('GET', '/advisor/simulations')
    expect(res.json()).toEqual({ simulations: [] })
    expect(loadAdvisorPack).not.toHaveBeenCalled()
  })
})
