import { Text } from 'react-native'

/** Erro geral do formulário (ex.: a mensagem da API). */
export function FormError({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <Text
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      className="rounded-lg bg-destructive/10 px-3 py-2 font-label text-sm text-destructive"
    >
      {message}
    </Text>
  )
}
