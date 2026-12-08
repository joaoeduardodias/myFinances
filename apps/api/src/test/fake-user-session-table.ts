import type { makePrismaMock } from './helpers'

interface FakeUserSessionRow {
  id: string
  userId: string
  refreshTokenHash: string
  previousRefreshTokenHash: string | null
  refreshTokenRotatedAt: Date | null
  expiresAt: Date
  revokedAt: Date | null
}

type UserSessionWhere = Partial<FakeUserSessionRow>

function matches(row: FakeUserSessionRow, where: UserSessionWhere) {
  return Object.entries(where).every(
    ([key, value]) => row[key as keyof FakeUserSessionRow] === value,
  )
}

/**
 * Backs `prisma.userSession` with an in-memory table so route tests can walk
 * a whole session lifecycle (rotate, reuse, revoke) through the real
 * `prismaUserSessionStore` and `rotateSession`, instead of scripting each call.
 * `update` throws P2025 when the `where` matches nothing, like Prisma does.
 */
export function useFakeUserSessionTable(
  prismaMock: ReturnType<typeof makePrismaMock>,
) {
  const rows: FakeUserSessionRow[] = []

  prismaMock.userSession.findUnique.mockImplementation(
    async ({ where }: { where: UserSessionWhere }) =>
      rows.find((row) => matches(row, where)) ?? null,
  )
  prismaMock.userSession.update.mockImplementation(
    async ({
      where,
      data,
    }: {
      where: UserSessionWhere
      data: Partial<FakeUserSessionRow>
    }) => {
      const row = rows.find((candidate) => matches(candidate, where))
      if (!row) {
        throw Object.assign(new Error('Record not found'), { code: 'P2025' })
      }
      Object.assign(row, data)
      return { ...row }
    },
  )

  return {
    insert(row: Omit<FakeUserSessionRow, 'previousRefreshTokenHash' | 'refreshTokenRotatedAt'> & Partial<FakeUserSessionRow>) {
      rows.push({
        previousRefreshTokenHash: null,
        refreshTokenRotatedAt: null,
        ...row,
      })
    },
    find(id: string) {
      return rows.find((row) => row.id === id)
    },
  }
}
