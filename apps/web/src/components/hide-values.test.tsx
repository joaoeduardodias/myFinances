import { HIDDEN_MONEY } from '@myfinances/core'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import {
  HIDE_VALUES_STORAGE_KEY,
  HideValuesProvider,
  HideValuesToggle,
  useHideValues,
} from './hide-values'

function Probe() {
  const { hidden, money } = useHideValues()
  return <p data-hidden={String(hidden)}>{money(12345)}</p>
}

function renderApp() {
  return render(
    <HideValuesProvider>
      <HideValuesToggle />
      <Probe />
    </HideValuesProvider>,
  )
}

beforeEach(() => localStorage.clear())

describe('HideValues', () => {
  it('starts showing values', () => {
    renderApp()
    expect(screen.getByText(/123,45/)).toHaveAttribute('data-hidden', 'false')
  })

  it('toggle hides and persists in localStorage', async () => {
    renderApp()
    await userEvent.click(
      screen.getByRole('button', { name: 'Esconder valores' }),
    )
    expect(screen.getByText(HIDDEN_MONEY)).toBeInTheDocument()
    expect(localStorage.getItem(HIDE_VALUES_STORAGE_KEY)).toBe('true')
    expect(HIDE_VALUES_STORAGE_KEY).toBe('myfinances-hide-values')
  })

  it('restores the hidden state after a remount', () => {
    localStorage.setItem(HIDE_VALUES_STORAGE_KEY, 'true')
    renderApp()
    expect(screen.getByText(HIDDEN_MONEY)).toBeInTheDocument()
  })

  it('button has the label and pressed state for each state', async () => {
    renderApp()
    const show = screen.getByRole('button', { name: 'Esconder valores' })
    expect(show).toHaveAttribute('aria-pressed', 'false')
    await userEvent.click(show)
    const hide = screen.getByRole('button', { name: 'Mostrar valores' })
    expect(hide).toHaveAttribute('aria-pressed', 'true')
  })

  it('shows values without a provider', () => {
    render(<Probe />)
    expect(screen.getByText(/123,45/)).toBeInTheDocument()
  })
})
