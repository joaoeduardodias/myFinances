import { formatBRL } from '@myfinances/core'
import {
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native'
import { router } from 'expo-router'

import { jsonResponse, restoreFetch } from '@/test-utils/auth-app'
import { goalFixture, inMonths, stubGoalsApi } from '@/test-utils/goal-api'
import { renderWithApi } from '@/test-utils/render-with-api'

import { GoalsScreen } from './goals-screen'

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
}))

afterEach(() => {
  restoreFetch()
  jest.clearAllMocks()
})

const listedNames = () =>
  screen
    .getAllByTestId('goal-card')
    .map((card) => card.props.accessibilityLabel)

describe('GoalsScreen', () => {
  it('says there is no goal yet and opens the creation', async () => {
    stubGoalsApi({ goals: [] })
    await renderWithApi(<GoalsScreen />)

    expect(
      await screen.findByText('Nenhuma meta ainda. Crie a primeira.'),
    ).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'Nova meta' }))
    expect(router.push).toHaveBeenCalledWith('/goal-new')
  })

  it('sums the goals in progress and opens a goal', async () => {
    stubGoalsApi({
      goals: [
        goalFixture(),
        goalFixture({
          id: 'g2',
          name: 'Reserva',
          category: 'RESERVE',
          targetCents: 200_000,
          savedCents: 51_400,
          monthlyCents: 5_000,
        }),
      ],
    })
    await renderWithApi(<GoalsScreen />)

    const summary = within(await screen.findByLabelText('Resumo das metas'))
    expect(summary.getByText(formatBRL(100_000))).toBeOnTheScreen()
    expect(summary.getByText(`de ${formatBRL(320_000)}`)).toBeOnTheScreen()
    expect(summary.getByText(`${formatBRL(15_000)}/mês`)).toBeOnTheScreen()

    const card = within(screen.getByLabelText('Viagem Japão'))
    expect(card.getByText('Viagens & Lazer')).toBeOnTheScreen()
    expect(card.getByText('40,5%')).toBeOnTheScreen()
    await fireEvent.press(screen.getByLabelText('Viagem Japão'))
    expect(router.push).toHaveBeenCalledWith('/goal/g1')
  })

  it('filters by term, completed and archived', async () => {
    stubGoalsApi({
      goals: [
        goalFixture({ id: 'short', name: 'Curta', deadlineMonth: inMonths(6) }),
        goalFixture({ id: 'long', name: 'Longa', deadlineMonth: inMonths(48) }),
        goalFixture({ id: 'none', name: 'Sem prazo' }),
        goalFixture({
          id: 'done',
          name: 'Notebook',
          status: 'COMPLETED',
          completedAt: '2026-09-10T12:00:00.000Z',
        }),
        goalFixture({ id: 'old', name: 'Antiga', status: 'ARCHIVED' }),
      ],
    })
    await renderWithApi(<GoalsScreen />)

    await screen.findByLabelText('Curta')
    expect(listedNames()).toEqual(['Curta', 'Longa', 'Sem prazo'])
    await fireEvent.press(screen.getByRole('radio', { name: 'Curto prazo' }))
    expect(listedNames()).toEqual(['Curta'])
    await fireEvent.press(screen.getByRole('radio', { name: 'Longo prazo' }))
    expect(listedNames()).toEqual(['Longa'])
    await fireEvent.press(screen.getByRole('radio', { name: 'Concluídas' }))
    expect(listedNames()).toEqual(['Notebook'])
    expect(screen.getByText('Concluída em set/2026')).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('radio', { name: 'Arquivadas' }))
    expect(listedNames()).toEqual(['Antiga'])
  })

  it('suggests more for the behind goal and applies it', async () => {
    const api = stubGoalsApi({
      goals: [goalFixture({ deadlineMonth: inMonths(6) })],
      freeSurplusCents: 50_000,
    })
    await renderWithApi(<GoalsScreen />)

    expect(
      await screen.findByText(
        `Some ${formatBRL(1_900)} por mês em Viagem Japão para chegar no prazo.`,
      ),
    ).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'Aplicar' }))

    await waitFor(() =>
      expect(api.requests()).toContainEqual({
        method: 'PATCH',
        path: '/goals/g1',
        body: { monthlyCents: 11_900 },
      }),
    )
  })

  it('shows an error with retry', async () => {
    stubGoalsApi({
      answers: { 'GET /goals': () => jsonResponse(500, { message: 'boom' }) },
    })
    await renderWithApi(<GoalsScreen />)

    expect(
      await screen.findByText('Não foi possível carregar as metas.'),
    ).toBeOnTheScreen()
    expect(
      screen.getByRole('button', { name: 'Tentar novamente' }),
    ).toBeOnTheScreen()
  })
})
