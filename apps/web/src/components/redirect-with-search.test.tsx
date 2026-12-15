import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { describe, expect, it } from 'vitest'

import { RedirectWithSearch } from './redirect-with-search'

function Where() {
  const location = useLocation()
  return <p>{`${location.pathname}${location.search}`}</p>
}

describe('RedirectWithSearch', () => {
  it('moves to the new path keeping the query string', () => {
    render(
      <MemoryRouter initialEntries={['/analise?month=2026-11']}>
        <Routes>
          <Route
            path="/analise"
            element={<RedirectWithSearch to="/relatorio" />}
          />
          <Route path="/relatorio" element={<Where />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(screen.getByText('/relatorio?month=2026-11')).toBeInTheDocument()
  })
})
