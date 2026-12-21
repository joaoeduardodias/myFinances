import {
  formatBRL,
  formatCompetence,
  getApiErrorMessage,
  PAYSLIP_DELETE_CONFIRM,
  PAYSLIP_REPROCESS_CONFIRM,
  PAYSLIP_STATUS_LABELS,
  payslipDownloadError,
  payslipFileLabel,
  payslipReconciliationLabel,
} from '@myfinances/core'
import {
  deletePayslip,
  getPayslip,
  getPayslipFileUrl,
  PAYSLIP_TYPE_LABELS,
  type PayslipLine,
  reprocessPayslip,
} from '@myfinances/core/http/payslips'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native'

import { ActionButton } from '@/components/action-button'

import { PayslipLinesForm } from './payslip-lines-form'

function LinesList({ title, lines }: { title: string; lines: PayslipLine[] }) {
  return (
    <View className="gap-2">
      <Text
        accessibilityRole="header"
        className="font-label-strong text-base text-foreground"
      >
        {title}
      </Text>
      {lines.length === 0 ? (
        <Text className="font-label text-sm text-muted-foreground">
          Nenhum lançamento.
        </Text>
      ) : (
        <View className="rounded-lg border border-border bg-card">
          {lines.map((line) => (
            <View
              key={line.id}
              className="flex-row items-center justify-between gap-3 border-b border-border p-3 last:border-b-0"
            >
              <View className="flex-1">
                <Text className="font-label text-base text-foreground">
                  {line.description}
                </Text>
                <Text className="font-label text-xs text-muted-foreground">
                  {line.reference ?? '—'}
                </Text>
              </View>
              <Text className="font-label-strong text-base text-foreground">
                {formatBRL(line.amountCents)}
              </Text>
            </View>
          ))}
        </View>
      )}
    </View>
  )
}

function Figure({ label, cents }: { label: string; cents: number | null }) {
  return (
    <View className="w-1/2">
      <Text className="font-label text-sm text-muted-foreground">{label}</Text>
      <Text className="font-label-strong text-base text-foreground">
        {cents === null ? '—' : formatBRL(cents)}
      </Text>
    </View>
  )
}

function confirm(
  texts: { title: string; message: string; action: string },
  destructive: boolean,
  onConfirm: () => void,
) {
  Alert.alert(texts.title, texts.message, [
    { text: 'Cancelar', style: 'cancel' },
    {
      text: texts.action,
      style: destructive ? 'destructive' : 'default',
      onPress: onConfirm,
    },
  ])
}

