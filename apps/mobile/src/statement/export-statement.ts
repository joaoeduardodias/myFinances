import type { StatementFilters } from '@myfinances/core'
import { exportTransactions } from '@myfinances/core/http/transactions'
import { File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'

/** Downloads the CSV of the filter into the cache and opens the share sheet. */
export async function exportStatement(filters: StatementFilters) {
  const { fileName, bytes } = await exportTransactions(filters)
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('Não foi possível compartilhar neste aparelho.')
  }
  const file = new File(Paths.cache, fileName)
  await file.write(bytes)
  await Sharing.shareAsync(file.uri, {
    mimeType: 'text/csv',
    dialogTitle: 'Exportar extrato',
  })
}
