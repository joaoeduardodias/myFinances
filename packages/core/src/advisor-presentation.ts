import { formatBRL } from './format'
import type {
  AdvisorProfile,
  GoalTarget,
  PurchaseResult,
  PurchaseSimulation,
} from './http/advisor'
import type { AdviceStyle, Household } from './onboarding'

export function goalLabel(
  target: GoalTarget,
  money: (cents: number) => string = formatBRL,
): string {
  return target.kind === 'CATEGORY'
    ? `${target.category} até ${money(target.targetCents)} por mês`
    : `Guardar ${target.targetPercent}% da renda`
}

export function sameGoal(a: GoalTarget, b: GoalTarget): boolean {
  if (a.kind === 'CATEGORY' && b.kind === 'CATEGORY') {
    return a.category === b.category && a.targetCents === b.targetCents
  }
  return (
    a.kind === 'SAVINGS' &&
    b.kind === 'SAVINGS' &&
    a.targetPercent === b.targetPercent
  )
}

const HOUSEHOLD_SHORT: Record<Household, string> = {
  ALONE: 'Mora sozinho(a)',
  PARTNER_SHARED_BILLS: 'Casado(a)',
  SUPPORTS_FAMILY: 'Ajuda a família',
}

export function familyLabel(
  profile: Pick<AdvisorProfile, 'household' | 'dependentsCount'>,
): string {
  if (profile.household === null) return 'Família: não informada'
  const count = profile.dependentsCount ?? 0
  const dependents =
    count > 0 ? `, ${count} ${count === 1 ? 'dependente' : 'dependentes'}` : ''
  return `${HOUSEHOLD_SHORT[profile.household]}${dependents}`
}

export function adviceStyleLabel(style: AdviceStyle): string {
  return style === 'DIRECT' ? 'Estilo: direto' : 'Estilo: educativo'
}

/** "2027-04" to "abril de 2027". */
function monthLabel(month: string): string {
  const [year, monthNumber] = month.split('-').map(Number)
  return new Date(Date.UTC(year, monthNumber - 1, 1)).toLocaleDateString(
    'pt-BR',
    {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    },
  )
}

export function purchaseWaitText(wait: PurchaseResult['wait']): string {
  if (!wait) return 'Com a sobra atual não dá para juntar.'
  if (wait.months === 0) return 'Já cabe no "Quanto posso gastar".'
  const months = wait.months === 1 ? '1 mês' : `${wait.months} meses`
  return `Juntando a sobra típica, dá em ${months} (${monthLabel(wait.month)}).`
}

export function purchaseNowText(
  simulation: Pick<
    PurchaseSimulation,
    'paymentMethod' | 'installments' | 'totalCents' | 'result'
  >,
): string {
  if (simulation.paymentMethod === 'CASH')
    return `À vista: ${formatBRL(simulation.totalCents)}`
  return `${simulation.installments}x de ${formatBRL(simulation.result.installmentCents)}`
}

export function purchaseDecisionText(
  simulation: Pick<
    PurchaseSimulation,
    'decision' | 'recurrenceId' | 'installments' | 'alertActive'
  >,
): string | null {
  if (simulation.decision === 'BOUGHT') {
    return simulation.recurrenceId
      ? `Compra registrada. Recorrente de ${simulation.installments} parcelas criado.`
      : 'Compra registrada.'
  }
  if (simulation.alertActive) return 'O alerta avisa quando der para comprar.'
  return null
}
