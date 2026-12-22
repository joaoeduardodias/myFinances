import { router } from 'expo-router'
import { useState } from 'react'
import { Pressable, ScrollView, Switch, Text, View } from 'react-native'

import { useAuth } from '@/auth/auth-provider'
import { SubmitButton } from '@/components/submit-button'
import { useAppLock } from '@/lock/app-lock'
import { type ThemePreference, useTheme } from '@/theme/theme-provider'

const THEME_OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: 'dark', label: 'Escuro' },
  { value: 'light', label: 'Claro' },
  { value: 'system', label: 'Sistema' },
]

function LockOnOpenOption() {
  const { enabled, available, setEnabled } = useAppLock()
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)

  async function change(next: boolean) {
    setSaving(true)
    setFailed(false)
    const isOn = await setEnabled(next)
    setSaving(false)
    if (next && !isOn) setFailed(true)
  }

  return (
    <View className="gap-1">
      <View className="min-h-12 flex-row items-center justify-between gap-3">
        <Text className="font-label-strong text-base text-foreground">
          Bloquear ao abrir
        </Text>
        <Switch
          accessibilityLabel="Bloquear ao abrir"
          value={enabled}
          disabled={available === false || saving}
          onValueChange={(next) => void change(next)}
        />
      </View>
      <Text className="font-label text-sm text-muted-foreground">
        {available === false
          ? 'Cadastre uma senha no celular para usar o bloqueio.'
          : 'Pede a senha do celular ao abrir o app.'}
      </Text>
      {failed ? (
        <Text
          accessibilityRole="alert"
          className="font-label text-sm text-destructive"
        >
          Não foi possível confirmar o desbloqueio.
        </Text>
      ) : null}
    </View>
  )
}

export function ProfileScreen() {
  const { theme, setTheme } = useTheme()
  const { signOut } = useAuth()

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-8 px-6 py-12"
    >
      <Text
        accessibilityRole="header"
        className="font-display text-2xl text-foreground"
      >
        Perfil
      </Text>
      <View className="gap-3">
        <Text className="font-label-strong text-base text-foreground">
          Tema
        </Text>
        <View accessibilityRole="radiogroup" className="flex-row gap-2">
          {THEME_OPTIONS.map((option) => {
            const selected = option.value === theme
            return (
              <Pressable
                key={option.value}
                accessibilityRole="radio"
                accessibilityLabel={option.label}
                accessibilityState={{ checked: selected }}
                onPress={() => setTheme(option.value)}
                className={`min-h-12 flex-1 items-center justify-center rounded-lg border px-3 ${
                  selected
                    ? 'border-primary bg-primary'
                    : 'border-border bg-card'
                }`}
              >
                <Text
                  className={`font-label-strong text-base ${
                    selected ? 'text-primary-foreground' : 'text-foreground'
                  }`}
                >
                  {option.label}
                </Text>
              </Pressable>
            )
          })}
        </View>
      </View>
      <LockOnOpenOption />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Suas respostas"
        onPress={() => router.push('/onboarding')}
        className="min-h-12 justify-center rounded-lg border border-border bg-card px-4"
      >
        <Text className="font-label-strong text-base text-foreground">
          Suas respostas
        </Text>
        <Text className="font-label text-sm text-muted-foreground">
          Renda, família e prioridade: ajustam a reserva e o consultor
        </Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Conexões"
        onPress={() => router.push('/connections')}
        className="min-h-12 justify-center rounded-lg border border-border bg-card px-4"
      >
        <Text className="font-label-strong text-base text-foreground">
          Conexões
        </Text>
        <Text className="font-label text-sm text-muted-foreground">
          Bancos ligados pelo Meu Pluggy
        </Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Cartões"
        onPress={() => router.push('/cards')}
        className="min-h-12 justify-center rounded-lg border border-border bg-card px-4"
      >
        <Text className="font-label-strong text-base text-foreground">
          Cartões
        </Text>
        <Text className="font-label text-sm text-muted-foreground">
          Faturas, compras parceladas e dias de fechamento
        </Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Recorrentes"
        onPress={() => router.push('/recurring')}
        className="min-h-12 justify-center rounded-lg border border-border bg-card px-4"
      >
        <Text className="font-label-strong text-base text-foreground">
          Recorrentes
        </Text>
        <Text className="font-label text-sm text-muted-foreground">
          Contas fixas, recebimentos e empréstimos do mês
        </Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Holerites"
        onPress={() => router.push('/payslips')}
        className="min-h-12 justify-center rounded-lg border border-border bg-card px-4"
      >
        <Text className="font-label-strong text-base text-foreground">
          Holerites
        </Text>
        <Text className="font-label text-sm text-muted-foreground">
          Envie por foto ou PDF e confira o líquido
        </Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Patrimônio e dívidas"
        onPress={() => router.push('/holdings')}
        className="min-h-12 justify-center rounded-lg border border-border bg-card px-4"
      >
        <Text className="font-label-strong text-base text-foreground">
          Patrimônio e dívidas
        </Text>
        <Text className="font-label text-sm text-muted-foreground">
          Investimentos, empréstimos e simulador de quitação
        </Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Planejamento"
        onPress={() => router.push('/planning')}
        className="min-h-12 justify-center rounded-lg border border-border bg-card px-4"
      >
        <Text className="font-label-strong text-base text-foreground">
          Planejamento
        </Text>
        <Text className="font-label text-sm text-muted-foreground">
          Tetos por categoria, margem do mês e o que vence até o salário
        </Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Relatório do mês"
        onPress={() => router.push('/report')}
        className="min-h-12 justify-center rounded-lg border border-border bg-card px-4"
      >
        <Text className="font-label-strong text-base text-foreground">
          Relatório do mês
        </Text>
        <Text className="font-label text-sm text-muted-foreground">
          Nota de saúde, 50/30/20 e para onde foi o dinheiro
        </Text>
      </Pressable>
      <SubmitButton label="Sair" onPress={() => void signOut()} />
    </ScrollView>
  )
}
