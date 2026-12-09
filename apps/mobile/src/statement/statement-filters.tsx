import Ionicons from '@expo/vector-icons/Ionicons'
import type { StatementFilters } from '@myfinances/core'
import type { Dashboard } from '@myfinances/core/http/dashboard'
import { themes } from '@myfinances/tokens'
import { useEffect, useRef, useState } from 'react'
import {
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native'

import { useHideValues } from '@/components/hide-values'
import { useTheme } from '@/theme/theme-provider'

const SEARCH_DELAY_MS = 300

interface Option {
  value: string
  label: string
}

const ACCOUNT_TYPES: Option[] = [
  { value: 'BANK', label: 'Conta' },
  { value: 'CREDIT', label: 'Cartão de crédito' },
  { value: 'WALLET', label: 'Carteira' },
]
const SOURCES: Option[] = [
  { value: 'PLUGGY', label: 'Pluggy' },
  { value: 'MANUAL', label: 'Lançado à mão' },
]
const KINDS: Option[] = [
  { value: 'income', label: 'Entradas' },
  { value: 'expense', label: 'Saídas' },
  { value: 'transfer', label: 'Transferências entre contas' },
]

interface AccountChip {
  key: string
  name: string
  balanceCents: number
  accountIds: string[]
}

function buildChips(dashboard: Dashboard | undefined): AccountChip[] {
  if (!dashboard) return []
  const banks = dashboard.banks.groups.map((group) => ({
    key: `bank-${group.key}`,
    name: group.name,
    balanceCents: group.balanceCents,
    accountIds: group.accounts.map((account) => account.id),
  }))
  const cards = dashboard.cards.items.map((card) => ({
    key: `card-${card.id}`,
    name: card.name,
    balanceCents: card.balanceCents,
    accountIds: [card.id],
  }))
  return [...banks, ...cards]
}

function sameIds(a: string[], b: string[]) {
  return a.length === b.length && a.every((id) => b.includes(id))
}

function countActiveFilters(filters: StatementFilters) {
  return [
    filters.accountType,
    filters.category,
    filters.source,
    filters.kind,
  ].filter(Boolean).length
}

function OptionGroup({
  title,
  allLabel,
  options,
  value,
  onSelect,
}: {
  title: string
  allLabel: string
  options: Option[]
  value: string | undefined
  onSelect: (value: string | undefined) => void
}) {
  const all: Option = { value: '', label: allLabel }
  return (
    <View className="gap-2">
      <Text
        accessibilityRole="header"
        className="font-label-strong text-xs uppercase tracking-wider text-muted-foreground"
      >
        {title}
      </Text>
      <View className="flex-row flex-wrap gap-2">
        {[all, ...options].map((option) => {
          const selected = (value ?? '') === option.value
          return (
            <Pressable
              key={option.value}
              accessibilityRole="button"
              accessibilityLabel={`${title}: ${option.label}`}
              accessibilityState={{ selected }}
              onPress={() => onSelect(option.value || undefined)}
              className={`min-h-11 justify-center rounded-full border px-4 ${selected ? 'border-primary bg-primary/10' : 'border-border bg-card'}`}
            >
              <Text className="font-label text-sm text-foreground">
                {option.label}
              </Text>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}

interface FilterSheetProps {
  visible: boolean
  onClose: () => void
  filters: StatementFilters
  onChange: (next: StatementFilters) => void
  categoryNames: string[]
}

function FilterSheet({
  visible,
  onClose,
  filters,
  onChange,
  categoryNames,
}: FilterSheetProps) {
  const categories: Option[] = [
    { value: 'none', label: 'Sem categoria' },
    ...categoryNames.map((name) => ({ value: name, label: name })),
  ]
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View className="flex-1 justify-end bg-black/50">
        <View className="max-h-[85%] rounded-t-2xl bg-background p-5">
          <View className="flex-row items-center justify-between pb-3">
            <Text
              accessibilityRole="header"
              className="font-display text-xl text-foreground"
            >
              Filtros
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Fechar filtros"
              onPress={onClose}
              className="min-h-11 justify-center px-2"
            >
              <Text className="font-label-strong text-base text-primary">
                Fechar
              </Text>
            </Pressable>
          </View>
          <ScrollView contentContainerClassName="gap-5 pb-6">
            <OptionGroup
              title="Tipo de conta"
              allLabel="Todos"
              options={ACCOUNT_TYPES}
              value={filters.accountType}
              onSelect={(value) =>
                onChange({
                  ...filters,
                  accountType: value as StatementFilters['accountType'],
                  page: 1,
                })
              }
            />
            <OptionGroup
              title="Categoria"
              allLabel="Todas"
              options={categories}
              value={filters.category}
              onSelect={(category) =>
                onChange({ ...filters, category, page: 1 })
              }
            />
            <OptionGroup
              title="Origem"
              allLabel="Todas"
              options={SOURCES}
              value={filters.source}
              onSelect={(value) =>
                onChange({
                  ...filters,
                  source: value as StatementFilters['source'],
                  page: 1,
                })
              }
            />
            <OptionGroup
              title="Tipo"
              allLabel="Todos"
              options={KINDS}
              value={filters.kind}
              onSelect={(value) =>
                onChange({
                  ...filters,
                  kind: value as StatementFilters['kind'],
                  page: 1,
                })
              }
            />
          </ScrollView>
        </View>
      </View>
    </Modal>
  )
}

interface StatementFiltersBarProps {
  filters: StatementFilters
  onChange: (next: StatementFilters) => void
  dashboard: Dashboard | undefined
  categoryNames: string[]
}

export function StatementFiltersBar({
  filters,
  onChange,
  dashboard,
  categoryNames,
}: StatementFiltersBarProps) {
  const { money } = useHideValues()
  const { resolved } = useTheme()
  const palette = themes[resolved]
  const [search, setSearch] = useState(filters.q ?? '')
  const [sheetOpen, setSheetOpen] = useState(false)

  const routeSearch = filters.q ?? ''
  const latestFilters = useRef(filters)
  latestFilters.current = filters
  const latestSearch = useRef(search)
  latestSearch.current = search

  // The route can change q without typing: follow it. The committed q is
  // trimmed, so only overwrite the field when it really differs from what is
  // typed; otherwise a trailing space would be eaten mid-typing.
  useEffect(() => {
    if (routeSearch !== latestSearch.current.trim()) setSearch(routeSearch)
  }, [routeSearch])

  useEffect(() => {
    const term = search.trim()
    if (term === routeSearch) return
    const timer = setTimeout(
      () =>
        onChange({ ...latestFilters.current, q: term || undefined, page: 1 }),
      SEARCH_DELAY_MS,
    )
    return () => clearTimeout(timer)
  }, [search, routeSearch, onChange])

  const chips = buildChips(dashboard)
  const activeCount = countActiveFilters(filters)

  return (
    <View className="gap-3">
      <View className="flex-row items-center gap-2">
        <View className="min-h-11 flex-1 flex-row items-center gap-2 rounded-lg border border-border bg-card px-3">
          <Ionicons
            name="search-outline"
            size={18}
            color={palette['muted-foreground']}
          />
          <TextInput
            accessibilityLabel="Buscar"
            placeholder="Buscar por descrição ou valor"
            placeholderTextColor={palette['muted-foreground']}
            returnKeyType="search"
            autoCorrect={false}
            value={search}
            onChangeText={setSearch}
            className="min-h-11 flex-1 font-label text-base text-foreground"
          />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            activeCount > 0 ? `Filtros (${activeCount})` : 'Filtros'
          }
          onPress={() => setSheetOpen(true)}
          className={`min-h-11 flex-row items-center gap-1 rounded-lg border px-3 ${activeCount > 0 ? 'border-primary bg-primary/10' : 'border-border bg-card'}`}
        >
          <Ionicons
            name="options-outline"
            size={18}
            color={palette.foreground}
          />
          <Text className="font-label-strong text-sm text-foreground">
            {activeCount > 0 ? `Filtros (${activeCount})` : 'Filtros'}
          </Text>
        </Pressable>
      </View>

      {chips.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerClassName="gap-2"
        >
          {chips.map((chip) => {
            const active = sameIds(filters.accountIds, chip.accountIds)
            return (
              <Pressable
                key={chip.key}
                accessibilityRole="button"
                accessibilityLabel={`${chip.name}, ${money(chip.balanceCents)}`}
                accessibilityState={{ selected: active }}
                onPress={() =>
                  onChange({
                    ...filters,
                    accountIds: active ? [] : chip.accountIds,
                    page: 1,
                  })
                }
                className={`min-h-11 justify-center rounded-lg border px-3 py-1.5 ${active ? 'border-primary bg-primary/10' : 'border-border bg-card'}`}
              >
                <Text className="font-label-strong text-sm text-foreground">
                  {chip.name}
                </Text>
                <Text className="font-label text-xs text-muted-foreground">
                  {money(chip.balanceCents)}
                </Text>
              </Pressable>
            )
          })}
        </ScrollView>
      ) : null}

      <FilterSheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        filters={filters}
        onChange={onChange}
        categoryNames={categoryNames}
      />
    </View>
  )
}
