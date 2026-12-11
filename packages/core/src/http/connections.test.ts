import type { KyInstance } from 'ky'
import { describe, expect, it, vi } from 'vitest'

import { configureApi } from './client'
import {
  createConnection,
  createConnectToken,
  revokeConnection,
} from './connections'

const post = vi.fn()
configureApi({ post } as unknown as KyInstance)

describe('connections http', () => {
  it('createConnectToken without a connection asks for a new connection', async () => {
    post.mockReturnValue({
      json: async () => ({ accessToken: 't', connectorId: 200 }),
    })
    await createConnectToken()
    expect(post).toHaveBeenCalledWith('connections/connect-token', { json: {} })
  })

  it('createConnectToken with a connection asks to renew it', async () => {
    post.mockReturnValue({
      json: async () => ({ accessToken: 't', connectorId: 200 }),
    })
    await createConnectToken('c1')
    expect(post).toHaveBeenCalledWith('connections/connect-token', {
      json: { connectionId: 'c1' },
    })
  })

  it('createConnection returns the created connection', async () => {
    const connection = { id: 'c1' }
    post.mockReturnValue({ json: async () => ({ connection }) })
    await expect(createConnection('item-1')).resolves.toEqual(connection)
  })

  it('revokeConnection posts to the revoke route', async () => {
    post.mockResolvedValue(undefined)
    await revokeConnection('c1')
    expect(post).toHaveBeenCalledWith('connections/c1/revoke')
  })
})
