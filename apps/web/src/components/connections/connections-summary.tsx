import {
  connectionsSummary,
  formatBRL,
  getApiErrorMessage,
} from '@myfinances/core'
import { useMutation } from '@tanstack/react-query'
import { CreditCard, Landmark, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import type { Connection } from '@/http/connections'
import { syncAll } from '@/http/dashboard'

import { useInvalidateConnections } from './use-invalidate-connections'

const label =
  'text-muted-foreground flex items-center gap-2 text-xs font-medium'

export function ConnectionsSummary({
  connections,
}: {
  connections: Connection[]
}) {
  const invalidate = useInvalidateConnections()
  const summary = connectionsSummary(connections)
  const syncEverything = useMutation({
    mutationFn: () => syncAll(true),
    onSuccess: () => invalidate(['notifications']),
    onError: async (error) =>
      toast.error(
        await getApiErrorMessage(
          error,
          'Não foi possível sincronizar agora. Tente novamente.',
        ),
      ),
  })

  return (
    <Card role="region" aria-label="Resumo" className="gap-4 px-6 py-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-medium">
          {`${summary.count} ${summary.count === 1 ? 'instituição' : 'instituições'}`}
        </p>
        <Button
          variant="outline"
          size="sm"
          disabled={syncEverything.isPending || summary.count === 0}
          onClick={() => syncEverything.mutate()}
        >
          <RefreshCw
            className={syncEverything.isPending ? 'animate-spin' : ''}
            aria-hidden
          />
          Sincronizar tudo
        </Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="bg-muted/40 flex flex-col gap-1 rounded-lg px-4 py-3">
          <p className={label}>
            <Landmark className="size-3.5" aria-hidden />
            Saldo em contas
          </p>
          <p className="text-lg font-semibold tabular-nums">
            {formatBRL(summary.balanceCents)}
          </p>
        </div>
        <div className="bg-muted/40 flex flex-col gap-1 rounded-lg px-4 py-3">
          <p className={label}>
            <CreditCard className="size-3.5" aria-hidden />
            Faturas dos cartões
          </p>
          <p className="text-lg font-semibold tabular-nums">
            {formatBRL(summary.billsCents)}
          </p>
        </div>
      </div>
    </Card>
  )
}
