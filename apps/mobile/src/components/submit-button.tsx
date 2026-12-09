import { ActivityIndicator, Pressable, Text } from 'react-native'

interface SubmitButtonProps {
  label: string
  /** Texto enquanto envia; o botão fica desabilitado e com indicador. */
  loadingLabel?: string
  loading?: boolean
  /** Blocks the press without the loading indicator. */
  disabled?: boolean
  onPress: () => void
}

export function SubmitButton({
  label,
  loadingLabel,
  loading = false,
  disabled = false,
  onPress,
}: SubmitButtonProps) {
  const text = loading && loadingLabel ? loadingLabel : label
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={text}
      accessibilityState={{ disabled: loading || disabled, busy: loading }}
      disabled={loading || disabled}
      onPress={onPress}
      className="min-h-12 flex-row items-center justify-center gap-2 rounded-lg bg-primary px-4 py-3 disabled:opacity-60"
    >
      {loading ? (
        <ActivityIndicator className="text-primary-foreground" />
      ) : null}
      <Text className="font-label-strong text-base text-primary-foreground">
        {text}
      </Text>
    </Pressable>
  )
}
