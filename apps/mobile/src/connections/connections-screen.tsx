import { getApiErrorMessage, getErrorStatus } from '@myfinances/core'
import {
  type Connection,
  type ConnectToken,
  createConnection,
  createConnectToken,
  listConnections,
  syncConnection,
} from '@myfinances/core/http/connections'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native'
import { PluggyConnect } from 'react-native-pluggy-connect'

import { FormError } from '@/components/form-error'
import { SubmitButton } from '@/components/submit-button'

import { AddConnection } from './add-connection'
import { ConnectionCard } from './connection-card'
import { ConnectionsSummary } from './connections-summary'
import { type SyncCompleteMode, SyncCompleteSheet } from './sync-complete-sheet'
import { Transparency } from './transparency'
import { useInvalidateConnections } from './use-invalidate-connections'

const WIDGET_ERROR = 'Não foi possível abrir o Meu Pluggy. Tente novamente.'

/** O widget abre para conectar um banco novo ou para renovar uma conexão. */
type Widget = { token: ConnectToken; renewing: Connection | null }

export function ConnectionsScreen() {
  const queryClient = useQueryClient()
  const invalidate = useInvalidateConnections()
  const [refreshing, setRefreshing] = useState(false)
  const [widget, setWidget] = useState<Widget | null>(null)
  const [addError, setAddError] = useState<string | null>(null)
  const [renewError, setRenewError] = useState<string | null>(null)
  const [done, setDone] = useState<{
    connection: Connection
    mode: SyncCompleteMode
  } | null>(null)

  const connections = useQuery({
    queryKey: ['connections'],
    queryFn: listConnections,
  })

  const openWidget = useMutation({
    mutationFn: (renewing: Connection | null) =>
      createConnectToken(renewing?.id).then((token) => ({ token, renewing })),
    onMutate: () => {
      setAddError(null)
      setRenewError(null)
    },
    onSuccess: setWidget,
    onError: async (error, renewing) => {
      const message = await getApiErrorMessage(error, WIDGET_ERROR)
      if (renewing) setRenewError(message)
      else setAddError(message)
    },
  })

  const create = useMutation({
    mutationFn: (itemId: string) => createConnection(itemId),
    onMutate: () => setAddError(null),
    onSuccess: async (connection) => {
      setDone({ connection, mode: 'created' })
      await invalidate()
    },
    onError: async (error) =>
      setAddError(
        getErrorStatus(error) === 409
          ? 'Esta conexão já está cadastrada'
          : await getApiErrorMessage(
              error,
              'Não foi possível adicionar a conexão. Tente novamente.',
            ),
      ),
  })

  const renew = useMutation({
    mutationFn: (connection: Connection) =>
      syncConnection(connection.id).then(() => connection),
    onSuccess: async (connection) => {
      await invalidate(['notifications'])
      setDone({ connection, mode: 'renewed' })
    },
    onError: async (error) =>
      setRenewError(
        await getApiErrorMessage(
          error,
          'A autorização foi renovada, mas a sincronização falhou. Tente Sincronizar.',
        ),
      ),
  })

  async function refresh() {
    setRefreshing(true)
    try {
      await queryClient.refetchQueries({ queryKey: ['connections'] })
    } finally {
      setRefreshing(false)
    }
  }

  function connectNew() {
    setDone(null)
    openWidget.mutate(null)
  }

  // Coming from the onboarding diagnosis: open Meu Pluggy once and drop the
  // param, so coming back to this screen does not open it again.
  const { connect } = useLocalSearchParams<{ connect?: string }>()
  const opened = useRef(false)
  useEffect(() => {
    if (connect !== '1' || opened.current) return
    opened.current = true
    router.setParams({ connect: undefined })
    openWidget.mutate(null)
  }, [connect, openWidget])

  // Ao renovar, a conexão já existe: só sincroniza o mesmo item.
  function onWidgetSuccess(itemId: string) {
    const renewing = widget?.renewing ?? null
    setWidget(null)
    if (renewing) renew.mutate(renewing)
    else create.mutate(itemId)
  }

  // A folha mostra a versão da lista (já recarregada) quando ela existe.
  const doneConnection = done
    ? (connections.data?.find((c) => c.id === done.connection.id) ??
      done.connection)
    : null

  return (
    <View className="flex-1 bg-background">
      <ScrollView
        testID="connections-scroll"
        className="flex-1"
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
            <Text className="font-label-strong text-sm text-primary">
              Voltar
            </Text>
          </Pressable>
          <Text
            accessibilityRole="header"
            className="font-display text-2xl text-foreground"
          >
            Conexões
          </Text>
          <Text className="font-label text-sm text-muted-foreground">
            Open Finance pelo Meu Pluggy, só leitura.
          </Text>
        </View>

        {connections.isPending ? <ActivityIndicator /> : null}
        {connections.isError ? (
          <View className="gap-3">
            <Text
              accessibilityRole="alert"
              className="font-label text-base text-foreground"
            >
              Não foi possível carregar as conexões.
            </Text>
            <SubmitButton
              label="Tentar novamente"
              onPress={() => void connections.refetch()}
            />
          </View>
        ) : null}
        {connections.data?.length === 0 ? (
          <Text className="font-label text-sm text-muted-foreground">
            Nenhuma conexão cadastrada.
          </Text>
        ) : null}
        {connections.data && connections.data.length > 0 ? (
          <>
            <ConnectionsSummary connections={connections.data} />
            <FormError message={renewError} />
            {connections.data.map((connection) => (
              <ConnectionCard
                key={connection.id}
                connection={connection}
                renewing={openWidget.isPending || renew.isPending}
                onRenew={(c) => openWidget.mutate(c)}
              />
            ))}
          </>
        ) : null}

        <AddConnection
          busy={openWidget.isPending || create.isPending}
          error={addError}
          onConnect={connectNew}
          onAddItem={(itemId) => create.mutateAsync(itemId)}
        />
        <Transparency />
      </ScrollView>

      <Modal
        visible={widget !== null}
        animationType="slide"
        onRequestClose={() => setWidget(null)}
      >
        {widget ? (
          <PluggyConnect
            connectToken={widget.token.accessToken}
            connectorIds={[widget.token.connectorId]}
            selectedConnectorId={widget.token.connectorId}
            updateItem={widget.token.itemId}
            onSuccess={({ item }) => onWidgetSuccess(item.id)}
            onClose={() => setWidget(null)}
          />
        ) : null}
      </Modal>

      <SyncCompleteSheet
        connection={doneConnection}
        mode={done?.mode ?? 'created'}
        onClose={() => setDone(null)}
        onConnectAnother={connectNew}
      />
    </View>
  )
}
