import { HIDDEN_MONEY } from '@myfinances/core'
import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'

import type { FlowMonth } from '@/http/dashboard'

import { HIDE_VALUES_STORAGE_KEY, HideValuesProvider } from './hide-values'
import { FlowChart, formatAxisTick } from './monthly-flow'

const flow: FlowMonth[] = [
  {
    month: '2026-10',
    creditCents: 500000,
    debitCents: 200000,
    cardCents: 1000,
  },
  {
    month: '2026-11',
    creditCents: 600000,
    debitCents: 300000,
    cardCents: 2000,
  },
]

beforeEach(() => localStorage.clear())

describe('formatAxisTick', () => {
  it('masks the tick when hidden and compacts otherwise', () => {
    expect(formatAxisTick(500000, true)).toBe(HIDDEN_MONEY)
    expect(formatAxisTick(500000, false)).toMatch(/5/)
  })
})

describe('FlowChart with hidden values', () => {
  it('masks totals and the accessible description', () => {
    localStorage.setItem(HIDE_VALUES_STORAGE_KEY, 'true')
    const { container } = render(
      <HideValuesProvider>
        <FlowChart flow={flow} />
      </HideValuesProvider>,
    )
    expect(screen.getAllByText(HIDDEN_MONEY).length).toBeGreaterThan(0)
    expect(container.textContent).not.toMatch(/\d,\d\d/)
    expect(screen.getByRole('img').getAttribute('aria-label')).not.toMatch(
      /\d,\d\d/,
    )
  })
})
