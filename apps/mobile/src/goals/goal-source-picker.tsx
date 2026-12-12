import { formatBRL, formatDate } from '@myfinances/core'
import {
  type GoalSourceInput,
  listGoalSources,
} from '@myfinances/core/http/goals'
import { useQuery } from '@tanstack/react-query'
import { ActivityIndicator, Pressable, Text, View } from 'react-native'

type Option = {
  key: string
  source: GoalSourceInput
  name: string
  details: string
  takenByOther: boolean
}

const sourceKey = (s: GoalSourceInput) =>
  'investmentId' in s ? `i:${s.investmentId}` : `a:${s.accountId}`

export function GoalSourcePicker({
  goalId,
  value,
  onChange,
  error,
}: {
  /** The goal being edited: its own sources stay selectable. */
  goalId?: string
  value: GoalSourceInput[]
  onChange: (value: GoalSourceInput[]) => void
  error?: string
}) {
  const { data, isPending, isError } = useQuery({
    queryKey: ['goal-sources'],
    queryFn: listGoalSources,
  })
  const selected = new Set(value.map(sourceKey))
  const options: Option[] = [
    ...(data?.investments ?? []).map((i) => ({
      key: `i:${i.id}`,
      source: { investmentId: i.id },
      name: [i.name, i.institution].filter(Boolean).join(' · '),
      // Caixinhas share the same name: balance, rate and due date tell them apart.
      details: [
        formatBRL(i.balanceCents),
        i.investedCents !== null
          ? `aplicado ${formatBRL(i.investedCents)}`
          : null,
        i.rateLabel,
        i.dueDate ? `vence em ${formatDate(i.dueDate)}` : null,
      ]
        .filter(Boolean)
        .join(' · '),
      takenByOther: i.goalId !== null && i.goalId !== goalId,
    })),
    ...(data?.accounts ?? []).map((a) => ({
      key: `a:${a.id}`,
      source: { accountId: a.id },
      name: a.name,
      details: `Conta · ${formatBRL(a.balanceCents)}`,
      takenByOther: a.goalId !== null && a.goalId !== goalId,
    })),
  ]

  function toggle(option: Option) {
    onChange(
      selected.has(option.key)
        ? value.filter((s) => sourceKey(s) !== option.key)
        : [...value, option.source],
    )
  }

  return (
    <View className="gap-2">
      <Text className="font-label-strong text-sm text-foreground">
        De onde vem o dinheiro
      </Text>
      {isPending ? <ActivityIndicator /> : null}
      {isError ? (
        <Text className="font-label text-sm text-foreground">
          Não foi possível carregar as fontes.
        </Text>
      ) : null}
      {data && options.length === 0 ? (
        <Text className="font-label text-sm text-muted-foreground">
          Nenhum investimento nem conta de banco chegou pela Pluggy.
        </Text>
      ) : null}
      {options.map((option) => {
        const checked = selected.has(option.key)
        return (
          <Pressable
            key={option.key}
            accessibilityRole="checkbox"
            accessibilityLabel={`${option.name}, ${option.details}`}
            accessibilityState={{ checked, disabled: option.takenByOther }}
            disabled={option.takenByOther}
            onPress={() => toggle(option)}
            className={`min-h-11 flex-row items-start gap-3 rounded-lg border p-3 ${checked ? 'border-primary' : 'border-border'} ${option.takenByOther ? 'opacity-60' : ''}`}
          >
            <View
              className={`mt-0.5 size-5 items-center justify-center rounded border ${checked ? 'border-primary bg-primary' : 'border-border bg-card'}`}
            >
              {checked ? (
                <Text className="text-xs text-primary-foreground">✓</Text>
              ) : null}
            </View>
            <View className="flex-1">
              <Text className="font-label-strong text-sm text-foreground">
                {option.name}
              </Text>
              <Text className="font-label text-xs text-muted-foreground">
                {option.details}
              </Text>
              {option.takenByOther ? (
                <Text className="font-label text-xs text-muted-foreground">
                  Já está em outra meta
                </Text>
              ) : null}
            </View>
          </Pressable>
        )
      })}
      {error ? (
        <Text className="font-label text-sm text-destructive">{error}</Text>
      ) : null}
    </View>
  )
}
