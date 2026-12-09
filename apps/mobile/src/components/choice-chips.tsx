import { Pressable, Text, View } from 'react-native'

interface ChoiceChipsProps<T extends string> {
  label: string
  options: { value: T; label: string }[]
  /** `undefined` selects nothing. */
  value: T | undefined
  onChange: (value: T) => void
}

/** One-of-many choice as wrapped chips (the app has no native select). */
export function ChoiceChips<T extends string>({
  label,
  options,
  value,
  onChange,
}: ChoiceChipsProps<T>) {
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      className="gap-1.5"
    >
      <Text className="font-label-strong text-sm text-foreground">{label}</Text>
      <View className="flex-row flex-wrap gap-2">
        {options.map((option) => {
          const selected = option.value === value
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityLabel={option.label}
              accessibilityState={{ checked: selected }}
              onPress={() => onChange(option.value)}
              className={`min-h-11 justify-center rounded-full border px-4 ${selected ? 'border-primary bg-primary' : 'border-border bg-card'}`}
            >
              <Text
                className={`font-label text-sm ${selected ? 'text-primary-foreground' : 'text-foreground'}`}
              >
                {option.label}
              </Text>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}
