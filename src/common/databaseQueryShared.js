const WRITE_KEYWORDS = new Set([
  'insert',
  'update',
  'delete',
  'replace',
  'create',
  'drop',
  'alter',
  'vacuum',
  'reindex',
  'attach',
  'detach',
  'begin',
  'commit',
  'rollback',
])

export function parseSqlStatements(sql) {
  const statements = []
  let state = 'normal'
  let start = 0

  for (let i = 0; i < sql.length; i++) {
    const char = sql[i]
    const next = sql[i + 1]

    switch (state) {
      case 'line-comment':
        if (char === '\n') {
          state = 'normal'
        }
        continue
      case 'block-comment':
        if (char === '*' && next === '/') {
          state = 'normal'
          i++
        }
        continue
      case 'single-quote':
        if (char === "'") {
          if (next === "'") {
            i++
          } else {
            state = 'normal'
          }
        }
        continue
      case 'double-quote':
        if (char === '"') {
          if (next === '"') {
            i++
          } else {
            state = 'normal'
          }
        }
        continue
      case 'backtick':
        if (char === '`') {
          state = 'normal'
        }
        continue
      case 'bracket':
        if (char === ']') {
          state = 'normal'
        }
        continue
    }

    if (char === '-' && next === '-') {
      state = 'line-comment'
      i++
      continue
    }
    if (char === '/' && next === '*') {
      state = 'block-comment'
      i++
      continue
    }
    if (char === "'") {
      state = 'single-quote'
      continue
    }
    if (char === '"') {
      state = 'double-quote'
      continue
    }
    if (char === '`') {
      state = 'backtick'
      continue
    }
    if (char === '[') {
      state = 'bracket'
      continue
    }

    if (char === ';') {
      pushStatement(statements, sql, start, i + 1)
      start = i + 1
    }
  }

  pushStatement(statements, sql, start, sql.length)

  return statements
}

export function getExecutableSqlSegment(sql, selectionStart, selectionEnd) {
  const start = Math.min(selectionStart, selectionEnd)
  const end = Math.max(selectionStart, selectionEnd)

  if (start !== end) {
    return sql.slice(start, end).trim()
  }

  const statements = parseSqlStatements(sql)
  if (statements.length === 0) {
    return ''
  }

  for (const statement of statements) {
    if (start >= statement.start && start <= statement.end) {
      return statement.sql
    }
  }

  const nextStatement = statements.find((statement) => statement.start > start)
  if (nextStatement) {
    return nextStatement.sql
  }

  return statements[statements.length - 1].sql
}

export function containsWriteStatements(statements) {
  return statements.some((statement) => isWriteStatement(statement))
}

export function isWriteStatement(statement) {
  const normalized = stripLeadingComments(statement).trim()
  if (!normalized) {
    return false
  }

  const keyword = normalized.match(/^[A-Za-z]+/)?.[0]?.toLowerCase() || ''
  if (WRITE_KEYWORDS.has(keyword)) {
    return true
  }

  if (keyword !== 'pragma') {
    return false
  }

  return /=/.test(normalized)
}

function pushStatement(statements, sql, rawStart, rawEnd) {
  const raw = sql.slice(rawStart, rawEnd)
  const leftTrimmed = raw.trimStart()
  const rightTrimmed = leftTrimmed.replace(/\s+$/, '')
  const sqlText = stripLeadingComments(rightTrimmed.replace(/;+$/, '').trim()).trim()

  if (!sqlText) {
    return
  }

  const leadingWhitespace = raw.length - leftTrimmed.length
  const trailingWhitespace = leftTrimmed.length - rightTrimmed.length
  const trailingSemicolons = rightTrimmed.length - rightTrimmed.replace(/;+$/, '').length

  const start = rawStart + leadingWhitespace
  const end = rawEnd - trailingWhitespace - trailingSemicolons

  statements.push({
    sql: sqlText,
    start,
    end,
  })
}

function stripLeadingComments(sql) {
  let output = sql

  while (true) {
    const trimmed = output.trimStart()
    if (trimmed.startsWith('--')) {
      const lineEnd = trimmed.indexOf('\n')
      output = lineEnd === -1 ? '' : trimmed.slice(lineEnd + 1)
      continue
    }
    if (trimmed.startsWith('/*')) {
      const commentEnd = trimmed.indexOf('*/')
      output = commentEnd === -1 ? '' : trimmed.slice(commentEnd + 2)
      continue
    }

    return trimmed
  }
}
