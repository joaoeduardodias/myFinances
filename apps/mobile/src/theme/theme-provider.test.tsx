import { themes } from '@myfinances/tokens'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { act, render, screen, waitFor } from '@testing-library/react-native'
import { useUnstableNativeVariable } from 'nativewind'
import { type ColorSchemeName, Text } from 'react-native'
import { THEME_STORAGE_KEY, ThemeProvider, useTheme } from './theme-provider'

// Stands in for the device appearance: the hook re-renders its subscribers
// when the test changes the scheme, like a system light/dark switch would.
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => {
  const { useSyncExternalStore } =
    jest.requireActual<typeof import('react')>('react')
  const listeners = new Set<() => void>()
  let scheme: 'light' | 'dark' | null = 'light'
  return {
    __esModule: true,
    default: () =>
      useSyncExternalStore(
        (listener: () => void) => {
          listeners.add(listener)
          return () => listeners.delete(listener)
        },
        () => scheme,
      ),
    setDeviceScheme: (next: 'light' | 'dark' | null) => {
      scheme = next
      for (const listener of listeners) listener()
    },
  }
})

const deviceAppearance: {
  setDeviceScheme: (next: ColorSchemeName) => void
} = jest.requireMock('react-native/Libraries/Utilities/useColorScheme')

let latest: ReturnType<typeof useTheme> | undefined

function ThemeProbe() {
  latest = useTheme()
  return <Text testID="probe">{`${latest.theme}:${latest.resolved}`}</Text>
}

function BackgroundProbe() {
  const background = useUnstableNativeVariable('--background')
  return <Text testID="background">{String(background)}</Text>
}

function renderWithProvider() {
  return render(
    <ThemeProvider>
      <ThemeProbe />
      <BackgroundProbe />
    </ThemeProvider>,
  )
}

function currentTheme() {
  if (!latest) throw new Error('useTheme was not rendered')
  return latest
}

beforeEach(async () => {
  await AsyncStorage.clear()
  latest = undefined
  deviceAppearance.setDeviceScheme('light')
})

describe('ThemeProvider', () => {
  it('starts in dark when nothing is stored', async () => {
    await renderWithProvider()

    await waitFor(() =>
      expect(AsyncStorage.getItem).toHaveBeenCalledWith(THEME_STORAGE_KEY),
    )
    expect(screen.getByTestId('probe')).toHaveTextContent('dark:dark')
  })

  it('restores the stored theme', async () => {
    await AsyncStorage.setItem(THEME_STORAGE_KEY, 'light')

    await renderWithProvider()

    await waitFor(() =>
      expect(screen.getByTestId('probe')).toHaveTextContent('light:light'),
    )
  })

  it('ignores an unknown stored value', async () => {
    await AsyncStorage.setItem(THEME_STORAGE_KEY, 'sepia')

    await renderWithProvider()

    await waitFor(() =>
      expect(AsyncStorage.getItem).toHaveBeenCalledWith(THEME_STORAGE_KEY),
    )
    expect(screen.getByTestId('probe')).toHaveTextContent('dark:dark')
  })

  it('persists the chosen theme', async () => {
    await renderWithProvider()

    await act(async () => currentTheme().setTheme('light'))

    expect(screen.getByTestId('probe')).toHaveTextContent('light:light')
    expect(await AsyncStorage.getItem(THEME_STORAGE_KEY)).toBe('light')
  })

  it('follows the device scheme when set to system and updates when it changes', async () => {
    await renderWithProvider()

    await act(async () => currentTheme().setTheme('system'))
    expect(screen.getByTestId('probe')).toHaveTextContent('system:light')

    await act(async () => deviceAppearance.setDeviceScheme('dark'))
    expect(screen.getByTestId('probe')).toHaveTextContent('system:dark')
  })

  it('applies the resolved theme tokens as CSS variables on the root view', async () => {
    await renderWithProvider()

    await act(async () => currentTheme().setTheme('light'))

    expect(screen.getByTestId('background')).toHaveTextContent(
      themes.light.background,
    )
  })
})
