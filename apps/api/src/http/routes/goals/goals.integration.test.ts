import { randomUUID } from 'node:crypto'

import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { prisma } from '@/lib/prisma'
import { todayIso } from '@/lib/today'
import { authHeaders, buildTestApp, signToken } from '@/test/helpers'

import { createContributionRoute } from './create-contribution'
import { createGoalRoute } from './create-goal'
import { deleteContributionRoute } from './delete-contribution'
import { deleteGoalRoute } from './delete-goal'
import { getGoalRoute } from './get-goal'
import { listGoalSourcesRoute } from './list-goal-sources'
import { listGoalsRoute } from './list-goals'
import { updateGoalRoute } from './update-goal'

const EMAIL_DOMAIN = '@goal-routes.integration.test'

describe('metas (Postgres real)', () => {
  let app: FastifyInstance
  let headers: Record<string, string>
  let otherHeaders: Record<string, string>
  let userId: string
  let otherId: string

  const manualGoal = {
    name: 'Viagem Japão',
    category: 'TRAVEL',
    targetCents: 3_200_000,
    deadlineMonth: '2028-08',
    monthlyCents: 95_000,
    annualRate: 0.1065,
    mode: 'MANUAL',
  }

  const post = (url: string, payload: object, h = headers) => app.inject({ method: 'POST', url, headers: h, payload })
  const get = (url: string, h = headers) => app.inject({ method: 'GET', url, headers: h })
  const patch = (url: string, payload: object, h = headers) => app.inject({ method: 'PATCH', url, headers: h, payload })
  const del = (url: string, h = headers) => app.inject({ method: 'DELETE', url, headers: h })

  async function createInvestment(owner = userId) {
    const connection = await prisma.connection.create({
      data: { userId: owner, pluggyItemId: `item-${randomUUID()}`, connectorName: 'Nubank', status: 'UPDATED' },
    })
    return prisma.investment.create({
      data: {
        userId: owner,
        connectionId: connection.id,
        pluggyInvestmentId: `inv-${randomUUID()}`,
        name: 'CDB - NU FINANCEIRA',
        type: 'FIXED_INCOME',
        balanceCents: 50_000,
        investedCents: 45_000,
        rate: 100,
        rateType: 'CDI',
      },
    })
  }

  async function createManual(extra: object = {}) {
    const res = await post('/goals', { ...manualGoal, ...extra })
    expect(res.statusCode).toBe(201)
    return res.json().id as string
  }

  async function cleanUp() {
    await prisma.user.deleteMany({ where: { email: { endsWith: EMAIL_DOMAIN } } })
  }

  beforeAll(async () => {
    await cleanUp()
    userId = (await prisma.user.create({ data: { name: 'A', email: `a${EMAIL_DOMAIN}`, passwordHash: 'x' } })).id
    otherId = (await prisma.user.create({ data: { name: 'B', email: `b${EMAIL_DOMAIN}`, passwordHash: 'x' } })).id
    app = await buildTestApp(
      listGoalsRoute,
      getGoalRoute,
      createGoalRoute,
      updateGoalRoute,
      deleteGoalRoute,
      createContributionRoute,
      deleteContributionRoute,
      listGoalSourcesRoute,
    )
    headers = authHeaders(await signToken(app, { sub: userId }))
    otherHeaders = authHeaders(await signToken(app, { sub: otherId }))
  })

  beforeEach(async () => {
    await prisma.savingsGoal.deleteMany({ where: { userId: { in: [userId, otherId] } } })
    await prisma.notification.deleteMany({ where: { userId: { in: [userId, otherId] } } })
    await prisma.connection.deleteMany({ where: { userId: { in: [userId, otherId] } } })
  })

  afterAll(async () => {
    await app?.close()
    await cleanUp()
    await prisma.$disconnect()
  })

  it('401 without a token', async () => {
    const res = await app.inject({ method: 'GET', url: '/goals' })
    expect(res.statusCode).toBe(401)
  })

  it('creates a manual goal whose initial amount becomes a deposit dated today', async () => {
    const id = await createManual({ initialCents: 350_000 })

    const res = await get(`/goals/${id}`)

    expect(res.statusCode).toBe(200)
    const body = res.json()
    expect(body.goal).toMatchObject({ name: 'Viagem Japão', savedCents: 350_000, status: 'ACTIVE', mode: 'MANUAL' })
    expect(body.contributions).toEqual([
      { id: expect.any(String), kind: 'DEPOSIT', amountCents: 350_000, date: todayIso(), note: null },
    ])
    expect(body.snapshots).toEqual([])
  })

  it('a goal born at its target is completed and notified once', async () => {
    const id = await createManual({ targetCents: 100_000, initialCents: 100_000 })

    const goal = (await get(`/goals/${id}`)).json().goal
    expect(goal.status).toBe('COMPLETED')
    const notifications = await prisma.notification.findMany({ where: { userId } })
    expect(notifications.map((n) => n.kind)).toEqual(['GOAL_COMPLETED'])
  })

  it('lists only the goals of the user with the free surplus', async () => {
    await createManual()
    await post('/goals', manualGoal, otherHeaders)

    const res = await get('/goals')

    expect(res.statusCode).toBe(200)
    expect(res.json().goals).toHaveLength(1)
    expect(res.json()).toHaveProperty('freeSurplusCents')
  })

  it('rejects invalid fields with Portuguese messages', async () => {
    const res = await post('/goals', { ...manualGoal, name: '', targetCents: 0, deadlineMonth: '2028-13' })

    expect(res.statusCode).toBe(400)
    expect(res.json().message).toContain('Informe o nome da meta.')
    expect(res.json().message).toContain('Informe um valor maior que zero.')
    expect(res.json().message).toContain('Mês inválido')
  })

  it('linked goal needs at least one source and takes no initial amount', async () => {
    const noSource = await post('/goals', { ...manualGoal, mode: 'LINKED' })
    expect(noSource.statusCode).toBe(400)
    expect(noSource.json().message).toContain('Escolha ao menos uma fonte.')

    const investment = await createInvestment()
    const withInitial = await post('/goals', {
      ...manualGoal,
      mode: 'LINKED',
      initialCents: 100,
      sources: [{ investmentId: investment.id }],
    })
    expect(withInitial.statusCode).toBe(400)
  })

  it('creates a linked goal from a Pluggy investment', async () => {
    const investment = await createInvestment()

    const res = await post('/goals', { ...manualGoal, mode: 'LINKED', sources: [{ investmentId: investment.id }] })

    expect(res.statusCode).toBe(201)
    const goal = (await get(`/goals/${res.json().id}`)).json().goal
    expect(goal).toMatchObject({ savedCents: 50_000, investedCents: 45_000 })
    expect(goal.sources).toEqual([
      { kind: 'INVESTMENT', id: investment.id, name: 'CDB - NU FINANCEIRA', balanceCents: 50_000 },
    ])
  })

  it('409 when the source already belongs to another goal', async () => {
    const investment = await createInvestment()
    await post('/goals', { ...manualGoal, mode: 'LINKED', sources: [{ investmentId: investment.id }] })

    const res = await post('/goals', { ...manualGoal, mode: 'LINKED', sources: [{ investmentId: investment.id }] })

    expect(res.statusCode).toBe(409)
    expect(res.json()).toMatchObject({ code: 'GOAL_SOURCE_TAKEN', message: 'Essa fonte já está em outra meta.' })
  })

  it("404 when the source is another user's", async () => {
    const investment = await createInvestment(otherId)

    const res = await post('/goals', { ...manualGoal, mode: 'LINKED', sources: [{ investmentId: investment.id }] })

    expect(res.statusCode).toBe(404)
    expect(await prisma.savingsGoal.count({ where: { userId } })).toBe(0)
  })

  it('lists sources with the goal that holds each one', async () => {
    const free = await createInvestment()
    const taken = await createInvestment()
    const goal = await post('/goals', { ...manualGoal, mode: 'LINKED', sources: [{ investmentId: taken.id }] })
    await prisma.account.create({ data: { userId, type: 'CREDIT', name: 'Cartão', balanceCents: 0 } })
    await prisma.account.create({ data: { userId, type: 'BANK', name: 'Caixa', balanceCents: 1_000 } })

    const res = await get('/goal-sources')

    expect(res.statusCode).toBe(200)
    const { investments, accounts } = res.json()
    expect(investments).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: free.id, goalId: null, rateLabel: '100% do CDI' }),
        expect.objectContaining({ id: taken.id, goalId: goal.json().id }),
      ]),
    )
    expect(accounts.map((a: { name: string }) => a.name)).toEqual(['Caixa'])
  })

  it('PATCH updates fields, pauses and refuses COMPLETED', async () => {
    const id = await createManual()

    const updated = await patch(`/goals/${id}`, { monthlyCents: 120_000, status: 'PAUSED' })
    expect(updated.statusCode).toBe(204)
    expect((await get(`/goals/${id}`)).json().goal).toMatchObject({ monthlyCents: 120_000, status: 'PAUSED' })

    const completed = await patch(`/goals/${id}`, { status: 'COMPLETED' })
    expect(completed.statusCode).toBe(400)
  })

  it('PATCH switching to linked keeps the stored contributions', async () => {
    const id = await createManual({ initialCents: 10_000 })
    const investment = await createInvestment()

    const res = await patch(`/goals/${id}`, { mode: 'LINKED', sources: [{ investmentId: investment.id }] })

    expect(res.statusCode).toBe(204)
    expect(await prisma.goalContribution.count({ where: { goalId: id } })).toBe(1)
    expect((await get(`/goals/${id}`)).json().goal.savedCents).toBe(50_000)
  })

  it('records deposits and withdrawals, refusing more than saved and future dates', async () => {
    const id = await createManual({ initialCents: 10_000 })

    const tooMuch = await post(`/goals/${id}/contributions`, { kind: 'WITHDRAWAL', amountCents: 10_001, date: todayIso() })
    expect(tooMuch.statusCode).toBe(400)
    expect(tooMuch.json()).toMatchObject({ code: 'WITHDRAWAL_EXCEEDS_SAVED' })

    const future = await post(`/goals/${id}/contributions`, { kind: 'DEPOSIT', amountCents: 100, date: '2999-01-01' })
    expect(future.statusCode).toBe(400)

    const ok = await post(`/goals/${id}/contributions`, { kind: 'WITHDRAWAL', amountCents: 4_000, date: todayIso() })
    expect(ok.statusCode).toBe(201)
    expect((await get(`/goals/${id}`)).json().goal.savedCents).toBe(6_000)
  })

  it('a deposit that reaches the target completes the goal', async () => {
    const id = await createManual({ targetCents: 10_000 })

    await post(`/goals/${id}/contributions`, { kind: 'DEPOSIT', amountCents: 10_000, date: todayIso() })

    expect((await get(`/goals/${id}`)).json().goal.status).toBe('COMPLETED')
  })

  it('409 on a contribution to a linked goal', async () => {
    const investment = await createInvestment()
    const goal = await post('/goals', { ...manualGoal, mode: 'LINKED', sources: [{ investmentId: investment.id }] })

    const res = await post(`/goals/${goal.json().id}/contributions`, {
      kind: 'DEPOSIT',
      amountCents: 100,
      date: todayIso(),
    })

    expect(res.statusCode).toBe(409)
    expect(res.json()).toMatchObject({ code: 'GOAL_NOT_MANUAL' })
  })

  it('deletes a contribution and the goal with everything in it', async () => {
    const id = await createManual({ initialCents: 10_000 })
    const [contribution] = (await get(`/goals/${id}`)).json().contributions

    expect((await del(`/goals/${id}/contributions/${contribution.id}`)).statusCode).toBe(204)
    expect((await get(`/goals/${id}`)).json().goal.savedCents).toBe(0)

    expect((await del(`/goals/${id}`)).statusCode).toBe(204)
    expect((await get(`/goals/${id}`)).statusCode).toBe(404)
  })

  it("another user cannot read, edit, delete or add to A's goal", async () => {
    const id = await createManual({ initialCents: 10_000 })
    const [contribution] = (await get(`/goals/${id}`)).json().contributions

    expect((await get(`/goals/${id}`, otherHeaders)).statusCode).toBe(404)
    expect((await patch(`/goals/${id}`, { name: 'Hack' }, otherHeaders)).statusCode).toBe(404)
    expect((await del(`/goals/${id}`, otherHeaders)).statusCode).toBe(404)
    expect(
      (await post(`/goals/${id}/contributions`, { kind: 'DEPOSIT', amountCents: 1, date: todayIso() }, otherHeaders))
        .statusCode,
    ).toBe(404)
    expect((await del(`/goals/${id}/contributions/${contribution.id}`, otherHeaders)).statusCode).toBe(404)
    expect((await get(`/goals/${id}`)).json().goal).toMatchObject({ name: 'Viagem Japão', savedCents: 10_000 })
  })
})
