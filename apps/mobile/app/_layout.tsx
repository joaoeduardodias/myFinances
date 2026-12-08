import '../global.css'
import { useFonts } from 'expo-font'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { useEffect } from 'react'
import { AuthProvider } from '@/auth/auth-provider'
import { SessionStack } from '@/auth/session-stack'
import { session } from '@/http/api'
import { fontAssets } from '@/theme/fonts'
import { ThemeProvider, useTheme } from '@/theme/theme-provider'

SplashScreen.preventAutoHideAsync().catch((error: unknown) => {
  console.warn('Failed to keep the splash screen visible', error)
})

function ThemedStack() {
  const { resolved } = useTheme()
  return (
    <>
      <StatusBar style={resolved === 'dark' ? 'light' : 'dark'} />
      <AuthProvider session={session}>
        <SessionStack />
      </AuthProvider>
    </>
  )
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(fontAssets)
  const ready = fontsLoaded || fontError !== null

  useEffect(() => {
    if (fontError) console.warn('Failed to load fonts', fontError)
    if (ready) SplashScreen.hideAsync()
  }, [ready, fontError])

  if (!ready) return null

  return (
    <ThemeProvider>
      <ThemedStack />
    </ThemeProvider>
  )
}
