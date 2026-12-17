import { describe, expect, it } from 'vitest'

import {
  formatBRL,
  formatDate,
  formatDateTimeToDate,
  formatDayLabel,
  formatLongMonth,
  formatShortMonth,
  formatTimeAgo,
  greeting,
  HIDDEN_MONEY,
  maskMoneyText,
} from './format'

describe('formatBRL', () => {
  it('formats positive cents with a normal space after R$', () => {
    expect(formatBRL(500)).toBe('R$ 5,00')
  })

  it('formats negative cents', () => {
    expect(formatBRL(-123456)).toBe('-R$ 1.234,56')
  })

  it('formats zero', () => {
    expect(formatBRL(0)).toBe('R$ 0,00')
  })
})

describe('formatDate', () => {
  it('formats an ISO date as dd/mm/yyyy without timezone shifts', () => {
    expect(formatDate('2026-10-22')).toBe('22/10/2026')
  })
})

describe('formatDateTimeToDate', () => {
  it('shows the day of an instant in São Paulo, not in UTC', () => {
    // 02:00 UTC ainda é o dia anterior em São Paulo.
    expect(formatDateTimeToDate('2026-11-01T02:00:00.000Z')).toBe('31/10/2026')
    expect(formatDateTimeToDate('2026-11-01T15:00:00.000Z')).toBe('01/11/2026')
  })
})

describe('formatBRL hidden', () => {
  it('masks the value when hidden', () => {
    expect(formatBRL(-4250, { hidden: true })).toBe('R$ •••••')
    expect(HIDDEN_MONEY).toBe('R$ •••••')
  })

  it('formats normally when hidden is false', () => {
    expect(formatBRL(500, { hidden: false })).toBe('R$ 5,00')
  })
})

describe('formatDayLabel', () => {
  it('says Hoje and Ontem', () => {
    expect(formatDayLabel('2026-11-05', '2026-11-05')).toBe('Hoje')
    expect(formatDayLabel('2026-11-04', '2026-11-05')).toBe('Ontem')
  })

  it('treats the new year boundary as yesterday', () => {
    expect(formatDayLabel('2026-01-01', '2026-01-02')).toBe('Ontem')
    expect(formatDayLabel('2025-12-31', '2026-01-01')).toBe('Ontem')
  })

  it('writes the month in lowercase for the same year', () => {
    expect(formatDayLabel('2026-11-05', '2026-12-09')).toBe('05 de novembro')
  })

  it('adds the year for another year', () => {
    expect(formatDayLabel('2025-11-05', '2026-12-09')).toBe(
      '05 de novembro de 2025',
    )
  })
})

describe('formatTimeAgo', () => {
  const now = new Date('2026-12-09T12:00:00Z')
  const ago = (ms: number) => new Date(now.getTime() - ms).toISOString()

  it('says agora under a minute', () => {
    expect(formatTimeAgo(ago(30_000), now)).toBe('agora')
  })

  it('counts minutes, hours and days', () => {
    expect(formatTimeAgo(ago(5 * 60_000), now)).toBe('há 5 min')
    expect(formatTimeAgo(ago(2 * 3_600_000), now)).toBe('há 2 h')
    expect(formatTimeAgo(ago(24 * 3_600_000), now)).toBe('há 1 dia')
    expect(formatTimeAgo(ago(3 * 24 * 3_600_000), now)).toBe('há 3 dias')
  })
})

describe('greeting', () => {
  it('follows the São Paulo hour', () => {
    expect(greeting(new Date('2026-12-09T14:59:00Z'))).toBe('Bom dia')
    expect(greeting(new Date('2026-12-09T15:00:00Z'))).toBe('Boa tarde')
    expect(greeting(new Date('2026-12-09T21:00:00Z'))).toBe('Boa noite')
    expect(greeting(new Date('2026-12-10T02:00:00Z'))).toBe('Boa noite')
  })
})

describe('maskMoneyText', () => {
  it('replaces a value with thousands separator', () => {
    expect(maskMoneyText('Você gastou R$ 1.234,56 em mercado', true)).toBe(
      `Você gastou ${HIDDEN_MONEY} em mercado`,
    )
  })

  it('replaces negative values and values without cents', () => {
    expect(maskMoneyText('Saldo R$ -50,00 e meta R$ 300', true)).toBe(
      `Saldo ${HIDDEN_MONEY} e meta ${HIDDEN_MONEY}`,
    )
  })

  it('replaces every value and accepts no space after the symbol', () => {
    expect(maskMoneyText('R$10,5 e R$ 2.000,00', true)).toBe(
      `${HIDDEN_MONEY} e ${HIDDEN_MONEY}`,
    )
  })

  it('replaces the minus sign written before the symbol', () => {
    expect(maskMoneyText('Ficou -R$ 50,00 no mês', true)).toBe(
      `Ficou ${HIDDEN_MONEY} no mês`,
    )
  })

  it('keeps text without a value', () => {
    expect(maskMoneyText('Tudo certo este mês', true)).toBe(
      'Tudo certo este mês',
    )
  })

  it('returns the text unchanged when not hidden', () => {
    expect(maskMoneyText('Gastou R$ 1.234,56', false)).toBe(
      'Gastou R$ 1.234,56',
    )
  })
})

describe('formatShortMonth', () => {
  it('turns YYYY-MM into a short month and year', () => {
    expect(formatShortMonth('2051-12')).toBe('dez/2051')
    expect(formatShortMonth('2027-03')).toBe('mar/2027')
  })
})

describe('formatLongMonth', () => {
  it('writes the month in full', () => {
    expect(formatLongMonth('2026-10')).toBe('outubro de 2026')
    expect(formatLongMonth('2027-01')).toBe('janeiro de 2027')
  })
})
