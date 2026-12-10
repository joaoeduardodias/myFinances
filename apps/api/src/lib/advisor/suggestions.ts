import type { AdvisorPack } from './pack'

const MAX_SUGGESTIONS = 4

function shortDate(date: string): string {
  return `${date.slice(8, 10)}/${date.slice(5, 7)}`
}

/** Questions built by rule from the month's numbers; tapping one sends it to the chat. */
export function suggestQuestions(pack: AdvisorPack): string[] {
  const suggestions: string[] = []

  const overLimit = pack.categories
    .filter((c) => c.limitCents !== null && c.spentCents > c.limitCents)
    .sort((a, b) => b.spentCents - (b.limitCents ?? 0) - (a.spentCents - (a.limitCents ?? 0)))[0]
  if (overLimit) suggestions.push(`Como reduzir ${overLimit.category} até o fim do mês?`)

  if (!pack.spendable.noIncomeConfigured && pack.spendable.untilDate) {
    suggestions.push(`Quanto posso gastar por dia até ${shortDate(pack.spendable.untilDate)}?`)
  }

  const rising = pack.indicators.risingCategories[0]
  if (rising) suggestions.push(`Por que ${rising} está subindo?`)

  suggestions.push('Como está minha saúde financeira?')
  return suggestions.slice(0, MAX_SUGGESTIONS)
}
