import { randomUUID } from 'node:crypto'

import { afterAll, beforeEach, describe, expect, it } from 'vitest'

import { prisma } from '@/lib/prisma'

import { checkAlerts } from './check-alerts'
import { completeReachedGoals, loadGoals, notifyGoalsCompleted, writeGoalSnapshots } from './goals'

const EMAIL_DOMAIN = '@goals.integration.test'

let run: string
let userId: string

async function cleanUp() {
  await prisma.user.deleteMany({ where: { email: { endsWith: EMAIL_DOMAIN } } })
}

beforeEach(async () => {
  await cleanUp()
  run = randomUUID().slice(0, 8)
  const user = await prisma.user.create({ data: { name: 'Goals', email: `${run}${EMAIL_DOMAIN}`, passwordHash: 'x' } })
  userId = user.id
})

afterAll(cleanUp)

async function createConnection() {
  return prisma.connection.create({
    data: { userId, pluggyItemId: `${run}-item-${randomUUID()}`, connectorName: 'Banco', status: 'UPDATED' },
  })
}

async function createInvestment(balanceCents: number, investedCents: number | null) {
  const connection = await createConnection()
  return prisma.investment.create({
    data: {
      userId,
      connectionId: connection.id,
      pluggyInvestmentId: `${run}-inv-${randomUUID()}`,
      name: 'CDB caixinha',
      type: 'FIXED_INCOME',
      balanceCents,
      investedCents,
    },
  })
}

async function createAccount(balanceCents: number) {
  return prisma.account.create({
    data: { userId, type: 'BANK', name: 'Poupança', balanceCents, pluggyAccountId: `${run}-acc-${randomUUID()}` },
  })
}

type GoalData = {
  name?: string
  targetCents?: number
  monthlyCents?: number
  mode?: 'MANUAL' | 'LINKED'
  status?: 'ACTIVE' | 'PAUSED' | 'COMPLETED' | 'ARCHIVED'
}

async function createGoal(data: GoalData = {}) {
  return prisma.savingsGoal.create({
    data: { userId, name: 'Viagem', category: 'TRAVEL', targetCents: 100_000, mode: 'MANUAL', ...data },
  })
}

describe('loadGoals', () => {
  it('sums deposits minus withdrawals for a manual goal', async () => {
    const goal = await createGoal()
    await prisma.goalContribution.createMany({
      data: [
        { goalId: goal.id, kind: 'DEPOSIT', amountCents: 30_000, date: new Date('2026-11-01') },
        { goalId: goal.id, kind: 'DEPOSIT', amountCents: 20_000, date: new Date('2026-12-01') },
        { goalId: goal.id, kind: 'WITHDRAWAL', amountCents: 5_000, date: new Date('2026-12-05') },
      ],
    })

    const [view] = await loadGoals(userId)

    expect(view).toMatchObject({ id: goal.id, savedCents: 45_000, investedCents: null, sourcesMissing: false, sources: [] })
  })

  it('sums the source balances of a linked goal and ignores its stored contributions', async () => {
    const investment = await createInvestment(70_000, 60_000)
    const other = await createInvestment(10_000, 9_000)
    const goal = await createGoal({ mode: 'LINKED' })
    await prisma.goalSource.createMany({
      data: [
        { goalId: goal.id, investmentId: investment.id },
        { goalId: goal.id, investmentId: other.id },
      ],
    })
    await prisma.goalContribution.create({
      data: { goalId: goal.id, kind: 'DEPOSIT', amountCents: 99_000, date: new Date('2026-11-01') },
    })

    const [view] = await loadGoals(userId)

    expect(view.savedCents).toBe(80_000)
    expect(view.investedCents).toBe(69_000)
    expect(view.sources).toHaveLength(2)
    expect(view.sources[0]).toMatchObject({ kind: 'INVESTMENT', name: 'CDB caixinha' })
  })

  it('leaves invested unknown when an account is among the sources', async () => {
    const investment = await createInvestment(70_000, 60_000)
    const account = await createAccount(5_000)
    const goal = await createGoal({ mode: 'LINKED' })
    await prisma.goalSource.createMany({
      data: [
        { goalId: goal.id, investmentId: investment.id },
        { goalId: goal.id, accountId: account.id },
      ],
    })

    const [view] = await loadGoals(userId)

    expect(view.savedCents).toBe(75_000)
    expect(view.investedCents).toBeNull()
  })

  it('flags a linked goal whose sources left Pluggy', async () => {
    const investment = await createInvestment(70_000, 60_000)
    const goal = await createGoal({ mode: 'LINKED' })
    await prisma.goalSource.create({ data: { goalId: goal.id, investmentId: investment.id } })
    await prisma.investment.delete({ where: { id: investment.id } })

    const [view] = await loadGoals(userId)

    expect(view).toMatchObject({ savedCents: 0, sourcesMissing: true, sources: [] })
  })
})

