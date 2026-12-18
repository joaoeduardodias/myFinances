import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { Logo } from './logo'

describe('Logo', () => {
  it('shows the product name FINORA', () => {
    render(<Logo />)
    expect(screen.getByText('FINORA')).toBeInTheDocument()
  })
})
