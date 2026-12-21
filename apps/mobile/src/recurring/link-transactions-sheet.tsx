import {
  formatBRL,
  formatDate,
  getApiErrorMessage,
  linkedMessage,
} from '@myfinances/core'
import {
  type LinkCandidate,
  linkTransactions,
  listLinkCandidates,
  type Recurrence,
  unlinkTransaction,
} from '@myfinances/core/http/recurrences'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native'

import { ActionButton } from '@/components/action-button'
import { BottomSheet } from '@/components/bottom-sheet'
import { TextField } from '@/components/text-field'

const SEARCH_DEBOUNCE_MS = 300
const INVALIDATED_KEYS = [
  'recurrences',
  'recurrence',
  'recurrence-candidates',
  'dashboard',
]

function useDebounced(value: string, delay: number) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return debounced
}

function describe(recurrence: Recurrence, onlyLinked: boolean): string {
  if (onlyLinked) return 'Desmarque para desvincular.'
  if (recurrence.payrollDeduction) {
    return 'Escolha o crédito do salário de cada mês em que a parcela foi descontada. Ele continua sendo do recorrente do salário.'
  }
  return `${recurrence.direction === 'IN' ? 'Entradas' : 'Saídas'} do último ano, de todas as contas. As outras parcelas do mesmo padrão (mesmo valor, ou mesmo texto com valor parecido) vêm junto; marcar uma que já é de outro recorrente muda ela para este.`
}

function CandidateRow({
  candidate,
  recurrenceId,
  checked,
  onToggle,
}: {
  candidate: LinkCandidate
  recurrenceId: string
  checked: boolean
  onToggle: () => void
}) {
  const elsewhere =
    candidate.linkedTo && candidate.linkedTo.id !== recurrenceId
      ? candidate.linkedTo
      : null
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={`${candidate.description}, ${formatDate(candidate.date)}`}
      accessibilityState={{ checked }}
      onPress={onToggle}
      className="min-h-14 flex-row items-center gap-3 px-3 py-2 active:opacity-80"
    >
      <View
        className={`size-5 items-center justify-center rounded border ${checked ? 'border-primary bg-primary' : 'border-input'}`}
      >
        {checked ? (
          <Text className="font-label-strong text-xs text-primary-foreground">
            ✓
          </Text>
        ) : null}
      </View>
      <View className="flex-1">
        <Text
          numberOfLines={1}
          className="font-label text-base text-foreground"
        >
          {candidate.description}
        </Text>
        <Text className="font-label text-xs text-muted-foreground">
          {`${formatDate(candidate.date)} · ${candidate.account.name}${elsewhere ? ` · de: ${elsewhere.description}` : ''}`}
        </Text>
      </View>
      <Text className="font-label-strong text-sm text-foreground">
        {formatBRL(candidate.amountCents)}
      </Text>
    </Pressable>
  )
}

/**
 * Marks or unmarks the recurrence's transactions. Only what changed is kept
 * (`toggled`), so just the added and the removed links are sent.
 */
