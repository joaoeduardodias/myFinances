import {
  EMPTY_ONBOARDING_ANSWERS,
  GEMINI_NOTICE,
  type OnboardingAnswers,
} from '@myfinances/core'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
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
  answers: Partial<OnboardingAnswers> = {},
  reserve: Partial<ProfileAnswersResponse['reserve']> = {},
): ProfileAnswersResponse {
  return {
    answers: { ...EMPTY_ONBOARDING_ANSWERS, ...answers },
    completedAt: null,
    dismissedAt: null,
    reserve: {
      targetMonths: 6,
      reasons: ['DEFAULT'],
      savedCents: 0,
      essentialMedianCents: 0,
      targetCents: null,
      estimated: false,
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
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route path="/boas-vindas" element={<OnboardingPage />} />
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const continueButton = () => screen.getByRole('button', { name: /Continuar/ })

beforeEach(() => {
  vi.mocked(getProfileAnswers).mockReset().mockResolvedValue(response())
  vi.mocked(updateProfileAnswers)
    .mockReset()
    .mockImplementation(async (update) =>
      response(update as Partial<OnboardingAnswers>),
    )
})

describe('OnboardingPage', () => {
  it('starts at "1 de 4" with Continuar disabled and the Gemini notice', async () => {
    renderPage()
    expect(
      await screen.findByRole('heading', {
        name: 'Quanto você ganha por mês?',
      }),
    ).toBeInTheDocument()
    expect(screen.getByText('1 de 4')).toBeInTheDocument()
    expect(continueButton()).toBeDisabled()
    expect(screen.getByText(GEMINI_NOTICE)).toBeInTheDocument()
    expect(screen.getByAltText('Fino, mascote do FINORA')).toBeInTheDocument()
  })

  it('typing 10.350,00 selects "De R$ 7.500 a R$ 15.000" and saves both', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.type(
      await screen.findByLabelText('Renda mensal em reais'),
      '10.350,00',
    )
    expect(
      screen.getByRole('radio', { name: 'De R$ 7.500 a R$ 15.000' }),
    ).toBeChecked()

    await user.click(continueButton())

    expect(updateProfileAnswers).toHaveBeenCalledWith({
      monthlyIncomeCents: 1035000,
      incomeRange: 'FROM_7500_TO_15000',
    })
    expect(await screen.findByText('2 de 4')).toBeInTheDocument()
  })

  it('accepts a range without a typed value', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('radio', { name: 'Até R$ 3.500' }))
    await user.click(continueButton())
    expect(updateProfileAnswers).toHaveBeenCalledWith({
      monthlyIncomeCents: null,
      incomeRange: 'UP_TO_3500',
    })
  })

  it('picking a range that does not fit the typed income clears the typed value', async () => {
    const user = userEvent.setup()
    renderPage()
    const field = await screen.findByLabelText('Renda mensal em reais')
    await user.type(field, '10.350,00')
    await user.click(screen.getByRole('radio', { name: 'Até R$ 3.500' }))
    expect(field).toHaveValue('')
    await user.click(continueButton())
    expect(updateProfileAnswers).toHaveBeenCalledWith({
      monthlyIncomeCents: null,
      incomeRange: 'UP_TO_3500',
    })
  })

  it('shows an error for an invalid income and stays on the step', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('radio', { name: 'Até R$ 3.500' }))
    await user.type(screen.getByLabelText('Renda mensal em reais'), 'abc')
    await user.click(continueButton())
    expect(
      screen.getByText('Informe um valor válido, como 4.500,00.'),
    ).toBeInTheDocument()
    expect(updateProfileAnswers).not.toHaveBeenCalled()
    expect(screen.getByText('1 de 4')).toBeInTheDocument()
  })

  it('saves only the activities and "none" unchecks the others', async () => {
    const user = userEvent.setup()
    renderPage('/boas-vindas?etapa=2')
    const freelance = await screen.findByRole('checkbox', {
      name: 'Freelance ou serviços extras',
    })
    await user.click(freelance)
    const none = screen.getByRole('checkbox', {
      name: 'Não, apenas minha renda principal',
    })
    await user.click(none)
    expect(freelance).not.toBeChecked()
    expect(none).toBeChecked()
    await user.click(freelance)
    expect(none).not.toBeChecked()

    await user.click(continueButton())
    expect(updateProfileAnswers).toHaveBeenCalledWith({
      activities: ['FREELANCE'],
    })
  })

  it('limits the dependents counter to 0..20', async () => {
    const user = userEvent.setup()
    vi.mocked(getProfileAnswers).mockResolvedValue(
      response({ household: 'ALONE', dependentsCount: 19 }),
    )
    renderPage('/boas-vindas?etapa=3')
    const more = await screen.findByRole('button', {
      name: 'Aumentar dependentes',
    })
    await user.click(more)
    expect(screen.getByText('20')).toBeInTheDocument()
    expect(more).toBeDisabled()

    vi.mocked(getProfileAnswers).mockResolvedValue(response())
  })

  it('starts the counter at 0 with minus disabled and saves the family', async () => {
    const user = userEvent.setup()
    renderPage('/boas-vindas?etapa=3')
    expect(
      await screen.findByRole('button', { name: 'Diminuir dependentes' }),
    ).toBeDisabled()
    await user.click(
      screen.getByRole('radio', { name: 'Casado(a) e divido contas' }),
    )
    await user.click(
      screen.getByRole('button', { name: 'Aumentar dependentes' }),
    )
    await user.click(continueButton())
    expect(updateProfileAnswers).toHaveBeenCalledWith({
      household: 'PARTNER_SHARED_BILLS',
      dependentsCount: 1,
    })
  })

  it('back arrow goes to the previous step, and on step 1 leaves to "/"', async () => {
    const user = userEvent.setup()
    renderPage('/boas-vindas?etapa=2')
    await user.click(await screen.findByRole('button', { name: 'Voltar' }))
    expect(screen.getByText('1 de 4')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Voltar' }))
    expect(screen.getByTestId('where')).toHaveTextContent('/')
  })

  it('keeps the saved answers when the step opens again', async () => {
    vi.mocked(getProfileAnswers).mockResolvedValue(
      response({ mainPriority: 'INVEST' }),
    )
    renderPage('/boas-vindas?etapa=4')
    expect(
      await screen.findByRole('radio', {
        name: 'Investir e multiplicar patrimônio',
      }),
    ).toBeChecked()
  })

  it('shows the save error and stays on the step', async () => {
    const user = userEvent.setup()
    vi.mocked(updateProfileAnswers).mockRejectedValue(new Error('down'))
    renderPage('/boas-vindas?etapa=4')
    await user.click(
      await screen.findByRole('radio', { name: 'Sair das dívidas e respirar' }),
    )
    await user.click(
      screen.getByRole('button', { name: /Ver meu diagnóstico/ }),
    )
    expect(
      await screen.findByText(
        'Não foi possível salvar suas respostas. Tente de novo.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByText('4 de 4')).toBeInTheDocument()
  })
})

describe('Diagnosis', () => {
  async function finish(reserve: Partial<ProfileAnswersResponse['reserve']>) {
    const user = userEvent.setup()
    vi.mocked(getProfileAnswers).mockResolvedValue(
      response({
        monthlyIncomeCents: 1035000,
        incomeRange: 'FROM_7500_TO_15000',
      }),
    )
    vi.mocked(updateProfileAnswers).mockResolvedValue(
      response(
        {
          monthlyIncomeCents: 1035000,
          incomeRange: 'FROM_7500_TO_15000',
          mainPriority: 'EMERGENCY_RESERVE',
        },
        reserve,
      ),
    )
    renderPage('/boas-vindas?etapa=4')
    await user.click(
      await screen.findByRole('radio', {
        name: 'Montar reserva de emergência',
      }),
    )
    await user.click(
      screen.getByRole('button', { name: /Ver meu diagnóstico/ }),
    )
    await screen.findByText('Perfil Concluído')
    return user
  }

  it('completes with the last step and shows income, ideal reserve and focus', async () => {
    await finish({ targetCents: 6210000, estimated: false })
    expect(updateProfileAnswers).toHaveBeenCalledWith({
      mainPriority: 'EMERGENCY_RESERVE',
      complete: true,
    })
    expect(screen.getByText('R$ 10.350,00')).toBeInTheDocument()
    expect(screen.getByText('R$ 62.100,00')).toBeInTheDocument()
    expect(screen.getByText('Reserva')).toBeInTheDocument()
    expect(screen.queryByText(/estimativa/)).not.toBeInTheDocument()
  })

  it('labels an estimated reserve', async () => {
    await finish({ targetCents: 6210000, estimated: true })
    expect(screen.getByText(/estimativa/)).toBeInTheDocument()
  })

  it('"Conectar banco agora" goes to /conexoes?conectar=1', async () => {
    const user = await finish({ targetCents: null })
    await user.click(
      screen.getByRole('button', { name: /Conectar banco agora/ }),
    )
    await waitFor(() =>
      expect(screen.getByTestId('where')).toHaveTextContent(
        '/conexoes?conectar=1',
      ),
    )
  })

  it('"Ir para o painel e conectar depois" goes to /', async () => {
    const user = await finish({ targetCents: null })
    await user.click(
      screen.getByRole('button', {
        name: 'Ir para o painel e conectar depois',
      }),
    )
    expect(screen.getByTestId('where')).toHaveTextContent('/')
  })
})
