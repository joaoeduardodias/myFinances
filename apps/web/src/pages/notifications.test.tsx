import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  type AppNotification,
  getNotifications,
  markNotificationsRead,
} from '@/http/notifications'

import { NotificationsPage } from './notifications'

vi.mock('@/http/notifications', () => ({
  getNotifications: vi.fn(),
  markNotificationsRead: vi.fn(),
}))

const minutesAgo = (minutes: number) =>
  new Date(Date.now() - minutes * 60_000).toISOString()

const item = (over: Partial<AppNotification>): AppNotification => ({
  id: 'n1',
  kind: 'CATEGORY_WARNING',
  title: 'Mercado em 80%',
  body: 'Você usou 80% do limite.',
  createdAt: minutesAgo(5),
  read: true,
  ...over,
})

const critical = item({
  id: 'c1',
  kind: 'SPENDABLE_NEGATIVE',
  title: 'Você passou do que pode gastar',
  read: false,
})
const warning = item({ id: 'w1' })
const goal = item({
  id: 'g1',
  kind: 'GOAL_REMINDER',
  title: 'Hora de aportar na reserva',
  createdAt: minutesAgo(24 * 60),
})

function setup(unreadCount: number, notifications: AppNotification[]) {
  vi.mocked(getNotifications).mockResolvedValue({ unreadCount, notifications })
  vi.mocked(markNotificationsRead).mockResolvedValue()
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <NotificationsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => vi.clearAllMocks())

describe('NotificationsPage', () => {
  it('mostra seções Hoje e Ontem e o crítico em destaque uma vez só', async () => {
    setup(1, [critical, warning, goal])
    expect(await screen.findByRole('heading', { name: 'Hoje' })).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Ontem' })).toBeVisible()
    expect(screen.getAllByText(critical.title)).toHaveLength(1)
    expect(screen.getByText(warning.title)).toBeVisible()
    expect(screen.getByText(goal.title)).toBeVisible()
  })

  it('o filtro Alertas esconde metas e marca o botão como pressionado', async () => {
    setup(1, [critical, warning, goal])
    await screen.findByText(goal.title)
    await userEvent.click(screen.getByRole('button', { name: /^Alertas/ }))
    expect(screen.queryByText(goal.title)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Alertas/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByText(warning.title)).toBeVisible()
  })

  it('o filtro Metas esconde o destaque', async () => {
    setup(1, [critical, warning, goal])
    await screen.findByText(goal.title)
    await userEvent.click(screen.getByRole('button', { name: /^Metas/ }))
    expect(screen.queryByText(critical.title)).not.toBeInTheDocument()
    expect(screen.getByText(goal.title)).toBeVisible()
  })

  it('mostra as contagens nos filtros', async () => {
    setup(1, [critical, warning, goal])
    expect(
      await screen.findByRole('button', { name: 'Todas (3)' }),
    ).toBeVisible()
    expect(screen.getByRole('button', { name: 'Alertas (2)' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Metas (1)' })).toBeVisible()
  })

  it('a ação de um aviso de categoria leva a /planejamento', async () => {
    setup(0, [warning])
    const link = await screen.findByRole('link', { name: 'Ver limite' })
    expect(link).toHaveAttribute('href', '/planejamento')
  })

  it('mostra os selos Crítico, Atenção e Nova', async () => {
    setup(1, [critical, warning])
    const featured = (await screen.findByText(critical.title)).closest(
      'article',
    ) as HTMLElement
    expect(within(featured).getByText('Crítico')).toBeVisible()
    expect(screen.getByText('Atenção')).toBeVisible()
    expect(screen.getAllByText('Nova')).toHaveLength(1)
    expect(within(featured).getByText('Nova')).toBeVisible()
    const readCard = screen
      .getByText(warning.title)
      .closest('li') as HTMLElement
    expect(within(readCard).queryByText('Nova')).toBeNull()
  })

  it('Marcar lidas chama a API uma vez mesmo com clique duplo', async () => {
    setup(1, [critical])
    const button = await screen.findByRole('button', { name: 'Marcar lidas' })
    await waitFor(() => expect(button).toBeEnabled())
    // Keeps the request pending so the second click lands while it runs.
    vi.mocked(markNotificationsRead).mockReturnValue(new Promise(() => {}))
    await userEvent.dblClick(button)
    await waitFor(() => expect(button).toBeDisabled())
    expect(markNotificationsRead).toHaveBeenCalledTimes(1)
  })

  it('Marcar lidas fica desabilitado sem não lidas', async () => {
    setup(0, [warning])
    await screen.findByText(warning.title)
    expect(screen.getByRole('button', { name: 'Marcar lidas' })).toBeDisabled()
  })

  it('abrir a página não marca como lidas', async () => {
    setup(1, [critical])
    await screen.findByText(critical.title)
    expect(markNotificationsRead).not.toHaveBeenCalled()
  })

  it('lista vazia mostra a mensagem', async () => {
    setup(0, [])
    expect(await screen.findByText('Nenhum aviso por aqui.')).toBeVisible()
  })

  it('erro mostra mensagem e Tentar novamente busca de novo', async () => {
    vi.mocked(getNotifications).mockRejectedValueOnce(new Error('boom'))
    setup(0, [])
    expect(
      await screen.findByText('Não foi possível carregar os avisos.'),
    ).toBeVisible()
    vi.mocked(getNotifications).mockResolvedValue({
      unreadCount: 0,
      notifications: [warning],
    })
    await userEvent.click(
      screen.getByRole('button', { name: 'Tentar novamente' }),
    )
    expect(await screen.findByText(warning.title)).toBeVisible()
  })
})
