import { formatBRL, OPTION_LABEL, PRIORITY_FOCUS_LABEL } from '@myfinances/core'
import { BadgeCheckIcon, LandmarkIcon, ShieldCheckIcon } from 'lucide-react'

import { Button } from '@/components/ui/button'
import type { ProfileAnswersResponse } from '@/http/profile'

import { FinoAvatar } from './fino-avatar'

interface DiagnosisProps {
  profile: ProfileAnswersResponse
  onConnect: () => void
  onLater: () => void
}

/** Last screen of the onboarding: the base the app calculated, and the Open Finance invite. */
export function Diagnosis({ profile, onConnect, onLater }: DiagnosisProps) {
  const { answers, reserve } = profile
  const income =
    answers.monthlyIncomeCents !== null
      ? formatBRL(answers.monthlyIncomeCents)
      : answers.incomeRange
        ? OPTION_LABEL.incomeRange[answers.incomeRange]
        : '—'
  const reserveText =
    reserve.targetCents === null ? '—' : formatBRL(reserve.targetCents)

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col justify-between gap-6 px-4 py-6">
      <div className="flex flex-col gap-6">
        <div className="flex items-center justify-between">
          <span className="text-primary flex items-center gap-2 font-semibold">
            <BadgeCheckIcon className="size-5" aria-hidden />
            Perfil Concluído
          </span>
          <span className="text-muted-foreground text-sm font-medium">
            100%
          </span>
        </div>
        <div className="flex items-start gap-4">
          <FinoAvatar />
          <p className="bg-muted rounded-xl rounded-tl-none p-4">
            Tudo pronto! Já calculei sua base financeira. Conecte seu banco pelo
            Open Finance para eu acompanhar seus gastos automaticamente.
          </p>
        </div>
        <dl className="bg-card divide-border flex flex-col divide-y rounded-xl border-2 border-b-4 border-border">
          <Row label="Renda mensal mapeada" value={income} />
          <Row
            label={`Reserva ideal (família)${reserve.estimated ? ' · estimativa' : ''}`}
            value={reserveText}
          />
          <Row
            label="Foco principal"
            value={
              answers.mainPriority
                ? PRIORITY_FOCUS_LABEL[answers.mainPriority]
                : '—'
            }
          />
        </dl>
      </div>
      <footer className="flex flex-col gap-3">
        <p className="text-muted-foreground flex items-center justify-center gap-2 text-sm">
          <ShieldCheckIcon className="size-4" aria-hidden />
          Pluggy Open Finance • Padrão BACEN
        </p>
        <Button size="lg" className="w-full" onClick={onConnect}>
          <LandmarkIcon aria-hidden />
          Conectar banco agora
        </Button>
        <Button size="lg" variant="ghost" className="w-full" onClick={onLater}>
          Ir para o painel e conectar depois
        </Button>
      </footer>
    </main>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 p-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-lg font-semibold tabular-nums">{value}</dd>
    </div>
  )
}
