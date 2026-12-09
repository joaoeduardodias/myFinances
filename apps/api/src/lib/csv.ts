const BOM = '﻿'
const FORMULA_START = /^[=+\-@]/
const NEEDS_QUOTES = /[;"\r\n]/

/** Cells starting with `=`, `+`, `-` or `@` get a leading apostrophe so spreadsheets never run them as formulas. */
export function csvCell(value: string): string {
  const safe = FORMULA_START.test(value) ? `'${value}` : value
  return NEEDS_QUOTES.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe
}

/**
 * Semicolon-separated with CRLF and a BOM, which is what Excel in pt-BR opens correctly.
 * `numericColumns` are written as is: they hold numbers (a leading `-` is a sign, not a formula).
 */
export function toCsv(header: string[], rows: string[][], numericColumns: number[] = []): string {
  const line = (cells: string[], shouldEscape: boolean) =>
    `${cells.map((cell, index) => (shouldEscape && !numericColumns.includes(index) ? csvCell(cell) : cell)).join(';')}\r\n`
  return BOM + line(header, false) + rows.map((cells) => line(cells, true)).join('')
}
