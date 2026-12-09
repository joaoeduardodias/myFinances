import {
  parseStatementFilters,
  statementFiltersToParams,
} from '@myfinances/core'
import { CreditCard, Landmark, Wallet } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useHideValues } from '@/components/hide-values'
import { Card } from '@/components/ui/card'
import type { BankGroup, CardsSummary, Dashboard } from '@/http/dashboard'

export const rowLink =
  'hover:bg-muted/50 focus-visible:ring-ring flex gap-3 transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset'

export const sectionLabel =
  'text-muted-foreground flex items-center gap-2 text-xs font-semibold tracking-wider uppercase'

const cardLink =
  'bg-muted/40 hover:bg-muted focus-visible:ring-ring flex w-56 shrink-0 snap-start flex-col gap-3 rounded-lg border p-4 transition-colors duration-200 outline-none focus-visible:ring-2'

function balanceClass(cents: number) {
  return cents < 0 ? 'text-destructive' : 'text-income'
}

/** On a card, positive is what is owed (red, even when zero); negative is credit in favour. */
function cardBalanceClass(cents: number) {
  return cents < 0 ? 'text-income' : 'text-destructive'
}

function statementHref(accountIds: string[], today: Dashboard['today']) {
  const filters = {
    ...parseStatementFilters(new URLSearchParams(), today),
    accountIds,
  }
  return `/transacoes?${statementFiltersToParams(filters, today)}`
}

/** Bank logo; without a URL, or if the image fails to load, the generic icon. */
function InstitutionLogo({ group }: { group: BankGroup }) {
  const [failed, setFailed] = useState(false)
  const Icon = group.kind === 'WALLET' ? Wallet : Landmark
  return (
    <span className="bg-background flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full">
      {group.logoUrl && !failed ? (
        <img
          src={group.logoUrl}
          alt=""
          className="size-6 object-contain"
          onError={() => setFailed(true)}
        />
      ) : (
        <Icon className="text-muted-foreground size-4" aria-hidden />
      )}
    </span>
  )
}

function BankCard({
  group,
  today,
}: {
  group: BankGroup
  today: Dashboard['today']
}) {
  const { money } = useHideValues()
  const count = group.accounts.length
  return (
    <Link
      to={statementHref(
        group.accounts.map((account) => account.id),
        today,
      )}
      className={cardLink}
    >
      <InstitutionLogo group={group} />
      <span className="min-w-0">
        <span className="block truncate font-medium">{group.name}</span>
        <span className="text-muted-foreground block text-xs">
          {`${count} ${count === 1 ? 'conta' : 'contas'}`}
        </span>
      </span>
      <span
        className={`text-lg font-semibold tabular-nums ${balanceClass(group.balanceCents)}`}
      >
        {money(group.balanceCents)}
      </span>
    </Link>
  )
}

function CreditCardLink({
  card,
  today,
}: {
  card: CardsSummary['items'][number]
  today: Dashboard['today']
}) {
  const { money } = useHideValues()
  return (
    <Link to={statementHref([card.id], today)} className={cardLink}>
      <span className="bg-background flex size-9 items-center justify-center rounded-md">
        <CreditCard className="text-muted-foreground size-4" aria-hidden />
      </span>
      <span className="min-w-0">
        <span className="block truncate font-medium">{card.name}</span>
        {card.number && (
          <span className="text-muted-foreground block text-xs">
            {`xxxx ${card.number}`}
          </span>
        )}
      </span>
      <span
        className={`text-lg font-semibold tabular-nums ${cardBalanceClass(card.balanceCents)}`}
      >
        {money(card.balanceCents)}
      </span>
      {card.creditLimitCents !== null && (
        <span className="text-muted-foreground text-xs tabular-nums">
          {`Limite ${money(card.creditLimitCents)}`}
        </span>
      )}
    </Link>
  )
}

/** Horizontal carousel: one card per bank (wallet included) and one per credit card. */
export function ConnectedAccounts({
  banks,
  cards,
  today,
}: {
  banks: Dashboard['banks']
  cards: CardsSummary
  today: Dashboard['today']
}) {
  const empty = banks.groups.length === 0 && cards.items.length === 0
  return (
    <Card
      role="region"
      aria-labelledby="connected-accounts-title"
      className="gap-4 px-6 py-5"
    >
      <h2 id="connected-accounts-title" className={sectionLabel}>
        Contas conectadas
      </h2>
      {empty ? (
        <p className="text-muted-foreground text-sm">
          Nenhuma conta ou cartão para mostrar.
        </p>
      ) : (
        <div className="-mx-6 flex snap-x gap-3 overflow-x-auto px-6 pb-2">
          {banks.groups.map((group) => (
            <BankCard key={group.key} group={group} today={today} />
          ))}
          {cards.items.map((card) => (
            <CreditCardLink key={card.id} card={card} today={today} />
          ))}
        </div>
      )}
    </Card>
  )
}
