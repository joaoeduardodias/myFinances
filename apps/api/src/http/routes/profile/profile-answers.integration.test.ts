import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { prisma } from '@/lib/prisma'
import { authHeaders, buildTestApp, signToken } from '@/test/helpers'

import { getProfileAnswersRoute } from './get-profile-answers'
import { updateProfileAnswersRoute } from './update-profile-answers'

const EMAIL_DOMAIN = '@profile-routes.integration.test'

describe('perfil (Postgres real)', () => {
  let app: FastifyInstance
  let headers: Record<string, string>
  let otherHeaders: Record<string, string>
  let userId: string
  let otherId: string

  const patch = (payload: object, h = headers) => app.inject({ method: 'PATCH', url: '/profile/answers', headers: h, payload })
  const get = (h = headers) => app.inject({ method: 'GET', url: '/profile/answers', headers: h })

  async function cleanUp() {
    await prisma.user.deleteMany({ where: { email: { endsWith: EMAIL_DOMAIN } } })
  }

  beforeAll(async () => {
    await cleanUp()
    userId = (await prisma.user.create({ data: { name: 'A', email: `a${EMAIL_DOMAIN}`, passwordHash: 'x' } })).id
    otherId = (await prisma.user.create({ data: { name: 'B', email: `b${EMAIL_DOMAIN}`, passwordHash: 'x' } })).id
    app = await buildTestApp(getProfileAnswersRoute, updateProfileAnswersRoute)
    headers = authHeaders(await signToken(app, { sub: userId }))
    otherHeaders = authHeaders(await signToken(app, { sub: otherId }))
  })

  beforeEach(async () => {
    await prisma.userProfile.deleteMany({ where: { userId: { in: [userId, otherId] } } })
    await prisma.dependent.deleteMany({ where: { userId: { in: [userId, otherId] } } })
  })

  afterAll(async () => {
    await app?.close()
    await cleanUp()
    await prisma.$disconnect()
  })

  it('401 without a token', async () => {
    expect((await app.inject({ method: 'GET', url: '/profile/answers' })).statusCode).toBe(401)
    expect((await app.inject({ method: 'PATCH', url: '/profile/answers', payload: {} })).statusCode).toBe(401)
  })

  it('saves the four steps and reads them back', async () => {
    await patch({ monthlyIncomeCents: 1_035_000, incomeRange: 'FROM_7500_TO_15000' })
    await patch({ activities: ['FREELANCE', 'INVESTMENTS'] })
    await patch({ household: 'PARTNER_SHARED_BILLS', dependentsCount: 1 })
    await patch({ mainPriority: 'EMERGENCY_RESERVE', complete: true })

    const body = (await get()).json()

    expect(body.answers).toEqual({
      monthlyIncomeCents: 1_035_000,
      incomeRange: 'FROM_7500_TO_15000',
      activities: ['FREELANCE', 'INVESTMENTS'],
      household: 'PARTNER_SHARED_BILLS',
      dependentsCount: 1,
      mainPriority: 'EMERGENCY_RESERVE',
      adviceStyle: null,
    })
    expect(body.completedAt).not.toBeNull()
  })

  it('tells "only my main income" ([]) from not answered (null)', async () => {
    expect((await get()).json().answers.activities).toBeNull()
    await patch({ activities: [] })
    expect((await get()).json().answers.activities).toEqual([])
  })

  it('keeps adviceStyle and old columns when a step is saved', async () => {
    await prisma.userProfile.create({ data: { userId, adviceStyle: 'EDUCATIONAL', incomeType: 'CLT', mainGoal: 'Quitar o carro' } })
    await prisma.dependent.create({ data: { userId, kind: 'CHILD', position: 0 } })

    await patch({ household: 'ALONE', dependentsCount: 0 })

    const row = await prisma.userProfile.findUniqueOrThrow({ where: { userId } })
    expect(row).toMatchObject({ adviceStyle: 'EDUCATIONAL', incomeType: 'CLT', mainGoal: 'Quitar o carro', household: 'ALONE' })
    expect(await prisma.dependent.count({ where: { userId } })).toBe(1)
  })

  it('keeps each user apart', async () => {
    await patch({ mainPriority: 'INVEST' })
    await patch({ household: 'ALONE' }, otherHeaders)

    expect((await get(otherHeaders)).json().answers).toMatchObject({ household: 'ALONE', mainPriority: null })
    expect((await get()).json().answers).toMatchObject({ household: null, mainPriority: 'INVEST' })
  })
})
