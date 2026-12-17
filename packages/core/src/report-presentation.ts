import { formatShortMonth } from './format'
import type { AnalysisTotals, SpendGroup } from './http/analysis'
import type { BudgetSplit, ScoreMissing, ScorePartKey } from './http/reports'

export type ScoreLabel = 'Boa' | 'Atenção' | 'Frágil'

export function scoreLabel(total: number): ScoreLabel {
  if (total >= 80) return 'Boa'
  return total >= 50 ? 'Atenção' : 'Frágil'
}

export const SCORE_PART_TEXT: Record<
  ScorePartKey,
  { title: string; target: string }
> = {
  SURPLUS: { title: 'Sobra', target: '20% ou mais da entrada' },
  DEBTS: { title: 'Dívidas', target: 'Parcelas até 15% da entrada' },
  LIMITS: { title: 'Tetos', target: 'Todas as categorias dentro do teto' },
  RESERVE: { title: 'Reserva', target: '6 meses do essencial guardados' },
}

const MISSING_TEXT: Record<ScoreMissing, string> = {
  NO_INCOME: 'Sem entradas no mês',
  NO_LIMITS: 'Sem tetos ativos',
  NO_ESSENTIAL: 'Sem gasto essencial nos últimos 6 meses',
}

export function missingText(missing: ScoreMissing): string {
  return MISSING_TEXT[missing]
}

export type SplitBandKey = 'needs' | 'wants' | 'future'

export interface SplitBand {
  key: SplitBandKey
  label: string
  /** Fração do que entrou; `null` sem entrada. */
  share: number | null
  target: string
  withinTarget: boolean | null
}

const BANDS: {
  key: SplitBandKey
  label: string
  target: string
  field: keyof BudgetSplit
  isWithin: (share: number) => boolean
}[] = [
  {
    key: 'needs',
    label: 'Necessidades',
    target: 'teto 50%',
    field: 'needsCents',
    isWithin: (s) => s <= 0.5,
  },
  {
    key: 'wants',
    label: 'Desejos',
    target: 'teto 30%',
    field: 'wantsCents',
    isWithin: (s) => s <= 0.3,
  },
  {
    key: 'future',
    label: 'Futuro',
    target: 'mínimo 20%',
    field: 'futureCents',
    isWithin: (s) => s >= 0.2,
  },
]

export function splitBands(split: BudgetSplit): SplitBand[] {
  return BANDS.map(({ key, label, target, field, isWithin }) => {
    const share =
      split.incomeCents > 0 ? split[field] / split.incomeCents : null
    return {
      key,
      label,
      share,
      target,
      withinTarget: share === null ? null : isWithin(share),
    }
  })
}

const STABLE_CHANGE = 0.05

/** Variação contra o mês anterior ("+12% vs nov"); `null` sem o mês anterior. */
export function variationText(
  totalCents: number,
  previousCents: number | null,
  previousMonth: string,
): string | null {
  if (previousCents === null) return null
  if (previousCents === 0) return 'Nova'
  const change = (totalCents - previousCents) / previousCents
  if (Math.abs(change) <= STABLE_CHANGE) return 'Estável'
  const percent = Math.round(Math.abs(change) * 100)
  const month = formatShortMonth(previousMonth).split('/')[0]
  return `${change > 0 ? '+' : '−'}${percent}% vs ${month}`
}

export const SPEND_GROUP_LABEL: Record<SpendGroup, string> = {
  essential: 'Essencial',
  avoidable: 'Evitável',
  emergency: 'Emergência',
  debt: 'Dívida',
  unclassified: 'Sem classificação',
}

/** Tudo o que saiu: os cinco grupos de gasto somados (o investido não é gasto). */
export function spentCents(t: AnalysisTotals): number {
  return (
    t.essentialCents +
    t.avoidableCents +
    t.emergencyCents +
    t.debtCents +
    t.unclassifiedCents
  )
}
