import { beforeEach, describe, expect, it, vi } from 'vitest'

import { hashRefreshToken } from '@/lib/rotating-session-token'
import { useFakeUserSessionTable } from '@/test/fake-user-session-table'
import {
  buildTestApp,
  makePrismaMock,
  resetPrismaMocks,
  uuid,
} from '@/test/helpers'

const prismaMock = makePrismaMock()
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))

const { mobileLogout } = await import('./mobile-logout')

const userId = uuid('user')
const sessionId = uuid('session')

describe('POST /mobile/sessions/logout', () => {
  let sessions: ReturnType<typeof useFakeUserSessionTable>

  beforeEach(() => {
    resetPrismaMocks(prismaMock)
    sessions = useFakeUserSessionTable(prismaMock)
    sessions.insert({
      id: sessionId,
      userId,
      refreshTokenHash: hashRefreshToken('live-token'),
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      revokedAt: null,
    })
  })

  async function logout(payload: Record<string, unknown>) {
    const app = await buildTestApp(mobileLogout)
    return app.inject({
      method: 'POST',
      url: '/mobile/sessions/logout',
      payload,
    })
  }

  it('revokes the session and returns 204', async () => {
    const response = await logout({ refreshToken: 'live-token' })

    expect(response.statusCode).toBe(204)
    expect(sessions.find(sessionId)?.revokedAt).toEqual(expect.any(Date))
    expect(response.headers['set-cookie']).toBeUndefined()
  })

  it('returns 204 for an unknown token', async () => {
    const response = await logout({ refreshToken: 'garbage' })

    expect(response.statusCode).toBe(204)
    expect(prismaMock.userSession.update).not.toHaveBeenCalled()
    expect(sessions.find(sessionId)?.revokedAt).toBeNull()
  })

  it.each([
    ['absent', {}],
    ['empty', { refreshToken: '' }],
  ])('rejects a missing token with 400 (%s)', async (_label, payload) => {
    const response = await logout(payload)

    expect(response.statusCode).toBe(400)
    expect(prismaMock.userSession.findUnique).not.toHaveBeenCalled()
  })
})
