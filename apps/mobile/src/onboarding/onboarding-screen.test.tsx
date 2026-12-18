import {
  EMPTY_ONBOARDING_ANSWERS,
  GEMINI_NOTICE,
  type OnboardingAnswers,
} from '@myfinances/core'
import type { ProfileAnswersResponse } from '@myfinances/core/http/profile'
import { fireEvent, screen } from '@testing-library/react-native'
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

function stub(
  saved = response(),
  afterSave: (body: unknown) => ProfileAnswersResponse = (body) =>
    response(body as Partial<OnboardingAnswers>),
  failSave = false,
) {
  const api = withFetch((path, _search, method) => {
    if (path !== '/profile/answers') return jsonResponse(404, {})
    if (method === 'GET') return jsonResponse(200, saved)
    if (failSave) return jsonResponse(500, {})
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

const continueButton = () => screen.getByRole('button', { name: 'Continuar' })

describe('OnboardingScreen', () => {
  it('starts at "1 de 4" with Continuar disabled and the Gemini notice', async () => {
    stub()
    await openAt()
    expect(
      await screen.findByRole('header', { name: 'Quanto você ganha por mês?' }),
    ).toBeOnTheScreen()
    expect(screen.getByText('1 de 4')).toBeOnTheScreen()
    expect(continueButton()).toBeDisabled()
    expect(screen.getByText(GEMINI_NOTICE)).toBeOnTheScreen()
    expect(screen.getByLabelText('Fino, mascote do FINORA')).toBeOnTheScreen()
  })

  it('typing 10.350,00 selects "De R$ 7.500 a R$ 15.000" and saves both', async () => {
    const api = stub()
    await openAt()
    await fireEvent.changeText(
      await screen.findByLabelText('Renda mensal em reais'),
      '10.350,00',
    )
    expect(
      screen.getByRole('radio', { name: 'De R$ 7.500 a R$ 15.000' }),
    ).toBeChecked()
    await fireEvent.press(continueButton())
    expect(await screen.findByText('2 de 4')).toBeOnTheScreen()
    expect(patches(api)).toEqual([
      { monthlyIncomeCents: 1035000, incomeRange: 'FROM_7500_TO_15000' },
    ])
  })

  it('picking a range that does not fit the typed income clears the typed value', async () => {
    const api = stub()
    await openAt()
    await fireEvent.changeText(
      await screen.findByLabelText('Renda mensal em reais'),
      '10.350,00',
    )
    await fireEvent.press(screen.getByRole('radio', { name: 'Até R$ 3.500' }))
    expect(screen.getByLabelText('Renda mensal em reais')).toHaveDisplayValue(
      '',
    )
    await fireEvent.press(continueButton())
    await screen.findByText('2 de 4')
    expect(patches(api)).toEqual([
      { monthlyIncomeCents: null, incomeRange: 'UP_TO_3500' },
    ])
  })

  it('shows an error for an invalid income and stays on the step', async () => {
    const api = stub()
    await openAt()
    await fireEvent.press(
      await screen.findByRole('radio', { name: 'Até R$ 3.500' }),
    )
    await fireEvent.changeText(
      screen.getByLabelText('Renda mensal em reais'),
      'abc',
    )
    await fireEvent.press(continueButton())
    expect(
      screen.getByText('Informe um valor válido, como 4.500,00.'),
    ).toBeOnTheScreen()
    expect(patches(api)).toEqual([])
    expect(screen.getByText('1 de 4')).toBeOnTheScreen()
  })

  it('saves only the activities and "none" unchecks the others', async () => {
    const api = stub()
    await openAt('2')
    await fireEvent.press(
      await screen.findByRole('checkbox', {
        name: 'Freelance ou serviços extras',
      }),
    )
    await fireEvent.press(
      screen.getByRole('checkbox', {
        name: 'Não, apenas minha renda principal',
      }),
    )
    expect(
      screen.getByRole('checkbox', { name: 'Freelance ou serviços extras' }),
    ).not.toBeChecked()
    await fireEvent.press(
      screen.getByRole('checkbox', { name: 'Freelance ou serviços extras' }),
    )
    expect(
      screen.getByRole('checkbox', {
        name: 'Não, apenas minha renda principal',
      }),
    ).not.toBeChecked()
    await fireEvent.press(continueButton())
    await screen.findByText('3 de 4')
    expect(patches(api)).toEqual([{ activities: ['FREELANCE'] }])
  })

  it('limits the dependents counter to 0..20 and saves the family', async () => {
    const api = stub(response({ household: 'ALONE', dependentsCount: 19 }))
    await openAt('3')
    const more = await screen.findByRole('button', {
      name: 'Aumentar dependentes',
    })
    await fireEvent.press(more)
    expect(screen.getByText('20')).toBeOnTheScreen()
    expect(more).toBeDisabled()
    await fireEvent.press(continueButton())
    await screen.findByText('4 de 4')
    expect(patches(api)).toEqual([{ household: 'ALONE', dependentsCount: 20 }])
  })

  it('starts the counter at 0 with minus disabled', async () => {
    stub()
    await openAt('3')
    expect(
      await screen.findByRole('button', { name: 'Diminuir dependentes' }),
    ).toBeDisabled()
    expect(screen.getByText('0')).toBeOnTheScreen()
  })

  it('back arrow goes to the previous step, and on step 1 leaves to Início', async () => {
    stub()
    await openAt('2')
    await fireEvent.press(await screen.findByRole('button', { name: 'Voltar' }))
    expect(screen.getByText('1 de 4')).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'Voltar' }))
    expect(router.replace).toHaveBeenCalledWith('/')
  })

  it('keeps the saved answers when the step opens again', async () => {
    stub(response({ mainPriority: 'INVEST' }))
    await openAt('4')
    expect(
      await screen.findByRole('radio', {
        name: 'Investir e multiplicar patrimônio',
      }),
    ).toBeChecked()
  })

  it('shows the save error and stays on the step', async () => {
    stub(response(), undefined, true)
    await openAt('4')
    await fireEvent.press(
      await screen.findByRole('radio', { name: 'Sair das dívidas e respirar' }),
    )
    await fireEvent.press(
      screen.getByRole('button', { name: 'Ver meu diagnóstico' }),
    )
    expect(
      await screen.findByText(
        'Não foi possível salvar suas respostas. Tente de novo.',
      ),
    ).toBeOnTheScreen()
    expect(screen.getByText('4 de 4')).toBeOnTheScreen()
  })
})

