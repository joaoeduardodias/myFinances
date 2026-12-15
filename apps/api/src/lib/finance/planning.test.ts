import { describe, expect, it } from 'vitest'

import { plannedMonthIncome } from './planning'
import type { ProjectionRecurrence, ProjectionTx } from './projection'

const salary: ProjectionRecurrence = {
  id: 'salary',
  accountId: 'bank',
  accountType: 'BANK',
  direction: 'IN',
  description: 'Salário',
  descriptionKey: 'salario empresa',
  expectedAmountCents: 500_000,
  dayRule: 'DAY_OF_MONTH',
  dayValue: 5,
  nonBusinessDayPolicy: 'KEEP',
}

const voucher: ProjectionRecurrence = { ...salary, id: 'voucher', descriptionKey: 'vale', expectedAmountCents: 90_000, dayValue: 20 }

function tx(date: string, amountCents: number, descriptionKey: string): ProjectionTx {
  return { accountId: 'bank', date, amountCents, descriptionKey, isTransfer: false }
}

describe('plannedMonthIncome', () => {
  it('counts what arrived and what is still expected', () => {
    const transactions = [tx('2026-12-05', 512_000, 'salario empresa')]
    expect(plannedMonthIncome({ month: '2026-12', recurrences: [salary, voucher], transactions })).toBe(602_000)
  })

  it('ignores outgoing and external recurrences', () => {
    const rent: ProjectionRecurrence = { ...salary, id: 'rent', direction: 'OUT' }
    const external: ProjectionRecurrence = { ...salary, id: 'ext', kind: 'EXTERNAL' }
    expect(plannedMonthIncome({ month: '2026-12', recurrences: [salary, rent, external], transactions: [] })).toBe(500_000)
  })

  it('is null without incoming recurrences', () => {
    const rent: ProjectionRecurrence = { ...salary, id: 'rent', direction: 'OUT' }
    expect(plannedMonthIncome({ month: '2026-12', recurrences: [rent], transactions: [] })).toBeNull()
  })
})
