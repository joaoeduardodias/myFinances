import { hash } from 'bcryptjs'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/prisma'
import { hashRefreshToken } from '@/lib/rotating-session-token'
import { buildTestApp } from '@/test/helpers'

import { authenticateWithPassword } from './authenticate-with-password'
import { mobileLogout } from './mobile-logout'
import { mobileRefreshSession } from './mobile-refresh-session'

const EMAIL = 'mobile@mobile-session.integration.test'
const PASSWORD = 'mobile-password'

describe('mobile session lifecycle (real Postgres)', () => {
  let app: FastifyInstance

  async function login() {
    const response = await app.inject({
      method: 'POST',
      url: '/sessions/password',
      payload: { email: EMAIL, password: PASSWORD, client: 'mobile' },
    })
    expect(response.statusCode).toBe(201)
    expect(response.headers['set-cookie']).toBeUndefined()
    return response.json() as { token: string; refreshToken: string }
  }

  function refresh(refreshToken: string) {
    return app.inject({
      method: 'POST',
      url: '/mobile/sessions/refresh',
      payload: { refreshToken },
    })
  }

  beforeAll(async () => {
    await prisma.user.deleteMany({ where: { email: EMAIL } })
    await prisma.user.create({
      data: {
        name: 'Mobile',
        email: EMAIL,
        passwordHash: await hash(PASSWORD, 6),
      },
    })
    app = await buildTestApp(
      authenticateWithPassword,
      mobileRefreshSession,
      mobileLogout,
    )
  })

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: EMAIL } })
    await app.close()
  })

  it('rotates, detects reuse, revokes and logs out', async () => {
    const first = await login()

    const rotated = await refresh(first.refreshToken)
    expect(rotated.statusCode).toBe(201)
    const second = rotated.json() as { token: string; refreshToken: string }
    expect(second.refreshToken).not.toBe(first.refreshToken)

    // Push the rotation past the grace window that covers two concurrent
    // refreshes: from here on the old token coming back means a copy.
    await prisma.userSession.update({
      where: { refreshTokenHash: hashRefreshToken(second.refreshToken) },
      data: { refreshTokenRotatedAt: new Date(Date.now() - 60 * 1000) },
    })

    const reused = await refresh(first.refreshToken)
    expect(reused.statusCode).toBe(401)

    const afterRevoke = await refresh(second.refreshToken)
    expect(afterRevoke.statusCode).toBe(401)

    const fresh = await login()
    const loggedOut = await app.inject({
      method: 'POST',
      url: '/mobile/sessions/logout',
      payload: { refreshToken: fresh.refreshToken },
    })
    expect(loggedOut.statusCode).toBe(204)

    const afterLogout = await refresh(fresh.refreshToken)
    expect(afterLogout.statusCode).toBe(401)
  })
})
