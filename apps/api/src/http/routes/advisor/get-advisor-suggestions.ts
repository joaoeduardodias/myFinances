import type { FastifyInstance } from 'fastify'
import type { ZodTypeProvider } from 'fastify-type-provider-zod'
import { z } from 'zod'

import { auth } from '@/http/middlewares/auth'
import { suggestQuestions } from '@/lib/advisor/suggestions'
import { todayIso } from '@/lib/today'
import { loadAdvisorPack } from '@/services/load-advisor-pack'

export async function getAdvisorSuggestions(app: FastifyInstance) {
  app
    .withTypeProvider<ZodTypeProvider>()
    .register(auth)
    .get(
      '/advisor/suggestions',
      {
        schema: {
          tags: ['Advisor'],
          summary: 'Up to 4 questions suggested by rule from the month numbers (no AI).',
          operationId: 'getAdvisorSuggestions',
          security: [{ bearerAuth: [] }],
          response: { 200: z.object({ suggestions: z.array(z.string()) }) },
        },
      },
      async (request, reply) => {
        const userId = await request.getCurrentUserId()
        const pack = await loadAdvisorPack(userId, todayIso())
        return reply.send({ suggestions: suggestQuestions(pack) })
      },
    )
}
