import type {
  AppNotification,
  NotificationList,
} from '@myfinances/core/http/notifications'
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native'
import { router } from 'expo-router'
import { Alert } from 'react-native'

import { jsonResponse, restoreFetch, withFetch } from '@/test-utils/auth-app'
import { renderWithApi } from '@/test-utils/render-with-api'

import { NotificationsScreen } from './notifications-screen'

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
}))

afterEach(() => {
  restoreFetch()
  jest.restoreAllMocks()
  jest.clearAllMocks()
})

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

function serve(unreadCount: number, notifications: AppNotification[]) {
  const list: NotificationList = { unreadCount, notifications }
  return withFetch((path) => {
    if (path === '/notifications') return jsonResponse(200, list)
    return new Response(null, { status: 204 })
  })
}

describe('NotificationsScreen', () => {
  it('shows a loading indicator while the list loads', async () => {
    let finishList: (response: Response) => void = () => {}
    withFetch(
      () =>
        new Promise<Response>((resolve) => {
          finishList = resolve
        }),
    )
    await renderWithApi(<NotificationsScreen />)
    expect(screen.getByLabelText('Carregando')).toBeOnTheScreen()

    // Settles the request so no timer is left open after the test ends.
    await act(async () =>
      finishList(jsonResponse(200, { unreadCount: 0, notifications: [] })),
    )
    expect(await screen.findByText('Nenhum aviso por aqui.')).toBeOnTheScreen()
  })

  it('shows the sections and the critical notification once, featured', async () => {
    serve(1, [critical, warning, goal])
    await renderWithApi(<NotificationsScreen />)

    expect(await screen.findByText('Hoje')).toBeOnTheScreen()
    expect(screen.getByText('Ontem')).toBeOnTheScreen()
    expect(screen.getAllByText(critical.title)).toHaveLength(1)
    expect(screen.getByText(warning.title)).toBeOnTheScreen()
    expect(screen.getByText(goal.title)).toBeOnTheScreen()
  })

  it('shows the counts on the filters', async () => {
    serve(1, [critical, warning, goal])
    await renderWithApi(<NotificationsScreen />)

    expect(await screen.findByLabelText('Todas (3)')).toBeOnTheScreen()
    expect(screen.getByLabelText('Alertas (2)')).toBeOnTheScreen()
    expect(screen.getByLabelText('Metas (1)')).toBeOnTheScreen()
  })

  it('the Alertas filter hides goals', async () => {
    serve(1, [critical, warning, goal])
    await renderWithApi(<NotificationsScreen />)
    await screen.findByText(goal.title)

    await fireEvent.press(screen.getByLabelText('Alertas (2)'))

    expect(screen.queryByText(goal.title)).not.toBeOnTheScreen()
    expect(screen.getByText(warning.title)).toBeOnTheScreen()
  })

  it('the Metas filter hides the featured card', async () => {
    serve(1, [critical, warning, goal])
    await renderWithApi(<NotificationsScreen />)
    await screen.findByText(goal.title)

    await fireEvent.press(screen.getByLabelText('Metas (1)'))

    expect(screen.queryByText(critical.title)).not.toBeOnTheScreen()
    expect(screen.getByText(goal.title)).toBeOnTheScreen()
  })

  it('shows the Crítico, Atenção and Nova badges', async () => {
    serve(1, [critical, warning])
    await renderWithApi(<NotificationsScreen />)

    expect(await screen.findByText('Crítico')).toBeOnTheScreen()
    expect(screen.getByText('Atenção')).toBeOnTheScreen()
    expect(screen.getAllByText('Nova').length).toBeGreaterThan(0)
  })

  it('the action of a category notification goes to the planning screen', async () => {
    serve(0, [warning])
    await renderWithApi(<NotificationsScreen />)

    await fireEvent.press(await screen.findByLabelText('Ver limite'))

    expect(router.push).toHaveBeenCalledWith('/planning')
  })

  it('the action of a goal notification goes to the goals tab', async () => {
    serve(0, [goal])
    await renderWithApi(<NotificationsScreen />)

    await fireEvent.press(await screen.findByLabelText('Ver metas'))

    expect(router.push).toHaveBeenCalledWith('/goals')
  })

  it('Gerenciar limites goes to the planning screen', async () => {
    serve(0, [warning])
    await renderWithApi(<NotificationsScreen />)
    await screen.findByText(warning.title)

    await fireEvent.press(
      screen.getByRole('button', { name: 'Gerenciar limites' }),
    )

    expect(router.push).toHaveBeenCalledWith('/planning')
  })

  it('Voltar goes back', async () => {
    serve(0, [warning])
    await renderWithApi(<NotificationsScreen />)

    await fireEvent.press(screen.getByRole('button', { name: 'Voltar' }))

    expect(router.back).toHaveBeenCalled()
  })

  it('Marcar lidas calls the API once even when pressed twice', async () => {
    const stub = serve(1, [critical])
    await renderWithApi(<NotificationsScreen />)
    const button = await screen.findByRole('button', { name: 'Marcar lidas' })
    await waitFor(() => expect(button).toBeEnabled())
    // Keeps the request pending so the second press lands while it runs.
    let finishRead: (response: Response) => void = () => {}
    stub.setHandler((path) =>
      path === '/notifications/read'
        ? new Promise<Response>((resolve) => {
            finishRead = resolve
          })
        : jsonResponse(200, { unreadCount: 1, notifications: [critical] }),
    )

    await fireEvent.press(button)
    // The pending state reaches the screen on a later tick, so wait for it
    // before the second press instead of racing it.
    await waitFor(() => expect(button).toBeDisabled())
    await fireEvent.press(button)

    expect(
      stub.calls.filter((call) => call.path === '/notifications/read'),
    ).toHaveLength(1)

    // Settles the request so nothing is left pending after the test ends.
    await act(async () => finishRead(new Response(null, { status: 204 })))
    await waitFor(() => expect(button).toBeEnabled())
  })

  it('pull to refresh fetches the list again', async () => {
    const stub = serve(1, [critical])
    await renderWithApi(<NotificationsScreen />)
    await screen.findByText(critical.title)
    const listFetches = () =>
      stub.calls.filter((call) => call.path === '/notifications').length
    const before = listFetches()

    const refreshControl = screen.getByTestId('notifications-scroll').props
      .refreshControl
    await act(async () => refreshControl.props.onRefresh())

    expect(listFetches()).toBe(before + 1)
  })

  it('Marcar lidas is disabled without unread notifications', async () => {
    serve(0, [warning])
    await renderWithApi(<NotificationsScreen />)
    await screen.findByText(warning.title)

    expect(screen.getByRole('button', { name: 'Marcar lidas' })).toBeDisabled()
  })

  it('opening the screen does not mark anything as read', async () => {
    const stub = serve(1, [critical])
    await renderWithApi(<NotificationsScreen />)
    await screen.findByText(critical.title)

    expect(stub.calls.some((call) => call.path === '/notifications/read')).toBe(
      false,
    )
  })

  it('alerts when marking as read fails', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    const stub = serve(1, [critical])
    await renderWithApi(<NotificationsScreen />)
    const button = await screen.findByRole('button', { name: 'Marcar lidas' })
    await waitFor(() => expect(button).toBeEnabled())
    stub.setHandler((path) =>
      path === '/notifications/read'
        ? jsonResponse(500, { message: 'boom' })
        : jsonResponse(200, { unreadCount: 1, notifications: [critical] }),
    )

    await fireEvent.press(button)

    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith(
        'Avisos',
        'Não foi possível marcar os avisos como lidos.',
      ),
    )
  })

  it('an empty list shows the message', async () => {
    serve(0, [])
    await renderWithApi(<NotificationsScreen />)

    expect(await screen.findByText('Nenhum aviso por aqui.')).toBeOnTheScreen()
  })

  it('offers to retry when the request fails', async () => {
    const stub = withFetch(() => jsonResponse(500, { message: 'boom' }))
    await renderWithApi(<NotificationsScreen />)

    expect(
      await screen.findByText('Não foi possível carregar os avisos.'),
    ).toBeOnTheScreen()
    stub.setHandler(() =>
      jsonResponse(200, { unreadCount: 0, notifications: [warning] }),
    )
    await fireEvent.press(
      screen.getByRole('button', { name: 'Tentar novamente' }),
    )

    expect(await screen.findByText(warning.title)).toBeOnTheScreen()
  })
})
