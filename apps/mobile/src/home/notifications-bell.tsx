import Ionicons from '@expo/vector-icons/Ionicons'
import { NOTIFICATIONS_QUERY_KEY } from '@myfinances/core'
import { getNotifications } from '@myfinances/core/http/notifications'
import { themes } from '@myfinances/tokens'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { Pressable, Text, View } from 'react-native'

import { useTheme } from '@/theme/theme-provider'

export function NotificationsBell() {
  const { resolved } = useTheme()
  // Same query as the notifications screen, so both share one cache entry.
  const { data } = useQuery({
    queryKey: NOTIFICATIONS_QUERY_KEY,
    queryFn: getNotifications,
    refetchInterval: 60_000,
  })
  const unreadCount = data?.unreadCount ?? 0

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        unreadCount > 0 ? `Avisos (${unreadCount} não lidos)` : 'Avisos'
      }
      onPress={() => router.push('/notifications')}
      hitSlop={8}
      className="size-11 items-center justify-center rounded-full"
    >
      <Ionicons
        name="notifications-outline"
        size={22}
        color={themes[resolved].foreground}
      />
      {unreadCount > 0 ? (
        <View className="absolute right-1 top-1 min-w-4 items-center justify-center rounded-full bg-destructive px-1">
          <Text className="font-label text-[10px] leading-4 text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </Text>
        </View>
      ) : null}
    </Pressable>
  )
}
