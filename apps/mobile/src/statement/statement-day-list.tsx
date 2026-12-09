import { formatDayLabel, type IsoDate } from '@myfinances/core'
import type { Transaction } from '@myfinances/core/http/transactions'
import { type ReactElement, useMemo } from 'react'
import {
  Pressable,
  RefreshControl,
  SectionList,
  Text,
  View,
} from 'react-native'

import { useHideValues } from '@/components/hide-values'
import { CategoryIcon } from './category-icon'

interface DaySection {
  date: IsoDate
  netCents: number | undefined
  data: Transaction[]
}

/** Consecutive transactions of the same date share a section, in API order. */
export function groupByDay(
  transactions: Transaction[],
  netByDay: Map<IsoDate, number>,
): DaySection[] {
  const sections: DaySection[] = []
  for (const transaction of transactions) {
    const last = sections.at(-1)
    if (last && last.date === transaction.date) last.data.push(transaction)
    else {
      sections.push({
        date: transaction.date,
        netCents: netByDay.get(transaction.date),
        data: [transaction],
      })
    }
  }
  return sections
}

function amountClass(t: Transaction) {
  // A transfer only moves money between accounts: it is neither spending nor income.
  if (t.isTransfer) return 'text-muted-foreground'
  return t.amountCents < 0 ? 'text-destructive' : 'text-income'
}

/** "Nubank → Caixa" in the direction of the money; without a pair, the bank text. */
function transferRoute(t: Transaction) {
  if (!t.transferAccount) return t.description
  return t.amountCents < 0
    ? `${t.account.name} → ${t.transferAccount}`
    : `${t.transferAccount} → ${t.account.name}`
}

function Badge({ children }: { children: string }) {
  return (
    <View className="rounded-full border border-border px-2 py-0.5">
      <Text className="font-label text-xs text-muted-foreground">
        {children}
      </Text>
    </View>
  )
}

function TransactionBadges({ transaction: t }: { transaction: Transaction }) {
  const installment =
    t.installmentNumber && t.totalInstallments
      ? `${t.installmentNumber}/${t.totalInstallments}`
      : null
  return (
    <>
      <Badge>{t.source === 'MANUAL' ? 'Lançado à mão' : 'Pluggy'}</Badge>
      {t.recurrenceId ? <Badge>Recorrente</Badge> : null}
      {t.isTransfer ? <Badge>Transferência</Badge> : null}
      {installment ? <Badge>{installment}</Badge> : null}
    </>
  )
}

function TransactionRow({
  transaction: t,
  onPress,
}: {
  transaction: Transaction
  onPress: ((transaction: Transaction) => void) | undefined
}) {
  const { money } = useHideValues()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t.description}, ${money(t.amountCents)}`}
      onPress={() => onPress?.(t)}
      className="flex-row items-center gap-3 border-b border-border bg-card p-3 active:opacity-80"
    >
      <View className="size-9 items-center justify-center rounded-full bg-muted">
        <CategoryIcon category={t.category} />
      </View>
      <View className="flex-1 gap-0.5">
        <Text
          numberOfLines={1}
          className="font-label text-base text-foreground"
        >
          {t.isTransfer ? 'Transferência entre contas' : t.description}
        </Text>
        <Text
          numberOfLines={1}
          className="font-label text-xs text-muted-foreground"
        >
          {t.isTransfer
            ? transferRoute(t)
            : `${t.account.name}${t.category ? ` · ${t.category}` : ''}`}
        </Text>
        <View className="flex-row flex-wrap gap-1">
          <TransactionBadges transaction={t} />
        </View>
      </View>
      <Text className={`font-label-strong text-sm ${amountClass(t)}`}>
        {money(t.amountCents)}
      </Text>
    </Pressable>
  )
}

interface StatementDayListProps {
  transactions: Transaction[]
  /** Net of the day, from every loaded page (the newest page wins). */
  netByDay: Map<IsoDate, number>
  today: IsoDate
  header: ReactElement
  footer: ReactElement | null
  empty: ReactElement
  refreshing: boolean
  onRefresh: () => void
  onEndReached: () => void
  /** Hook for the transaction detail (Task 13); a no-op while unset. */
  onPressTransaction?: (transaction: Transaction) => void
}

export function StatementDayList({
  transactions,
  netByDay,
  today,
  header,
  footer,
  empty,
  refreshing,
  onRefresh,
  onEndReached,
  onPressTransaction,
}: StatementDayListProps) {
  const { money } = useHideValues()
  const sections = useMemo(
    () => groupByDay(transactions, netByDay),
    [transactions, netByDay],
  )

  return (
    <SectionList
      testID="statement-list"
      className="flex-1 bg-background"
      contentContainerClassName="gap-2 px-6 pb-8"
      sections={sections}
      keyExtractor={(t) => t.id}
      stickySectionHeadersEnabled={false}
      ListHeaderComponent={header}
      ListFooterComponent={footer ?? undefined}
      ListEmptyComponent={empty}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }
      onEndReached={onEndReached}
      onEndReachedThreshold={0.5}
      renderSectionHeader={({ section }) => {
        const label = formatDayLabel(section.date, today)
        return (
          <View
            accessible
            accessibilityLabel={label}
            className="flex-row items-baseline justify-between pt-3"
          >
            <Text className="font-label-strong text-sm text-muted-foreground">
              {label}
            </Text>
            {section.netCents !== undefined ? (
              <Text className="font-label text-xs text-muted-foreground">
                {money(section.netCents)}
              </Text>
            ) : null}
          </View>
        )
      }}
      renderItem={({ item }) => (
        <TransactionRow transaction={item} onPress={onPressTransaction} />
      )}
    />
  )
}
