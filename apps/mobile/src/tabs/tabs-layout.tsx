import { themes } from '@myfinances/tokens'
import { LinearGradient } from 'expo-linear-gradient'
import { Tabs } from 'expo-router'
import { Text, View } from 'react-native'

import { useTheme } from '@/theme/theme-provider'

/** Center tab: highlighted with the AI gradient (`ai-from` → `ai-to`). */
function AdvisorTabLabel({ colors }: { colors: [string, string] }) {
  return (
    <LinearGradient
      colors={colors}
      style={{ borderRadius: 16, paddingHorizontal: 14, paddingVertical: 6 }}
    >
      <Text
        style={{ color: '#FFFFFF', fontSize: 12, fontFamily: 'Inter SemiBold' }}
      >
        Consultor
      </Text>
    </LinearGradient>
  )
}

export function TabsLayout() {
  const { resolved } = useTheme()
  const palette = themes[resolved]

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: palette.primary,
        tabBarInactiveTintColor: palette['muted-foreground'],
        tabBarStyle: {
          backgroundColor: palette.card,
          borderTopColor: palette.border,
        },
        tabBarLabelStyle: { fontFamily: 'Inter SemiBold' },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Início' }} />
      <Tabs.Screen name="statement" options={{ title: 'Extrato' }} />
      <Tabs.Screen
        name="advisor"
        options={{
          title: 'Consultor',
          tabBarLabel: () => (
            <View>
              <AdvisorTabLabel
                colors={[palette['ai-from'], palette['ai-to']]}
              />
            </View>
          ),
          tabBarAccessibilityLabel: 'Consultor',
        }}
      />
      <Tabs.Screen name="goals" options={{ title: 'Metas' }} />
      <Tabs.Screen name="profile" options={{ title: 'Perfil' }} />
    </Tabs>
  )
}
