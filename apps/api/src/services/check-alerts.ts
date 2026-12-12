import { decideAlerts, decideGoalReminder, decidePurchaseAlerts, type NewNotification } from '@/lib/finance/alerts'
import { monthlyCategorySpend } from '@/lib/finance/category-limits'
import { payrollCreditIds, pickPayrollSource } from '@/lib/finance/payroll'
import { computeProjection, type ProjectionRecurrence, type ProjectionTx } from '@/lib/finance/projection'
import { prisma } from '@/lib/prisma'
import { sendPush } from '@/lib/push'
import type { IsoDate } from '@/lib/today'

import { loadAnalysisInput } from './load-analysis'
import { loadFinanceSnapshot } from './load-finance-snapshot'

/**
 * Grava os avisos de saldo negativo e de limite por categoria. Não usa a fila
 * do usuário: quem chama já está nela ou precisa entrar.
 */
export async function checkAlerts(userId: string, today: IsoDate): Promise<void> {
  const [user, snapshot, limitRows, purchaseAlerts] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { spendableNegative: true } }),
    loadFinanceSnapshot(userId, today),
    prisma.categoryLimit.findMany({
      where: { userId, status: 'ACTIVE' },
      select: { category: true, limitCents: true },
    }),
    prisma.purchaseSimulation.findMany({
      where: { userId, alertActive: true },
      select: { id: true, description: true, totalCents: true, alertArmedAt: true },
    }),
  ])
  if (!user) return

  const { accounts, cardBills, recurrences, transactions } = snapshot
  const cardNames = Object.fromEntries(
    accounts.filter((a) => a.type === 'CREDIT').map((a) => [a.id, a.name]),
  )
  const projection = computeProjection({ today, accounts, recurrences, transactions, cardBills, cardNames })

  const limits = limitRows.flatMap((l) =>
    l.limitCents === null ? [] : [{ category: l.category, limitCents: l.limitCents }],
  )

  let spent = new Map<string, number>()
  let existingKeys = new Set<string>()
  if (limits.length > 0) {
    const [analysis, existing] = await Promise.all([
      loadAnalysisInput(userId, today),
      prisma.notification.findMany({
        where: { userId, dedupeKey: { startsWith: 'category:' } },
        select: { dedupeKey: true },
      }),
    ])
    spent = monthlyCategorySpend(analysis.transactions, analysis.overrides).get(today.slice(0, 7)) ?? new Map()
    existingKeys = new Set(existing.flatMap((n) => (n.dedupeKey ? [n.dedupeKey] : [])))
  }

  const purchases = decidePurchaseAlerts(projection, purchaseAlerts)
  const { notifications: limitNotifications, negative } = decideAlerts({
    today,
    projection,
    wasNegative: user.spendableNegative,
    limits,
    spent,
    existingKeys,
  })
  const goalReminder = await goalReminderFor(userId, today, recurrences, transactions)
  const notifications = [...limitNotifications, ...purchases.notifications, ...(goalReminder ? [goalReminder] : [])]

  if (notifications.length > 0) {
    const created = await prisma.notification.createManyAndReturn({
      data: notifications.map((n) => ({ userId, ...n })),
      skipDuplicates: true,
      select: { id: true, title: true, body: true },
    })
    // Sem esperar: o envio sai da rede e não pode segurar a fila do usuário.
    void sendPush(userId, created)
  }
  // Turned off after notifying: a purchase alert fires once.
  if (purchases.firedIds.length > 0) {
    await prisma.purchaseSimulation.updateMany({
      where: { id: { in: purchases.firedIds }, userId },
      data: { alertActive: false, alertedAt: new Date() },
    })
  }
  if (negative !== user.spendableNegative) {
    await prisma.user.update({ where: { id: userId }, data: { spendableNegative: negative } })
  }
}

/** Alarme é acessório: falhar aqui nunca pode desfazer o que o chamador já gravou. */
export async function checkAlertsSafely(userId: string, today: IsoDate): Promise<void> {
  try {
    await checkAlerts(userId, today)
  } catch (error) {
    console.error('Falha ao avaliar alarmes', error)
  }
}

/** Salary of the month already credited: the same "largest salary" the payroll deduction uses. */
function salaryCreditedThisMonth(recurrences: ProjectionRecurrence[], transactions: ProjectionTx[], today: IsoDate) {
  const incomes = recurrences.filter((r) => r.direction === 'IN' && r.kind !== 'EXTERNAL')
  const salary = pickPayrollSource(null, incomes)
  if (!salary) return false
  const txs = transactions.map((t, index) => ({ ...t, id: String(index) }))
  return payrollCreditIds(salary, txs, `${today.slice(0, 7)}-01`, today).length > 0
}

async function goalReminderFor(
  userId: string,
  today: IsoDate,
  recurrences: ProjectionRecurrence[],
  transactions: ProjectionTx[],
): Promise<NewNotification | null> {
  // Pure checks first: most runs end here without touching the goals.
  if (!salaryCreditedThisMonth(recurrences, transactions, today)) return null
  const dedupeKey = `goal-reminder:${today.slice(0, 7)}`
  const [goals, sent] = await Promise.all([
    prisma.savingsGoal.findMany({
      where: { userId, mode: 'MANUAL', status: 'ACTIVE', monthlyCents: { gt: 0 } },
      select: { name: true, monthlyCents: true },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.notification.count({ where: { userId, dedupeKey } }),
  ])
  return decideGoalReminder({
    today,
    salaryCreditThisMonth: true,
    goals,
    existingKeys: new Set(sent > 0 ? [dedupeKey] : []),
  })
}
