import {
  ACTIVITIES,
  type Activity,
  HOUSEHOLDS,
  type Household,
  INCOME_RANGES,
  type IncomeRange,
  MAIN_PRIORITIES,
  MAX_DEPENDENTS,
  type MainPriority,
  NO_ACTIVITY_LABEL,
  OPTION_LABEL,
} from '@myfinances/core'
import {
  BabyIcon,
  BanIcon,
  Building2Icon,
  CreditCardIcon,
  HandHeartIcon,
  LaptopIcon,
  type LucideIcon,
  MinusIcon,
  PiggyBankIcon,
  PlaneTakeoffIcon,
  PlusIcon,
  ShieldIcon,
  StoreIcon,
  TrendingUpIcon,
  UserIcon,
  UsersIcon,
} from 'lucide-react'

import { cn } from '@/lib/utils'

import { OptionCard } from './option-card'

const ACTIVITY_ICON: Record<Activity, LucideIcon> = {
  FREELANCE: LaptopIcon,
  INVESTMENTS: TrendingUpIcon,
  RENTALS: Building2Icon,
  OWN_BUSINESS: StoreIcon,
}
const HOUSEHOLD_ICON: Record<Household, LucideIcon> = {
  ALONE: UserIcon,
  PARTNER_SHARED_BILLS: UsersIcon,
  SUPPORTS_FAMILY: HandHeartIcon,
}
const PRIORITY_ICON: Record<MainPriority, LucideIcon> = {
  GET_OUT_OF_DEBT: CreditCardIcon,
  EMERGENCY_RESERVE: ShieldIcon,
  INVEST: PiggyBankIcon,
  DREAM_OR_TRIP: PlaneTakeoffIcon,
}

export function IncomeFields({
  text,
  error,
  range,
  onTextChange,
  onRangeChange,
}: {
  text: string
  error: string | null
  range: IncomeRange | null
  onTextChange: (text: string) => void
  onRangeChange: (range: IncomeRange) => void
}) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <div
          className={cn(
            'bg-card flex items-center gap-2 rounded-xl border-2 px-4 py-3 focus-within:ring-[3px] focus-within:ring-ring/50',
            error ? 'border-destructive' : 'border-border',
          )}
        >
          <span className="text-muted-foreground text-lg font-semibold">
            R$
          </span>
          <input
            inputMode="decimal"
            aria-label="Renda mensal em reais"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'income-error' : undefined}
            placeholder="0,00"
            value={text}
            onChange={(event) => onTextChange(event.target.value)}
            className="placeholder:text-muted-foreground min-w-0 flex-1 bg-transparent text-2xl font-semibold tabular-nums outline-none"
          />
          <span className="text-muted-foreground">/mês</span>
        </div>
        {error && (
          <p id="income-error" className="text-destructive text-sm">
            {error}
          </p>
        )}
      </div>
      <fieldset className="flex flex-col gap-3">
        <legend className="sr-only">Faixa de renda</legend>
        {INCOME_RANGES.map((value) => (
          <OptionCard
            key={value}
            name="income-range"
            label={OPTION_LABEL.incomeRange[value]}
            checked={range === value}
            onSelect={() => onRangeChange(value)}
          />
        ))}
      </fieldset>
    </div>
  )
}

export function ActivitiesFields({
  activities,
  onToggle,
}: {
  activities: Activity[] | null
  onToggle: (picked: Activity | 'NONE') => void
}) {
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="sr-only">Atividades financeiras</legend>
      {ACTIVITIES.map((value) => (
        <OptionCard
          key={value}
          kind="checkbox"
          name="activities"
          icon={ACTIVITY_ICON[value]}
          label={OPTION_LABEL.activity[value]}
          checked={activities?.includes(value) ?? false}
          onSelect={() => onToggle(value)}
        />
      ))}
      <OptionCard
        kind="checkbox"
        name="activities"
        icon={BanIcon}
        label={NO_ACTIVITY_LABEL}
        checked={activities?.length === 0}
        onSelect={() => onToggle('NONE')}
      />
    </fieldset>
  )
}

export function FamilyFields({
  household,
  dependents,
  onHouseholdChange,
  onDependentsChange,
}: {
  household: Household | null
  dependents: number
  onHouseholdChange: (household: Household) => void
  onDependentsChange: (count: number) => void
}) {
  return (
    <div className="flex flex-col gap-3">
      <fieldset className="flex flex-col gap-3">
        <legend className="sr-only">Família</legend>
        {HOUSEHOLDS.map((value) => (
          <OptionCard
            key={value}
            name="household"
            icon={HOUSEHOLD_ICON[value]}
            label={OPTION_LABEL.household[value]}
            checked={household === value}
            onSelect={() => onHouseholdChange(value)}
          />
        ))}
      </fieldset>
      <div className="bg-muted flex items-center justify-between gap-3 rounded-xl border-2 border-b-4 border-border p-4">
        <span className="flex items-center gap-3">
          <BabyIcon className="text-primary size-5" aria-hidden />
          <span>Filhos ou dependentes</span>
        </span>
        <div className="bg-card flex items-center gap-2 rounded-lg border-2 border-border p-1">
          <CounterButton
            label="Diminuir dependentes"
            icon={MinusIcon}
            disabled={dependents <= 0}
            onClick={() => onDependentsChange(dependents - 1)}
          />
          <span
            aria-live="polite"
            className="w-6 text-center text-xl font-semibold tabular-nums"
          >
            {dependents}
          </span>
          <CounterButton
            label="Aumentar dependentes"
            icon={PlusIcon}
            disabled={dependents >= MAX_DEPENDENTS}
            onClick={() => onDependentsChange(dependents + 1)}
          />
        </div>
      </div>
    </div>
  )
}

function CounterButton({
  label,
  icon: Icon,
  disabled,
  onClick,
}: {
  label: string
  icon: LucideIcon
  disabled: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="bg-muted hover:bg-border focus-visible:ring-ring/50 flex size-8 items-center justify-center rounded outline-none focus-visible:ring-[3px] disabled:opacity-40"
    >
      <Icon className="size-4" aria-hidden />
    </button>
  )
}

export function PriorityFields({
  priority,
  onChange,
}: {
  priority: MainPriority | null
  onChange: (priority: MainPriority) => void
}) {
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="sr-only">Prioridade</legend>
      {MAIN_PRIORITIES.map((value) => (
        <OptionCard
          key={value}
          name="main-priority"
          icon={PRIORITY_ICON[value]}
          label={OPTION_LABEL.mainPriority[value]}
          checked={priority === value}
          onSelect={() => onChange(value)}
        />
      ))}
    </fieldset>
  )
}
