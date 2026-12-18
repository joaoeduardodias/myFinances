import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { describe, expect, it } from 'vitest'

import { Welcome } from './welcome'

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>
}

function renderWelcome() {
  render(
    <MemoryRouter initialEntries={['/comecar']}>
      <Routes>
        <Route path="/comecar" element={<Welcome />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('Welcome', () => {
  it('shows the FINORA welcome copy and Fino', () => {
    renderWelcome()
    expect(screen.getByText('FINORA')).toBeInTheDocument()
    expect(screen.getByText('Consultor IA')).toBeInTheDocument()
    expect(
      screen.getByText(
        'Oi! Eu sou o Fino. Em 4 perguntas rápidas vou conhecer sua realidade e montar seu plano!',
      ),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', {
        name: 'Sua vida financeira no piloto automático',
      }),
    ).toBeInTheDocument()
    expect(
      screen.getByText(
        'Orientação personalizada para sua renda, sua família e seus objetivos.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByAltText('Fino, mascote do FINORA')).toBeInTheDocument()
  })

  it('"Começar agora" opens the sign up', async () => {
    renderWelcome()
    await userEvent.click(screen.getByRole('link', { name: /Começar agora/ }))
    expect(screen.getByTestId('where')).toHaveTextContent('/register')
  })

  it('"Já tenho uma conta" opens the login', async () => {
    renderWelcome()
    await userEvent.click(
      screen.getByRole('link', { name: 'Já tenho uma conta' }),
    )
    expect(screen.getByTestId('where')).toHaveTextContent('/login')
  })
})
