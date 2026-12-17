import type { IsoDate } from './types'

/**
 * Onboarding questions: which ones show depends on earlier answers. The API
 * uses `clearHiddenAnswers` too, so a hidden answer never survives a save.
 * This module stays free of HTTP code because the API imports it.
 */

export const INCOME_TYPES = [
  'CLT',
  'PUBLIC_SERVANT',
  'SELF_EMPLOYED',
  'BUSINESS_OWNER',
  'RETIRED',
  'OTHER',
] as const
export const MARITAL_STATUSES = ['SINGLE', 'PARTNERED', 'DATING'] as const
export const BILL_SPLITS = [
  'EQUAL',
  'PROPORTIONAL',
  'MOSTLY_ME',
  'MOSTLY_PARTNER',
  'SEPARATE',
] as const
export const DEPENDENT_KINDS = ['CHILD', 'PARENT', 'OTHER'] as const
export const SUPPORT_PAYMENTS = ['BANK', 'CASH'] as const
export const ADVICE_STYLES = ['DIRECT', 'EDUCATIONAL'] as const

export type IncomeType = (typeof INCOME_TYPES)[number]
export type MaritalStatus = (typeof MARITAL_STATUSES)[number]
export type BillSplit = (typeof BILL_SPLITS)[number]
export type DependentKind = (typeof DEPENDENT_KINDS)[number]
export type SupportPayment = (typeof SUPPORT_PAYMENTS)[number]
export type AdviceStyle = (typeof ADVICE_STYLES)[number]

export interface DependentAnswer {
  name: string | null
  kind: DependentKind
  birthYear: number | null
  monthlyCostCents: number | null
}

/** `null` means not answered. */
export interface ProfileAnswers {
  incomeType: IncomeType | null
  incomeVaries: boolean | null
  maritalStatus: MaritalStatus | null
  billSplit: BillSplit | null
  dependents: DependentAnswer[]
  supportsSomeone: boolean | null
  supportWho: string | null
  supportMonthlyCents: number | null
  supportPayment: SupportPayment | null
  mainGoal: string | null
  /** `YYYY-MM`. */
  mainGoalDeadline: string | null
  adviceStyle: AdviceStyle | null
  worry: string | null
}

export type QuestionKey = keyof ProfileAnswers
export type StepKey = 'INCOME' | 'FAMILY' | 'SUPPORT' | 'DREAMS' | 'GUIDANCE'

export interface OnboardingStep {
  key: StepKey
  title: string
  /** What the advisor says at the top of the step. */
  prompt: string
  questions: QuestionKey[]
}

export const EMPTY_PROFILE_ANSWERS: ProfileAnswers = {
  incomeType: null,
  incomeVaries: null,
  maritalStatus: null,
  billSplit: null,
  dependents: [],
  supportsSomeone: null,
  supportWho: null,
  supportMonthlyCents: null,
  supportPayment: null,
  mainGoal: null,
  mainGoalDeadline: null,
  adviceStyle: null,
  worry: null,
}

const VARIABLE_INCOME_TYPES: readonly (IncomeType | null)[] = [
  'SELF_EMPLOYED',
  'BUSINESS_OWNER',
  'OTHER',
]

export function onboardingSteps(answers: ProfileAnswers): OnboardingStep[] {
  return [
    {
      key: 'INCOME',
      title: 'Você e sua renda',
      prompt:
        'Vamos começar pelo básico: como o dinheiro chega até você muda o tamanho da reserva que faz sentido.',
      questions: VARIABLE_INCOME_TYPES.includes(answers.incomeType)
        ? ['incomeType', 'incomeVaries']
        : ['incomeType'],
    },
    {
      key: 'FAMILY',
      title: 'Família',
      prompt:
        'Para planejar sob medida, preciso entender quem depende de você e como a casa se organiza.',
      questions:
        answers.maritalStatus === 'PARTNERED'
          ? ['maritalStatus', 'billSplit', 'dependents']
          : ['maritalStatus', 'dependents'],
    },
    {
      key: 'SUPPORT',
      title: 'Compromissos fora de casa',
      prompt:
        'Tem gente que você ajuda todo mês e que o banco não deixa claro? Conta para mim.',
      questions: answers.supportsSomeone
        ? [
            'supportsSomeone',
            'supportWho',
            'supportMonthlyCents',
            'supportPayment',
          ]
        : ['supportsSomeone'],
    },
    {
      key: 'DREAMS',
      title: 'Sonhos',
      prompt: 'Agora a parte boa: o que você quer conquistar?',
      questions: ['mainGoal', 'mainGoalDeadline'],
    },
    {
      key: 'GUIDANCE',
      title: 'Como quer ser orientado',
      prompt: 'Por último: como você prefere que eu converse com você?',
      questions: ['adviceStyle', 'worry'],
    },
  ]
}

/** Sets to `null` every answer that the current answers hide. */
export function clearHiddenAnswers(answers: ProfileAnswers): ProfileAnswers {
  const visible = new Set(onboardingSteps(answers).flatMap((s) => s.questions))
  const cleared = { ...answers }
  for (const key of Object.keys(answers) as QuestionKey[]) {
    if (!visible.has(key)) Object.assign(cleared, { [key]: null })
  }
  return cleared
}

export const OPTION_LABEL = {
  incomeType: {
    CLT: 'CLT',
    PUBLIC_SERVANT: 'Servidor público',
    SELF_EMPLOYED: 'Autônomo ou freelancer',
    BUSINESS_OWNER: 'Empresário',
    RETIRED: 'Aposentado ou pensionista',
    OTHER: 'Outro',
  },
  maritalStatus: {
    SINGLE: 'Solteiro(a)',
    PARTNERED: 'Casado(a) ou união estável',
    DATING: 'Namorando',
  },
  billSplit: {
    EQUAL: 'Meio a meio',
    PROPORTIONAL: 'Proporcional à renda',
    MOSTLY_ME: 'Eu pago a maior parte',
    MOSTLY_PARTNER: 'A outra pessoa paga a maior parte',
    SEPARATE: 'Cada um paga o seu',
  },
  dependentKind: { CHILD: 'Filho(a)', PARENT: 'Pai ou mãe', OTHER: 'Outro' },
  supportPayment: { BANK: 'Pelo banco', CASH: 'Em dinheiro' },
  adviceStyle: {
    DIRECT: 'Direto e estratégico',
    EDUCATIONAL: 'Educativo e cauteloso',
  },
} as const satisfies {
  incomeType: Record<IncomeType, string>
  maritalStatus: Record<MaritalStatus, string>
  billSplit: Record<BillSplit, string>
  dependentKind: Record<DependentKind, string>
  supportPayment: Record<SupportPayment, string>
  adviceStyle: Record<AdviceStyle, string>
}

export const ADVICE_STYLE_QUOTE: Record<AdviceStyle, string> = {
  DIRECT:
    '"Me alerte quando identificar riscos e aponte o caminho mais rápido para crescer."',
  EDUCATIONAL:
    '"Explique as opções detalhadamente sem termos complexos do mercado."',
}

export const GEMINI_NOTICE =
  'Esta resposta vai para o Gemini (Google) quando o consultor responder. No plano grátis, o Google pode usá-la para melhorar os produtos dele.'

export function ageFrom(birthYear: number, today: IsoDate): number {
  return Number(today.slice(0, 4)) - birthYear
}
