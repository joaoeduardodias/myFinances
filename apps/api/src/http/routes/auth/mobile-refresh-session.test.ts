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

const { mobileRefreshSession } = await import('./mobile-refresh-session')

const userId = uuid('user')
const sessionId = uuid('session')

describe('POST /mobile/sessions/refresh', () => {
  let sessions: ReturnType<typeof useFakeUserSessionTable>

  beforeEach(() => {
    resetPrismaMocks(prismaMock)
    sessions = useFakeUserSessionTable(prismaMock)
    sessions.insert({
      id: sessionId,
      userId,
      refreshTokenHash: hashRefreshToken('first-token'),
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      revokedAt: null,
    })
  })

  async function refresh(payload: unknown, headers: Record<string, string> = {}) {
    const app = await buildTestApp(mobileRefreshSession)
    return app.inject({
      method: 'POST',
      url: '/mobile/sessions/refresh',
      headers,
      payload: payload as Record<string, unknown>,
    })
  }

  it('rotates the session and returns a new pair', async () => {
    const response = await refresh({ refreshToken: 'first-token' })

    expect(response.statusCode).toBe(201)
    const body = response.json()
    expect(body).toEqual({
      token: expect.any(String),
      refreshToken: expect.any(String),
    })
    expect(body.refreshToken).not.toBe('first-token')
    expect(sessions.find(sessionId)?.refreshTokenHash).toBe(
      hashRefreshToken(body.refreshToken),
    )
    // The native app keeps the token itself: no cookie is involved.
    expect(response.headers['set-cookie']).toBeUndefined()
  })

  it('rejects an unknown token with 401', async () => {
    const response = await refresh({ refreshToken: 'garbage' })

    expect(response.statusCode).toBe(401)
    expect(response.json()).toMatchObject({
      message: 'Sessão expirada. Entre novamente.',
    })
  })

  it('rejects a reused token with 401 and revokes the session', async () => {
    const rotated = await refresh({ refreshToken: 'first-token' })
    const nextRefreshToken = rotated.json().refreshToken
    // Past the rotation grace window, the old token coming back means a copy.
    const row = sessions.find(sessionId)
    if (!row) throw new Error('session row missing')
    row.refreshTokenRotatedAt = new Date(Date.now() - 60 * 1000)

    const reused = await refresh({ refreshToken: 'first-token' })

    expect(reused.statusCode).toBe(401)
    expect(reused.json()).toMatchObject({
      message: 'Sessão revogada. Entre novamente.',
    })
    expect(sessions.find(sessionId)?.revokedAt).toEqual(expect.any(Date))

    const afterRevoke = await refresh({ refreshToken: nextRefreshToken })
    expect(afterRevoke.statusCode).toBe(401)
  })

  it.each([
    ['absent', {}],
    ['empty', { refreshToken: '' }],
  ])('rejects a missing token with 400 (%s)', async (_label, payload) => {
    const response = await refresh(payload)

    expect(response.statusCode).toBe(400)
    expect(prismaMock.userSession.findUnique).not.toHaveBeenCalled()
  })

  it('does not require an Origin header', async () => {
    const withoutOrigin = await refresh({ refreshToken: 'first-token' })
    expect(withoutOrigin.statusCode).toBe(201)

    // Nor does a foreign Origin matter: the token is not ambient like a
    // cookie, so a forged request cannot carry it.
    const withForeignOrigin = await refresh(
      { refreshToken: withoutOrigin.json().refreshToken },
      { origin: 'https://outro-app.example.com' },
    )
    expect(withForeignOrigin.statusCode).toBe(201)
  })
})
