import { Badge } from '@/components/ui/badge'
import type { Transaction } from '@/http/transactions'

const ORIGIN_LABEL = { PLUGGY: 'Pluggy', MANUAL: 'Lançado à mão' } as const

export function originLabel(source: Transaction['source']) {
  return source === 'MANUAL' ? ORIGIN_LABEL.MANUAL : ORIGIN_LABEL.PLUGGY
}

interface TransactionBadgesProps {
  transaction: Transaction
  /** Mobile shows the origin as a badge; the desktop table has its own column. */
  showOrigin?: boolean
}

export function TransactionBadges({
  transaction: t,
  showOrigin = false,
}: TransactionBadgesProps) {
  const installment =
    t.installmentNumber && t.totalInstallments
      ? `${t.installmentNumber}/${t.totalInstallments}`
      : null
  return (
    <>
      {showOrigin && <Badge variant="outline">{originLabel(t.source)}</Badge>}
      {t.recurrenceId && <Badge variant="secondary">Recorrente</Badge>}
      {t.isTransfer && <Badge variant="secondary">Transferência</Badge>}
      {installment && <Badge variant="outline">{installment}</Badge>}
    </>
  )
}
