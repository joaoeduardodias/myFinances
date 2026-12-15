import {
  isPaceHigh,
  limitStatusText,
  limitTone,
  paceText,
} from '@myfinances/core'

const TONE_BAR = {
  ok: 'bg-primary',
  warning: 'bg-destructive',
  over: 'bg-destructive',
} as const

/** Barra de uso do teto, com "Passou R$ X" ou o aviso de ritmo alto. */
export function LimitUsage({
  category,
  spentCents,
  limitCents,
  daysElapsed,
  daysInMonth,
}: {
  category: string
  spentCents: number
  limitCents: number
  daysElapsed: number
  daysInMonth: number
}) {
  const ratio = limitCents > 0 ? spentCents / limitCents : 0
  const percent = Math.round(ratio * 100)
  const tone = limitTone(spentCents, limitCents)
  const status = limitStatusText(spentCents, limitCents)
  const paceHigh = isPaceHigh({
    spentCents,
    limitCents,
    daysElapsed,
    daysInMonth,
  })

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <div
          className="bg-muted h-2 w-24 overflow-hidden rounded-full"
          role="progressbar"
          aria-label={`Uso de ${category}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.min(100, percent)}
        >
          <div
            className={`h-full ${TONE_BAR[tone]}`}
            style={{ width: `${Math.min(100, ratio * 100)}%` }}
          />
        </div>
        <span
          className={`text-sm tabular-nums ${tone === 'ok' ? '' : 'text-destructive font-medium'}`}
        >{`${percent}%`}</span>
      </div>
      {status && <span className="text-destructive text-xs">{status}</span>}
      {paceHigh && (
        <span className="text-xs text-amber-600 dark:text-amber-400">
          {paceText(daysElapsed)}
        </span>
      )}
    </div>
  )
}