describe('Diagnosis', () => {
  async function finish(reserve: Partial<ProfileAnswersResponse['reserve']>) {
    const income = {
      monthlyIncomeCents: 1035000,
      incomeRange: 'FROM_7500_TO_15000',
    } as const
    const api = stub(response(income), (body) =>
      response({ ...income, ...(body as object) }, reserve),
    )
    await openAt('4')
    await fireEvent.press(
      await screen.findByRole('radio', {
        name: 'Montar reserva de emergência',
      }),
    )
    await fireEvent.press(
      screen.getByRole('button', { name: 'Ver meu diagnóstico' }),
    )
    await screen.findByText('Perfil Concluído')
    return api
  }

  it('completes with the last step and shows income, ideal reserve and focus', async () => {
    const api = await finish({ targetCents: 6210000 })
    expect(patches(api)).toEqual([
      { mainPriority: 'EMERGENCY_RESERVE', complete: true },
    ])
    expect(screen.getByText('R$ 10.350,00')).toBeOnTheScreen()
    expect(screen.getByText('R$ 62.100,00')).toBeOnTheScreen()
    expect(screen.getByText('Reserva')).toBeOnTheScreen()
    expect(screen.queryByText(/estimativa/)).toBeNull()
  })

  it('labels an estimated reserve', async () => {
    await finish({ targetCents: 6210000, estimated: true })
    expect(screen.getByText(/estimativa/)).toBeOnTheScreen()
  })

  it('"Conectar banco agora" opens Conexões over Início, so Voltar has somewhere to go', async () => {
    await finish({ targetCents: null })
    await fireEvent.press(
      screen.getByRole('button', { name: 'Conectar banco agora' }),
    )
    expect(router.replace).toHaveBeenCalledWith('/')
    expect(router.push).toHaveBeenCalledWith('/connections?connect=1')
    expect(
      jest.mocked(router.replace).mock.invocationCallOrder[0],
    ).toBeLessThan(jest.mocked(router.push).mock.invocationCallOrder[0])
  })

  it('"Ir para o painel e conectar depois" goes to Início', async () => {
    await finish({ targetCents: null })
    await fireEvent.press(
      screen.getByRole('button', {
        name: 'Ir para o painel e conectar depois',
      }),
    )
    expect(router.replace).toHaveBeenCalledWith('/')
  })
})
