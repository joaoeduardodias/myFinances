import { hash } from 'bcryptjs'
import type { FastifyInstance } from 'fastify'
import type { ZodTypeProvider } from 'fastify-type-provider-zod'
import { z } from 'zod'

import { prisma } from '@/lib/prisma'
import { emailSchema } from '@/utils/email'

import { signUpRateLimit } from '../../middlewares/rate-limit'
import { ConflictError } from '../_errors/conflict-error'
import {
  issuedSessionResponseSchema,
  issueUserSession,
  sessionClientSchema,
} from './issue-user-session'

export async function createUser(app: FastifyInstance) {
  app.withTypeProvider<ZodTypeProvider>().post(
    '/users',
    {
      config: signUpRateLimit,
      schema: {
        tags: ['Auth'],
        summary: 'Create user.',
        operationId: 'createUser',
        body: z.object({
          name: z.string().min(1, 'Informe o nome.'),
          email: emailSchema,
          password: z
            .string()
            .min(8, 'A senha deve ter pelo menos 8 caracteres.'),
          client: sessionClientSchema,
        }),
        response: {
          201: issuedSessionResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const { name, email, password, client } = request.body
      const userWithSameEmail = await prisma.user.findUnique({
        where: { email },
      })

      if (userWithSameEmail) {
        throw new ConflictError('Já existe uma conta com este e-mail.')
      }

      const passwordHash = await hash(password, 12)
      const user = await prisma.user.create({
        data: {
          name,
          email,
          passwordHash,
        },
      })

      const session = await issueUserSession(reply, user.id, client)
      return reply.status(201).send(session)
    },
  )
}
