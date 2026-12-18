import { EMPTY_PROFILE_ANSWERS, type ProfileAnswers } from '@myfinances/core'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  getProfileAnswers,
  type ProfileAnswersResponse,
  updateProfileAnswers,
} from '@/http/profile'

import { OnboardingPage } from './onboarding'

vi.mock('@/http/profile', () => ({
  getProfileAnswers: vi.fn(),
  updateProfileAnswers: vi.fn(),
  profileAnswersQueryKey: ['profile-answers'],
  queriesUsingProfile: [['advisor'], ['category-limits'], ['reports']],
}))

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

function Where() {
  const location = useLocation()
  return <p data-testid="where">{location.pathname + location.search}</p>
}

function renderPage(entry = '/boas-vindas') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  const view = render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route path="/boas-vindas" element={<OnboardingPage />} />
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return { ...view, client }
}

beforeEach(() => {
  vi.mocked(getProfileAnswers).mockReset().mockResolvedValue(response())
  vi.mocked(updateProfileAnswers)
    .mockReset()
    .mockImplementation(async (update) =>
      response(update as Partial<ProfileAnswers>),
    )
})

describe('OnboardingPage', () => {
  it('asks whether income varies only for variable income', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('radio', { name: 'CLT' }))
    expect(
      screen.queryByText('Sua renda muda muito de um mês para o outro?'),
    ).not.toBeInTheDocument()
    await user.click(
      screen.getByRole('radio', { name: 'Autônomo ou freelancer' }),
    )
    expect(
      screen.getByText('Sua renda muda muito de um mês para o outro?'),
    ).toBeInTheDocument()
  })

  it('saves only the questions of the step and moves on', async () => {
    const user = userEvent.setup()
    renderPage()
    expect(await screen.findByText('Etapa 1 de 5')).toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: 'CLT' }))
    await user.click(screen.getByRole('button', { name: 'Continuar' }))

    await waitFor(() =>
      expect(updateProfileAnswers).toHaveBeenCalledWith({ incomeType: 'CLT' }),
    )
    expect(await screen.findByText('Etapa 2 de 5')).toBeInTheDocument()
  })

  it('skips a step without saving', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(
      await screen.findByRole('button', { name: 'Pular por enquanto' }),
    )
    expect(await screen.findByText('Etapa 2 de 5')).toBeInTheDocument()
    expect(updateProfileAnswers).not.toHaveBeenCalled()
  })

  it('asks how bills are split for partnered people and adds dependents', async () => {
    const user = userEvent.setup()
    renderPage('/boas-vindas?etapa=2')
    await user.click(
      await screen.findByRole('radio', { name: 'Casado(a) ou união estável' }),
    )
    expect(
      screen.getByText('Como vocês dividem as contas da casa?'),
    ).toBeInTheDocument()

    await user.click(
      screen.getByRole('button', { name: 'Adicionar dependente' }),
    )
    await user.click(
      screen.getByRole('button', { name: 'Adicionar dependente' }),
    )
    expect(
      screen.getAllByRole('group', { name: /^Dependente \d$/ }),
    ).toHaveLength(2)
    await user.type(
      within(
        screen.getByRole('group', { name: 'Dependente 1' }),
      ).getByLabelText('Nome'),
      'Mateus',
    )
    await user.click(screen.getByRole('radio', { name: 'Meio a meio' }))
    await user.click(screen.getByRole('button', { name: 'Continuar' }))

    await waitFor(() =>
      expect(updateProfileAnswers).toHaveBeenCalledWith({
        maritalStatus: 'PARTNERED',
        billSplit: 'EQUAL',
        dependents: [
          {
            name: 'Mateus',
            kind: 'CHILD',
            birthYear: null,
            monthlyCostCents: null,
          },
          {
            name: null,
            kind: 'CHILD',
            birthYear: null,
            monthlyCostCents: null,
          },
        ],
      }),
    )
  })

  it('shows field errors and keeps the step', async () => {
    const user = userEvent.setup()
    renderPage('/boas-vindas?etapa=3')
    await user.click(await screen.findByRole('radio', { name: 'Sim' }))
    await user.type(screen.getByLabelText('Quanto por mês?'), 'abc')
    await user.click(screen.getByRole('button', { name: 'Continuar' }))

    expect(await screen.findByText('Valor inválido.')).toBeInTheDocument()
    expect(screen.getByText('Etapa 3 de 5')).toBeInTheDocument()
    expect(updateProfileAnswers).not.toHaveBeenCalled()
  })

  it('shows the API error and stays on the step', async () => {
    vi.mocked(updateProfileAnswers).mockRejectedValue(new Error('boom'))
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('radio', { name: 'CLT' }))
    await user.click(screen.getByRole('button', { name: 'Continuar' }))

    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.getByText('Etapa 1 de 5')).toBeInTheDocument()
  })

  it('comes back with the saved answers filled in', async () => {
    vi.mocked(getProfileAnswers).mockResolvedValue(
      response({ mainGoal: 'Quitar o carro', mainGoalDeadline: '2027-12' }),
    )
    renderPage('/boas-vindas?etapa=4')
    expect(
      await screen.findByDisplayValue('Quitar o carro'),
    ).toBeInTheDocument()
    expect(screen.getByDisplayValue('2027-12')).toBeInTheDocument()
  })

  it('keeps what is being typed when the answers are refetched', async () => {
    const user = userEvent.setup()
    vi.mocked(getProfileAnswers).mockResolvedValue(
      response({ mainGoal: 'Quitar o carro' }),
    )
    const { client } = renderPage('/boas-vindas?etapa=4')
    const goal = await screen.findByDisplayValue('Quitar o carro')
    await user.clear(goal)
    await user.type(goal, 'Comprar a casa')

    vi.mocked(getProfileAnswers).mockResolvedValue(
      response({ mainGoal: 'Quitar o carro' }, { savedCents: 50_000 }),
    )
    await act(() => client.refetchQueries({ queryKey: ['profile-answers'] }))
    // The cache notifies observers on a later tick.
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))

    expect(screen.getByDisplayValue('Comprar a casa')).toBeInTheDocument()
  })

  it('refreshes the advisor, limits and reports after saving a step', async () => {
    const user = userEvent.setup()
    const { client } = renderPage()
    for (const key of [
      ['advisor'],
      ['category-limits'],
      ['reports', '2026-12'],
    ])
      client.setQueryData(key, {})
    await user.click(await screen.findByRole('radio', { name: 'CLT' }))
    await user.click(screen.getByRole('button', { name: 'Continuar' }))

    expect(await screen.findByText('Etapa 2 de 5')).toBeInTheDocument()
    for (const key of [
      ['advisor'],
      ['category-limits'],
      ['reports', '2026-12'],
    ])
      expect(client.getQueryState(key)?.isInvalidated).toBe(true)
  })

  it('warns that free text goes to Gemini', async () => {
    renderPage('/boas-vindas?etapa=4')
    expect(
      await screen.findByText(/Esta resposta vai para o Gemini \(Google\)/),
    ).toBeInTheDocument()
  })

  it('ends with the diagnosis and offers the goal', async () => {
    vi.mocked(getProfileAnswers).mockResolvedValue(
      response({ mainGoal: 'Quitar o carro', mainGoalDeadline: '2027-12' }),
    )
    vi.mocked(updateProfileAnswers).mockResolvedValue(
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
    const user = userEvent.setup()
    renderPage('/boas-vindas?etapa=5')
    await user.click(
      await screen.findByRole('radio', { name: /Direto e estratégico/ }),
    )
    await user.click(screen.getByRole('button', { name: 'Concluir' }))

    await waitFor(() =>
      expect(updateProfileAnswers).toHaveBeenCalledWith({
        adviceStyle: 'DIRECT',
        worry: null,
        complete: true,
      }),
    )
    expect(
      await screen.findByText('8 meses: salário CLT e 2 dependentes'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Guardado hoje: R$ 10.000,00 de R$ 16.000,00'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Custo dos dependentes: R$ 1.500,00 por mês'),
    ).toBeInTheDocument()

    await user.click(
      screen.getByRole('link', { name: 'Criar meta com seu objetivo' }),
    )
    expect(screen.getByTestId('where')).toHaveTextContent(
      '/metas/nova?nome=Quitar+o+carro&prazo=2027-12',
    )
  })

  it('completes the onboarding when the last step is skipped', async () => {
    const user = userEvent.setup()
    renderPage('/boas-vindas?etapa=5')
    await user.click(
      await screen.findByRole('button', { name: 'Pular por enquanto' }),
    )
    await waitFor(() =>
      expect(updateProfileAnswers).toHaveBeenCalledWith({ complete: true }),
    )
    expect(
      await screen.findByText('O consultor passa a considerar suas respostas.'),
    ).toBeInTheDocument()
  })
})
