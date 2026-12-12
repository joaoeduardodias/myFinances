import {
  arrivalText,
  formatBRL,
  goalScenarios,
  todayInSaoPaulo,
} from '@myfinances/core'
import type { GoalDetail } from '@myfinances/core/http/goals'
import {
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native'
import { router } from 'expo-router'

import { jsonResponse, restoreFetch } from '@/test-utils/auth-app'
import {
  CURRENT_MONTH,
  goalFixture,
  inMonths,
  stubGoalsApi,
} from '@/test-utils/goal-api'
import { renderWithApi } from '@/test-utils/render-with-api'

import { GoalDetailScreen } from './goal-detail-screen'

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
  useLocalSearchParams: () => ({ id: 'g1' }),
}))

afterEach(() => {
  restoreFetch()
  jest.clearAllMocks()
})

const manual = goalFixture({ deadlineMonth: inMonths(6) })

function detail(extra: Partial<GoalDetail> = {}): GoalDetail {
  return {
    goal: manual,
    contributions: [
      {
        id: 'c1',
        kind: 'DEPOSIT',
        amountCents: 40_000,
        date: '2026-11-05',
        note: null,
      },
      {
        id: 'c2',
        kind: 'DEPOSIT',
        amountCents: 8_600,
        date: '2026-12-05',
        note: 'bônus',
      },
    ],
    snapshots: [],
    ...extra,
  }
}

