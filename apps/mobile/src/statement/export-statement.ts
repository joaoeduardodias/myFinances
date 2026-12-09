import type { StatementFilters } from '@myfinances/core'
import { exportTransactions } from '@myfinances/core/http/transactions'
import { File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'

/** The only export failure whose message is meant for the user. */
export class SharingUnavailableError extends Error {
  constructor() {
    super('Não foi possível compartilhar neste aparelho.')
    this.name = 'SharingUnavailableError'
  }
}

/** Downloads the CSV of the filter into the cache and opens the share sheet. */
export async function exportStatement(filters: StatementFilters) {
  const { fileName, bytes } = await exportTransactions(filters)
  if (!(await Sharing.isAvailableAsync())) {
    throw new SharingUnavailableError()
  }
  const file = new File(Paths.cache, fileName)
  await file.write(bytes)
  await Sharing.shareAsync(file.uri, {
    mimeType: 'text/csv',
    dialogTitle: 'Exportar extrato',
  })
}