describe('completeReachedGoals', () => {
  it('completes only active goals that reached the target', async () => {
    const reached = await createGoal({ name: 'Chegou', targetCents: 10_000 })
    const paused = await createGoal({ name: 'Pausada', targetCents: 10_000, status: 'PAUSED' })
    const short = await createGoal({ name: 'Falta', targetCents: 10_000 })
    await prisma.goalContribution.createMany({
      data: [reached, paused].map((g) => ({
        goalId: g.id,
        kind: 'DEPOSIT' as const,
        amountCents: 10_000,
        date: new Date('2026-12-01'),
      })),
    })
    await prisma.goalContribution.create({
      data: { goalId: short.id, kind: 'DEPOSIT', amountCents: 9_999, date: new Date('2026-12-01') },
    })

    const completed = await completeReachedGoals(userId)

    expect(completed).toEqual([{ id: reached.id, name: 'Chegou' }])
    const stored = await prisma.savingsGoal.findUniqueOrThrow({ where: { id: reached.id } })
    expect(stored.status).toBe('COMPLETED')
    expect(stored.completedAt).toBeInstanceOf(Date)
    expect((await prisma.savingsGoal.findUniqueOrThrow({ where: { id: paused.id } })).status).toBe('PAUSED')
    expect(await completeReachedGoals(userId)).toEqual([])
  })

  it('never completes a linked goal without sources', async () => {
    await createGoal({ mode: 'LINKED', targetCents: 0 })

    expect(await completeReachedGoals(userId)).toEqual([])
  })
})

describe('writeGoalSnapshots', () => {
  it('rewrites the month of linked goals and skips manual ones', async () => {
    const account = await createAccount(5_000)
    const linked = await createGoal({ mode: 'LINKED' })
    await prisma.goalSource.create({ data: { goalId: linked.id, accountId: account.id } })
    await createGoal({ name: 'À mão' })

    await writeGoalSnapshots(userId, '2026-12')
    await prisma.account.update({ where: { id: account.id }, data: { balanceCents: 8_000 } })
    await writeGoalSnapshots(userId, '2026-12')

    const snapshots = await prisma.goalSnapshot.findMany({ where: { goal: { userId } } })
    expect(snapshots).toEqual([{ goalId: linked.id, month: '2026-12', savedCents: 8_000 }])
  })
})

describe('notifyGoalsCompleted', () => {
  it('creates one notification per goal and never repeats it', async () => {
    const goal = await createGoal({ name: 'Viagem' })

    await notifyGoalsCompleted(userId, [{ id: goal.id, name: 'Viagem' }])
    await notifyGoalsCompleted(userId, [{ id: goal.id, name: 'Viagem' }])

    const notifications = await prisma.notification.findMany({ where: { userId } })
    expect(notifications).toHaveLength(1)
    expect(notifications[0]).toMatchObject({
      kind: 'GOAL_COMPLETED',
      dedupeKey: `goal-completed:${goal.id}`,
      title: 'Você chegou lá: Viagem',
      body: 'A meta Viagem alcançou o valor-alvo.',
    })
  })
})

describe('lembrete de aporte (checkAlerts)', () => {
  const TODAY = '2026-12-12'

  async function seedSalary(credited: boolean) {
    const bank = await prisma.account.create({ data: { userId, type: 'BANK', name: 'Caixa', balanceCents: 0 } })
    const salary = await prisma.recurrence.create({
      data: {
        userId,
        accountId: bank.id,
        description: 'SALARIO',
        descriptionKey: 'salario',
        direction: 'IN',
        status: 'CONFIRMED',
        expectedAmountCents: 500_000,
        dayRule: 'NTH_BUSINESS_DAY',
        dayValue: 5,
      },
    })
    if (credited) {
      await prisma.transaction.create({
        data: {
          userId,
          accountId: bank.id,
          status: 'POSTED',
          source: 'PLUGGY',
          pluggyTransactionId: `${run}-salary`,
          date: new Date('2026-12-07'),
          description: 'SALARIO',
          descriptionKey: 'salario',
          amountCents: 500_000,
          recurrenceId: salary.id,
        },
      })
    }
  }

  const reminders = () => prisma.notification.findMany({ where: { userId, kind: 'GOAL_REMINDER' } })

  it('lists the active manual goals with a planned deposit once the salary arrives, once a month', async () => {
    await seedSalary(true)
    await createGoal({ name: 'Viagem', monthlyCents: 95_000 })
    await createGoal({ name: 'Reserva', monthlyCents: 50_000 })
    await createGoal({ name: 'Pausada', monthlyCents: 10_000, status: 'PAUSED' })
    await createGoal({ name: 'Sem aporte', monthlyCents: 0 })
    await createGoal({ name: 'Ligada', monthlyCents: 10_000, mode: 'LINKED' })

    await checkAlerts(userId, TODAY)
    await checkAlerts(userId, TODAY)

    const sent = await reminders()
    expect(sent).toHaveLength(1)
    expect(sent[0]).toMatchObject({
      dedupeKey: 'goal-reminder:2026-12',
      title: 'Hora de guardar',
      body: 'Viagem R$ 950,00, Reserva R$ 500,00',
    })
  })

  it('waits for the salary', async () => {
    await seedSalary(false)
    await createGoal({ name: 'Viagem', monthlyCents: 95_000 })

    await checkAlerts(userId, TODAY)

    expect(await reminders()).toEqual([])
  })

  it('says nothing without a manual goal with a planned deposit', async () => {
    await seedSalary(true)
    await createGoal({ name: 'Sem aporte', monthlyCents: 0 })

    await checkAlerts(userId, TODAY)

    expect(await reminders()).toEqual([])
  })
})
