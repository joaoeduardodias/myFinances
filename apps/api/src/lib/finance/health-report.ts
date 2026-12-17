import type { AnalysisMonth, CategoryTotal, SpendGroup } from './annual-analysis'

export type ScorePartKey = 'SURPLUS' | 'DEBTS' | 'LIMITS' | 'RESERVE'
export type ScoreMissing = 'NO_INCOME' | 'NO_LIMITS' | 'NO_ESSENTIAL'

export type ScorePart = {
  key: ScorePartKey
  /** Uma casa decimal, de 0 a 25; `null` quando falta o dado. */
  points: number | null
  ratio: number | null
  missing: ScoreMissing | null
  /** Calculada com os números de hoje (a Pluggy não dá histórico). */
  asOfToday: boolean
}

export type HealthScore = { total: number | null; parts: ScorePart[] }

export type HealthScoreInput = {
  incomeCents: number
  spentCents: number
  debtInstallmentsCents: number
  limits: { limitCents: number; spentCents: number }[]
  reserveCents: number
  essentialMedianCents: number
  /** Alvo da reserva em meses de essencial (perfil; 6 sem resposta). */
  reserveTargetMonths: number
}

type Totals = Omit<AnalysisMonth, 'month'>

export type BudgetSplit = {
  incomeCents: number
  needsCents: number
  wantsCents: number
  futureCents: number
  unclassifiedCents: number
}

export type ComparedCategory = {
  category: string | null
  group: SpendGroup
  totalCents: number
  /** `null` quando o mês anterior está fora da janela. */
  previousCents: number | null
}

const PART_MAX = 25

/** 25 × a posição de `value` entre `zeroAt` e `fullAt`, limitada a [0, 25]; vale nos dois sentidos. */
function linearPoints(value: number, zeroAt: number, fullAt: number): number {
  const position = (value - zeroAt) / (fullAt - zeroAt)
  return PART_MAX * Math.min(1, Math.max(0, position))
}

function computed(key: ScorePartKey, ratio: number, points: number, asOfToday = false): ScorePart {
  return { key, points, ratio, missing: null, asOfToday }
}

function missing(key: ScorePartKey, reason: ScoreMissing, asOfToday = false): ScorePart {
  return { key, points: null, ratio: null, missing: reason, asOfToday }
}

function surplusPart({ incomeCents, spentCents }: HealthScoreInput): ScorePart {
  if (incomeCents <= 0) return missing('SURPLUS', 'NO_INCOME')
  const ratio = (incomeCents - spentCents) / incomeCents
  return computed('SURPLUS', ratio, linearPoints(ratio, 0, 0.2))
}

function debtsPart({ incomeCents, debtInstallmentsCents }: HealthScoreInput): ScorePart {
  if (incomeCents <= 0) return missing('DEBTS', 'NO_INCOME', true)
  const ratio = debtInstallmentsCents / incomeCents
  return computed('DEBTS', ratio, linearPoints(ratio, 0.4, 0.15), true)
}

function limitsPart({ limits }: HealthScoreInput): ScorePart {
  if (limits.length === 0) return missing('LIMITS', 'NO_LIMITS')
  const ratio = limits.filter((l) => l.spentCents <= l.limitCents).length / limits.length
  return computed('LIMITS', ratio, linearPoints(ratio, 0, 1))
}

function reservePart({ reserveCents, essentialMedianCents, reserveTargetMonths }: HealthScoreInput): ScorePart {
  if (essentialMedianCents <= 0) return missing('RESERVE', 'NO_ESSENTIAL', true)
  const ratio = Math.max(0, reserveCents) / essentialMedianCents
  return computed('RESERVE', ratio, linearPoints(ratio, 0, reserveTargetMonths), true)
}

/**
 * Nota de saúde de 0 a 100, em quatro partes de até 25 pontos. Parte sem
 * dado sai e a nota fica proporcional às que restam.
 */
export function healthScore(input: HealthScoreInput): HealthScore {
  const exact = [surplusPart(input), debtsPart(input), limitsPart(input), reservePart(input)]
  const scored = exact.flatMap((p) => (p.points === null ? [] : [p.points]))
  // O total soma os pontos exatos; só a parte exibida é arredondada.
  const total =
    scored.length === 0
      ? null
      : Math.round((scored.reduce((a, b) => a + b, 0) / (PART_MAX * scored.length)) * 100)
  const parts = exact.map((p) => (p.points === null ? p : { ...p, points: Math.round(p.points * 10) / 10 }))
  return { total, parts }
}

/** Tudo o que saiu: os cinco grupos de gasto (o investido não é gasto). */
export function spentOf(t: Totals): number {
  return t.essentialCents + t.avoidableCents + t.emergencyCents + t.debtCents + t.unclassifiedCents
}

/**
 * 50/30/20 sobre o que entrou. O futuro é a sobra, que já contém o
 * investido (ele não entra no gasto), então não soma o investido de novo.
 */
export function budgetSplit(t: Totals): BudgetSplit {
  return {
    incomeCents: t.incomeCents,
    needsCents: t.essentialCents + t.debtCents + t.emergencyCents,
    wantsCents: t.avoidableCents,
    futureCents: Math.max(0, t.incomeCents - spentOf(t)),
    unclassifiedCents: t.unclassifiedCents,
  }
}

/** As `limit` categorias de maior gasto do mês, com o valor do mês anterior. */
export function compareCategories(
  current: CategoryTotal[],
  previous: CategoryTotal[] | null,
  limit = 5,
): ComparedCategory[] {
  const previousByCategory = new Map(previous?.map((c) => [c.category, c.totalCents]))
  return [...current]
    .sort((a, b) => b.totalCents - a.totalCents)
    .slice(0, limit)
    .map((c) => ({
      category: c.category,
      group: c.group,
      totalCents: c.totalCents,
      previousCents: previous === null ? null : (previousByCategory.get(c.category) ?? 0),
    }))
}
