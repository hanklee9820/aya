export interface IDatabaseTableRow {
  name?: string
}

export interface IDatabasePreviewRow {
  [key: string]: unknown
}

export interface IDatabaseTablePreview {
  columns: string[]
  rows: Array<Record<string, string>>
}

export function isSystemTable(name: string): boolean

export function getUserTableNames(rows: IDatabaseTableRow[]): string[]

export function escapeSqliteIdentifier(identifier: string): string

export function createTablePreview(
  columnRows: IDatabaseTableRow[],
  dataRows: IDatabasePreviewRow[]
): IDatabaseTablePreview
