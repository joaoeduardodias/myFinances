import { z } from 'zod'

const email = z
  .string()
  .trim()
  .pipe(z.email({ error: 'Informe um e-mail válido.' }))

export const signInSchema = z.object({
  email,
  password: z.string().min(1, { error: 'Informe a senha.' }),
})

// Mesma regra de senha do cadastro web (mínimo de 8).
export const signUpSchema = z.object({
  name: z.string().trim().min(1, { error: 'Informe seu nome.' }),
  email,
  password: z
    .string()
    .min(1, { error: 'Informe a senha.' })
    .min(8, { error: 'A senha deve ter no mínimo 8 caracteres' }),
})

export type SignInInput = z.infer<typeof signInSchema>
export type SignUpInput = z.infer<typeof signUpSchema>
