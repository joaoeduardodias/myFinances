/**
 * Onboarding questions, following the FINORA design (four steps, no
 * branching). This module stays free of HTTP code because the API imports it.
 */

export const INCOME_RANGES = [
  'UP_TO_3500',
  'FROM_3500_TO_7500',
  'FROM_7500_TO_15000',
  'ABOVE_15000',
] as const
export const ACTIVITIES = [
  'FREELANCE',
  'INVESTMENTS',
  'RENTALS',
  'OWN_BUSINESS',
] as const
export const HOUSEHOLDS = [
  'ALONE',
  'PARTNER_SHARED_BILLS',
  'SUPPORTS_FAMILY',
] as const
export const MAIN_PRIORITIES = [
  'GET_OUT_OF_DEBT',
  'EMERGENCY_RESERVE',
  'INVEST',
  'DREAM_OR_TRIP',
] as const
export const ADVICE_STYLES = ['DIRECT', 'EDUCATIONAL'] as const

export const MAX_DEPENDENTS = 20
export const MAX_INCOME_CENTS = 100_000_000

export type IncomeRange = (typeof INCOME_RANGES)[number]
export type Activity = (typeof ACTIVITIES)[number]
export type Household = (typeof HOUSEHOLDS)[number]
export type MainPriority = (typeof MAIN_PRIORITIES)[number]
export type AdviceStyle = (typeof ADVICE_STYLES)[number]

/** `null` means not answered; `activities: []` means "only my main income". */
export interface OnboardingAnswers {
  monthlyIncomeCents: number | null
  incomeRange: IncomeRange | null
  activities: Activity[] | null
  household: Household | null
  dependentsCount: number | null
  mainPriority: MainPriority | null
  /** Asked on the Consultor screen, not in the onboarding steps. */
  adviceStyle: AdviceStyle | null
}

export const EMPTY_ONBOARDING_ANSWERS: OnboardingAnswers = {
  monthlyIncomeCents: null,
  incomeRange: null,
  activities: null,
  household: null,
  dependentsCount: null,
  mainPriority: null,
  adviceStyle: null,
}

export type StepKey = 'INCOME' | 'ACTIVITIES' | 'FAMILY' | 'PRIORITY'

export const ONBOARDING_STEPS: { key: StepKey; title: string }[] = [
  { key: 'INCOME', title: 'Quanto você ganha por mês?' },
  { key: 'ACTIVITIES', title: 'Você faz mais alguma atividade financeira?' },
  { key: 'FAMILY', title: 'Como é sua família hoje?' },
  { key: 'PRIORITY', title: 'Qual é a sua maior prioridade agora?' },
]

export function isStepAnswered(
  key: StepKey,
  answers: OnboardingAnswers,
): boolean {
  switch (key) {
    case 'INCOME':
      return answers.incomeRange !== null
    case 'ACTIVITIES':
      return answers.activities !== null
    // The dependents counter starts at 0, so it is always answered.
    case 'FAMILY':
      return answers.household !== null
    case 'PRIORITY':
      return answers.mainPriority !== null
  }
}

/** Upper bound (inclusive) of each range in cents; the last one has none. */
const RANGE_CEILINGS: [IncomeRange, number][] = [
  ['UP_TO_3500', 350000],
  ['FROM_3500_TO_7500', 750000],
  ['FROM_7500_TO_15000', 1500000],
]

export function incomeRangeFor(cents: number): IncomeRange {
  return (
    RANGE_CEILINGS.find(([, ceiling]) => cents <= ceiling)?.[0] ?? 'ABOVE_15000'
  )
}

/** With only a range, its midpoint; "above 15.000" counts as 15.000. */
const RANGE_ESTIMATE: Record<IncomeRange, number> = {
  UP_TO_3500: 175000,
  FROM_3500_TO_7500: 550000,
  FROM_7500_TO_15000: 1125000,
  ABOVE_15000: 1500000,
}

export function estimatedIncomeCents(
  answers: OnboardingAnswers,
): number | null {
  if (answers.monthlyIncomeCents !== null) return answers.monthlyIncomeCents
  return answers.incomeRange ? RANGE_ESTIMATE[answers.incomeRange] : null
}

/** "Não, apenas minha renda principal" (`NONE`) excludes every activity. */
export function toggleActivity(
  current: Activity[] | null,
  picked: Activity | 'NONE',
): Activity[] {
  if (picked === 'NONE') return []
  const list = current ?? []
  return list.includes(picked)
    ? list.filter((activity) => activity !== picked)
    : [...list, picked]
}

export const NO_ACTIVITY_LABEL = 'Não, apenas minha renda principal'

export const OPTION_LABEL = {
  incomeRange: {
    UP_TO_3500: 'Até R$ 3.500',
    FROM_3500_TO_7500: 'De R$ 3.500 a R$ 7.500',
    FROM_7500_TO_15000: 'De R$ 7.500 a R$ 15.000',
    ABOVE_15000: 'Acima de R$ 15.000',
  },
  activity: {
    FREELANCE: 'Freelance ou serviços extras',
    INVESTMENTS: 'Investimentos e dividendos',
    RENTALS: 'Aluguéis ou imóveis',
    OWN_BUSINESS: 'Negócio próprio ou vendas',
  },
  household: {
    ALONE: 'Moro sozinho(a)',
    PARTNER_SHARED_BILLS: 'Casado(a) e divido contas',
    SUPPORTS_FAMILY: 'Ajudo pais ou familiares',
  },
  mainPriority: {
    GET_OUT_OF_DEBT: 'Sair das dívidas e respirar',
    EMERGENCY_RESERVE: 'Montar reserva de emergência',
    INVEST: 'Investir e multiplicar patrimônio',
    DREAM_OR_TRIP: 'Realizar um sonho ou viagem',
  },
  adviceStyle: {
    DIRECT: 'Direto e estratégico',
    EDUCATIONAL: 'Educativo e cauteloso',
  },
} as const satisfies {
  incomeRange: Record<IncomeRange, string>
  activity: Record<Activity, string>
  household: Record<Household, string>
  mainPriority: Record<MainPriority, string>
  adviceStyle: Record<AdviceStyle, string>
}

/** "Foco principal" on the diagnosis. */
export const PRIORITY_FOCUS_LABEL: Record<MainPriority, string> = {
  GET_OUT_OF_DEBT: 'Dívidas',
  EMERGENCY_RESERVE: 'Reserva',
  INVEST: 'Investir',
  DREAM_OR_TRIP: 'Sonho',
}

export const ADVICE_STYLE_QUOTE: Record<AdviceStyle, string> = {
  DIRECT:
    '"Me alerte quando identificar riscos e aponte o caminho mais rápido para crescer."',
  EDUCATIONAL:
    '"Explique as opções detalhadamente sem termos complexos do mercado."',
}

export const GEMINI_NOTICE =
  'Esta resposta vai para o Gemini (Google) quando o consultor responder. No plano grátis, o Google pode usá-la para melhorar os produtos dele.'
