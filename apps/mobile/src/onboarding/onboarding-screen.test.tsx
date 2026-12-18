import { EMPTY_PROFILE_ANSWERS, type ProfileAnswers } from '@myfinances/core'
import type { ProfileAnswersResponse } from '@myfinances/core/http/profile'
import {
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native'
import { router, useLocalSearchParams } from 'expo-router'

import { jsonResponse, restoreFetch, withFetch } from '@/test-utils/auth-app'
import { renderWithApi } from '@/test-utils/render-with-api'

import { OnboardingScreen } from './onboarding-screen'

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
  useLocalSearchParams: jest.fn(() => ({})),
}))

afterEach(() => {
  restoreFetch()
  jest.clearAllMocks()
})

function response(
  answers: Partial<ProfileAnswers> = {},
  reserve: Partial<ProfileAnswersResponse['reserve']> = {},
): ProfileAnswersResponse {
  return {
    answers: { ...EMPTY_PROFILE_ANSWERS, ...answers },
    completedAt: null,
    dismissedAt: null,
    reserve: {
      targetMonths: 6,
      reasons: ['DEFAULT'],
      savedCents: 0,
      essentialMedianCents: 0,
      ...reserve,
    },
  }
}

function stub(
  saved = response(),
  afterSave: (body: unknown) => ProfileAnswersResponse = () => saved,
) {
  const api = withFetch((path, _search, method) => {
    if (path !== '/profile/answers') return jsonResponse(404, {})
    if (method === 'GET') return jsonResponse(200, saved)
    return jsonResponse(200, afterSave(api.calls.at(-1)?.body))
  })
  return api
}

const patches = (api: ReturnType<typeof stub>) =>
  api.calls.filter((c) => c.body !== undefined).map((c) => c.body)

async function openAt(step?: string) {
  jest.mocked(useLocalSearchParams).mockReturnValue(step ? { step } : {})
  await renderWithApi(<OnboardingScreen />)
}

