import { zodResolver } from '@hookform/resolvers/zod'
import { getApiErrorMessage } from '@myfinances/core'
import { signInMobile } from '@myfinances/core/http/mobile-auth'
import { Link } from 'expo-router'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { Pressable, Text, View } from 'react-native'

import { AuthShell } from '@/components/auth-shell'
import { FormError } from '@/components/form-error'
import { SubmitButton } from '@/components/submit-button'
import { TextField } from '@/components/text-field'
import { useAuth } from './auth-provider'
import { type SignInInput, signInSchema } from './auth-schemas'

export function LoginScreen() {
  const { signIn } = useAuth()
  const [formError, setFormError] = useState<string | null>(null)
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignInInput>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: '', password: '' },
  })

  async function onSubmit(data: SignInInput) {
    setFormError(null)
    try {
      await signIn(await signInMobile(data))
    } catch (error) {
      setFormError(
        await getApiErrorMessage(
          error,
          'Não foi possível entrar. Tente novamente em instantes.',
        ),
      )
    }
  }

  return (
    <AuthShell title="Entrar" description="Acesse suas finanças">
      <View className="gap-4">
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
              autoComplete="current-password"
              textContentType="password"
              returnKeyType="go"
              onSubmitEditing={() => handleSubmit(onSubmit)()}
            />
          )}
        />
        <FormError message={formError} />
        <SubmitButton
          label="Entrar"
          loadingLabel="Entrando…"
          loading={isSubmitting}
          onPress={handleSubmit(onSubmit)}
        />
        {/* Link drops `className` on native: the styled Text carries the look. */}
        <Link href="/register" asChild>
          <Pressable className="min-h-11 justify-center self-center px-2">
            <Text className="font-label-strong text-base text-primary">
              Criar conta
            </Text>
          </Pressable>
        </Link>
      </View>
    </AuthShell>
  )
}
