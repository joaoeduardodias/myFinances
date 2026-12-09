import Ionicons from '@expo/vector-icons/Ionicons'
import { type StatementFilters, shiftMonth } from '@myfinances/core'
import { themes } from '@myfinances/tokens'
import { useState } from 'react'
import { Pressable, Text, TextInput, View } from 'react-native'

import { useTheme } from '@/theme/theme-provider'

const MONTH_NAMES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
]

function formatBrDate(date: string) {
  const [year, month, day] = date.split('-')
  return `${day}/${month}/${year}`
}

/** "31/12/2026" to "2026-12-31"; null unless it is a real calendar date. */
function parseBrDate(text: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text.trim())
  if (!match) return null
  const [, day, month, year] = match
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)))
  const iso = `${year}-${month}-${day}`
  return date.toISOString().slice(0, 10) === iso ? iso : null
}

function DateField({
  label,
  value,
  onCommit,
}: {
  label: string
  value: string
  onCommit: (isoDate: string) => void
}) {
  const [text, setText] = useState(formatBrDate(value))
  const [lastValue, setLastValue] = useState(value)
  // The filter can change under the field (month arrows): follow it.
  if (value !== lastValue) {
    setLastValue(value)
    setText(formatBrDate(value))
  }
  return (
    <View className="flex-1 gap-1">
      <Text className="font-label text-xs text-muted-foreground">{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={text}
        placeholder="dd/mm/aaaa"
        keyboardType="numbers-and-punctuation"
        maxLength={10}
        onChangeText={(next) => {
          setText(next)
          const iso = parseBrDate(next)
          if (iso) onCommit(iso)
        }}
        className="min-h-11 rounded-lg border border-border bg-card px-3 font-label text-base text-foreground"
      />
    </View>
  )
}

interface PeriodPickerProps {
  filters: StatementFilters
  onChange: (next: StatementFilters) => void
}

export function PeriodPicker({ filters, onChange }: PeriodPickerProps) {
  const { resolved } = useTheme()
  const color = themes[resolved].foreground
  const month = shiftMonth(filters, 0)
  const isWholeMonth = month.from === filters.from && month.to === filters.to
  const [customOpen, setCustomOpen] = useState(false)
  // A range that is not a whole month can only be shown in the free panel.
  const panelOpen = customOpen || !isWholeMonth
  const [rangeError, setRangeError] = useState(false)

  function commitFrom(from: string) {
    if (from > filters.to) return setRangeError(true)
    setRangeError(false)
    onChange({ ...filters, from, page: 1 })
  }
  function commitTo(to: string) {
    if (to < filters.from) return setRangeError(true)
    setRangeError(false)
    onChange({ ...filters, to, page: 1 })
  }

  const [year, monthNumber] = filters.from.split('-').map(Number)
  const label = isWholeMonth
    ? `${MONTH_NAMES[monthNumber - 1]} de ${year}`
    : `${formatBrDate(filters.from)} a ${formatBrDate(filters.to)}`

  return (
    <View className="gap-3">
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center gap-1">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Mês anterior"
            hitSlop={8}
            onPress={() => onChange(shiftMonth(filters, -1))}
            className="size-11 items-center justify-center rounded-full"
          >
            <Ionicons name="chevron-back" size={20} color={color} />
          </Pressable>
          <Text className="min-w-36 text-center font-label-strong text-base capitalize text-foreground">
            {label}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Próximo mês"
            hitSlop={8}
            onPress={() => onChange(shiftMonth(filters, 1))}
            className="size-11 items-center justify-center rounded-full"
          >
            <Ionicons name="chevron-forward" size={20} color={color} />
          </Pressable>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Período livre"
          accessibilityState={{ expanded: panelOpen }}
          onPress={() => setCustomOpen((open) => !open)}
          className="min-h-11 justify-center px-2"
        >
          <Text className="font-label-strong text-sm text-primary">
            Período livre
          </Text>
        </Pressable>
      </View>
      {panelOpen ? (
        <View className="gap-2">
          <View className="flex-row gap-3">
            <DateField label="De" value={filters.from} onCommit={commitFrom} />
            <DateField label="Até" value={filters.to} onCommit={commitTo} />
          </View>
          {rangeError ? (
            <Text
              accessibilityRole="alert"
              className="font-label text-sm text-destructive"
            >
              A data inicial deve ser antes da final.
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  )
}
