import { zodResolver } from '@hookform/resolvers/zod'
import { getApiErrorMessage } from '@myfinances/core'
import {
  DuplicatePayslipError,
  PAYSLIP_TYPE_LABELS,
  type PayslipType,
  UnreadablePayslipError,
  uploadPayslip,
} from '@myfinances/core/http/payslips'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type Href, router } from 'expo-router'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { Alert, Text, View } from 'react-native'
import { z } from 'zod'

import { ActionButton } from '@/components/action-button'
import { BottomSheet } from '@/components/bottom-sheet'
import { ChoiceChips } from '@/components/choice-chips'
import { FormError } from '@/components/form-error'
import { MonthField } from '@/components/month-field'
import { SubmitButton } from '@/components/submit-button'

import {
  type PayslipSource,
  type PickedPayslipFile,
  pickPayslipFile,
} from './pick-payslip-file'

const formSchema = z.object({
  competence: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'Informe a competência' }),
  type: z.enum(['MONTHLY', 'ADVANCE', 'THIRTEENTH', 'VACATION']),
})

type FormValues = z.infer<typeof formSchema>

const TYPE_OPTIONS = (Object.keys(PAYSLIP_TYPE_LABELS) as PayslipType[]).map(
  (value) => ({ value, label: PAYSLIP_TYPE_LABELS[value] }),
)

const READING_TIPS = [
  'Deixe o papel reto e inteiro no quadro',
  'Use boa luz, sem sombra nem reflexo',
  'Toque na tela para focar no texto',
]

const DENIED_CAMERA_MESSAGE =
  'Sem acesso à câmera. Libere nas configurações do celular ou escolha uma imagem ou um PDF.'

interface UploadAttempt {
  values: FormValues
  source: PayslipSource
  file: PickedPayslipFile
  /** Only a photo or gallery image is required to be readable. */
  requireRecognized: boolean
}

/** The file of an image the API could not read, kept to resend it as is. */
interface UnreadableImage {
  values: FormValues
  source: PayslipSource
  file: PickedPayslipFile
}

function retakeLabel(source: PayslipSource) {
  return source === 'camera' ? 'Tirar outra foto' : 'Escolher outra imagem'
}

function openPayslip(id: string) {
  // The detail route is created by a later task; this cast goes with it.
  router.push(`/payslip/${id}` as Href)
}

/** Sends a payslip by photo, gallery image or PDF; an unreadable image asks for a better one. */
export function UploadPayslipSheet({
  visible,
  onClose,
}: {
  visible: boolean
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const [formError, setFormError] = useState<string | null>(null)
  const [unreadable, setUnreadable] = useState<UnreadableImage | null>(null)
  const { control, handleSubmit, reset } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { competence: '', type: 'MONTHLY' },
  })

  function close() {
    reset()
    setFormError(null)
    setUnreadable(null)
    onClose()
  }

  const send = useMutation({
    mutationFn: ({ values, file, requireRecognized }: UploadAttempt) =>
      uploadPayslip({
        competence: values.competence,
        type: values.type,
        file,
        requireRecognized,
      }),
    onSuccess: async (payslip) => {
      await queryClient.invalidateQueries({ queryKey: ['payslips'] })
      close()
      openPayslip(payslip.id)
    },
    onError: async (error, attempt) => {
      if (error instanceof UnreadablePayslipError) {
        setUnreadable({
          values: attempt.values,
          source: attempt.source,
          file: attempt.file,
        })
        return
      }
      if (error instanceof DuplicatePayslipError) {
        await queryClient.invalidateQueries({ queryKey: ['payslips'] })
        Alert.alert(error.message)
        close()
        openPayslip(error.payslipId)
        return
      }
      console.warn('Failed to upload the payslip', error)
      setFormError(
        await getApiErrorMessage(
          error,
          'Não foi possível enviar o holerite. Tente novamente.',
        ),
      )
    },
  })

  async function pickAndSend(values: FormValues, source: PayslipSource) {
    setFormError(null)
    const picked = await pickPayslipFile(source)
    if (picked.kind === 'denied') {
      setFormError(DENIED_CAMERA_MESSAGE)
      return
    }
    if (picked.kind === 'cancelled') return
    setUnreadable(null)
    send.mutate({
      values,
      source,
      file: picked.file,
      requireRecognized: source !== 'pdf',
    })
  }

  const choose = (source: PayslipSource) =>
    handleSubmit((values) => pickAndSend(values, source))()

  function sendAnyway(image: UnreadableImage) {
    setUnreadable(null)
    send.mutate({ ...image, requireRecognized: false })
  }

  const busy = send.isPending

  return (
    <BottomSheet visible={visible} title="Enviar holerite" onClose={close}>
      <Controller
        control={control}
        name="competence"
        render={({ field, fieldState }) => (
          <MonthField
            label="Competência (mm/aaaa)"
            value={field.value}
            onChange={field.onChange}
            onBlur={field.onBlur}
            error={fieldState.error?.message}
          />
        )}
      />
      <Controller
        control={control}
        name="type"
        render={({ field }) => (
          <ChoiceChips
            label="Tipo"
            options={TYPE_OPTIONS}
            value={field.value}
            onChange={field.onChange}
          />
        )}
      />

      {unreadable ? (
        <View className="gap-2 rounded-lg border border-border bg-card p-3">
          <Text
            accessibilityRole="alert"
            className="font-label-strong text-sm text-foreground"
          >
            Não deu para ler o holerite nesta imagem.
          </Text>
          {READING_TIPS.map((tip) => (
            <Text
              key={tip}
              className="font-label text-sm text-muted-foreground"
            >
              {tip}
            </Text>
          ))}
          <SubmitButton
            label={retakeLabel(unreadable.source)}
            disabled={busy}
            onPress={() =>
              void pickAndSend(unreadable.values, unreadable.source)
            }
          />
          <ActionButton
            label="Enviar assim mesmo"
            disabled={busy}
            onPress={() => sendAnyway(unreadable)}
          />
        </View>
      ) : null}

      <FormError message={formError} />
      {busy ? (
        <Text
          accessibilityLiveRegion="polite"
          className="font-label text-sm text-muted-foreground"
        >
          Lendo o holerite…
        </Text>
      ) : null}

      {unreadable ? null : (
        <View className="gap-3">
          <SubmitButton
            label="Tirar foto"
            disabled={busy}
            onPress={() => void choose('camera')}
          />
          <ActionButton
            label="Escolher imagem"
            disabled={busy}
            onPress={() => void choose('library')}
          />
          <ActionButton
            label="Escolher PDF"
            disabled={busy}
            onPress={() => void choose('pdf')}
          />
        </View>
      )}
    </BottomSheet>
  )
}
