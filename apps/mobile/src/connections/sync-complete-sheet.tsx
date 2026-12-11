import {
  formatBRL,
  formatDate,
  recentImportFilters,
  statementFiltersToParams,
  todayInSaoPaulo,
} from '@myfinances/core'
import type { Connection } from '@myfinances/core/http/connections'
import { listTransactions } from '@myfinances/core/http/transactions'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { ActivityIndicator, Text, View } from 'react-native'

import { ActionButton } from '@/components/action-button'
import { BottomSheet } from '@/components/bottom-sheet'

import { ConnectionAccounts } from './connection-accounts'

const LATEST_ROWS = 5

export type SyncCompleteMode = 'created' | 'renewed'

const TITLES: Record<SyncCompleteMode, string> = {
  created: 'Conexão concluída',
  renewed: 'Autorização renovada',
}

function ImportedTransactions({
  accountIds,
  onOpenStatement,
}: {
  accountIds: string[]
  onOpenStatement: () => void
}) {
  const today = todayInSaoPaulo()
  const filters = recentImportFilters(accountIds, today)
  const imported = useQuery({
    queryKey: ['transactions', 'imported', accountIds],
    queryFn: () => listTransactions(filters),
  })

  if (imported.isPending) return <ActivityIndicator />
  if (imported.isError) {
    return (
      <Text className="font-label text-sm text-muted-foreground">
        Não foi possível ler os lançamentos agora.
      </Text>
    )
  }
  const { total, transactions } = imported.data
  return (
    <View className="gap-2">
      <Text className="font-label-strong text-base text-foreground">
        {`${total} ${total === 1 ? 'transação importada' : 'transações importadas'}`}
      </Text>
      {transactions.slice(0, LATEST_ROWS).map((tx) => (
        <View
          key={tx.id}
          className="flex-row items-center justify-between gap-3 border-b border-border py-2"
        >
          <View className="flex-1">
            <Text
              numberOfLines={1}
              className="font-label text-sm text-foreground"
            >
              {tx.description}
            </Text>
            <Text className="font-label text-xs text-muted-foreground">
              {formatDate(tx.date)}
            </Text>
          </View>
          <Text
            className={`font-label-strong text-sm ${tx.amountCents > 0 ? 'text-income' : 'text-foreground'}`}
          >
            {formatBRL(tx.amountCents)}
          </Text>
        </View>
      ))}
      <ActionButton
        label="Ver no Extrato"
        onPress={() => {
          onOpenStatement()
          router.push(
            `/statement?${statementFiltersToParams(filters, today).toString()}`,
          )
        }}
      />
    </View>
  )
}

/** O que chegou da Pluggy depois de conectar ou renovar: contas, saldos e lançamentos. */
export function SyncCompleteSheet({
  connection,
  mode,
  onClose,
  onConnectAnother,
}: {
  connection: Connection | null
  mode: SyncCompleteMode
  onClose: () => void
  onConnectAnother: () => void
}) {
  const accountIds = connection?.accounts.map((a) => a.id) ?? []
  return (
    <BottomSheet
      visible={connection !== null}
      title={TITLES[mode]}
      onClose={onClose}
    >
      {connection && accountIds.length === 0 ? (
        <Text className="font-label text-sm text-muted-foreground">
          Nenhuma conta chegou ainda. A Pluggy pode levar alguns minutos; depois
          use Sincronizar.
        </Text>
      ) : null}
      {connection && accountIds.length > 0 ? (
        <>
          <ConnectionAccounts connection={connection} />
          <ImportedTransactions
            accountIds={accountIds}
            onOpenStatement={onClose}
          />
        </>
      ) : null}
      <ActionButton label="Conectar outro banco" onPress={onConnectAnother} />
    </BottomSheet>
  )
}
