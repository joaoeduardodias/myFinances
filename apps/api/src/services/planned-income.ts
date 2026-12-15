import { plannedMonthIncome } from '@/lib/finance/planning'
import { prisma } from '@/lib/prisma'
import type { IsoDate } from '@/lib/today'

import { loadMonthTxs, recurrenceRuleSelect, toProjectionRecurrence } from './recurrence-view'

/** Renda prevista do mês de `today` pelos recebimentos confirmados; `null` sem nenhum. */
export async function loadPlannedIncome(userId: string, today: IsoDate): Promise<number | null> {
  const [rows, transactions] = await Promise.all([
    prisma.recurrence.findMany({
      where: { userId, direction: 'IN', status: 'CONFIRMED' },
      select: recurrenceRuleSelect,
    }),
    loadMonthTxs(userId, today),
  ])
  return plannedMonthIncome({ month: today.slice(0, 7), recurrences: rows.map(toProjectionRecurrence), transactions })
}
