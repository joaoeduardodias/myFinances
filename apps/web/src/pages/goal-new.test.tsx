import {
  arrivalText,
  formatBRL,
  monthsToTarget,
  requiredMonthly,
} from '@myfinances/core'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HTTPError } from 'ky'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { createGoal, listGoalSources, listGoals } from '@/http/goals'
import { CURRENT_MONTH, inMonths, sourcesFixture } from '@/test/goal-fixtures'

import { GoalNewPage } from './goal-new'

vi.mock('@/http/goals', () => ({
  createGoal: vi.fn(),
  listGoalSources: vi.fn(),
  listGoals: vi.fn(),
}))

function setup(
  freeSurplusCents: number | null = 158_000,
  entry = '/metas/nova',
) {
  vi.mocked(listGoals).mockResolvedValue({ goals: [], freeSurplusCents })
  vi.mocked(listGoalSources).mockResolvedValue(sourcesFixture)
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route path="/metas/nova" element={<GoalNewPage />} />
          <Route path="/metas/:id" element={<p>Detalhe da meta</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

async function fillBasics(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Nome da meta'), 'Viagem Japão')
  await user.selectOptions(screen.getByLabelText('Categoria'), 'TRAVEL')
  await user.type(screen.getByLabelText('Valor-alvo'), '32.000')
}

beforeEach(() => vi.clearAllMocks())

describe('GoalNewPage', () => {
  it('starts with the name and deadline from the onboarding goal', async () => {
    setup(158_000, '/metas/nova?nome=Quitar+o+carro&prazo=2027-12')
    expect(await screen.findByLabelText('Nome da meta')).toHaveValue(
      'Quitar o carro',
    )
    expect(screen.getByLabelText('Prazo')).toHaveValue('2027-12')
  })

  it('ignores an invalid deadline and cuts a long name to the goal limit', async () => {
    setup(158_000, `/metas/nova?nome=${'a'.repeat(500)}&prazo=2026-13`)
    expect(await screen.findByLabelText('Nome da meta')).toHaveValue(
      'a'.repeat(60),
    )
    expect(screen.getByLabelText('Prazo')).toHaveValue('')
  })

  it('creates a manual goal with the initial amount and opens it', async () => {
    const user = userEvent.setup()
    vi.mocked(createGoal).mockResolvedValue({ id: 'new-goal' })
    setup()

    await fillBasics(user)
    await user.type(screen.getByLabelText('Aporte por mês'), '950')
    await user.type(screen.getByLabelText('Quanto você já tem?'), '3.500')
    await user.click(screen.getByRole('button', { name: 'Criar meta' }))

    expect(await screen.findByText('Detalhe da meta')).toBeInTheDocument()
    expect(createGoal).toHaveBeenCalledWith({
      name: 'Viagem Japão',
      category: 'TRAVEL',
      targetCents: 3_200_000,
      deadlineMonth: null,
      monthlyCents: 95_000,
      annualRate: null,
      mode: 'MANUAL',
      initialCents: 350_000,
    })
  })

  it('simulates the arrival from the deposit and the deposit from the deadline, with viability', async () => {
    const user = userEvent.setup()
    setup()

    await fillBasics(user)
    await user.type(screen.getByLabelText('Aporte por mês'), '950')
    const months = monthsToTarget({
      savedCents: 0,
      targetCents: 3_200_000,
      monthlyCents: 95_000,
      annualRate: null,
    })
    const simulator = screen.getByRole('region', { name: 'Simulação' })
    expect(
      within(simulator).getByText(arrivalText(months, CURRENT_MONTH)),
    ).toBeInTheDocument()
    expect(
      within(simulator).getByText('Esse aporte usa 60% da sua sobra livre.'),
    ).toBeInTheDocument()

    await user.type(screen.getByLabelText('Prazo'), inMonths(20))
    const needed = requiredMonthly({
      savedCents: 0,
      targetCents: 3_200_000,
      annualRate: null,
      months: 20,
    })
    await user.click(
      within(simulator).getByRole('button', {
        name: `Usar ${formatBRL(needed)} por mês`,
      }),
    )
    expect(screen.getByLabelText('Aporte por mês')).toHaveValue('1600,00')
  })

  it('creates a linked goal from the chosen source; a source in another goal is disabled', async () => {
    const user = userEvent.setup()
    vi.mocked(createGoal).mockResolvedValue({ id: 'new-goal' })
    setup()

    await fillBasics(user)
    await user.click(screen.getByRole('radio', { name: 'Ligada à Pluggy' }))
    expect(
      screen.queryByLabelText('Quanto você já tem?'),
    ).not.toBeInTheDocument()
    const picker = await screen.findByRole('group', { name: 'Fontes da meta' })
    const [free, taken] = within(picker).getAllByRole('checkbox', {
      name: /CDB - NU FINANCEIRA/,
    })
    expect(taken).toBeDisabled()
    expect(
      within(picker).getByText(
        `${formatBRL(20_270)} · aplicado ${formatBRL(20_000)} · 100% do CDI · vence em 03/12/2028`,
      ),
    ).toBeInTheDocument()
    await user.click(free)
    await user.click(screen.getByRole('button', { name: 'Criar meta' }))

    expect(createGoal).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: 'LINKED',
        sources: [{ investmentId: 'inv1' }],
      }),
    )
  })

  it('shows field errors and the API conflict', async () => {
    const user = userEvent.setup()
    setup()

    await user.click(screen.getByRole('radio', { name: 'Ligada à Pluggy' }))
    await user.click(screen.getByRole('button', { name: 'Criar meta' }))
    expect(
      await screen.findByText('Informe o nome da meta.'),
    ).toBeInTheDocument()
    expect(screen.getByText('Escolha ao menos uma fonte.')).toBeInTheDocument()
    expect(createGoal).not.toHaveBeenCalled()

    vi.mocked(createGoal).mockRejectedValue(
      new HTTPError(
        new Response(
          JSON.stringify({ message: 'Essa fonte já está em outra meta.' }),
          { status: 409 },
        ),
        new Request('http://x/goals'),
        {} as never,
      ),
    )
    await fillBasics(user)
    await user.click(screen.getAllByRole('checkbox')[0])
    await user.click(screen.getByRole('button', { name: 'Criar meta' }))
    expect(
      await screen.findByText('Essa fonte já está em outra meta.'),
    ).toBeInTheDocument()
  })
})
