import { ArrowRightIcon, WalletIcon } from 'lucide-react'
import { Link } from 'react-router-dom'

import { FinoAvatar } from '@/components/onboarding/fino-avatar'
import { Button } from '@/components/ui/button'

/** First screen for a logged-out visitor, as in the FINORA design. */
export function Welcome() {
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col justify-between gap-6 px-4 py-6">
      <header className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2">
          <span className="bg-primary text-primary-foreground flex size-9 items-center justify-center rounded-lg">
            <WalletIcon className="size-5" aria-hidden />
          </span>
          <span className="text-xl font-semibold tracking-tight">FINORA</span>
        </span>
        <span className="text-primary bg-muted border-border rounded-full border px-2.5 py-1 text-xs font-medium">
          Consultor IA
        </span>
      </header>

      <section className="flex flex-1 flex-col items-center justify-center gap-6 py-4 text-center">
        <p className="bg-card border-border max-w-xs rounded-xl border-2 border-b-4 px-4 py-3 text-sm text-pretty">
          Oi! Eu sou o Fino. Em 4 perguntas rápidas vou conhecer sua realidade e
          montar seu plano!
        </p>
        <FinoAvatar className="size-44" />
        <div className="flex max-w-xs flex-col gap-2">
          <h1 className="text-2xl font-semibold text-balance">
            Sua vida financeira no piloto automático
          </h1>
          <p className="text-muted-foreground text-pretty">
            Orientação personalizada para sua renda, sua família e seus
            objetivos.
          </p>
        </div>
      </section>

      <footer className="flex flex-col gap-3">
        <Button asChild size="lg" className="w-full">
          <Link to="/register">
            Começar agora
            <ArrowRightIcon aria-hidden />
          </Link>
        </Button>
        <Button asChild size="lg" variant="outline" className="w-full">
          <Link to="/login">Já tenho uma conta</Link>
        </Button>
      </footer>
    </main>
  )
}
