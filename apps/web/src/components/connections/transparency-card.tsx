import { ShieldCheck } from 'lucide-react'

import { Card } from '@/components/ui/card'

const FACTS = [
  'Só leitura: o app nunca move dinheiro nem faz pagamentos.',
  'A senha do banco fica com a Pluggy e o banco; o app nunca a vê.',
  'O Meu Pluggy decide quais dados cada banco compartilha.',
  'Revogar corta o acesso a qualquer momento e mantém o histórico aqui.',
  'Excluir dados apaga daqui as contas, transações, faturas e recorrentes do banco.',
]

export function TransparencyCard() {
  return (
    <Card className="gap-3 px-5 py-4">
      <h2 className="flex items-center gap-2 font-semibold">
        <ShieldCheck className="text-primary size-4" aria-hidden />O que a
        conexão faz
      </h2>
      <ul className="text-muted-foreground list-disc space-y-1 pl-5 text-sm">
        {FACTS.map((fact) => (
          <li key={fact}>{fact}</li>
        ))}
      </ul>
    </Card>
  )
}
