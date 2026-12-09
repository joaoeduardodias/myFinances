import { describe, expect, it } from 'vitest'

import {
  currentMonthRange,
  dueLabel,
  monthProgress,
  todayInSaoPaulo,
} from './period'

describe('period', () => {
  it('uses the São Paulo calendar day, not UTC', () => {
    // 01:00 UTC de 1º de novembro ainda é 31/10 em São Paulo.
    const now = new Date('2026-11-01T01:00:00Z')
    expect(todayInSaoPaulo(now)).toBe('2026-10-31')
    expect(currentMonthRange(now)).toEqual({
      from: '2026-10-01',
      to: '2026-10-31',
    })
  })

  it('handles February in a leap year', () => {
    expect(currentMonthRange(new Date('2028-02-10T12:00:00Z'))).toEqual({
      from: '2028-02-01',
      to: '2028-02-29',
    })
  })
})

describe('dueLabel', () => {
  it('labels upcoming dates', () => {
    expect(dueLabel('2026-12-09', '2026-12-09')).toBe('hoje')
    expect(dueLabel('2026-12-10', '2026-12-09')).toBe('amanhã')
    expect(dueLabel('2026-12-14', '2026-12-09')).toBe('em 5 dias')
  })

  it('labels overdue dates', () => {
    expect(dueLabel('2026-12-08', '2026-12-09')).toBe('vencida ontem')
    expect(dueLabel('2026-12-06', '2026-12-09')).toBe('vencida há 3 dias')
  })
})

describe('monthProgress', () => {
  it('returns the day and the month length', () => {
    expect(monthProgress('2026-02-10')).toEqual({ day: 10, daysInMonth: 28 })
    expect(monthProgress('2028-02-29')).toEqual({ day: 29, daysInMonth: 29 })
  })
})
