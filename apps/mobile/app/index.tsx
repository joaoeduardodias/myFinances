import { Text, View } from 'react-native'

export default function HomeScreen() {
  return (
    <View className="flex-1 items-center justify-center bg-background px-6">
      <Text className="font-display text-3xl text-foreground">FINORA</Text>
      <Text className="mt-2 font-label text-base text-muted-foreground">
        Em breve: seu dinheiro no bolso.
      </Text>
    </View>
  )
}
