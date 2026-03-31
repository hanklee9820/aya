export interface IDatabaseEntry {
  name: string
  directory: boolean
  mode?: string
  mtime?: Date | number
  size?: number
}

export interface IDatabaseFileEntry {
  name: string
  path: string
  type: 'DB' | 'SQLITE' | 'SQLITE3'
  mode?: string
  mtime?: Date | number
  size?: number
}

export const DATABASE_EXTENSIONS: string[]

export function isDatabaseFile(name: string): boolean

export function getDatabaseFileType(
  name: string
): 'DB' | 'SQLITE' | 'SQLITE3'

export function listDatabaseFiles(
  rootPath: string,
  readDir: (path: string) => Promise<IDatabaseEntry[]>
): Promise<IDatabaseFileEntry[]>
