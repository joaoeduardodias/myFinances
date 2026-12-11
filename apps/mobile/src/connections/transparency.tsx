import { Text, View } from 'react-native'

import { SectionCard } from '@/home/section-card'

const FACTS = [
  'Só leitura: o app nunca move dinheiro nem faz pagamentos.',
  'A senha do banco fica com a Pluggy e o banco; o app nunca a vê.',
  'O Meu Pluggy decide quais dados cada banco compartilha.',
  'Revogar corta o acesso a qualquer momento e mantém o histórico aqui.',
  'Excluir dados apaga daqui as contas, transações, faturas e recorrentes do banco.',
]

export function Transparency() {
  return (
    <SectionCard testID="connections-transparency">
      <View accessibilityLabel="O que a conexão faz" className="gap-2">
        <Text
          accessibilityRole="header"
          className="font-display text-lg text-foreground"
        >
          O que a conexão faz
        </Text>
        {FACTS.map((fact) => (
          <Text key={fact} className="font-label text-sm text-muted-foreground">
            {fact}
          </Text>
        ))}
      </View>
    </SectionCard>
  )
}
