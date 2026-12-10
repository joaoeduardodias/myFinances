import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { toDbDate } from '@/lib/db-date'
import { prisma } from '@/lib/prisma'
import { todayIso } from '@/lib/today'
import { checkAlerts } from '@/services/check-alerts'
import { authHeaders, buildTestApp, signToken } from '@/test/helpers'

import { decideSimulationRoute } from './decide-simulation'
import { setSimulationAlertRoute } from './set-simulation-alert'

const EMAIL = 'buyer@simulations.integration.test'

describe('decisão da simulação de compra (Postgres real)', () => {
  let app: FastifyInstance
  let headers: Record<string, string>
  let userId: string
  let bankId: string

  async function simulation(extra: Partial<{ description: string; paymentMethod: 'CASH' | 'CARD' | 'BOOKLET' }> = {}) {
    const paymentMethod = extra.paymentMethod ?? 'BOOKLET'
    return prisma.purchaseSimulation.create({
      data: {
        userId,
        description: extra.description ?? 'Geladeira Loja X',
        totalCents: 300_000,
        installments: 12,
        paymentMethod,
        firstDueDate: paymentMethod === 'BOOKLET' ? toDbDate('2027-01-07') : null,
      },
    })
  }

  const decide = (id: string, payload: object) =>
    app.inject({ method: 'PATCH', url: `/advisor/simulations/${id}/decision`, headers, payload })

  beforeAll(async () => {
    await prisma.user.deleteMany({ where: { email: EMAIL } })
    const user = await prisma.user.create({ data: { name: 'Comprador', email: EMAIL, passwordHash: 'x' } })
    userId = user.id
    const bank = await prisma.account.create({ data: { userId, type: 'BANK', name: 'Caixa', balanceCents: 0 } })
    bankId = bank.id
    app = await buildTestApp(decideSimulationRoute, setSimulationAlertRoute)
    headers = authHeaders(await signToken(app, { sub: userId }))
  })

  beforeEach(async () => {
    await prisma.purchaseSimulation.deleteMany({ where: { userId } })
    await prisma.recurrence.deleteMany({ where: { userId } })
  })

  afterAll(async () => {
    await app?.close()
    await prisma.user.deleteMany({ where: { email: EMAIL } })
    await prisma.$disconnect()
  })

  it('bought booklet creates a confirmed loan with the installments and the due day', async () => {
    const sim = await simulation()

    const res = await decide(sim.id, { decision: 'BOUGHT', accountId: bankId })

    expect(res.statusCode).toBe(200)
    const recurrence = await prisma.recurrence.findFirstOrThrow({ where: { userId } })
    expect(recurrence).toMatchObject({
      kind: 'LOAN',
      direction: 'OUT',
      status: 'CONFIRMED',
      description: 'Geladeira Loja X',
      descriptionKey: 'geladeira loja x',
      expectedAmountCents: 25_000,
      dayRule: 'DAY_OF_MONTH',
      dayValue: 7,
      remainingInstallments: 12,
      accountId: bankId,
    })
    expect(recurrence.remainingAsOf).toEqual(toDbDate(todayIso()))
    expect(recurrence.startsOn).toEqual(toDbDate('2027-01-07'))
    expect(res.json().simulation).toMatchObject({ decision: 'BOUGHT', recurrenceId: recurrence.id })
  })

  it('bought on card creates no recurrence', async () => {
    const sim = await simulation({ paymentMethod: 'CARD' })

    const res = await decide(sim.id, { decision: 'BOUGHT' })

    expect(res.statusCode).toBe(200)
    expect(await prisma.recurrence.count({ where: { userId } })).toBe(0)
  })

  it('a re-armed alert notifies again, once per arming', async () => {
    await prisma.account.update({ where: { id: bankId }, data: { balanceCents: 1_000_000 } })
    await prisma.recurrence.create({
      data: {
        userId,
        accountId: bankId,
        description: 'Salário',
        descriptionKey: 'salario',
        direction: 'IN',
        expectedAmountCents: 500_000,
        dayRule: 'NTH_BUSINESS_DAY',
        dayValue: 5,
        status: 'CONFIRMED',
      },
    })
    const sim = await simulation({ paymentMethod: 'CARD' })
    const purchaseNotifications = () => prisma.notification.count({ where: { userId, kind: 'PURCHASE_AFFORDABLE' } })
    try {
      await decide(sim.id, { decision: 'WAITING' })
      await checkAlerts(userId, todayIso())
      await checkAlerts(userId, todayIso())
      expect(await purchaseNotifications()).toBe(1)

      const rearm = await app.inject({
        method: 'PATCH',
        url: `/advisor/simulations/${sim.id}/alert`,
        headers,
        payload: { active: true },
      })
      expect(rearm.statusCode).toBe(200)
      await checkAlerts(userId, todayIso())

      expect(await purchaseNotifications()).toBe(2)
      expect((await prisma.purchaseSimulation.findUniqueOrThrow({ where: { id: sim.id } })).alertActive).toBe(false)
    } finally {
      await prisma.notification.deleteMany({ where: { userId } })
      await prisma.account.update({ where: { id: bankId }, data: { balanceCents: 0 } })
    }
  })

  it('a duplicate recurrence is a conflict and keeps the simulation pending', async () => {
    await prisma.recurrence.create({
      data: {
        userId,
        description: 'Geladeira Loja X',
        descriptionKey: 'geladeira loja x',
        direction: 'OUT',
        expectedAmountCents: 1,
        dayRule: 'DAY_OF_MONTH',
        dayValue: 7,
        status: 'CONFIRMED',
      },
    })
    const sim = await simulation()

    const res = await decide(sim.id, { decision: 'BOUGHT' })

    expect(res.statusCode).toBe(409)
    expect(res.json().message).toBe('Já existe um recorrente com essa descrição nesse dia.')
    expect((await prisma.purchaseSimulation.findUniqueOrThrow({ where: { id: sim.id } })).decision).toBe('PENDING')
  })

  it('a second bought is a conflict and creates no second recurrence', async () => {
    const sim = await simulation({ description: 'Sofá' })

    const [first, second] = await Promise.all([decide(sim.id, { decision: 'BOUGHT' }), decide(sim.id, { decision: 'BOUGHT' })])

    expect([first.statusCode, second.statusCode].sort()).toEqual([200, 409])
    expect(await prisma.recurrence.count({ where: { userId } })).toBe(1)
  })

  it('an account of another user is not found', async () => {
    const other = await prisma.user.create({ data: { name: 'Outro', email: `other-${EMAIL}`, passwordHash: 'x' } })
    try {
      const otherBank = await prisma.account.create({ data: { userId: other.id, type: 'BANK', name: 'Outro', balanceCents: 0 } })
      const sim = await simulation()

      const res = await decide(sim.id, { decision: 'BOUGHT', accountId: otherBank.id })

      expect(res.statusCode).toBe(404)
      expect(res.json().message).toBe('Conta não encontrada.')
      expect(await prisma.recurrence.count({ where: { userId } })).toBe(0)
    } finally {
      await prisma.user.delete({ where: { id: other.id } })
    }
  })
})
