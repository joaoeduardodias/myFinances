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

  it('saves the answers step by step and reads them back', async () => {
    await patch({ incomeType: 'SELF_EMPLOYED', incomeVaries: true })
    await patch({
      maritalStatus: 'PARTNERED',
      billSplit: 'PROPORTIONAL',
      dependents: [{ name: 'Mateus', kind: 'CHILD', birthYear: 2022, monthlyCostCents: 185_000 }],
    })
    await patch({
      dependents: [{ name: 'Mateus', kind: 'CHILD', birthYear: 2022, monthlyCostCents: 185_000 }],
      complete: true,
    })

    const body = (await get()).json()

    expect(body.answers).toMatchObject({
      incomeType: 'SELF_EMPLOYED',
      incomeVaries: true,
      maritalStatus: 'PARTNERED',
      billSplit: 'PROPORTIONAL',
      dependents: [{ name: 'Mateus', kind: 'CHILD', birthYear: 2022, monthlyCostCents: 185_000 }],
    })
    expect(body.completedAt).not.toBeNull()
    expect(body.reserve.targetMonths).toBe(12)
  })

  it('keeps each user apart', async () => {
    await patch({ mainGoal: 'Quitar o carro', dependents: [{ name: null, kind: 'OTHER', birthYear: null, monthlyCostCents: null }] })
    await patch({ incomeType: 'CLT' }, otherHeaders)

    const other = (await get(otherHeaders)).json()

    expect(other.answers).toMatchObject({ incomeType: 'CLT', mainGoal: null, dependents: [] })
    expect((await get()).json().answers).toMatchObject({ incomeType: null, mainGoal: 'Quitar o carro' })
    expect(await prisma.dependent.count({ where: { userId } })).toBe(1)
  })
})
