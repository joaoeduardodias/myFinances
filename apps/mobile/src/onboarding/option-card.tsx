import Ionicons from '@expo/vector-icons/Ionicons'
import { themes } from '@myfinances/tokens'
import type { ComponentProps } from 'react'
import { Pressable, Text, View } from 'react-native'

import { useTheme } from '@/theme/theme-provider'

export type IconName = ComponentProps<typeof Ionicons>['name']

interface OptionCardProps {
  label: string
  checked: boolean
  onSelect: () => void
  /** `radio` for one choice, `checkbox` for many. */
  kind?: 'radio' | 'checkbox'
  icon?: IconName
  /** Smaller line under the label. */
  description?: string
  disabled?: boolean
}

/** Tappable answer card of the onboarding, as in the FINORA design. */
export function OptionCard({
  label,
  checked,
  onSelect,
  kind = 'radio',
  icon,
  description,
  disabled = false,
}: OptionCardProps) {
  const colors = themes[useTheme().resolved]
  const mark: IconName =
    kind === 'radio'
      ? checked
        ? 'checkmark-circle'
        : 'ellipse-outline'
      : checked
        ? 'checkbox'
        : 'square-outline'
  return (
    <Pressable
      accessibilityRole={kind}
      accessibilityLabel={label}
      accessibilityHint={description}
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={onSelect}
      className={`min-h-14 flex-row items-center justify-between gap-3 rounded-xl border-2 border-b-4 px-4 py-3 disabled:opacity-70 ${
        checked ? 'border-primary bg-primary/10' : 'border-border bg-card'
      }`}
    >
      <View className="flex-1 flex-row items-center gap-3">
        {icon ? (
          <Ionicons name={icon} size={22} color={colors.primary} />
        ) : null}
        <View className="flex-1">
          <Text className="font-label text-base text-foreground">{label}</Text>
          {description ? (
            <Text className="font-label text-sm text-muted-foreground">
              {description}
            </Text>
          ) : null}
        </View>
      </View>
      <Ionicons
        name={mark}
        size={22}
        color={checked ? colors.primary : colors['muted-foreground']}
      />
    </Pressable>
  )
}
