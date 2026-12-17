import {
  arrivalText,
  formatBRL,
  monthsToTarget,
  requiredMonthly,
} from '@myfinances/core'
import {
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native'
import { router, useLocalSearchParams } from 'expo-router'

import { jsonResponse, restoreFetch } from '@/test-utils/auth-app'
import { CURRENT_MONTH, inMonths, stubGoalsApi } from '@/test-utils/goal-api'
import { renderWithApi } from '@/test-utils/render-with-api'

import { GoalNewScreen } from './goal-new-screen'

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
  useLocalSearchParams: jest.fn(() => ({})),
}))

afterEach(() => {
  restoreFetch()
  jest.clearAllMocks()
  jest.mocked(useLocalSearchParams).mockReturnValue({})
})

async function fillBasics() {
  await fireEvent.changeText(
    screen.getByLabelText('Nome da meta'),
    'Viagem Japão',
  )
  await fireEvent.press(screen.getByRole('radio', { name: 'Viagens & Lazer' }))
  await fireEvent.changeText(screen.getByLabelText('Valor-alvo'), '32.000')
}

describe('GoalNewScreen', () => {
  it('starts from the goal written in the onboarding', async () => {
    stubGoalsApi({ freeSurplusCents: 158_000 })
    jest.mocked(useLocalSearchParams).mockReturnValue({
      name: '  Quitar o carro ',
      deadline: '2027-12',
    })
    await renderWithApi(<GoalNewScreen />)

    expect(await screen.findByDisplayValue('Quitar o carro')).toBeOnTheScreen()
    expect(screen.getByDisplayValue('12/2027')).toBeOnTheScreen()
  })

  it('ignores a malformed deadline from the link', async () => {
    stubGoalsApi({ freeSurplusCents: 158_000 })
    jest.mocked(useLocalSearchParams).mockReturnValue({
      name: 'Viagem',
      deadline: '12-2027',
    })
    await renderWithApi(<GoalNewScreen />)

    expect(await screen.findByDisplayValue('Viagem')).toBeOnTheScreen()
    expect(screen.queryByDisplayValue('12-2027')).toBeNull()
  })

  it('creates a manual goal with the initial amount and opens it', async () => {
    const api = stubGoalsApi({ freeSurplusCents: 158_000 })
    await renderWithApi(<GoalNewScreen />)

    await fillBasics()
    await fireEvent.changeText(screen.getByLabelText('Aporte por mês'), '950')
    await fireEvent.changeText(
      screen.getByLabelText('Quanto você já tem?'),
      '3.500',
    )
    await fireEvent.press(screen.getByRole('button', { name: 'Criar meta' }))

    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith('/goal/new-goal'),
    )
    expect(api.requests()).toContainEqual({
      method: 'POST',
      path: '/goals',
      body: {
        name: 'Viagem Japão',
        category: 'TRAVEL',
        targetCents: 3_200_000,
        deadlineMonth: null,
        monthlyCents: 95_000,
        annualRate: null,
        mode: 'MANUAL',
        initialCents: 350_000,
      },
    })
  })

  it('simulates the arrival and the deposit for the deadline', async () => {
    stubGoalsApi({ freeSurplusCents: 158_000 })
    await renderWithApi(<GoalNewScreen />)

    await fillBasics()
    await fireEvent.changeText(screen.getByLabelText('Aporte por mês'), '950')
    const months = monthsToTarget({
      savedCents: 0,
      targetCents: 3_200_000,
      monthlyCents: 95_000,
      annualRate: null,
    })
    const simulator = within(screen.getByLabelText('Simulação'))
    expect(
      simulator.getByText(arrivalText(months, CURRENT_MONTH)),
    ).toBeOnTheScreen()
    expect(
      await simulator.findByText('Esse aporte usa 60% da sua sobra livre.'),
    ).toBeOnTheScreen()

    const [year, month] = inMonths(20).split('-')
    await fireEvent.changeText(
      screen.getByLabelText('Prazo (mm/aaaa)'),
      `${month}/${year}`,
    )
    const needed = requiredMonthly({
      savedCents: 0,
      targetCents: 3_200_000,
      annualRate: null,
      months: 20,
    })
    await fireEvent.press(
      simulator.getByRole('button', {
        name: `Usar ${formatBRL(needed)} por mês`,
      }),
    )
    expect(screen.getByLabelText('Aporte por mês').props.value).toBe('1600,00')
  })

  it('creates a linked goal; a source in another goal is disabled', async () => {
    const api = stubGoalsApi()
    await renderWithApi(<GoalNewScreen />)

    await fillBasics()
    await fireEvent.press(
      screen.getByRole('radio', { name: 'Ligada à Pluggy' }),
    )
    expect(screen.queryByLabelText('Quanto você já tem?')).not.toBeOnTheScreen()
    const [free, taken] = await screen.findAllByRole('checkbox', {
      name: /CDB - NU FINANCEIRA/,
    })
    expect(taken).toBeDisabled()
    await fireEvent.press(free)
    await fireEvent.press(screen.getByRole('button', { name: 'Criar meta' }))

    await waitFor(() =>
      expect(api.requests()).toContainEqual(
        expect.objectContaining({
          method: 'POST',
          body: expect.objectContaining({
            mode: 'LINKED',
            sources: [{ investmentId: 'inv1' }],
          }),
        }),
      ),
    )
  })

  it('shows field errors and the API conflict', async () => {
    stubGoalsApi({
      answers: {
        'POST /goals': () =>
          jsonResponse(409, { message: 'Essa fonte já está em outra meta.' }),
      },
    })
    await renderWithApi(<GoalNewScreen />)

    await fireEvent.press(
      screen.getByRole('radio', { name: 'Ligada à Pluggy' }),
    )
    await fireEvent.press(screen.getByRole('button', { name: 'Criar meta' }))
    expect(await screen.findByText('Informe o nome da meta.')).toBeOnTheScreen()
    expect(screen.getByText('Escolha ao menos uma fonte.')).toBeOnTheScreen()

    await fillBasics()
    await fireEvent.press((await screen.findAllByRole('checkbox'))[0])
    await fireEvent.press(screen.getByRole('button', { name: 'Criar meta' }))
    expect(
      await screen.findByText('Essa fonte já está em outra meta.'),
    ).toBeOnTheScreen()
  })
})
