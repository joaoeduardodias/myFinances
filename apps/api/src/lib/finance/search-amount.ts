// `amountCents` is an int32 column: a larger value would make the query fail.
const MAX_AMOUNT_CENTS = 2_147_483_647

const WITH_THOUSANDS = /^\d{1,3}(\.\d{3})+(,\d{1,2})?$/
const WITH_COMMA = /^\d+(,\d{1,2})?$/
const WITH_DOT_DECIMALS = /^\d+\.\d{1,2}$/

/**
 * Reads a search text as a money amount in cents (Brazilian or plain decimal format).
 * Returns null when the text is not a positive amount.
 */
export function parseSearchAmount(q: string): number | null {
  const text = q.replace(/^R\$\s*/i, '').trim()

  let normalized: string
  if (WITH_THOUSANDS.test(text)) normalized = text.replace(/\./g, '').replace(',', '.')
  else if (WITH_COMMA.test(text)) normalized = text.replace(',', '.')
  else if (WITH_DOT_DECIMALS.test(text)) normalized = text
  else return null

  const cents = Math.round(Number(normalized) * 100)
  return cents > 0 && cents <= MAX_AMOUNT_CENTS ? cents : null
}
