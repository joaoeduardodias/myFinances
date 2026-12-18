import { ArrowLeftIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import { FinoAvatar } from './fino-avatar'

interface StepShellProps {
  stepNumber: number
  stepCount: number
  title: string
  onBack: () => void
  children: ReactNode
  footer: ReactNode
}

/** Header with progress, Fino and the question; the answers; the call to action at the bottom. */
export function StepShell({
  stepNumber,
  stepCount,
  title,
  onBack,
  children,
  footer,
}: StepShellProps) {
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col justify-between gap-6 px-4 py-6">
      <div className="flex flex-col gap-6">
        <header className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Voltar"
            onClick={onBack}
            className="text-muted-foreground hover:bg-muted focus-visible:ring-ring/50 flex size-10 shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-[3px]"
          >
            <ArrowLeftIcon className="size-5" aria-hidden />
          </button>
          <div
            className="bg-muted h-3.5 flex-1 overflow-hidden rounded-full"
            role="progressbar"
            aria-label="Progresso das perguntas"
            aria-valuemin={1}
            aria-valuemax={stepCount}
            aria-valuenow={stepNumber}
          >
            <div
              className="bg-primary h-full rounded-full transition-all"
              style={{ width: `${(stepNumber / stepCount) * 100}%` }}
            />
          </div>
          <span className="text-muted-foreground shrink-0 text-sm font-medium">
            {`${stepNumber} de ${stepCount}`}
          </span>
        </header>
        <div className="flex items-center gap-4">
          <FinoAvatar />
          <h1 className="text-2xl font-semibold">{title}</h1>
        </div>
        {children}
      </div>
      <footer className="flex flex-col gap-3">{footer}</footer>
    </main>
  )
}
