import { formatBRL, formatDate } from '@myfinances/core'
import {
  BILL_STATUS_LABELS,
  type Bill,
  currentBill,
  listCards,
} from '@myfinances/core/http/cards'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native'

import { ActionButton } from '@/components/action-button'
import { BottomSheet } from '@/components/bottom-sheet'
import { ChoiceChips } from '@/components/choice-chips'

import { CardCycleForm } from './card-cycle-form'
import { CardFace } from './card-face'

function BillFigure({ label, value }: { label: string; value: string }) {
  return (
    <View className="w-1/2 pb-3">
      <Text className="font-label text-sm text-muted-foreground">{label}</Text>
      <Text className="font-label-strong text-base text-foreground">
        {value}
      </Text>
    </View>
  )
}

function BillView({ bill }: { bill: Bill }) {
  return (
    <View className="gap-3">
      <View className="flex-row flex-wrap">
        <BillFigure label="Vencimento" value={formatDate(bill.dueDate)} />
        <BillFigure label="Total" value={formatBRL(bill.amountCents)} />
        <BillFigure label="Pago" value={formatBRL(bill.paidCents)} />
        <BillFigure label="Restante" value={formatBRL(bill.remainingCents)} />
      </View>
      {bill.transactions.length === 0 ? (
        <Text className="font-label text-sm text-muted-foreground">
          Nenhuma compra nesta fatura.
        </Text>
      ) : (
        <View className="rounded-lg border border-border bg-card">
          {bill.transactions.map((t, index) => (
            <View
              // biome-ignore lint/suspicious/noArrayIndexKey: a bill purchase has no id; the index tells same-day equal purchases apart.
              key={`${t.date}-${t.description}-${index}`}
              className="flex-row items-center justify-between gap-3 border-b border-border p-3 last:border-b-0"
            >
              <View className="flex-1">
                <Text
                  numberOfLines={1}
                  className="font-label text-base text-foreground"
                >
                  {t.description}
                </Text>
                <Text className="font-label text-xs text-muted-foreground">
                  {t.installmentNumber !== null && t.totalInstallments !== null
                    ? `${formatDate(t.date)} · ${t.installmentNumber}/${t.totalInstallments}`
                    : formatDate(t.date)}
                </Text>
              </View>
              <Text
                className={`font-label-strong text-base ${t.amountCents > 0 ? 'text-income' : 'text-foreground'}`}
              >
                {formatBRL(t.amountCents)}
              </Text>
            </View>
          ))}
        </View>
      )}
    </View>
  )
}

export function CardDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const queryClient = useQueryClient()
  const [refreshing, setRefreshing] = useState(false)
  const [editing, setEditing] = useState(false)
  const [picked, setPicked] = useState<string>()
  // Same query as the list: coming from it, the card is already cached.
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['cards'],
    queryFn: listCards,
  })

  const card = data?.cards.find((c) => c.account.id === id)
  const current = card && currentBill(card.bills)
  const selected = card?.bills.find((b) => b.closeDate === picked) ?? current

  async function refresh() {
    setRefreshing(true)
    try {
      await queryClient.refetchQueries({ queryKey: ['cards'] })
    } finally {
      setRefreshing(false)
    }
  }

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-5 px-6 py-12"
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={refresh} />
      }
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Voltar"
        hitSlop={8}
        onPress={() => router.back()}
        className="min-h-11 justify-center self-start"
      >
        <Text className="font-label-strong text-sm text-primary">Voltar</Text>
      </Pressable>

      {isPending ? <ActivityIndicator accessibilityLabel="Carregando" /> : null}
      {isError ? (
        <View className="gap-2">
          <Text
            accessibilityRole="alert"
            className="font-label text-sm text-foreground"
          >
            Não foi possível carregar o cartão.
          </Text>
          <ActionButton
            label="Tentar novamente"
            onPress={() => void refetch()}
          />
        </View>
      ) : null}
      {data && !card ? (
        <Text className="font-label text-sm text-muted-foreground">
          Cartão não encontrado.
        </Text>
      ) : null}
      {card ? (
        <>
          <Text
            accessibilityRole="header"
            className="font-display text-2xl text-foreground"
          >
            {card.account.name}
          </Text>
          <CardFace account={card.account} bill={current} />
          <ActionButton
            label="Ajustar fechamento/vencimento"
            onPress={() => setEditing(true)}
          />

          <Text
            accessibilityRole="header"
            className="font-display text-lg text-foreground"
          >
            Lançamentos
          </Text>
          {selected ? (
            <>
              <ChoiceChips
                label="Fatura"
                value={selected.closeDate}
                onChange={setPicked}
                options={card.bills.map((b) => ({
                  value: b.closeDate,
                  label: `${BILL_STATUS_LABELS[b.status]} · ${formatDate(b.dueDate).slice(0, 5)}`,
                }))}
              />
              <Text className="font-label-strong text-sm text-muted-foreground">
                {BILL_STATUS_LABELS[selected.status]}
              </Text>
              <BillView bill={selected} />
            </>
          ) : (
            <Text className="font-label text-sm text-muted-foreground">
              Nenhuma fatura.
            </Text>
          )}

          <BottomSheet
            visible={editing}
            title={`Ajustar ${card.account.name}`}
            onClose={() => setEditing(false)}
          >
            <Text className="font-label text-sm text-muted-foreground">
              Dias do mês em que a fatura fecha e vence.
            </Text>
            <CardCycleForm
              accountId={card.account.id}
              initial={card.account}
              onSaved={() => setEditing(false)}
            />
          </BottomSheet>
        </>
      ) : null}
    </ScrollView>
  )
}
