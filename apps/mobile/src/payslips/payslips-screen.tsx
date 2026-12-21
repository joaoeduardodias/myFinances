import { formatBRL } from '@myfinances/core'
import {
  listPayslips,
  PAYSLIP_TYPE_LABELS,
  type Payslip,
  type PayslipStatus,
} from '@myfinances/core/http/payslips'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { type Href, router } from 'expo-router'
import { useState } from 'react'
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native'

import { ActionButton } from '@/components/action-button'
import { SubmitButton } from '@/components/submit-button'

import { UploadPayslipSheet } from './upload-payslip-sheet'

const STATUS_LABELS: Record<PayslipStatus, string> = {
  UNRECOGNIZED: 'Não reconhecido',
  RECOGNIZED: 'Reconhecido',
  MANUAL: 'Manual',
}

/** '2026-10' as '10/2026'. */
function formatCompetence(competence: string) {
  const [year, month] = competence.split('-')
  return `${month}/${year}`
}

function PayslipRow({ payslip }: { payslip: Payslip }) {
  const competence = formatCompetence(payslip.competence)
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Holerite ${competence}`}
      // The detail route is created by a later task; this cast goes with it.
      onPress={() => router.push(`/payslip/${payslip.id}` as Href)}
      className="min-h-14 flex-row items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3 active:opacity-80"
    >
      <View className="gap-0.5">
        <Text className="font-label-strong text-base text-foreground">
          {competence}
        </Text>
        <Text className="font-label text-sm text-muted-foreground">
          {PAYSLIP_TYPE_LABELS[payslip.type]}
        </Text>
      </View>
      <View className="items-end gap-0.5">
        <Text className="font-label-strong text-base text-foreground">
          {payslip.netCents === null ? '—' : formatBRL(payslip.netCents)}
        </Text>
        <Text className="font-label text-sm text-muted-foreground">
          {STATUS_LABELS[payslip.status]}
        </Text>
      </View>
    </Pressable>
  )
}

export function PayslipsScreen() {
  const queryClient = useQueryClient()
  const [refreshing, setRefreshing] = useState(false)
  const [uploading, setUploading] = useState(false)
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['payslips'],
    queryFn: listPayslips,
  })

  async function refresh() {
    setRefreshing(true)
    try {
      await queryClient.refetchQueries({ queryKey: ['payslips'] })
    } finally {
      setRefreshing(false)
    }
  }

  const sorted = data
    ? [...data].sort((a, b) => b.competence.localeCompare(a.competence))
    : []

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-5 px-6 py-12"
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={refresh} />
      }
    >
      <View className="gap-1">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Voltar"
          hitSlop={8}
          onPress={() => router.back()}
          className="min-h-11 justify-center self-start"
        >
          <Text className="font-label-strong text-sm text-primary">Voltar</Text>
        </Pressable>
        <Text
          accessibilityRole="header"
          className="font-display text-2xl text-foreground"
        >
          Holerites
        </Text>
      </View>

      <SubmitButton
        label="Enviar holerite"
        onPress={() => setUploading(true)}
      />

      {isPending ? <ActivityIndicator accessibilityLabel="Carregando" /> : null}
      {isError ? (
        <View className="gap-2">
          <Text
            accessibilityRole="alert"
            className="font-label text-sm text-foreground"
          >
            Não foi possível carregar os holerites.
          </Text>
          <ActionButton
            label="Tentar novamente"
            onPress={() => void refetch()}
          />
        </View>
      ) : null}
      {data && sorted.length === 0 ? (
        <Text className="font-label text-sm text-muted-foreground">
          Nenhum holerite enviado ainda.
        </Text>
      ) : null}
      {sorted.map((payslip) => (
        <PayslipRow key={payslip.id} payslip={payslip} />
      ))}

      <UploadPayslipSheet
        visible={uploading}
        onClose={() => setUploading(false)}
      />
    </ScrollView>
  )
}
