import { exportTransactions } from '@myfinances/core/http/transactions'
import { File } from 'expo-file-system'
import * as Sharing from 'expo-sharing'
import { exportStatement } from './export-statement'

const mockWrite = jest.fn()
jest.mock('expo-file-system', () => ({
  Paths: { cache: 'cache-dir' },
  File: jest.fn().mockImplementation((_dir: string, name: string) => ({
    uri: `file:///cache/${name}`,
    write: (...args: unknown[]) => mockWrite(...args),
  })),
}))
jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(),
  shareAsync: jest.fn(),
}))
jest.mock('@myfinances/core/http/transactions', () => ({
  exportTransactions: jest.fn(),
}))

const filters = {
  from: '2026-12-01',
  to: '2026-12-31',
  accountIds: [],
  page: 1,
  sort: { column: 'date' as const, order: 'desc' as const },
}

beforeEach(() => {
  jest.clearAllMocks()
  jest.mocked(exportTransactions).mockResolvedValue({
    fileName: 'extrato.csv',
    bytes: new Uint8Array([1, 2, 3]),
  })
  jest.mocked(Sharing.isAvailableAsync).mockResolvedValue(true)
})

describe('exportStatement', () => {
  it('writes the file in the cache and opens the share sheet', async () => {
    await exportStatement(filters)

    expect(exportTransactions).toHaveBeenCalledWith(filters)
    expect(File).toHaveBeenCalledWith('cache-dir', 'extrato.csv')
    expect(mockWrite).toHaveBeenCalledWith(new Uint8Array([1, 2, 3]))
    expect(Sharing.shareAsync).toHaveBeenCalledWith(
      'file:///cache/extrato.csv',
      {
        mimeType: 'text/csv',
        dialogTitle: 'Exportar extrato',
      },
    )
  })

  it('fails with a friendly message when sharing is unavailable', async () => {
    jest.mocked(Sharing.isAvailableAsync).mockResolvedValue(false)

    await expect(exportStatement(filters)).rejects.toThrow(
      'Não foi possível compartilhar neste aparelho.',
    )
    expect(Sharing.shareAsync).not.toHaveBeenCalled()
  })

  it('does not share when the API fails', async () => {
    jest.mocked(exportTransactions).mockRejectedValue(new Error('boom'))

    await expect(exportStatement(filters)).rejects.toThrow('boom')
    expect(mockWrite).not.toHaveBeenCalled()
  })
})
