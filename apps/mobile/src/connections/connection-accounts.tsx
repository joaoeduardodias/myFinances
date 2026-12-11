import { formatBRL } from '@myfinances/core'
import type {
  Connection,
  ConnectionAccount,
} from '@myfinances/core/http/connections'
import { Text, View } from 'react-native'

function accountAmount(account: ConnectionAccount): string {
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
    <View
      accessibilityLabel={`Contas de ${connection.connectorName}`}
      className="rounded-lg bg-muted"
    >
      {connection.accounts.map((account, index) => (
        <View
          key={account.id}
          className={`gap-0.5 px-3 py-2 ${index > 0 ? 'border-t border-border' : ''}`}
        >
          <Text className="font-label text-sm text-foreground">
            {account.name}
          </Text>
          <Text className="font-label-strong text-sm text-foreground">
            {accountAmount(account)}
          </Text>
        </View>
      ))}
    </View>
  )
}
