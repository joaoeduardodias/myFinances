import { formatBRL } from '@myfinances/core'
import { CreditCard, Landmark } from 'lucide-react'

import type { Connection } from '@/http/connections'

function accountAmount(account: Connection['accounts'][number]): string {
  if (account.type !== 'CREDIT') return formatBRL(account.balanceCents)
  const bill = `Fatura ${formatBRL(account.balanceCents)}`
  return account.creditLimitCents === null
    ? bill
    : `${bill} · limite ${formatBRL(account.creditLimitCents)}`
}

/** Contas da conexão com saldo; cartão com fatura e limite. */
export function ConnectionAccounts({ connection }: { connection: Connection }) {
  if (connection.accounts.length === 0) return null
  return (
    <ul
      aria-label={`Contas de ${connection.connectorName}`}
      className="bg-muted/40 divide-y rounded-lg text-sm"
    >
      {connection.accounts.map((account) => {
        const Icon = account.type === 'CREDIT' ? CreditCard : Landmark
        return (
          <li
            key={account.id}
            className="flex items-center justify-between gap-3 px-3 py-2"
          >
            <span className="flex min-w-0 items-center gap-2">
              <Icon
                className="text-muted-foreground size-4 shrink-0"
                aria-hidden
              />
              <span className="truncate">{account.name}</span>
            </span>
            <span className="shrink-0 text-right tabular-nums">
              {accountAmount(account)}
            </span>
          </li>
        )
      })}
    </ul>
  )
}
