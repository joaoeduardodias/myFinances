import { cardGradientFor, formatBRL } from '@myfinances/core'
import { Nfc } from 'lucide-react'
import { BILL_STATUS_LABELS, type Bill, type CardAccount } from '@/http/cards'

/** Frente de um cartão físico: nome, final do número, fatura e ciclo. */
export function CreditCardFace({
  account,
  bill,
}: {
  account: CardAccount
  bill?: Bill
}) {
  const gradient = cardGradientFor(account.name)
  return (
    <div
      className="relative flex aspect-[86/54] w-full flex-col justify-between overflow-hidden rounded-2xl p-5 text-white shadow-lg"
      style={{
        backgroundImage: `linear-gradient(to bottom right, ${gradient.from}, ${gradient.to})`,
      }}
    >
      {/* Brilho diagonal, como o reflexo de um cartão plástico. */}
      <span
        aria-hidden
        className="pointer-events-none absolute -top-1/2 -right-1/4 size-full rounded-full bg-white/10 blur-2xl"
      />
      <div className="relative flex items-start justify-between gap-3">
        <span className="truncate text-lg font-semibold">{account.name}</span>
        <Nfc className="size-6 shrink-0 opacity-80" aria-hidden />
      </div>

      <div className="relative flex items-center gap-4">
        <span
          aria-hidden
          className="h-8 w-11 rounded-md bg-linear-to-br from-amber-200 to-amber-500 shadow-inner"
        />
        <span className="font-mono text-base tracking-widest tabular-nums">
          {`•••• ${account.number ?? '••••'}`}
        </span>
      </div>

      <div className="relative flex items-end justify-between gap-3">
        <div className="flex min-w-0 flex-col">
          <span className="text-xs uppercase">
            {bill
              ? `Fatura ${BILL_STATUS_LABELS[bill.status].toLowerCase()}`
              : 'Sem fatura'}
          </span>
          <span className="text-xl font-semibold tabular-nums">
            {bill ? formatBRL(bill.amountCents) : '—'}
          </span>
        </div>
        <span className="text-right text-xs">
          {`Fecha ${account.closingDay ?? '-'} · vence ${account.dueDay ?? '-'}`}
        </span>
      </div>
    </div>
  )
}
