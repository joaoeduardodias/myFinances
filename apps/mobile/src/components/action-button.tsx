import { Pressable, Text } from 'react-native'

/** Botão secundário com borda, para ações ao lado do botão principal. */
export function ActionButton({
  label,
  accessibilityLabel = label,
  onPress,
  disabled,
  tone = 'default',
}: {
  label: string
  /** Quando o texto visível não basta fora de contexto (ex.: o nome do banco). */
  accessibilityLabel?: string
  onPress: () => void
  disabled?: boolean
  tone?: 'default' | 'destructive'
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className="min-h-11 justify-center rounded-lg border border-border px-4 disabled:opacity-60"
    >
      <Text
        className={`font-label-strong text-sm ${tone === 'destructive' ? 'text-destructive' : 'text-foreground'}`}
      >
        {label}
      </Text>
    </Pressable>
  )
}