function SheetBody({
  recurrence,
  onlyLinked,
  onDone,
}: {
  recurrence: Recurrence
  onlyLinked: boolean
  onDone: () => void
}) {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [toggled, setToggled] = useState<Map<string, LinkCandidate>>(new Map())
  const debouncedSearch = useDebounced(search.trim(), SEARCH_DEBOUNCE_MS)

  const params = onlyLinked
    ? { linked: true, page }
    : { ...(debouncedSearch && { search: debouncedSearch }), page }
  const candidates = useQuery({
    queryKey: ['recurrence-candidates', recurrence.id, params],
    queryFn: () => listLinkCandidates(recurrence.id, params),
    placeholderData: (previous) => previous,
  })

  const isLinkedNow = (candidate: LinkCandidate) =>
    candidate.linkedHere !== toggled.has(candidate.id)

  function toggle(candidate: LinkCandidate) {
    setToggled((current) => {
      const next = new Map(current)
      if (next.has(candidate.id)) next.delete(candidate.id)
      else next.set(candidate.id, candidate)
      return next
    })
  }

  const save = useMutation({
    mutationFn: async () => {
      const changes = [...toggled.values()]
      const added = changes.filter((c) => !c.linkedHere).map((c) => c.id)
      const removed = changes.filter((c) => c.linkedHere).map((c) => c.id)
      const result =
        added.length > 0 ? await linkTransactions(recurrence.id, added) : null
      await Promise.all(
        removed.map((id) => unlinkTransaction(recurrence.id, id)),
      )
      return result
    },
    onSuccess: async (result) => {
      await Promise.all(
        INVALIDATED_KEYS.map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] }),
        ),
      )
      Alert.alert(
        'Recorrentes',
        result ? linkedMessage(result) : 'Vínculos salvos.',
      )
      onDone()
    },
    onError: async (error) =>
      Alert.alert(
        'Recorrentes',
        await getApiErrorMessage(
          error,
          'Não foi possível salvar os vínculos. Tente novamente.',
        ),
      ),
  })

  const data = candidates.data
  const lastPage = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1

  return (
    <View className="gap-3">
      <Text className="font-label text-sm text-muted-foreground">
        {describe(recurrence, onlyLinked)}
      </Text>
      {onlyLinked ? null : (
        <TextField
          label="Buscar transação"
          placeholder="Buscar por descrição"
          value={search}
          autoCapitalize="none"
          onChangeText={(value) => {
            setSearch(value)
            setPage(1)
          }}
        />
      )}

      {candidates.isPending ? (
        <ActivityIndicator accessibilityLabel="Carregando" />
      ) : null}
      {candidates.isError ? (
        <View className="gap-2">
          <Text
            accessibilityRole="alert"
            className="font-label text-sm text-foreground"
          >
            Não foi possível carregar as transações.
          </Text>
          <ActionButton
            label="Tentar novamente"
            onPress={() => void candidates.refetch()}
          />
        </View>
      ) : null}
      {data && data.items.length === 0 ? (
        <Text className="font-label text-sm text-muted-foreground">
          Nenhuma transação encontrada.
        </Text>
      ) : null}
      {data && data.items.length > 0 ? (
        <View className="overflow-hidden rounded-lg border border-border bg-card">
          {data.items.map((candidate, index) => (
            <View
              key={candidate.id}
              className={index > 0 ? 'border-t border-border' : ''}
            >
              <CandidateRow
                candidate={candidate}
                recurrenceId={recurrence.id}
                checked={isLinkedNow(candidate)}
                onToggle={() => toggle(candidate)}
              />
            </View>
          ))}
        </View>
      ) : null}

      <View className="flex-row items-center justify-between">
        <ActionButton
          label="Anterior"
          disabled={page <= 1}
          onPress={() => setPage((p) => p - 1)}
        />
        <Text className="font-label text-sm text-muted-foreground">{`Página ${page} de ${lastPage}`}</Text>
        <ActionButton
          label="Próxima"
          disabled={page >= lastPage}
          onPress={() => setPage((p) => p + 1)}
        />
      </View>

      <ActionButton
        label={save.isPending ? 'Salvando…' : 'Salvar vínculos'}
        accessibilityLabel="Salvar vínculos"
        disabled={toggled.size === 0 || save.isPending}
        onPress={() => save.mutate()}
      />
    </View>
  )
}

/** Sheet to choose the recurrence's transactions (or only the linked ones, in "ver todas"). */
export function LinkTransactionsSheet({
  recurrence,
  onlyLinked,
  visible,
  onClose,
}: {
  recurrence: Recurrence
  onlyLinked: boolean
  visible: boolean
  onClose: () => void
}) {
  return (
    <BottomSheet
      visible={visible}
      title={
        onlyLinked
          ? `Transações de ${recurrence.description}`
          : 'Escolher transações'
      }
      onClose={onClose}
    >
      {visible ? (
        <SheetBody
          recurrence={recurrence}
          onlyLinked={onlyLinked}
          onDone={onClose}
        />
      ) : null}
    </BottomSheet>
  )
}
