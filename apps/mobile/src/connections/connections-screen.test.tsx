import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native'
import { router, useLocalSearchParams } from 'expo-router'

import { jsonResponse, restoreFetch, withFetch } from '@/test-utils/auth-app'
import { renderWithApi } from '@/test-utils/render-with-api'

import { ConnectionsScreen } from './connections-screen'

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), setParams: jest.fn() },
  useLocalSearchParams: jest.fn(() => ({})),
}))

// Pluggy's native widget is an external boundary: the mock exposes its callbacks.
jest.mock('react-native-pluggy-connect', () => {
  const { Pressable, Text, View } = require('react-native')
  return {
    PluggyConnect: (props: {
      updateItem?: string
      onSuccess: (data: { item: { id: string } }) => void
      onClose: () => void
    }) => (
      <View testID="pluggy-connect">
        <Text>{`widget ${props.updateItem ?? 'novo'}`}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="widget ok"
          onPress={() =>
            props.onSuccess({
              item: { id: '3f2b8c1e-5d4a-4b7e-9c1d-2a6f8e0b4c3d' },
            })
          }
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="widget fechar"
          onPress={props.onClose}
        />
      </View>
    ),
  }
})

afterEach(() => {
  restoreFetch()
  jest.clearAllMocks()
})

const ITEM_UUID = '3f2b8c1e-5d4a-4b7e-9c1d-2a6f8e0b4c3d'

