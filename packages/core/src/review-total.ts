/** Size of the whole review queue (the N of "Para revisar (N)"). */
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
