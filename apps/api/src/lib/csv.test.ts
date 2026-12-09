import { describe, expect, it } from 'vitest'

import { csvCell, toCsv } from './csv'

describe('toCsv', () => {
  it('starts with the BOM and joins with semicolons and CRLF', () => {
    expect(toCsv(['A', 'B'], [['1', '2'], ['3', '4']])).toBe('﻿A;B\r\n1;2\r\n3;4\r\n')
  })

  it('writes numeric columns as is', () => {
    expect(toCsv(['A', 'B'], [['x', '-1,50']], [1])).toBe('\uFEFFA;B\r\nx;-1,50\r\n')
  })
})

describe('csvCell', () => {
  it('quotes cells with semicolon, quote and newline', () => {
    expect(csvCell('a;b')).toBe('"a;b"')
    expect(csvCell('diz "oi"')).toBe('"diz ""oi"""')
    expect(csvCell('a\nb')).toBe('"a\nb"')
    expect(csvCell('a\rb')).toBe('"a\rb"')
  })

  it('prefixes formula-like cells with an apostrophe', () => {
    expect(csvCell('=SUM(A1)')).toBe("'=SUM(A1)")
    expect(csvCell('+1')).toBe("'+1")
    expect(csvCell('-1')).toBe("'-1")
    expect(csvCell('@cmd')).toBe("'@cmd")
    expect(csvCell('=a;b')).toBe('"\'=a;b"')
  })

  it('leaves plain cells untouched', () => {
    expect(csvCell('MERCADO')).toBe('MERCADO')
    expect(csvCell('')).toBe('')
  })
})
