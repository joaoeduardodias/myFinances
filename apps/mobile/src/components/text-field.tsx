import { Text, TextInput, type TextInputProps, View } from 'react-native'

interface TextFieldProps
  extends Pick<
    TextInputProps,
    | 'autoCapitalize'
    | 'autoComplete'
    | 'keyboardType'
    | 'maxLength'
    | 'multiline'
    | 'placeholder'
    | 'onBlur'
    | 'onSubmitEditing'
    | 'returnKeyType'
    | 'secureTextEntry'
    | 'textContentType'
  > {
  label: string
  value: string
  onChangeText: (value: string) => void
  error?: string
}

export function TextField({ label, error, ...inputProps }: TextFieldProps) {
  return (
    <View className="gap-1.5">
      <Text className="font-label-strong text-sm text-foreground">{label}</Text>
      <TextInput
        {...inputProps}
        accessibilityLabel={label}
        accessibilityHint={error}
        className={`min-h-12 rounded-lg border bg-card px-3 font-label text-base text-foreground ${error ? 'border-destructive' : 'border-input'}`}
      />
      {error ? (
        <Text className="font-label text-sm text-destructive">{error}</Text>
      ) : null}
    </View>
  )
}
