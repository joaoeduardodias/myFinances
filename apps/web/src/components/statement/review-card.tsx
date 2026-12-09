import { transactionReviewQuery } from '@myfinances/core'
import { useQuery } from '@tanstack/react-query'
import { ChevronRight } from 'lucide-react'
import { useState } from 'react'

import { ReviewDialog } from './review-dialog'

export function reviewTotal(review: {
  recurrences: { total: number }
  transfers: { total: number }
  uncategorized: { total: number }
}) {
  return (
    review.recurrences.total +
    review.transfers.total +
    review.uncategorized.total
  )
}

export function ReviewCard() {
  const [open, setOpen] = useState(false)
  const review = useQuery(transactionReviewQuery())
  const total = review.data ? reviewTotal(review.data) : 0

  return (
    <>
      {total > 0 && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="focus-visible:ring-ring/50 flex w-full items-center justify-between gap-3 rounded-lg border p-4 text-left focus-visible:ring-[3px] focus-visible:outline-none"
        >
          <span className="flex flex-col gap-0.5">
            <span className="text-sm font-medium">{`Para revisar (${total})`}</span>
            <span className="text-muted-foreground text-xs">
              Sugestões e lançamentos que precisam da sua conferência.
            </span>
          </span>
          <ChevronRight aria-hidden className="text-muted-foreground size-4" />
        </button>
      )}
      <ReviewDialog open={open} onOpenChange={setOpen} />
    </>
  )
}
