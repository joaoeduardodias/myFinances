import type { StatementFilters } from '@myfinances/core'
import { Search } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { useHideValues } from '@/components/hide-values'
import { NativeSelect } from '@/components/native-select'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { Dashboard } from '@/http/dashboard'
import { cn } from '@/lib/utils'

const SEARCH_DELAY_MS = 300

type Option<T extends string> = { value: T; label: string }

const ACCOUNT_TYPES: Option<NonNullable<StatementFilters['accountType']>>[] = [
  { value: 'BANK', label: 'Conta' },
  { value: 'CREDIT', label: 'Cartão de crédito' },
  { value: 'WALLET', label: 'Carteira' },
]
const SOURCES: Option<NonNullable<StatementFilters['source']>>[] = [
  { value: 'PLUGGY', label: 'Pluggy' },
  { value: 'MANUAL', label: 'Lançado à mão' },
]
const KINDS: Option<NonNullable<StatementFilters['kind']>>[] = [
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

function pickOption<T extends string>(options: Option<T>[], value: string) {
  return options.find((option) => option.value === value)?.value
}

function sameIds(a: string[], b: string[]) {
  return a.length === b.length && a.every((id) => b.includes(id))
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
  const [search, setSearch] = useState(filters.q ?? '')

  const urlSearch = filters.q ?? ''
  const latestFilters = useRef(filters)
  latestFilters.current = filters

  // The route can change q without typing (link, back button): follow it.
  // Keep what is typed when the URL only echoes it trimmed (trailing space).
  useEffect(() => {
    setSearch((typed) => (typed.trim() === urlSearch ? typed : urlSearch))
  }, [urlSearch])

  useEffect(() => {
    const term = search.trim()
    if (term === urlSearch) return
    const timer = setTimeout(
      () =>
        onChange({ ...latestFilters.current, q: term || undefined, page: 1 }),
      SEARCH_DELAY_MS,
    )
    return () => clearTimeout(timer)
  }, [search, urlSearch, onChange])

  const chips = buildChips(dashboard)

  function toggleChip(chip: AccountChip) {
    const active = sameIds(filters.accountIds, chip.accountIds)
    onChange({
      ...filters,
      accountIds: active ? [] : chip.accountIds,
      page: 1,
    })
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="relative">
        <Search
          aria-hidden
          className="text-muted-foreground absolute top-2.5 left-3 size-4"
        />
        <Input
          type="search"
          aria-label="Buscar"
          placeholder="Buscar por descrição ou valor"
          className="pl-9"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {chips.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {chips.map((chip) => {
            const active = sameIds(filters.accountIds, chip.accountIds)
            return (
              <button
                key={chip.key}
                type="button"
                aria-pressed={active}
                onClick={() => toggleChip(chip)}
                className={cn(
                  'flex shrink-0 cursor-pointer flex-col items-start rounded-lg border px-3 py-1.5 text-left text-sm',
                  active && 'border-primary bg-primary/10',
                )}
              >
                <span className="font-medium">{chip.name}</span>
                <span className="text-muted-foreground text-xs tabular-nums">
                  {money(chip.balanceCents)}
                </span>
              </button>
            )
          })}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="filter-account-type">Tipo de conta</Label>
          <NativeSelect
            id="filter-account-type"
            value={filters.accountType ?? ''}
            onChange={(e) =>
              onChange({
                ...filters,
                accountType: pickOption(ACCOUNT_TYPES, e.target.value),
                page: 1,
              })
            }
          >
            <option value="">Todos</option>
            {ACCOUNT_TYPES.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="filter-category">Categoria</Label>
          <NativeSelect
            id="filter-category"
            value={filters.category ?? ''}
            onChange={(e) =>
              onChange({
                ...filters,
                category: e.target.value || undefined,
                page: 1,
              })
            }
          >
            <option value="">Todas</option>
            <option value="none">Sem categoria</option>
            {categoryNames.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="filter-source">Origem</Label>
          <NativeSelect
            id="filter-source"
            value={filters.source ?? ''}
            onChange={(e) =>
              onChange({
                ...filters,
                source: pickOption(SOURCES, e.target.value),
                page: 1,
              })
            }
          >
            <option value="">Todas</option>
            {SOURCES.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="filter-kind">Tipo</Label>
          <NativeSelect
            id="filter-kind"
            value={filters.kind ?? ''}
            onChange={(e) =>
              onChange({
                ...filters,
                kind: pickOption(KINDS, e.target.value),
                page: 1,
              })
            }
          >
            <option value="">Todos</option>
            {KINDS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </NativeSelect>
        </div>
      </div>
    </div>
  )
}
