import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ThemeProvider } from '@/components/theme-provider'

import { Profile } from './profile'

const signOut = vi.fn()

vi.mock('@/auth/auth-context', () => ({
  useAuth: () => ({ user: { name: 'João' }, signOut }),
}))

function setup() {
  return render(
    <MemoryRouter>
      <ThemeProvider>
        <Profile />
      </ThemeProvider>
    </MemoryRouter>,
  )
}

describe('Profile', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    document.documentElement.classList.remove('dark')
  })

  it('changes the theme to light', async () => {
    setup()
    expect(document.documentElement).toHaveClass('dark')
    await userEvent.click(screen.getByRole('radio', { name: 'Claro' }))
    expect(document.documentElement).not.toHaveClass('dark')
    expect(screen.getByRole('radio', { name: 'Claro' })).toBeChecked()
  })

  it('reopens the onboarding answers', () => {
    setup()
    expect(
      screen.getByRole('link', { name: 'Suas respostas' }),
    ).toHaveAttribute('href', '/boas-vindas')
  })

  it('signs out', async () => {
    setup()
    await userEvent.click(screen.getByRole('button', { name: 'Sair' }))
    expect(signOut).toHaveBeenCalledTimes(1)
  })

  it('links to every "Mais" page', () => {
    setup()
    const expected: Record<string, string> = {
      Relatório: '/relatorio',
      Patrimônio: '/patrimonio',
      Planejamento: '/planejamento',
      Cartões: '/cartoes',
      Recorrentes: '/recorrentes',
      Holerites: '/holerites',
      Conexões: '/conexoes',
    }
    for (const [name, href] of Object.entries(expected)) {
      expect(screen.getByRole('link', { name })).toHaveAttribute('href', href)
    }
  })
})
