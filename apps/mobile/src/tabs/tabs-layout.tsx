import Ionicons from '@expo/vector-icons/Ionicons'
import { themes } from '@myfinances/tokens'
import { LinearGradient } from 'expo-linear-gradient'
import { Tabs } from 'expo-router'
import type { ComponentProps } from 'react'

import { fontFamilies } from '@/theme/fonts'
import { useTheme } from '@/theme/theme-provider'

type IconName = ComponentProps<typeof Ionicons>['name']

interface TabIconProps {
  route: string
  name: IconName
  color: string
  size: number
}

/** Decorative: the tab label stays the accessible name. */
function TabIcon({ route, name, color, size }: TabIconProps) {
  return (
    <Ionicons
      testID={`tab-icon-${route}`}
      name={name}
      color={color}
      size={size}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  )
}

/** Center tab: highlighted with the AI gradient (`ai-from` → `ai-to`). */
function AdvisorTabIcon({ colors }: { colors: [string, string] }) {
  return (
    <LinearGradient
      colors={colors}
      style={{
        alignItems: 'center',
        borderRadius: 16,
        justifyContent: 'center',
        paddingHorizontal: 14,
        paddingVertical: 4,
      }}
    >
      <TabIcon route="advisor" name="sparkles" color="#FFFFFF" size={18} />
    </LinearGradient>
  )
}

export function TabsLayout() {
  const { resolved } = useTheme()
  const palette = themes[resolved]
  const activeColor = palette.primary
  const inactiveColor = palette['muted-foreground']

  // The tab bar types its tint as `ColorValue`; Ionicons wants a string, so
  // the icon takes the same palette colors straight from the theme.
  function tabIcon(route: string, focusedName: IconName, idleName: IconName) {
    return ({ focused, size }: { focused: boolean; size: number }) => (
      <TabIcon
        route={route}
        name={focused ? focusedName : idleName}
        color={focused ? activeColor : inactiveColor}
        size={size}
      />
    )
  }

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: activeColor,
        tabBarInactiveTintColor: inactiveColor,
        tabBarStyle: {
          backgroundColor: palette.card,
          borderTopColor: palette.border,
        },
        tabBarLabelStyle: { fontFamily: fontFamilies.labelStrong },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Início',
          tabBarIcon: tabIcon('index', 'home', 'home-outline'),
        }}
      />
      <Tabs.Screen
        name="statement"
        options={{
          title: 'Extrato',
          tabBarIcon: tabIcon('statement', 'receipt', 'receipt-outline'),
        }}
      />
      <Tabs.Screen
        name="advisor"
        options={{
          title: 'Consultor',
          tabBarIcon: () => (
            <AdvisorTabIcon colors={[palette['ai-from'], palette['ai-to']]} />
          ),
          tabBarAccessibilityLabel: 'Consultor',
        }}
      />
      <Tabs.Screen
        name="goals"
        options={{
          title: 'Metas',
          tabBarIcon: tabIcon('goals', 'flag', 'flag-outline'),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Perfil',
          tabBarIcon: tabIcon('profile', 'person', 'person-outline'),
        }}
      />
    </Tabs>
  )
}