const conn = {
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

const importedPage = {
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

type Call = { method: string; path: string; search: string }

function stub(
  connections: unknown[] = [conn],
  routes: Record<string, () => Response> = {},
) {
  const calls: Call[] = []
  const fetchStub = withFetch((path, search, method) => {
    calls.push({ method, path, search })
    const route = routes[`${method} ${path}`]
    if (route) return route()
    if (method === 'GET' && path === '/connections')
      return jsonResponse(200, { connections })
    if (path === '/connections/connect-token') {
      return jsonResponse(200, {
        accessToken: 'tok',
        connectorId: 200,
        itemId: 'item-1',
      })
    }
    if (method === 'POST' && path === '/connections')
      return jsonResponse(201, { connection: conn })
    if (method === 'GET' && path === '/transactions')
      return jsonResponse(200, importedPage)
    if (path === '/sync') return jsonResponse(200, { synced: 1 })
    if (method === 'POST' || method === 'DELETE')
      return new Response(null, { status: 204 })
    return jsonResponse(404, { message: 'not stubbed' })
  })
  return { calls, fetchStub }
}

const called = (calls: Call[], method: string, path: string) =>
  calls.some((c) => c.method === method && c.path === path)

describe('ConnectionsScreen', () => {
  it('shows each connection with its accounts, consent and the summary', async () => {
    stub([conn, { ...conn, id: 'c2', connectorName: 'Caixa', accounts: [] }])
    await renderWithApi(<ConnectionsScreen />)

    expect(await screen.findByText('Conta Corrente Nubank')).toBeOnTheScreen()
    const accounts = screen.getByLabelText('Contas de Nubank')
    expect(within(accounts).getByText('R$ 1.500,50')).toBeOnTheScreen()
    expect(
      within(accounts).getByText('Fatura R$ 320,00 · limite R$ 5.000,00'),
    ).toBeOnTheScreen()
    expect(screen.getAllByText(/\(10\/01\/2099\)$/)).toHaveLength(2)
    expect(screen.getByText('2 instituições')).toBeOnTheScreen()
  })

  it('syncs everything', async () => {
    const { calls } = stub()
    await renderWithApi(<ConnectionsScreen />)

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Sincronizar tudo' }),
    )

    await waitFor(() =>
      expect(
        calls.some((c) => c.path === '/sync' && c.search === '?force=true'),
      ).toBe(true),
    )
  })

  it('renews on the same item, syncs it and shows what came', async () => {
    const { calls, fetchStub } = stub()
    await renderWithApi(<ConnectionsScreen />)

    await fireEvent.press(
      await screen.findByRole('button', {
        name: 'Renovar autorização de Nubank',
      }),
    )

    expect(await screen.findByText('widget item-1')).toBeOnTheScreen()
    expect(
      fetchStub.calls.find((c) => c.path === '/connections/connect-token')
        ?.body,
    ).toEqual({ connectionId: 'c1' })
    await fireEvent.press(screen.getByRole('button', { name: 'widget ok' }))

    expect(await screen.findByText('Autorização renovada')).toBeOnTheScreen()
    expect(called(calls, 'POST', '/connections/c1/sync')).toBe(true)
    expect(called(calls, 'POST', '/connections')).toBe(false)
  })

  it('opens Meu Pluggy once when coming from the onboarding (?connect=1)', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ connect: '1' })
    const { calls } = stub()
    await renderWithApi(<ConnectionsScreen />)

    expect(await screen.findByTestId('pluggy-connect')).toBeOnTheScreen()
    expect(
      calls.filter((c) => c.path === '/connections/connect-token'),
    ).toHaveLength(1)
    jest.mocked(useLocalSearchParams).mockReturnValue({})
  })

  it('does not open Meu Pluggy by itself without ?connect=1', async () => {
    const { calls } = stub()
    await renderWithApi(<ConnectionsScreen />)

    await screen.findByText('Conta Corrente Nubank')
    expect(called(calls, 'POST', '/connections/connect-token')).toBe(false)
  })

  it('closing the widget calls nothing', async () => {
    const { calls } = stub()
    await renderWithApi(<ConnectionsScreen />)

    await fireEvent.press(
      await screen.findByRole('button', {
        name: 'Renovar autorização de Nubank',
      }),
    )
    await fireEvent.press(
      await screen.findByRole('button', { name: 'widget fechar' }),
    )

    expect(screen.queryByTestId('pluggy-connect')).not.toBeOnTheScreen()
    expect(called(calls, 'POST', '/connections/c1/sync')).toBe(false)
    expect(called(calls, 'POST', '/connections')).toBe(false)
  })

  it('revokes after saying the history stays', async () => {
    const { calls } = stub()
    await renderWithApi(<ConnectionsScreen />)

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Revogar acesso de Nubank' }),
    )
    expect(
      screen.getByText(
        'O app deixa de receber dados deste banco. O que já foi importado continua no app.',
      ),
    ).toBeOnTheScreen()
    expect(called(calls, 'POST', '/connections/c1/revoke')).toBe(false)

    await fireEvent.press(
      screen.getByRole('button', { name: 'Revogar acesso' }),
    )

    await waitFor(() =>
      expect(called(calls, 'POST', '/connections/c1/revoke')).toBe(true),
    )
  })

  it('shows the API message when revoking fails', async () => {
    stub([conn], {
      'POST /connections/c1/revoke': () =>
        jsonResponse(502, {
          message: 'Falha ao falar com a Pluggy. Tente de novo mais tarde.',
        }),
    })
    await renderWithApi(<ConnectionsScreen />)

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Revogar acesso de Nubank' }),
    )
    await fireEvent.press(
      screen.getByRole('button', { name: 'Revogar acesso' }),
    )

    expect(
      await screen.findByText(
        'Falha ao falar com a Pluggy. Tente de novo mais tarde.',
      ),
    ).toBeOnTheScreen()
  })

  it('deletes after confirming what is erased', async () => {
    const { calls } = stub()
    await renderWithApi(<ConnectionsScreen />)

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Excluir dados de Nubank' }),
    )
    expect(
      screen.getByText(
        'Isto apaga as contas deste banco, todas as transações delas, as faturas do cartão e as recorrentes dessas contas. Esta ação não pode ser desfeita. O acesso na Pluggy também é revogado.',
      ),
    ).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'Excluir dados' }))

    await waitFor(() =>
      expect(called(calls, 'DELETE', '/connections/c1')).toBe(true),
    )
  })

  it('a revoked connection keeps its data and only offers to delete', async () => {
    stub([{ ...conn, status: 'REVOKED' }])
    await renderWithApi(<ConnectionsScreen />)

    expect(await screen.findByText('Acesso revogado')).toBeOnTheScreen()
    expect(
      screen.getByText('Os dados importados continuam no app.'),
    ).toBeOnTheScreen()
    for (const name of [
      'Sincronizar Nubank',
      'Renovar autorização de Nubank',
      'Revogar acesso de Nubank',
    ]) {
      expect(screen.queryByRole('button', { name })).not.toBeOnTheScreen()
    }
    expect(
      screen.getByRole('button', { name: 'Excluir dados de Nubank' }),
    ).toBeOnTheScreen()
  })

  it('after connecting shows what was imported and opens the statement', async () => {
    const { calls, fetchStub } = stub([conn], {
      'POST /connections/connect-token': () =>
        jsonResponse(200, { accessToken: 'tok', connectorId: 200 }),
    })
    await renderWithApi(<ConnectionsScreen />)

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Conectar com Meu Pluggy' }),
    )
    expect(await screen.findByText('widget novo')).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'widget ok' }))

    expect(await screen.findByText('Conexão concluída')).toBeOnTheScreen()
    expect(
      fetchStub.calls.find(
        (c) => c.path === '/connections' && c.body !== undefined,
      )?.body,
    ).toEqual({ itemId: ITEM_UUID })
    expect(
      await screen.findByText('42 transações importadas'),
    ).toBeOnTheScreen()
    expect(screen.getByText('MERCADO BOM PRECO')).toBeOnTheScreen()
    const search = calls.find((c) => c.path === '/transactions')?.search ?? ''
    expect(new URLSearchParams(search).getAll('accountId')).toEqual([
      'a1',
      'a2',
    ])

    await fireEvent.press(
      screen.getByRole('button', { name: 'Ver no Extrato' }),
    )
    expect(router.push).toHaveBeenCalledWith(
      expect.stringMatching(/^\/statement\?.*accountId=a1/),
    )
  })

  it('explains when no account came yet', async () => {
    const { calls } = stub([conn], {
      'POST /connections': () =>
        jsonResponse(201, {
          connection: {
            ...conn,
            id: 'c9',
            connectorName: 'Caixa',
            accounts: [],
          },
        }),
    })
    await renderWithApi(<ConnectionsScreen />)

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Conectar com Meu Pluggy' }),
    )
    await fireEvent.press(
      await screen.findByRole('button', { name: 'widget ok' }),
    )

    expect(
      await screen.findByText(
        'Nenhuma conta chegou ainda. A Pluggy pode levar alguns minutos; depois use Sincronizar.',
      ),
    ).toBeOnTheScreen()
    expect(called(calls, 'GET', '/transactions')).toBe(false)
  })

  it('rejects an itemId that is not a uuid without calling the API', async () => {
    const { calls } = stub()
    await renderWithApi(<ConnectionsScreen />)

    await fireEvent.changeText(await screen.findByLabelText('itemId'), 'abc')
    await fireEvent.press(screen.getByRole('button', { name: 'Adicionar' }))

    expect(await screen.findByText('itemId inválido')).toBeOnTheScreen()
    expect(called(calls, 'POST', '/connections')).toBe(false)
  })

  it('adds by itemId and explains a 409', async () => {
    stub([conn], {
      'POST /connections': () => jsonResponse(409, { message: 'dup' }),
    })
    await renderWithApi(<ConnectionsScreen />)

    await fireEvent.changeText(
      await screen.findByLabelText('itemId'),
      ITEM_UUID,
    )
    await fireEvent.press(screen.getByRole('button', { name: 'Adicionar' }))

    expect(
      await screen.findByText('Esta conexão já está cadastrada'),
    ).toBeOnTheScreen()
  })

  it('pull to refresh refetches the connections', async () => {
    const { calls } = stub()
    await renderWithApi(<ConnectionsScreen />)
    await screen.findByText('Conta Corrente Nubank')
    const before = calls.filter((c) => c.path === '/connections').length

    const scroll = screen.getByTestId('connections-scroll')
    await act(async () => {
      await scroll.props.refreshControl.props.onRefresh()
    })

    expect(calls.filter((c) => c.path === '/connections').length).toBe(
      before + 1,
    )
  })

  it('goes back', async () => {
    stub()
    await renderWithApi(<ConnectionsScreen />)
    await fireEvent.press(await screen.findByRole('button', { name: 'Voltar' }))
    expect(router.back).toHaveBeenCalled()
  })

  it('explains what the connection can and cannot do', async () => {
    stub()
    await renderWithApi(<ConnectionsScreen />)
    const facts = await screen.findByLabelText('O que a conexão faz')
    expect(
      within(facts).getByText(
        'Só leitura: o app nunca move dinheiro nem faz pagamentos.',
      ),
    ).toBeOnTheScreen()
  })
})
