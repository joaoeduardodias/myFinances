import Ionicons from '@expo/vector-icons/Ionicons'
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
import { themes } from '@myfinances/tokens'
import { Pressable, Text, TextInput, View } from 'react-native'

import { useTheme } from '@/theme/theme-provider'

import { type IconName, OptionCard } from './option-card'

const ACTIVITY_ICON: Record<Activity, IconName> = {
  FREELANCE: 'laptop-outline',
  INVESTMENTS: 'trending-up',
  RENTALS: 'business-outline',
  OWN_BUSINESS: 'storefront-outline',
}
const HOUSEHOLD_ICON: Record<Household, IconName> = {
  ALONE: 'person-outline',
  PARTNER_SHARED_BILLS: 'people-outline',
  SUPPORTS_FAMILY: 'heart-outline',
}
const PRIORITY_ICON: Record<MainPriority, IconName> = {
  GET_OUT_OF_DEBT: 'card-outline',
  EMERGENCY_RESERVE: 'shield-checkmark-outline',
  INVEST: 'cash-outline',
  DREAM_OR_TRIP: 'airplane-outline',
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
  const colors = themes[useTheme().resolved]
  return (
    <View className="gap-4">
      <View className="gap-1.5">
        <View
          className={`flex-row items-center gap-2 rounded-xl border-2 bg-card px-4 py-2 ${
            error ? 'border-destructive' : 'border-border'
          }`}
        >
          <Text className="font-label-strong text-lg text-muted-foreground">
            R$
          </Text>
          <TextInput
            accessibilityLabel="Renda mensal em reais"
            keyboardType="decimal-pad"
            placeholder="0,00"
            placeholderTextColor={colors['muted-foreground']}
            value={text}
            onChangeText={onTextChange}
            className="min-h-12 flex-1 font-label-strong text-2xl text-foreground"
          />
          <Text className="font-label text-base text-muted-foreground">
            /mês
          </Text>
        </View>
        {error ? (
          <Text
            accessibilityRole="alert"
            className="font-label text-sm text-destructive"
          >
            {error}
          </Text>
        ) : null}
      </View>
      <View accessibilityRole="radiogroup" className="gap-3">
        {INCOME_RANGES.map((value) => (
          <OptionCard
            key={value}
            label={OPTION_LABEL.incomeRange[value]}
            checked={range === value}
            onSelect={() => onRangeChange(value)}
          />
        ))}
      </View>
    </View>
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
    <View className="gap-3">
      {ACTIVITIES.map((value) => (
        <OptionCard
          key={value}
          kind="checkbox"
          icon={ACTIVITY_ICON[value]}
          label={OPTION_LABEL.activity[value]}
          checked={activities?.includes(value) ?? false}
          onSelect={() => onToggle(value)}
        />
      ))}
      <OptionCard
        kind="checkbox"
        icon="ban-outline"
        label={NO_ACTIVITY_LABEL}
        checked={activities?.length === 0}
        onSelect={() => onToggle('NONE')}
      />
    </View>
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
  const colors = themes[useTheme().resolved]
  return (
    <View className="gap-3">
      <View accessibilityRole="radiogroup" className="gap-3">
        {HOUSEHOLDS.map((value) => (
          <OptionCard
            key={value}
            icon={HOUSEHOLD_ICON[value]}
            label={OPTION_LABEL.household[value]}
            checked={household === value}
            onSelect={() => onHouseholdChange(value)}
          />
        ))}
      </View>
      <View className="flex-row items-center justify-between gap-3 rounded-xl border-2 border-b-4 border-border bg-muted p-4">
        <View className="flex-1 flex-row items-center gap-3">
          <Ionicons name="happy-outline" size={22} color={colors.primary} />
          <Text className="flex-1 font-label text-base text-foreground">
            Filhos ou dependentes
          </Text>
        </View>
        <View className="flex-row items-center gap-2 rounded-lg border-2 border-border bg-card p-1">
          <CounterButton
            label="Diminuir dependentes"
            icon="remove"
            disabled={dependents <= 0}
            onPress={() => onDependentsChange(dependents - 1)}
          />
          <Text
            accessibilityLiveRegion="polite"
            className="w-7 text-center font-label-strong text-xl text-foreground"
          >
            {dependents}
          </Text>
          <CounterButton
            label="Aumentar dependentes"
            icon="add"
            disabled={dependents >= MAX_DEPENDENTS}
            onPress={() => onDependentsChange(dependents + 1)}
          />
        </View>
      </View>
    </View>
  )
}

function CounterButton({
  label,
  icon,
  disabled,
  onPress,
}: {
  label: string
  icon: IconName
  disabled: boolean
  onPress: () => void
}) {
  const colors = themes[useTheme().resolved]
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className="size-11 items-center justify-center rounded bg-muted disabled:opacity-40"
    >
      <Ionicons name={icon} size={20} color={colors.foreground} />
    </Pressable>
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
    <View accessibilityRole="radiogroup" className="gap-3">
      {MAIN_PRIORITIES.map((value) => (
        <OptionCard
          key={value}
          icon={PRIORITY_ICON[value]}
          label={OPTION_LABEL.mainPriority[value]}
          checked={priority === value}
          onSelect={() => onChange(value)}
        />
      ))}
    </View>
  )
}
