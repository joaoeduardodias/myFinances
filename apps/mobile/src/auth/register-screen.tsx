import { zodResolver } from '@hookform/resolvers/zod'
import { getApiErrorMessage } from '@myfinances/core'
import { signUpMobile } from '@myfinances/core/http/mobile-auth'
import { Link, router } from 'expo-router'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { Pressable, Text, View } from 'react-native'

import { AuthShell } from '@/components/auth-shell'
import { FormError } from '@/components/form-error'
import { SubmitButton } from '@/components/submit-button'
import { TextField } from '@/components/text-field'
import { useAuth } from './auth-provider'
import { type SignUpInput, signUpSchema } from './auth-schemas'

export function RegisterScreen() {
  const { signIn } = useAuth()
  const [formError, setFormError] = useState<string | null>(null)
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignUpInput>({
    resolver: zodResolver(signUpSchema),
    defaultValues: { name: '', email: '', password: '' },
  })

  async function onSubmit(data: SignUpInput) {
    setFormError(null)
    try {
      await signIn(await signUpMobile(data))
      router.replace('/onboarding')
    } catch (error) {
      setFormError(
        await getApiErrorMessage(
          error,
          'Não foi possível criar a conta. Tente novamente em instantes.',
        ),
      )
    }
  }

  return (
    <AuthShell
      title="Criar conta"
      description="Comece a organizar suas finanças"
    >
      <View className="gap-4">
        <Controller
          control={control}
          name="name"
          render={({ field }) => (
            <TextField
              label="Nome"
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={errors.name?.message}
              autoCapitalize="words"
              autoComplete="name"
              textContentType="name"
              returnKeyType="next"
            />
          )}
        />
        <Controller
          control={control}
          name="email"
          render={({ field }) => (
            <TextField
              label="E-mail"
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={errors.email?.message}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              textContentType="emailAddress"
              returnKeyType="next"
            />
          )}
        />
        <Controller
          control={control}
          name="password"
          render={({ field }) => (
            <TextField
              label="Senha"
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={errors.password?.message}
              secureTextEntry
              autoCapitalize="none"
              autoComplete="new-password"
              textContentType="newPassword"
              returnKeyType="go"
              onSubmitEditing={() => handleSubmit(onSubmit)()}
            />
          )}
        />
        <FormError message={formError} />
        <SubmitButton
          label="Criar conta"
          loadingLabel="Criando conta…"
          loading={isSubmitting}
          onPress={handleSubmit(onSubmit)}
        />
        {/* Link drops `className` on native: the styled Text carries the look. */}
        <Link href="/login" asChild>
          <Pressable className="min-h-11 justify-center self-center px-2">
            <Text className="font-label-strong text-base text-primary">
              Já tenho conta
            </Text>
          </Pressable>
        </Link>
      </View>
    </AuthShell>
  )
}
