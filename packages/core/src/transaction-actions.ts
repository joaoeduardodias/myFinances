import type { Transaction } from './http/transactions'

export interface TransactionActions {
  description: boolean
  category: boolean
  recurrence: boolean
  necessity: boolean
  transfer: boolean
  remove: boolean
}

/** Quais ações o detalhe da transação oferece. */
export function transactionActions(
  t: Pick<Transaction, 'amountCents' | 'isTransfer' | 'source' | 'account'>,
): TransactionActions {
  return {
    description: true,
    category: !t.isTransfer,
    recurrence: !t.isTransfer,
    necessity: t.amountCents < 0 && !t.isTransfer,
    // Compra no cartão não vira transferência; crédito do cartão (estorno, pagamento da fatura) pode ser marcado.
    transfer:
      !(t.account.type === 'CREDIT' && t.amountCents < 0) || t.isTransfer,
    remove: t.source === 'MANUAL',
  }
}
