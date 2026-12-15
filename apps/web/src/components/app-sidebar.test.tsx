import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'

import { SidebarProvider } from '@/components/ui/sidebar'

import { AppSidebar } from './app-sidebar'

vi.mock('@/auth/auth-context', () => ({
  useAuth: () => ({ user: { name: 'João' }, signOut: vi.fn() }),
}))

function renderAt(pathname: string) {
  return render(
    <MemoryRouter initialEntries={[pathname]}>
      <SidebarProvider>
        <AppSidebar />
      </SidebarProvider>
    </MemoryRouter>,
  )
}

describe('AppSidebar', () => {
  it('lists the five FINORA sections and the "Mais" group in order', () => {
    renderAt('/')
    const nav = screen.getByRole('navigation', { name: 'Navegação' })
    const labels = within(nav)
      .getAllByRole('link')
      .map((link) => link.textContent)
    expect(labels).toEqual([
      'Início',
      'Extrato',
      'Consultor',
      'Metas',
      'Perfil',
      'Relatório',
      'Patrimônio',
      'Planejamento',
      'Cartões',
      'Recorrentes',
      'Holerites',
      'Conexões',
    ])
    expect(within(nav).getByText('Mais')).toBeInTheDocument()
  })

  it('marks Extrato as active on /transacoes', () => {
    renderAt('/transacoes')
    expect(screen.getByRole('link', { name: 'Extrato' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(screen.getByRole('link', { name: 'Início' })).not.toHaveAttribute(
      'aria-current',
    )
  })
})