describe('GoalDetailScreen', () => {
  it('shows saved, target, what is missing and the pace', async () => {
    stubGoalsApi({ detail: detail() })
    await renderWithApi(<GoalDetailScreen />)

    expect(
      await screen.findByRole('header', { name: 'Viagem Japão' }),
    ).toBeOnTheScreen()
    const header = within(screen.getByLabelText('Guardado'))
    expect(header.getByText(formatBRL(48_600))).toBeOnTheScreen()
    expect(header.getByText(`de ${formatBRL(120_000)}`)).toBeOnTheScreen()
    expect(header.getByText(`Faltam ${formatBRL(71_400)}`)).toBeOnTheScreen()
    expect(header.getByText('Precisa de ajuste')).toBeOnTheScreen()
  })

  it('offers the scenarios and saves the chosen deposit', async () => {
    const api = stubGoalsApi({ detail: detail(), freeSurplusCents: 20_000 })
    await renderWithApi(<GoalDetailScreen />)

    const scenarioB = within(
      await screen.findByLabelText('Cenário B · No prazo'),
    )
    const [, b] = goalScenarios(manual, CURRENT_MONTH, 20_000)
    expect(
      scenarioB.getByText(`${formatBRL(b.monthlyCents)}/mês`),
    ).toBeOnTheScreen()
    expect(
      scenarioB.getByText(arrivalText(b.monthsLeft, CURRENT_MONTH)),
    ).toBeOnTheScreen()
    await fireEvent.press(scenarioB.getByRole('button', { name: 'Usar este' }))

    await waitFor(() =>
      expect(api.requests()).toContainEqual({
        method: 'PATCH',
        path: '/goals/g1',
        body: { monthlyCents: b.monthlyCents },
      }),
    )
  })

  it('records a deposit showing before and after', async () => {
    const api = stubGoalsApi({ detail: detail() })
    await renderWithApi(<GoalDetailScreen />)

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Aporte extra' }),
    )
    await fireEvent.changeText(screen.getByLabelText('Valor'), '12.000')
    expect(screen.getByText('Depois: 100% · Meta alcançada')).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'Registrar' }))

    await waitFor(() =>
      expect(api.requests()).toContainEqual({
        method: 'POST',
        path: '/goals/g1/contributions',
        body: {
          kind: 'DEPOSIT',
          amountCents: 1_200_000,
          date: todayInSaoPaulo(),
          note: null,
        },
      }),
    )
  })

  it('shows the API message when a withdrawal passes the saved amount', async () => {
    stubGoalsApi({
      detail: detail(),
      answers: {
        'POST /goals/g1/contributions': () =>
          jsonResponse(400, { message: 'O resgate passa do valor guardado.' }),
      },
    })
    await renderWithApi(<GoalDetailScreen />)

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Aporte extra' }),
    )
    await fireEvent.press(screen.getByRole('radio', { name: 'Resgate' }))
    await fireEvent.changeText(screen.getByLabelText('Valor'), '999')
    await fireEvent.press(screen.getByRole('button', { name: 'Registrar' }))

    expect(
      await screen.findByText('O resgate passa do valor guardado.'),
    ).toBeOnTheScreen()
  })

  it('a linked goal shows its yield and only simulates the extra deposit', async () => {
    stubGoalsApi({
      detail: detail({
        goal: goalFixture({
          mode: 'LINKED',
          investedCents: 40_000,
          sources: [
            {
              kind: 'INVESTMENT',
              id: 'inv1',
              name: 'CDB - NU FINANCEIRA',
              balanceCents: 48_600,
            },
          ],
        }),
        contributions: [],
      }),
    })
    await renderWithApi(<GoalDetailScreen />)

    const header = within(await screen.findByLabelText('Guardado'))
    expect(
      header.getByText(`Aportes próprios ${formatBRL(40_000)}`),
    ).toBeOnTheScreen()
    expect(
      header.getByText(`Rendimentos ${formatBRL(8_600)}`),
    ).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'Aporte extra' }))
    expect(screen.getByText(/Aqui você só simula/)).toBeOnTheScreen()
    expect(
      screen.queryByRole('button', { name: 'Registrar' }),
    ).not.toBeOnTheScreen()
  })

  it('warns when the sources left Pluggy', async () => {
    stubGoalsApi({
      detail: detail({
        goal: goalFixture({
          mode: 'LINKED',
          sourcesMissing: true,
          savedCents: 0,
        }),
        contributions: [],
      }),
    })
    await renderWithApi(<GoalDetailScreen />)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'As fontes desta meta saíram da Pluggy. Ligue de novo.',
    )
  })

  it('pauses, and deletes only after confirming', async () => {
    const api = stubGoalsApi({ detail: detail() })
    await renderWithApi(<GoalDetailScreen />)

    await fireEvent.press(await screen.findByRole('button', { name: 'Pausar' }))
    await waitFor(() =>
      expect(api.requests()).toContainEqual({
        method: 'PATCH',
        path: '/goals/g1',
        body: { status: 'PAUSED' },
      }),
    )

    await fireEvent.press(screen.getByRole('button', { name: 'Excluir' }))
    expect(api.requests().some((r) => r.method === 'DELETE')).toBe(false)
    await fireEvent.press(screen.getByRole('button', { name: 'Excluir meta' }))
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/goals'))
    expect(api.requests()).toContainEqual(
      expect.objectContaining({ method: 'DELETE', path: '/goals/g1' }),
    )
  })

  it('does not reload the deleted goal before leaving', async () => {
    const api = stubGoalsApi({ detail: detail() })
    await renderWithApi(<GoalDetailScreen />)

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Excluir' }),
    )
    await fireEvent.press(screen.getByRole('button', { name: 'Excluir meta' }))

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/goals'))
    const detailLoads = api
      .requests()
      .filter((r) => r.method === 'GET' && r.path === '/goals/g1')
    expect(detailLoads).toHaveLength(1)
  })

  it('asks for a valid date when the typed date is not real', async () => {
    const api = stubGoalsApi({ detail: detail() })
    await renderWithApi(<GoalDetailScreen />)

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Aporte extra' }),
    )
    await fireEvent.changeText(screen.getByLabelText('Valor'), '100')
    await fireEvent.changeText(screen.getByLabelText('Data'), '31/02/2026')
    await fireEvent.press(screen.getByRole('button', { name: 'Registrar' }))

    expect(
      await screen.findByText('Informe uma data válida.'),
    ).toBeOnTheScreen()
    expect(api.requests().some((r) => r.method === 'POST')).toBe(false)
  })

  it('lists the contributions, newest first', async () => {
    stubGoalsApi({ detail: detail() })
    await renderWithApi(<GoalDetailScreen />)

    const rows = await screen.findAllByTestId('contribution-row')
    expect(rows.map((row) => row.props.accessibilityLabel)).toEqual([
      `Aporte de ${formatBRL(8_600)} em 05/12/2026`,
      `Aporte de ${formatBRL(40_000)} em 05/11/2026`,
    ])
  })

  it('shows an error when the goal does not load', async () => {
    stubGoalsApi({
      answers: {
        'GET /goals/g1': () =>
          jsonResponse(404, { message: 'Meta não encontrada.' }),
      },
    })
    await renderWithApi(<GoalDetailScreen />)

    expect(
      await screen.findByText('Não foi possível carregar a meta.'),
    ).toBeOnTheScreen()
  })
})