describe('OnboardingScreen', () => {
  it('asks whether income varies only for variable income', async () => {
    stub()
    await openAt()
    await fireEvent.press(await screen.findByRole('radio', { name: 'CLT' }))
    expect(
      screen.queryByLabelText('Sua renda muda muito de um mês para o outro?'),
    ).toBeNull()
    await fireEvent.press(
      screen.getByRole('radio', { name: 'Autônomo ou freelancer' }),
    )
    expect(
      screen.getByLabelText('Sua renda muda muito de um mês para o outro?'),
    ).toBeOnTheScreen()
  })

  it('saves only the questions of the step and moves on', async () => {
    const api = stub()
    await openAt()
    await fireEvent.press(await screen.findByRole('radio', { name: 'CLT' }))
    await fireEvent.press(screen.getByRole('button', { name: 'Continuar' }))

    expect(await screen.findByText('Etapa 2 de 5')).toBeOnTheScreen()
    expect(patches(api)).toEqual([{ incomeType: 'CLT' }])
  })

  it('refreshes the advisor, limits and reports after saving a step', async () => {
    stub()
    jest.mocked(useLocalSearchParams).mockReturnValue({})
    const { queryClient } = await renderWithApi(<OnboardingScreen />)
    const keys = [['advisor'], ['category-limits'], ['reports', '2026-12']]
    for (const key of keys) queryClient.setQueryData(key, {})
    await fireEvent.press(await screen.findByRole('radio', { name: 'CLT' }))
    await fireEvent.press(screen.getByRole('button', { name: 'Continuar' }))

    expect(await screen.findByText('Etapa 2 de 5')).toBeOnTheScreen()
    for (const key of keys)
      expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true)
  })

  it('skips a step without saving', async () => {
    const api = stub()
    await openAt()
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Pular por enquanto' }),
    )
    expect(await screen.findByText('Etapa 2 de 5')).toBeOnTheScreen()
    expect(patches(api)).toEqual([])
  })

  it('asks how bills are split for partnered people and adds dependents', async () => {
    const api = stub()
    await openAt('2')
    await fireEvent.press(
      await screen.findByRole('radio', { name: 'Casado(a) ou união estável' }),
    )
    expect(
      screen.getByLabelText('Como vocês dividem as contas da casa?'),
    ).toBeOnTheScreen()
    await fireEvent.press(
      screen.getByRole('button', { name: 'Adicionar dependente' }),
    )
    await fireEvent.changeText(
      within(screen.getByLabelText('Dependente 1')).getByLabelText('Nome'),
      'Mateus',
    )
    await fireEvent.press(screen.getByRole('radio', { name: 'Meio a meio' }))
    await fireEvent.press(screen.getByRole('button', { name: 'Continuar' }))

    await waitFor(() =>
      expect(patches(api)).toEqual([
        {
          maritalStatus: 'PARTNERED',
          billSplit: 'EQUAL',
          dependents: [
            {
              name: 'Mateus',
              kind: 'CHILD',
              birthYear: null,
              monthlyCostCents: null,
            },
          ],
        },
      ]),
    )
  })

  it('shows field errors and keeps the step', async () => {
    const api = stub()
    await openAt('3')
    await fireEvent.press(await screen.findByRole('radio', { name: 'Sim' }))
    await fireEvent.changeText(screen.getByLabelText('Quanto por mês?'), 'abc')
    await fireEvent.press(screen.getByRole('button', { name: 'Continuar' }))

    expect(await screen.findByText('Valor inválido.')).toBeOnTheScreen()
    expect(screen.getByText('Etapa 3 de 5')).toBeOnTheScreen()
    expect(patches(api)).toEqual([])
  })

  it('comes back with the saved answers filled in and warns about Gemini', async () => {
    stub(response({ mainGoal: 'Quitar o carro', mainGoalDeadline: '2027-12' }))
    await openAt('4')
    expect(await screen.findByDisplayValue('Quitar o carro')).toBeOnTheScreen()
    expect(screen.getByDisplayValue('12/2027')).toBeOnTheScreen()
    expect(
      screen.getAllByText(/Esta resposta vai para o Gemini \(Google\)/).length,
    ).toBeGreaterThan(0)
  })

  it('ends with the diagnosis and offers the goal', async () => {
    stub(
      response({ mainGoal: 'Quitar o carro', mainGoalDeadline: '2027-12' }),
      () =>
        response(
          {
            incomeType: 'CLT',
            mainGoal: 'Quitar o carro',
            mainGoalDeadline: '2027-12',
            dependents: [
              {
                name: 'Ana',
                kind: 'CHILD',
                birthYear: 2020,
                monthlyCostCents: 100_000,
              },
              {
                name: null,
                kind: 'PARENT',
                birthYear: null,
                monthlyCostCents: 50_000,
              },
            ],
          },
          {
            targetMonths: 8,
            reasons: ['SALARIED', 'DEPENDENTS'],
            savedCents: 1_000_000,
            essentialMedianCents: 200_000,
          },
        ),
    )
    await openAt('5')
    await fireEvent.press(
      await screen.findByRole('radio', { name: 'Direto e estratégico' }),
    )
    await fireEvent.press(screen.getByRole('button', { name: 'Concluir' }))

    expect(
      await screen.findByText('8 meses: salário CLT e 2 dependentes'),
    ).toBeOnTheScreen()
    expect(
      screen.getByText('Guardado hoje: R$ 10.000,00 de R$ 16.000,00'),
    ).toBeOnTheScreen()
    expect(
      screen.getByText('Custo dos dependentes: R$ 1.500,00 por mês'),
    ).toBeOnTheScreen()

    await fireEvent.press(
      screen.getByRole('button', { name: 'Criar meta com seu objetivo' }),
    )
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/goal-new',
      params: { name: 'Quitar o carro', deadline: '2027-12' },
    })
  })

  it('completes the onboarding when the last step is skipped', async () => {
    const api = stub()
    await openAt('5')
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Pular por enquanto' }),
    )
    expect(
      await screen.findByText('O consultor passa a considerar suas respostas.'),
    ).toBeOnTheScreen()
    expect(patches(api)).toEqual([{ complete: true }])
  })
})
