export function parseSqliteTableOutput(
  columns: string[],
  output: string
): Array<Record<string, string | null>>

export function parseSqliteTableWithHeaderOutput(output: string): {
  columns: string[]
  rows: Array<Record<string, string | null>>
}
