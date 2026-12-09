import type { Transaction } from '@/http/transactions'

export function amountClass(t: Transaction) {
  // A transfer only moves money between accounts: it is neither spending nor income.
  if (t.isTransfer) return 'text-muted-foreground'
  return t.amountCents < 0 ? 'text-destructive' : 'text-income'
}

/** "Nubank → Caixa" in the direction of the money; without a pair, the bank text. */
export function transferRoute(t: Transaction) {
  if (!t.transferAccount) return t.description
  return t.amountCents < 0
    ? `${t.account.name} → ${t.transferAccount}`
    : `${t.transferAccount} → ${t.account.name}`
}
