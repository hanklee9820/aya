import type { IDatabaseSqlStatementResult } from 'common/types'

export type DatabaseResultExportFormat = 'json' | 'csv'

export function createDatabaseResultExport(
  format: DatabaseResultExportFormat,
  result: IDatabaseSqlStatementResult
) {
  if (format === 'json') {
    return `${JSON.stringify(result.rows, null, 2)}\n`
  }

  const rows = [
    result.columns,
    ...result.rows.map((row) =>
      result.columns.map((column) => row[column] || '')
    ),
  ]

  return `\ufeff${rows.map((row) => row.map(escapeCsvValue).join(',')).join('\r\n')}\r\n`
}

export function getDatabaseResultExportFileName(
  databaseName: string,
  format: DatabaseResultExportFormat
) {
  const fileName = databaseName.replace(/[\\/:*?"<>|]/g, '_') || 'query-result'

  return `${fileName}.${format}`
}

function escapeCsvValue(value: string) {
  return /[",\r\n]/.test(value)
    ? `"${value.replace(/"/g, '""')}"`
    : value
}
