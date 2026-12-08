import { Text, View } from 'react-native'

interface PlaceholderScreenProps {
  title: string
  message: string
}

/** Empty state for tabs whose real screen arrives in a later part. */
export function PlaceholderScreen({ title, message }: PlaceholderScreenProps) {
  return (
    <View className="flex-1 items-center justify-center gap-2 bg-background px-6">
      <Text
        accessibilityRole="header"
        className="font-display text-2xl text-foreground"
      >
        {title}
      </Text>
      <Text className="text-center font-label text-base text-muted-foreground">
        {message}
      </Text>
    </View>
  )
}

export const StatementScreen = () => (
  <PlaceholderScreen
    title="Extrato"
    message="O Extrato novo chega na parte 2."
  />
)
export const AdvisorScreen = () => (
  <PlaceholderScreen
    title="Consultor"
    message="O Consultor chega na parte 3."
  />
)
export const GoalsScreen = () => (
  <PlaceholderScreen title="Metas" message="As Metas chegam na parte 6." />
)
