import { describe, expect, it } from 'vitest'

import { transactionActions } from './transaction-actions'

type Input = Parameters<typeof transactionActions>[0]

function tx(
  overrides: Partial<Input> & { type?: 'BANK' | 'CREDIT' | 'WALLET' },
): Input {
  const { type = 'BANK', ...rest } = overrides
  return {
    amountCents: -1000,
    isTransfer: false,
    source: 'PLUGGY',
    account: { name: 'Conta', type },
    ...rest,
  }
}

describe('transactionActions', () => {
  it('allows everything but remove on a bank debit', () => {
    expect(transactionActions(tx({}))).toEqual({
      description: true,
      category: true,
      recurrence: true,
      necessity: true,
      transfer: true,
      remove: false,
    })
  })

  it('has no necessity on a bank credit', () => {
    expect(transactionActions(tx({ amountCents: 5000 }))).toEqual({
      description: true,
      category: true,
      recurrence: true,
      necessity: false,
      transfer: true,
      remove: false,
    })
  })

  it('only allows description and unmarking on a bank transfer', () => {
    expect(transactionActions(tx({ isTransfer: true }))).toEqual({
      description: true,
      category: false,
      recurrence: false,
      necessity: false,
      transfer: true,
      remove: false,
    })
  })

  it('blocks transfer marking on a card purchase', () => {
    const a = transactionActions(tx({ type: 'CREDIT' }))
    expect(a.transfer).toBe(false)
    expect(a.necessity).toBe(true)
    expect(a.category).toBe(true)
  })

  it('allows transfer marking on a card credit not yet marked', () => {
    const a = transactionActions(tx({ type: 'CREDIT', amountCents: 2000 }))
    expect(a.transfer).toBe(true)
    expect(a.necessity).toBe(false)
  })

  it('lets a card purchase already marked as transfer be unmarked', () => {
    const a = transactionActions(tx({ type: 'CREDIT', isTransfer: true }))
    expect(a.transfer).toBe(true)
  })

  it('lets a card bill payment (transfer) be unmarked', () => {
    const a = transactionActions(
      tx({ type: 'CREDIT', amountCents: 2000, isTransfer: true }),
    )
    expect(a.transfer).toBe(true)
    expect(a.category).toBe(false)
  })

  it('allows removing a manual wallet entry', () => {
    const a = transactionActions(tx({ type: 'WALLET', source: 'MANUAL' }))
    expect(a.remove).toBe(true)
    expect(a.transfer).toBe(true)
  })

  it('does not allow removing a system wallet credit', () => {
    const a = transactionActions(
      tx({ type: 'WALLET', source: 'SYSTEM', amountCents: 3000 }),
    )
    expect(a.remove).toBe(false)
    expect(a.necessity).toBe(false)
  })
})
