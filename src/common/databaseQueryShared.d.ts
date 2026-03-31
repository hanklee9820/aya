export interface ISqlStatement {
  sql: string
  start: number
  end: number
}

export function parseSqlStatements(sql: string): ISqlStatement[]

export function getExecutableSqlSegment(
  sql: string,
  selectionStart: number,
  selectionEnd: number
): string

export function containsWriteStatements(statements: string[]): boolean

export function isWriteStatement(statement: string): boolean
