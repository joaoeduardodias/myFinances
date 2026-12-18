import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HTTPError } from 'ky'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  type Connection,
  createConnection,
  createConnectToken,
  deleteConnection,
  listConnections,
  revokeConnection,
  syncConnection,
} from '@/http/connections'
import { syncAll } from '@/http/dashboard'
import { listTransactions, type TransactionsPage } from '@/http/transactions'

import { Connections } from './connections'

vi.mock('@/http/connections', () => ({
  listConnections: vi.fn(),
  createConnection: vi.fn(),
  createConnectToken: vi.fn(),
  syncConnection: vi.fn(),
  deleteConnection: vi.fn(),
  revokeConnection: vi.fn(),
}))
vi.mock('@/http/dashboard', () => ({ syncAll: vi.fn() }))
vi.mock('@/http/transactions', () => ({ listTransactions: vi.fn() }))
vi.mock('react-pluggy-connect', () => ({
  PluggyConnect: (props: {
    connectorIds: number[]
    updateItem?: string
    onSuccess: (data: { item: { id: string } }) => void
    onClose: () => void
  }) => (
    <div data-testid="pluggy-connect" data-update-item={props.updateItem}>
      {props.connectorIds.join(',')}
      <button
        type="button"
        onClick={() => props.onSuccess({ item: { id: UUID } })}
      >
        widget ok
      </button>
      <button type="button" onClick={props.onClose}>
        widget fechar
      </button>
    </div>
  ),
}))
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

const UUID = '3f2b8c1e-5d4a-4b7e-9c1d-2a6f8e0b4c3d'

function httpError(status: number, message: string) {
  return new HTTPError(
    new Response(JSON.stringify({ message }), { status }),
    new Request('http://x'),
    {} as never,
  )
}

const conn: Connection = {
  id: 'c1',
  connectorName: 'Nubank',
  status: 'UPDATED',
  consentExpiresAt: '2099-01-10T12:00:00.000Z',
  lastSyncedAt: '2026-10-21T12:00:00.000Z',
  lastError: null,
  accounts: [
    {
      id: 'a1',
      name: 'Conta Corrente Nubank',
      type: 'BANK',
      balanceCents: 150_050,
      creditLimitCents: null,
    },
    {
      id: 'a2',
      name: 'Cartão Crédito Nubank',
      type: 'CREDIT',
      balanceCents: 32_000,
      creditLimitCents: 500_000,
    },
  ],
}

const importedPage: TransactionsPage = {
  transactions: [
    {
      id: 't1',
      accountId: 'a1',
      date: '2026-12-10',
      description: 'MERCADO BOM PRECO',
      amountCents: -24_850,
      category: 'Mercado',
      isTransfer: false,
      source: 'PLUGGY',
      account: { name: 'Conta Corrente Nubank', type: 'BANK' },
      transferAccount: null,
      necessity: null,
      recurrenceId: null,
      installmentNumber: null,
      totalInstallments: null,
      descriptionLocked: false,
      categoryLocked: false,
    },
  ],
  page: 1,
  totalPages: 1,
  total: 42,
  totals: { incomeCents: 0, expenseCents: 24_850, netCents: -24_850 },
  days: [],
}

