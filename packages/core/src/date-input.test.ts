import { describe, expect, it } from 'vitest'
import { formatBrDate, isRealIsoDate, parseBrDate } from './date-input'

describe('parseBrDate', () => {
  it('converts dd/mm/aaaa to an ISO date', () => {
    expect(parseBrDate('31/12/2026')).toBe('2026-12-31')
    expect(parseBrDate(' 01/02/2026 ')).toBe('2026-02-01')
  })

  it('accepts a leap day only in a leap year', () => {
    expect(parseBrDate('29/02/2028')).toBe('2028-02-29')
    expect(parseBrDate('29/02/2026')).toBeNull()
  })

  it.each([
    '',
    '2026-12-10',
    '1/2/2026',
    '31/02/2026',
    '10/13/2026',
    'ab/cd/efgh',
  ])('rejects "%s"', (text) => {
    expect(parseBrDate(text)).toBeNull()
  })
})

describe('formatBrDate', () => {
  it('converts an ISO date to dd/mm/aaaa', () => {
    expect(formatBrDate('2026-12-03')).toBe('03/12/2026')
  })
})

describe('isRealIsoDate', () => {
  it('accepts real calendar dates', () => {
    expect(isRealIsoDate('2026-12-10')).toBe(true)
    expect(isRealIsoDate('2028-02-29')).toBe(true)
  })

  it.each(['', '10/12/2026', '2026-02-31', '2026-13-01', '2026-1-1'])(
    'rejects "%s"',
    (text) => {
      expect(isRealIsoDate(text)).toBe(false)
    },
  )
})
