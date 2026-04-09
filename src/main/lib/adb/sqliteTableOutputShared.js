export function parseSqliteTableOutput(columns, output) {
  return mapRowsToObjects(columns, parseSqliteQuoteRows(output))
}

export function parseSqliteTableWithHeaderOutput(output) {
  const rows = parseSqliteQuoteRows(output)
  const header = rows.shift() || []
  const columns = header.map((value) => (value === null ? '' : value))

  return {
    columns,
    rows: mapRowsToObjects(columns, rows),
  }
}

function parseSqliteQuoteRows(output) {
  const rows = []
  let row = []
  let value = ''
  let inQuotedString = false
  let inBlobLiteral = false
  let wasQuotedString = false
  let hasValue = false

  const pushValue = () => {
    if (!hasValue && row.length === 0) {
      return
    }

    if (wasQuotedString) {
      row.push(value)
    } else if (value === 'NULL') {
      row.push(null)
    } else {
      row.push(value)
    }

    value = ''
    wasQuotedString = false
    hasValue = false
  }

  const pushRow = () => {
    pushValue()
    if (row.length === 0) {
      return
    }

    rows.push(row)
    row = []
  }

  for (let i = 0; i < output.length; i += 1) {
    const char = output[i]

    if (inQuotedString) {
      if (char === "'") {
        if (output[i + 1] === "'") {
          value += "'"
          i += 1
        } else {
          inQuotedString = false
        }
      } else {
        value += char
      }
      continue
    }

    if (inBlobLiteral) {
      value += char
      if (char === "'") {
        inBlobLiteral = false
      }
      hasValue = true
      continue
    }

    if (char === "'") {
      if (!hasValue) {
        inQuotedString = true
        wasQuotedString = true
        hasValue = true
      } else if (/^[Xx]$/.test(value)) {
        inBlobLiteral = true
        value += char
        hasValue = true
      } else {
        value += char
        hasValue = true
      }
      continue
    }

    if (char === ',') {
      pushValue()
      continue
    }

    if (char === '\n') {
      pushRow()
      continue
    }

    if (char === '\r') {
      continue
    }

    value += char
    hasValue = true
  }

  if (hasValue || row.length > 0) {
    pushRow()
  }

  return rows
}

function mapRowsToObjects(columns, rows) {
  return rows.map((values) => {
    const row = {}

    columns.forEach((column, index) => {
      row[column] =
        typeof values[index] === 'undefined' ? null : values[index]
    })

    return row
  })
}
