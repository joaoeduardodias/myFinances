import {
  arrivalText,
  formatBRL,
  goalScenarios,
  todayInSaoPaulo,
} from '@myfinances/core'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HTTPError } from 'ky'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  createContribution,
  deleteGoal,
  type GoalDetail,
  getGoal,
  listGoalSources,
  listGoals,
  updateGoal,
} from '@/http/goals'
import {
  CURRENT_MONTH,
  goalFixture,
  inMonths,
  sourcesFixture,
} from '@/test/goal-fixtures'

import { GoalDetailPage } from './goal-detail'

vi.mock('@/http/goals', () => ({
  getGoal: vi.fn(),
  listGoals: vi.fn(),
  listGoalSources: vi.fn(),
  updateGoal: vi.fn(),
  deleteGoal: vi.fn(),
  createContribution: vi.fn(),
  deleteContribution: vi.fn(),
}))
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

const manual = goalFixture({ deadlineMonth: inMonths(6) })

function setup(
  detail: Partial<GoalDetail> = {},
  freeSurplusCents: number | null = 20_000,
) {
  const value: GoalDetail = {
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
    ...detail,
  }
  vi.mocked(getGoal).mockResolvedValue(value)
  vi.mocked(listGoals).mockResolvedValue({
    goals: [value.goal],
    freeSurplusCents,
  })
  vi.mocked(listGoalSources).mockResolvedValue(sourcesFixture)
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/metas/g1']}>
        <Routes>
          <Route path="/metas/:id" element={<GoalDetailPage />} />
          <Route path="/metas" element={<p>Lista de metas</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return value
}

beforeEach(() => vi.clearAllMocks())

describe('GoalDetailPage', () => {
  it('shows saved, target, what is missing and the arrival', async () => {
    setup()
    expect(
      await screen.findByRole('heading', { name: 'Viagem Japão' }),
    ).toBeInTheDocument()
    const header = screen.getByRole('region', { name: 'Guardado' })
    expect(within(header).getByText(formatBRL(48_600))).toBeInTheDocument()
    expect(
      within(header).getByText(`de ${formatBRL(120_000)}`),
    ).toBeInTheDocument()
    expect(
      within(header).getByText(`Faltam ${formatBRL(71_400)}`),
    ).toBeInTheDocument()
    expect(within(header).getByText('Precisa de ajuste')).toBeInTheDocument()
  })

  it('offers the scenarios and saves the chosen deposit', async () => {
    const user = userEvent.setup()
    vi.mocked(updateGoal).mockResolvedValue(undefined)
    setup()

    const region = await screen.findByRole('region', { name: 'Cenários' })
    const [, b, c] = goalScenarios(manual, CURRENT_MONTH, 20_000)
    const scenarioB = within(region).getByRole('listitem', {
      name: 'Cenário B · No prazo',
    })
    expect(
      within(scenarioB).getByText(`${formatBRL(b.monthlyCents)}/mês`),
    ).toBeInTheDocument()
    expect(
      within(scenarioB).getByText(arrivalText(b.monthsLeft, CURRENT_MONTH)),
    ).toBeInTheDocument()
    expect(
      within(region).getByRole('listitem', {
        name: 'Cenário C · Com a sobra livre',
      }),
    ).toHaveTextContent(`${formatBRL(c.monthlyCents)}/mês`)
    await user.click(
      within(scenarioB).getByRole('button', { name: 'Usar este' }),
    )

    expect(updateGoal).toHaveBeenCalledWith('g1', {
      monthlyCents: b.monthlyCents,
    })
  })

  it('records a deposit showing before and after', async () => {
    const user = userEvent.setup()
    vi.mocked(createContribution).mockResolvedValue({ id: 'c3' })
    setup()

    await user.click(
      await screen.findByRole('button', { name: 'Aporte extra' }),
    )
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('Valor'), '12.000')
    expect(
      within(dialog).getByText('Depois: 100% · Meta alcançada'),
    ).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Registrar' }))

    expect(createContribution).toHaveBeenCalledWith('g1', {
      kind: 'DEPOSIT',
      amountCents: 1_200_000,
      date: todayInSaoPaulo(),
      note: null,
    })
  })

  it('shows the API message when a withdrawal passes the saved amount', async () => {
    const user = userEvent.setup()
    vi.mocked(createContribution).mockRejectedValue(
      new HTTPError(
        new Response(
          JSON.stringify({ message: 'O resgate passa do valor guardado.' }),
          { status: 400 },
        ),
        new Request('http://x'),
        {} as never,
      ),
    )
    setup()

    await user.click(
      await screen.findByRole('button', { name: 'Aporte extra' }),
    )
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('radio', { name: 'Resgate' }))
    await user.type(within(dialog).getByLabelText('Valor'), '999')
    await user.click(within(dialog).getByRole('button', { name: 'Registrar' }))

    expect(
      await within(dialog).findByText('O resgate passa do valor guardado.'),
    ).toBeInTheDocument()
  })

  it('a linked goal only simulates the extra deposit', async () => {
    const user = userEvent.setup()
    setup({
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
      snapshots: [{ month: CURRENT_MONTH, savedCents: 48_600 }],
    })

    const header = await screen.findByRole('region', { name: 'Guardado' })
    expect(
      within(header).getByText(`Aportes próprios ${formatBRL(40_000)}`),
    ).toBeInTheDocument()
    expect(
      within(header).getByText(`Rendimentos ${formatBRL(8_600)}`),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Aporte extra' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/Aqui você só simula/)).toBeInTheDocument()
    expect(
      within(dialog).queryByRole('button', { name: 'Registrar' }),
    ).not.toBeInTheDocument()
  })

  it('warns when the sources left Pluggy', async () => {
    setup({
      goal: goalFixture({
        mode: 'LINKED',
        sourcesMissing: true,
        savedCents: 0,
      }),
      contributions: [],
    })
    expect(
      await screen.findByText(
        'As fontes desta meta saíram da Pluggy. Ligue de novo.',
        { selector: '[role="alert"] *, [role="alert"]' },
      ),
    ).toBeInTheDocument()
  })

  it('pauses, and deletes only after confirming', async () => {
    const user = userEvent.setup()
    vi.mocked(updateGoal).mockResolvedValue(undefined)
    vi.mocked(deleteGoal).mockResolvedValue(undefined)
    setup()

    await user.click(await screen.findByRole('button', { name: 'Pausar' }))
    expect(updateGoal).toHaveBeenCalledWith('g1', { status: 'PAUSED' })

    await user.click(screen.getByRole('button', { name: 'Excluir' }))
    expect(deleteGoal).not.toHaveBeenCalled()
    await user.click(
      await screen.findByRole('button', { name: 'Excluir meta' }),
    )
    expect(deleteGoal).toHaveBeenCalledWith('g1')
    expect(await screen.findByText('Lista de metas')).toBeInTheDocument()
  })

  it('does not reload the deleted goal before leaving', async () => {
    const user = userEvent.setup()
    vi.mocked(deleteGoal).mockResolvedValue(undefined)
    setup()

    await user.click(await screen.findByRole('button', { name: 'Excluir' }))
    await user.click(
      await screen.findByRole('button', { name: 'Excluir meta' }),
    )

    expect(await screen.findByText('Lista de metas')).toBeInTheDocument()
    expect(getGoal).toHaveBeenCalledTimes(1)
  })

  it('asks for a valid date when the date is cleared', async () => {
    const user = userEvent.setup()
    setup()

    await user.click(
      await screen.findByRole('button', { name: 'Aporte extra' }),
    )
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('Valor'), '100')
    await user.clear(within(dialog).getByLabelText('Data'))
    await user.click(within(dialog).getByRole('button', { name: 'Registrar' }))

    expect(
      within(dialog).getByText('Informe uma data válida.'),
    ).toBeInTheDocument()
    expect(createContribution).not.toHaveBeenCalled()
  })

  it('lists the contributions in a sortable table', async () => {
    const user = userEvent.setup()
    setup()

    const table = await screen.findByRole('table', { name: 'Aportes' })
    const amounts = () =>
      within(table)
        .getAllByRole('row')
        .slice(1)
        .map((r) => within(r).getAllByRole('cell')[2].textContent)
    expect(amounts()).toEqual([formatBRL(8_600), formatBRL(40_000)])
    await user.click(within(table).getByRole('button', { name: 'Valor' }))
    expect(amounts()).toEqual([formatBRL(8_600), formatBRL(40_000)])
    await user.click(within(table).getByRole('button', { name: 'Valor' }))
    expect(amounts()).toEqual([formatBRL(40_000), formatBRL(8_600)])
  })

  it('shows an error when the goal does not load', async () => {
    vi.mocked(getGoal).mockRejectedValue(new Error('404'))
    vi.mocked(listGoals).mockResolvedValue({
      goals: [],
      freeSurplusCents: null,
    })
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/metas/g1']}>
          <Routes>
            <Route path="/metas/:id" element={<GoalDetailPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    )
    expect(
      await screen.findByText('Não foi possível carregar a meta.'),
    ).toBeInTheDocument()
  })
})