function renderPage(connections: Connection[] = [conn], entry = '/conexoes') {
  vi.mocked(listConnections).mockResolvedValue(connections)
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[entry]}>
        <Connections />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('Connections', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(createConnection).mockResolvedValue(conn)
    vi.mocked(syncConnection).mockResolvedValue(undefined)
    vi.mocked(deleteConnection).mockResolvedValue(undefined)
    vi.mocked(revokeConnection).mockResolvedValue(undefined)
    vi.mocked(syncAll).mockResolvedValue({ synced: 1 })
    vi.mocked(listTransactions).mockResolvedValue(importedPage)
  })

  it('shows the fixed instructions and warning', async () => {
    renderPage()
    expect(await screen.findByText('Nubank')).toBeInTheDocument()
    expect(
      screen.getByText('Conecte seus bancos em meu.pluggy.ai.'),
    ).toBeInTheDocument()
    expect(
      screen.getByText(
        'Clique em Conectar com Meu Pluggy e autorize o banco que quer trazer.',
      ),
    ).toBeInTheDocument()
    expect(
      screen.getByText('O Meu Pluggy permite até 5 conexões e só uso pessoal.'),
    ).toBeInTheDocument()
  })

  it('shows the last error under a label', async () => {
    renderPage([{ ...conn, lastError: 'Connection timed out' }])
    expect(await screen.findByText('Último erro:')).toBeInTheDocument()
    expect(screen.getByText('Connection timed out')).toBeInTheDocument()
  })

  it('shows the consent date in São Paulo', async () => {
    renderPage([{ ...conn, consentExpiresAt: '2099-01-10T02:00:00.000Z' }])
    expect(await screen.findByText(/\(09\/01\/2099\)$/)).toBeInTheDocument()
  })

  it('warns when consent expires in less than 30 days', async () => {
    const soon = new Date(Date.now() + 5 * 86_400_000).toISOString()
    renderPage([{ ...conn, consentExpiresAt: soon }])
    const text = await screen.findByText(/^Vence em 5 dias/)
    expect(text).toHaveClass('text-destructive')
  })

  it('does not warn when consent is far away', async () => {
    renderPage()
    const text = await screen.findByText(/\(10\/01\/2099\)$/)
    expect(text).not.toHaveClass('text-destructive')
  })

  it('opens Meu Pluggy and creates the connection with the returned item', async () => {
    vi.mocked(createConnectToken).mockResolvedValue({
      accessToken: 'tok',
      connectorId: 200,
    })
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Nubank')
    await user.click(
      screen.getByRole('button', { name: 'Conectar com Meu Pluggy' }),
    )
    expect(await screen.findByTestId('pluggy-connect')).toHaveTextContent('200')
    await user.click(screen.getByRole('button', { name: 'widget ok' }))
    await waitFor(() => expect(createConnection).toHaveBeenCalledWith(UUID))
    expect(screen.queryByTestId('pluggy-connect')).not.toBeInTheDocument()
  })

  it('opens Meu Pluggy once when coming from the onboarding (?conectar=1)', async () => {
    vi.mocked(createConnectToken).mockResolvedValue({
      accessToken: 'tok',
      connectorId: 200,
    })
    renderPage([conn], '/conexoes?conectar=1')
    expect(await screen.findByTestId('pluggy-connect')).toBeInTheDocument()
    expect(createConnectToken).toHaveBeenCalledTimes(1)
  })

  it('does not open Meu Pluggy by itself without ?conectar=1', async () => {
    renderPage()
    await screen.findByText('Nubank')
    expect(createConnectToken).not.toHaveBeenCalled()
  })

  it('closing Meu Pluggy creates nothing', async () => {
    vi.mocked(createConnectToken).mockResolvedValue({
      accessToken: 'tok',
      connectorId: 200,
    })
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Nubank')
    await user.click(
      screen.getByRole('button', { name: 'Conectar com Meu Pluggy' }),
    )
    await user.click(
      await screen.findByRole('button', { name: 'widget fechar' }),
    )
    expect(screen.queryByTestId('pluggy-connect')).not.toBeInTheDocument()
    expect(createConnection).not.toHaveBeenCalled()
  })

  it('shows an error when the connect token fails', async () => {
    vi.mocked(createConnectToken).mockRejectedValue(
      httpError(502, 'Pluggy fora'),
    )
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Nubank')
    await user.click(
      screen.getByRole('button', { name: 'Conectar com Meu Pluggy' }),
    )
    expect(await screen.findByText('Pluggy fora')).toBeInTheDocument()
  })

  it('rejects an itemId that is not a uuid without calling the API', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Nubank')
    await user.type(screen.getByLabelText('itemId'), 'abc')
    await user.click(screen.getByRole('button', { name: 'Adicionar' }))
    expect(await screen.findByText('itemId inválido')).toBeInTheDocument()
    expect(createConnection).not.toHaveBeenCalled()
  })

  it('creates a connection with a valid itemId', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Nubank')
    await user.type(screen.getByLabelText('itemId'), UUID)
    await user.click(screen.getByRole('button', { name: 'Adicionar' }))
    await waitFor(() => expect(createConnection).toHaveBeenCalledWith(UUID))
  })

  it('explains a 409', async () => {
    vi.mocked(createConnection).mockRejectedValue(httpError(409, 'dup'))
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Nubank')
    await user.type(screen.getByLabelText('itemId'), UUID)
    await user.click(screen.getByRole('button', { name: 'Adicionar' }))
    expect(
      await screen.findByText('Esta conexão já está cadastrada'),
    ).toBeInTheDocument()
  })

  it('shows the API message on a 400', async () => {
    vi.mocked(createConnection).mockRejectedValue(
      httpError(400, 'Item não encontrado na Pluggy'),
    )
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Nubank')
    await user.type(screen.getByLabelText('itemId'), UUID)
    await user.click(screen.getByRole('button', { name: 'Adicionar' }))
    expect(
      await screen.findByText('Item não encontrado na Pluggy'),
    ).toBeInTheDocument()
  })

  it('syncs a connection', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(
      await screen.findByRole('button', { name: 'Sincronizar Nubank' }),
    )
    await waitFor(() => expect(syncConnection).toHaveBeenCalledWith('c1'))
  })

  it('a sync refreshes the cached cards too', async () => {
    const user = userEvent.setup()
    vi.mocked(listConnections).mockResolvedValue([conn])
    vi.mocked(syncConnection).mockResolvedValue(undefined as never)
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    client.setQueryData(['cards'], { cards: [] })
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <Connections />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    await user.click(
      await screen.findByRole('button', { name: 'Sincronizar Nubank' }),
    )
    await waitFor(() =>
      expect(client.getQueryState(['cards'])?.isInvalidated).toBe(true),
    )
  })

  it('asks for confirmation before removing', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(
      await screen.findByRole('button', { name: 'Excluir dados de Nubank' }),
    )
    expect(deleteConnection).not.toHaveBeenCalled()
    const dialog = await screen.findByRole('alertdialog')
    // Remover apaga dados: o diálogo diz quais, e que não tem volta.
    expect(dialog).toHaveTextContent(
      'Isto apaga as contas deste banco, todas as transações delas, as faturas do cartão e as recorrentes dessas contas. Esta ação não pode ser desfeita.',
    )
    expect(dialog).toHaveTextContent('O acesso na Pluggy também é revogado.')
    await user.click(screen.getByRole('button', { name: 'Excluir dados' }))
    await waitFor(() => expect(deleteConnection).toHaveBeenCalledWith('c1'))
  })

  it('shows the accounts of each connection with balances', async () => {
    renderPage()
    expect(await screen.findByText('Conta Corrente Nubank')).toBeInTheDocument()
    expect(screen.getByText('Cartão Crédito Nubank')).toBeInTheDocument()
    const list = screen.getByRole('list', { name: 'Contas de Nubank' })
    expect(list).toHaveTextContent('R$ 1.500,50')
    expect(list).toHaveTextContent('Fatura R$ 320,00 · limite R$ 5.000,00')
  })

  it('sums the connections in the summary and syncs them all', async () => {
    const user = userEvent.setup()
    renderPage([
      conn,
      { ...conn, id: 'c2', connectorName: 'Caixa', accounts: [] },
    ])
    const summary = await screen.findByRole('region', { name: 'Resumo' })
    expect(summary).toHaveTextContent('2 instituições')
    expect(summary).toHaveTextContent('R$ 1.500,50')
    expect(summary).toHaveTextContent('R$ 320,00')
    await user.click(screen.getByRole('button', { name: 'Sincronizar tudo' }))
    await waitFor(() => expect(syncAll).toHaveBeenCalledWith(true))
  })

  it('renews the consent on the same item and syncs afterwards', async () => {
    vi.mocked(createConnectToken).mockResolvedValue({
      accessToken: 'tok',
      connectorId: 200,
      itemId: 'item-1',
    })
    const user = userEvent.setup()
    renderPage()
    await user.click(
      await screen.findByRole('button', {
        name: 'Renovar autorização de Nubank',
      }),
    )
    expect(createConnectToken).toHaveBeenCalledWith('c1')
    const widget = await screen.findByTestId('pluggy-connect')
    expect(widget).toHaveAttribute('data-update-item', 'item-1')
    await user.click(screen.getByRole('button', { name: 'widget ok' }))
    await waitFor(() => expect(syncConnection).toHaveBeenCalledWith('c1'))
    expect(createConnection).not.toHaveBeenCalled()
    expect(
      await screen.findByRole('dialog', { name: 'Autorização renovada' }),
    ).toBeInTheDocument()
  })

  it('closing the renew widget calls nothing', async () => {
    vi.mocked(createConnectToken).mockResolvedValue({
      accessToken: 'tok',
      connectorId: 200,
      itemId: 'item-1',
    })
    const user = userEvent.setup()
    renderPage()
    await user.click(
      await screen.findByRole('button', {
        name: 'Renovar autorização de Nubank',
      }),
    )
    await user.click(
      await screen.findByRole('button', { name: 'widget fechar' }),
    )
    expect(syncConnection).not.toHaveBeenCalled()
    expect(createConnection).not.toHaveBeenCalled()
  })

  it('revokes after confirming that the history stays', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(
      await screen.findByRole('button', { name: 'Revogar acesso de Nubank' }),
    )
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent(
      'O app deixa de receber dados deste banco. O que já foi importado continua no app.',
    )
    expect(revokeConnection).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Revogar acesso' }))
    await waitFor(() => expect(revokeConnection).toHaveBeenCalledWith('c1'))
  })

  it('shows the API message when revoking fails', async () => {
    const { toast } = await import('sonner')
    vi.mocked(revokeConnection).mockRejectedValue(
      httpError(502, 'Falha ao falar com a Pluggy. Tente de novo mais tarde.'),
    )
    const user = userEvent.setup()
    renderPage()
    await user.click(
      await screen.findByRole('button', { name: 'Revogar acesso de Nubank' }),
    )
    await user.click(
      await screen.findByRole('button', { name: 'Revogar acesso' }),
    )
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'Falha ao falar com a Pluggy. Tente de novo mais tarde.',
      ),
    )
  })

  it('a revoked connection keeps its data and only offers to delete it', async () => {
    renderPage([{ ...conn, status: 'REVOKED' }])
    expect(await screen.findByText('Acesso revogado')).toBeInTheDocument()
    expect(
      screen.getByText('Os dados importados continuam no app.'),
    ).toBeInTheDocument()
    expect(screen.getByText('Conta Corrente Nubank')).toBeInTheDocument()
    for (const name of [
      'Sincronizar Nubank',
      'Renovar autorização de Nubank',
      'Revogar acesso de Nubank',
    ]) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument()
    }
    expect(
      screen.getByRole('button', { name: 'Excluir dados de Nubank' }),
    ).toBeInTheDocument()
  })

  it('after adding shows what was imported', async () => {
    vi.mocked(createConnectToken).mockResolvedValue({
      accessToken: 'tok',
      connectorId: 200,
    })
    const user = userEvent.setup()
    renderPage()
    await user.click(
      await screen.findByRole('button', { name: 'Conectar com Meu Pluggy' }),
    )
    await user.click(await screen.findByRole('button', { name: 'widget ok' }))

    const dialog = await screen.findByRole('dialog', {
      name: 'Conexão concluída',
    })
    expect(dialog).toHaveTextContent('Conta Corrente Nubank')
    expect(dialog).toHaveTextContent('R$ 1.500,50')
    expect(
      await screen.findByText('42 transações importadas'),
    ).toBeInTheDocument()
    expect(dialog).toHaveTextContent('MERCADO BOM PRECO')
    expect(vi.mocked(listTransactions).mock.calls[0][0].accountIds).toEqual([
      'a1',
      'a2',
    ])
    expect(
      screen.getByRole('link', { name: 'Ver no Extrato' }),
    ).toHaveAttribute('href', expect.stringContaining('accountId=a1'))
  })

  it('the sync-complete panel explains when no account came yet', async () => {
    vi.mocked(createConnection).mockResolvedValue({
      ...conn,
      id: 'c9',
      connectorName: 'Caixa',
      accounts: [],
    })
    const user = userEvent.setup()
    renderPage()
    await user.type(await screen.findByLabelText('itemId'), UUID)
    await user.click(screen.getByRole('button', { name: 'Adicionar' }))
    expect(
      await screen.findByText(
        'Nenhuma conta chegou ainda. A Pluggy pode levar alguns minutos; depois use Sincronizar.',
      ),
    ).toBeInTheDocument()
    expect(listTransactions).not.toHaveBeenCalled()
  })

  it('explains what the connection can and cannot do', async () => {
    renderPage()
    await screen.findByText('Nubank')
    expect(
      screen.getByText(
        'Só leitura: o app nunca move dinheiro nem faz pagamentos.',
      ),
    ).toBeInTheDocument()
    expect(
      screen.getByText(
        'A senha do banco fica com a Pluggy e o banco; o app nunca a vê.',
      ),
    ).toBeInTheDocument()
  })
})
