import { PAYSLIP_STATUS_LABELS } from '@myfinances/core'
import { Badge } from '@/components/ui/badge'
import type { PayslipStatus } from '@/http/payslips'

const VARIANT: Record<PayslipStatus, 'outline' | 'secondary' | 'default'> = {
  UNRECOGNIZED: 'outline',
  RECOGNIZED: 'default',
  MANUAL: 'secondary',
}

export function PayslipStatusBadge({ status }: { status: PayslipStatus }) {
  return (
    <Badge variant={VARIANT[status]}>{PAYSLIP_STATUS_LABELS[status]}</Badge>
  )
}
