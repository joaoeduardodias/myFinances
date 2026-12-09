const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/
const BR_DATE = /^(\d{2})\/(\d{2})\/(\d{4})$/

function isRealDate(year: string, month: string, day: string) {
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)))
  return date.toISOString().slice(0, 10) === `${year}-${month}-${day}`
}

/** "yyyy-mm-dd" that exists on the calendar. */
export function isRealIsoDate(text: string): boolean {
  const match = ISO_DATE.exec(text)
  return match !== null && isRealDate(match[1], match[2], match[3])
}

/** "2026-12-31" to "31/12/2026". */
export function formatBrDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-')
  return `${day}/${month}/${year}`
}

/** "31/12/2026" to "2026-12-31"; null unless it is a real calendar date. */
export function parseBrDate(text: string): string | null {
  const match = BR_DATE.exec(text.trim())
  if (!match) return null
  const [, day, month, year] = match
  return isRealDate(year, month, day) ? `${year}-${month}-${day}` : null
}
