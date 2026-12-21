import type { Recurrence } from './http/recurrences'

export type RecurrenceTab = 'ACTIVE' | 'PAID_OFF' | 'DISMISSED'

export interface RecurrenceGroup {
  id: 'bills' | 'incomes' | 'loans' | 'external'
  title: string
  matches: (r: Recurrence) => boolean
}

export const RECURRENCE_GROUPS: RecurrenceGroup[] = [
  {
    id: 'bills',
    title: 'Contas do mês',
    matches: (r) => r.kind === 'MONTHLY' && r.direction === 'OUT',
  },
  {
    id: 'incomes',
    title: 'Recebimentos',
    matches: (r) => r.kind === 'MONTHLY' && r.direction === 'IN',
  },
  {
    id: 'loans',
    title: 'Empréstimos',
    matches: (r) => r.kind === 'LOAN',
  },
  {
    id: 'external',
    title: 'Fora da Pluggy',
    matches: (r) => r.kind === 'EXTERNAL',
  },
]

function isActive(r: Recurrence): boolean {
  return r.status === 'CONFIRMED' && !r.paidOff
}

/** The tab a recurrence lives in; suggestions live in none. */
export function recurrenceTab(r: Recurrence): RecurrenceTab | null {
  if (r.status === 'DISMISSED') return 'DISMISSED'
  if (r.paidOff) return 'PAID_OFF'
  return r.status === 'CONFIRMED' ? 'ACTIVE' : null
}

export function sumExpectedCents(list: Recurrence[]): number {
  return list.reduce((total, r) => total + r.expectedAmountCents, 0)
}

export interface RecurringSummary {
  outCents: number
  incomingCents: number
  externalIncomingCents: number
  paidCount: number
  trackedCount: number
  paidPercent: number
  loansLeftCents: number
}

export function recurringSummary(recurrences: Recurrence[]): RecurringSummary {
  const active = recurrences.filter(isActive)
  // Payroll deductions already come out of the salary: counting them here would double.
  const out = active.filter(
    (r) =>
      r.direction === 'OUT' && r.kind !== 'EXTERNAL' && !r.payrollDeduction,
  )
  const incoming = active.filter((r) => r.direction === 'IN')
  const external = incoming.filter((r) => r.kind === 'EXTERNAL')
  const tracked = active.filter((r) => r.monthStatus !== null)
  const paidCount = tracked.filter(
    (r) => r.monthStatus?.state === 'PAID',
  ).length
  return {
    outCents: sumExpectedCents(out),
    incomingCents: sumExpectedCents(incoming),
    externalIncomingCents: sumExpectedCents(external),
    paidCount,
    trackedCount: tracked.length,
    paidPercent: tracked.length
      ? Math.round((paidCount / tracked.length) * 100)
      : 0,
    loansLeftCents: active.reduce(
      (total, r) => total + (r.loan?.remainingCents ?? 0),
      0,
    ),
  }
}

export function groupItems(
  group: RecurrenceGroup,
  items: Recurrence[],
): Recurrence[] {
  return items.filter(group.matches)
}

/** Secondary header text of a group: "2 de 3 pagos", or "lançados à mão". */
export function groupDetail(
  group: RecurrenceGroup,
  items: Recurrence[],
): string {
  if (group.id === 'external') return 'lançados à mão'
  const tracked = items.filter((r) => r.monthStatus)
  if (tracked.length === 0) return ''
  const paid = tracked.filter((r) => r.monthStatus?.state === 'PAID').length
  return `${paid} de ${tracked.length} ${group.id === 'incomes' ? 'recebidos' : 'pagos'}`
}

/** Next due date first; without a month status (outside Pluggy), by the day. */
export function sortByNextDate(list: Recurrence[]): Recurrence[] {
  const key = (r: Recurrence) =>
    r.monthStatus?.date.slice(8, 10) ?? String(r.dayValue).padStart(2, '0')
  return [...list].sort(
    (a, b) =>
      key(a).localeCompare(key(b)) ||
      a.description.localeCompare(b.description),
  )
}

export function recurrencesInTab(
  list: Recurrence[],
  tab: RecurrenceTab,
  search: string,
): Recurrence[] {
  const query = search.trim().toLocaleLowerCase('pt-BR')
  return list.filter(
    (r) =>
      recurrenceTab(r) === tab &&
      (!query || r.description.toLocaleLowerCase('pt-BR').includes(query)),
  )
}

export function tabCounts(list: Recurrence[]): Record<RecurrenceTab, number> {
  const count = (tab: RecurrenceTab) =>
    list.filter((r) => recurrenceTab(r) === tab).length
  return {
    ACTIVE: count('ACTIVE'),
    PAID_OFF: count('PAID_OFF'),
    DISMISSED: count('DISMISSED'),
  }
}
