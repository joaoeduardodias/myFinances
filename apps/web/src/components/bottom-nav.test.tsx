import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'

import { BottomNav } from './bottom-nav'

const originalWidth = window.innerWidth

function setViewport(width: number) {
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    value: width,
  })
}

function renderNav() {
  return render(
    <MemoryRouter initialEntries={['/consultor']}>
      <BottomNav />
    </MemoryRouter>,
  )
}

afterEach(() => setViewport(originalWidth))

describe('BottomNav', () => {
  it('renders the five sections when the viewport is mobile', () => {
    setViewport(390)
    renderNav()
    const nav = screen.getByRole('navigation', { name: 'Navegação principal' })
    expect(
      within(nav)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Início', 'Extrato', 'Consultor', 'Metas', 'Perfil'])
    expect(
      within(nav).getByRole('link', { name: 'Consultor' }),
    ).toHaveAttribute('aria-current', 'page')
  })

  it('is not rendered on desktop', () => {
    setViewport(1024)
    renderNav()
    expect(
      screen.queryByRole('navigation', { name: 'Navegação principal' }),
    ).not.toBeInTheDocument()
  })
})
