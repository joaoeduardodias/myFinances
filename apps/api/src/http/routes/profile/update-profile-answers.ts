import type { FastifyInstance } from 'fastify'
import type { ZodTypeProvider } from 'fastify-type-provider-zod'

import { auth } from '@/http/middlewares/auth'
import { saveProfile } from '@/services/user-profile'

import { profileResponse } from './get-profile-answers'
import { profileResponseSchema, profileUpdateSchema } from './profile-schema'

export async function updateProfileAnswersRoute(app: FastifyInstance) {
  app
    .withTypeProvider<ZodTypeProvider>()
    .register(auth)
    .patch(
      '/profile/answers',
      {
        schema: {
          tags: ['Profile'],
          summary: 'Saves the answers of one onboarding step; hidden answers are cleared.',
          operationId: 'updateProfileAnswers',
          security: [{ bearerAuth: [] }],
          body: profileUpdateSchema,
          response: { 200: profileResponseSchema },
        },
      },
      async (request, reply) => {
        const userId = await request.getCurrentUserId()
        return reply.send(await profileResponse(userId, await saveProfile(userId, request.body)))
      },
    )
}
