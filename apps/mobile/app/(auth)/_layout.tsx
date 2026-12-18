import { Stack } from 'expo-router'

// Signed out, the app opens on the FINORA welcome, not on the login.
export const unstable_settings = { initialRouteName: 'welcome' }

export default function AuthLayout() {
  return <Stack screenOptions={{ headerShown: false }} />
}
