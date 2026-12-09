import { HIDDEN_MONEY } from '@myfinances/core'
import AsyncStorage from '@react-native-async-storage/async-storage'
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native'
import { Text } from 'react-native'
import { ThemeProvider } from '@/theme/theme-provider'
import {
  HIDE_VALUES_STORAGE_KEY,
  HideValuesProvider,
  HideValuesToggle,
  useHideValues,
} from './hide-values'

function Probe() {
  const { hidden, money } = useHideValues()
  return <Text testID="probe">{`${hidden}:${money(12345)}`}</Text>
}

function renderApp() {
  return render(
    <ThemeProvider>
      <HideValuesProvider>
        <HideValuesToggle />
        <Probe />
      </HideValuesProvider>
    </ThemeProvider>,
  )
}

beforeEach(async () => {
  await AsyncStorage.clear()
})

describe('HideValues', () => {
  it('starts showing values', async () => {
    await renderApp()

    await waitFor(() =>
      expect(AsyncStorage.getItem).toHaveBeenCalledWith(
        HIDE_VALUES_STORAGE_KEY,
      ),
    )
    expect(screen.getByTestId('probe')).toHaveTextContent('false:R$ 123,45')
    expect(HIDE_VALUES_STORAGE_KEY).toBe('myfinances-hide-values')
  })

  it('toggle hides and persists in AsyncStorage', async () => {
    await renderApp()

    await fireEvent.press(
      screen.getByRole('button', { name: 'Esconder valores' }),
    )

    expect(screen.getByTestId('probe')).toHaveTextContent(
      `true:${HIDDEN_MONEY}`,
    )
    await waitFor(async () =>
      expect(await AsyncStorage.getItem(HIDE_VALUES_STORAGE_KEY)).toBe('true'),
    )
  })

  it('restores the hidden state after a remount', async () => {
    await AsyncStorage.setItem(HIDE_VALUES_STORAGE_KEY, 'true')

    await renderApp()

    await waitFor(() =>
      expect(screen.getByTestId('probe')).toHaveTextContent(
        `true:${HIDDEN_MONEY}`,
      ),
    )
  })

  it('button has the label and selected state for each state', async () => {
    await renderApp()

    const hide = screen.getByRole('button', { name: 'Esconder valores' })
    expect(hide).not.toBeSelected()
    await fireEvent.press(hide)

    expect(
      screen.getByRole('button', { name: 'Mostrar valores' }),
    ).toBeSelected()
  })

  it('shows values without a provider', async () => {
    await render(<Probe />)

    expect(screen.getByTestId('probe')).toHaveTextContent('false:R$ 123,45')
  })
})