export function PayslipDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const queryClient = useQueryClient()
  const [refreshing, setRefreshing] = useState(false)
  // After deleting, the screen stays mounted until the back navigation ends:
  // without this the query would refetch the deleted payslip and flash an error.
  const [deleted, setDeleted] = useState(false)

  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['payslip', id],
    queryFn: () => getPayslip(id),
    enabled: !deleted,
  })

  const openFile = useMutation({
    mutationFn: async () => Linking.openURL(await getPayslipFileUrl(id)),
    onError: async (error) => {
      console.warn('Failed to open the payslip file', error)
      Alert.alert(
        'Holerites',
        await getApiErrorMessage(
          error,
          payslipDownloadError(data?.payslip.fileName ?? ''),
        ),
      )
    },
  })

  const remove = useMutation({
    mutationFn: () => deletePayslip(id),
    onSuccess: async () => {
      setDeleted(true)
      queryClient.removeQueries({ queryKey: ['payslip', id] })
      await queryClient.invalidateQueries({ queryKey: ['payslips'] })
      router.back()
    },
    onError: async (error) => {
      console.warn('Failed to delete the payslip', error)
      Alert.alert(
        'Holerites',
        await getApiErrorMessage(
          error,
          'Não foi possível excluir. Tente novamente.',
        ),
      )
    },
  })

  const reprocess = useMutation({
    mutationFn: () => reprocessPayslip(id),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['payslips'] }),
        queryClient.invalidateQueries({ queryKey: ['payslip', id] }),
      ])
      Alert.alert('Holerites', 'Holerite lido.')
    },
    onError: async (error) => {
      console.warn('Failed to read the payslip again', error)
      Alert.alert(
        'Holerites',
        await getApiErrorMessage(
          error,
          'Não foi possível ler o holerite. Tente novamente.',
        ),
      )
    },
  })

  async function refresh() {
    setRefreshing(true)
    try {
      await queryClient.refetchQueries({ queryKey: ['payslip', id] })
    } finally {
      setRefreshing(false)
    }
  }

  const payslip = data?.payslip
  const editable = payslip?.status !== 'RECOGNIZED'
  const reconciliation = data
    ? payslipReconciliationLabel(data.payslip.status, data.reconciliation)
    : null

  // Reading again replaces lines typed by hand: only after confirming.
  function readAgain() {
    if (payslip?.status === 'MANUAL') {
      confirm(PAYSLIP_REPROCESS_CONFIRM, false, () => reprocess.mutate())
    } else {
      reprocess.mutate()
    }
  }

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-5 px-6 py-12"
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={refresh} />
      }
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Voltar"
        hitSlop={8}
        onPress={() => router.back()}
        className="min-h-11 justify-center self-start"
      >
        <Text className="font-label-strong text-sm text-primary">Voltar</Text>
      </Pressable>

      {isPending && !deleted ? (
        <ActivityIndicator accessibilityLabel="Carregando" />
      ) : null}
      {isError ? (
        <View className="gap-2">
          <Text
            accessibilityRole="alert"
            className="font-label text-sm text-foreground"
          >
            Não foi possível carregar o holerite.
          </Text>
          <ActionButton
            label="Tentar novamente"
            onPress={() => void refetch()}
          />
        </View>
      ) : null}

      {data && payslip ? (
        <>
          <View className="gap-3">
            <Text
              accessibilityRole="header"
              className="font-display text-2xl text-foreground"
            >
              {`Holerite ${formatCompetence(payslip.competence)}`}
            </Text>
            <View className="flex-row flex-wrap gap-2">
              {editable ? (
                <ActionButton
                  label="Ler de novo"
                  disabled={reprocess.isPending}
                  onPress={readAgain}
                />
              ) : null}
              <ActionButton
                label={payslipFileLabel(payslip.fileName)}
                disabled={openFile.isPending}
                onPress={() => openFile.mutate()}
              />
              <ActionButton
                label="Excluir"
                tone="destructive"
                disabled={remove.isPending}
                onPress={() =>
                  confirm(PAYSLIP_DELETE_CONFIRM, true, () => remove.mutate())
                }
              />
            </View>
            <View className="gap-1">
              <Text className="font-label text-sm text-foreground">
                {PAYSLIP_TYPE_LABELS[payslip.type]}
              </Text>
              <Text className="font-label text-sm text-foreground">
                {PAYSLIP_STATUS_LABELS[payslip.status]}
              </Text>
              {reconciliation ? (
                <Text
                  className={`font-label text-sm ${reconciliation.matched ? 'text-income' : 'text-muted-foreground'}`}
                >
                  {reconciliation.text}
                </Text>
              ) : null}
            </View>
            <View className="flex-row rounded-lg border border-border bg-card p-4">
              <Figure label="Bruto" cents={payslip.grossCents} />
              <Figure label="Líquido" cents={payslip.netCents} />
            </View>
          </View>

          {editable ? (
            <View className="gap-4">
              {payslip.status === 'UNRECOGNIZED' ? (
                <Text
                  accessibilityRole="summary"
                  className="rounded-lg border border-border bg-muted p-4 font-label text-sm text-muted-foreground"
                >
                  Ainda não sabemos ler este layout — lance os valores abaixo
                </Text>
              ) : null}
              <PayslipLinesForm
                key={`${payslip.id}-${payslip.status}-${data.lines.length}`}
                payslipId={payslip.id}
                grossCents={payslip.grossCents}
                netCents={payslip.netCents}
                lines={data.lines}
              />
            </View>
          ) : (
            <>
              <LinesList
                title="Proventos"
                lines={data.lines.filter((l) => l.kind === 'EARNING')}
              />
              <LinesList
                title="Descontos"
                lines={data.lines.filter((l) => l.kind === 'DEDUCTION')}
              />
            </>
          )}
        </>
      ) : null}
    </ScrollView>
  )
}
