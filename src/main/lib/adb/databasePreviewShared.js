export function isSystemTable(name) {
  if (!name) {
    return true
  }

  return name.startsWith('sqlite_') || name === 'android_metadata'
}

export function getUserTableNames(rows) {
  return rows
    .map((row) => row?.name || '')
    .filter((name) => name && !isSystemTable(name))
}

export function escapeSqliteIdentifier(identifier) {
  return `"${String(identifier).replaceAll('"', '""')}"`
}

export function createTablePreview(columnRows, dataRows) {
  const columns = columnRows
    .map((row) => row?.name || '')
    .filter((name) => name)

  return {
    columns,
    rows: dataRows.map((row) => {
      const normalizedRow = {}

      for (const column of columns) {
        normalizedRow[column] = normalizePreviewValue(row?.[column])
      }

      return normalizedRow
    }),
  }
}

function normalizePreviewValue(value) {
  if (value === null || typeof value === 'undefined') {
    return 'NULL'
  }

  if (typeof value === 'string') {
    return value
  }

  if (typeof value === 'object') {
    return JSON.stringify(value)
  }

  return String(value)
}
