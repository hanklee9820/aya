import childProcess from 'node:child_process'
import fs from 'fs-extra'
import os from 'node:os'
import path from 'node:path'
import contain from 'licia/contain'
import { handleEvent } from 'share/main/lib/util'
import {
  IDatabaseSqlExecutionResult,
  IDatabaseSqlStatementResult,
  IpcExecuteDatabaseSql,
  IpcGetDatabaseStatus,
  IpcGetDatabaseTablePreview,
  IpcGetDatabaseTables,
  IpcShowDatabaseQueryWindow,
} from 'common/types'
import {
  containsWriteStatements,
  isWriteStatement,
  parseSqlStatements,
} from 'common/databaseQueryShared'
import { showWin as showDatabaseQueryWin } from '../../window/databaseQuery'
import { getAdbPath } from './base'
import {
  createTablePreview,
  escapeSqliteIdentifier,
  getUserTableNames,
} from './databasePreviewShared'
import {
  parseSqliteTableOutput,
  parseSqliteTableWithHeaderOutput,
} from './sqliteTableOutputShared'
import { listDatabaseFiles } from './databaseShared'
import { deleteFile, pullFile, pushFile, readDir, statFile } from './file'

const SQLITE_TABLES_QUERY =
  "SELECT name FROM sqlite_schema WHERE type = 'table' ORDER BY name COLLATE NOCASE"
const SQLITE_PREVIEW_LIMIT = 100

const getDatabaseStatus: IpcGetDatabaseStatus = async function (deviceId, pkg) {
  const rootPath = getDatabaseRootPath(pkg)

  try {
    await statFile(deviceId, rootPath)
  } catch (err) {
    if (isDatabaseAccessErr(err)) {
      return { status: 'inaccessible', files: [] }
    }

    throw err
  }

  try {
    const files = await listDatabaseFiles(rootPath, (path) =>
      readDir(deviceId, path)
    )

    return {
      status: files.length > 0 ? 'exists' : 'notFound',
      files: files.map((file) => ({
        name: file.name,
        path: file.path,
        mode: file.mode || '',
        mtime:
          file.mtime instanceof Date
            ? file.mtime.getTime()
            : Number(file.mtime || 0),
        size: Number(file.size || 0),
        type: file.type,
      })),
    }
  } catch (err) {
    if (isDatabaseAccessErr(err)) {
      return { status: 'inaccessible', files: [] }
    }

    throw err
  }
}

const getDatabaseTables: IpcGetDatabaseTables = async function (
  deviceId,
  pkg,
  databasePath
) {
  if (!isPackageDatabasePath(pkg, databasePath)) {
    return { tables: [], error: 'inaccessible' }
  }

  try {
    const tableNames = await inspectDatabase(deviceId, databasePath, async (db) =>
      getUserTableNames(await runSqliteJsonQuery(db, SQLITE_TABLES_QUERY, true))
    )

    return {
      tables: tableNames.map((name) => ({ name })),
      error: null,
    }
  } catch (err) {
    return {
      tables: [],
      error: normalizeDatabaseLoadError(err),
    }
  }
}

const getDatabaseTablePreview: IpcGetDatabaseTablePreview = async function (
  deviceId,
  pkg,
  databasePath,
  tableName
) {
  if (!isPackageDatabasePath(pkg, databasePath)) {
    return { columns: [], rows: [], error: 'inaccessible' }
  }

  if (!tableName) {
    return { columns: [], rows: [], error: null }
  }

  try {
    const preview = await inspectDatabase(deviceId, databasePath, async (db) => {
      const escapedTableName = escapeSqliteIdentifier(tableName)
      const columnRows = await runSqliteJsonQuery(
        db,
        `PRAGMA table_info(${escapedTableName})`,
        true
      )

      if (columnRows.length === 0) {
        return { columns: [], rows: [] }
      }

      const dataRows = await runSqliteTableQuery(
        db,
        columnRows.map((row) => row?.name || '').filter((name) => name),
        `SELECT * FROM ${escapedTableName} LIMIT ${SQLITE_PREVIEW_LIMIT}`,
        true
      )

      return createTablePreview(columnRows, dataRows)
    })

    return {
      ...preview,
      error: null,
    }
  } catch (err) {
    return {
      columns: [],
      rows: [],
      error: normalizeDatabaseLoadError(err),
    }
  }
}

const showDatabaseQueryWindow: IpcShowDatabaseQueryWindow = async function (
  context
) {
  showDatabaseQueryWin(context)
}

const executeDatabaseSql: IpcExecuteDatabaseSql = async function (
  context,
  sql,
  confirmed = false
) {
  if (!isPackageDatabasePath(context.pkg, context.databasePath)) {
    return createExecutionResult({
      error: 'inaccessible',
    })
  }

  const statements = parseSqlStatements(sql).map((statement) => statement.sql)
  if (statements.length === 0) {
    return createExecutionResult()
  }

  const containsWrite = containsWriteStatements(statements)
  if (containsWrite && !confirmed) {
    return createExecutionResult({
      requiresConfirmation: true,
      containsWrite: true,
    })
  }

  try {
    return await inspectDatabase(
      context.deviceId,
      context.databasePath,
      async (localDatabasePath) => {
        const results: IDatabaseSqlStatementResult[] = []

        for (const statement of statements) {
          try {
            if (isRowsStatement(statement) && !isWriteStatement(statement)) {
              const preview = await runSqliteTableWithHeaderQuery(
                localDatabasePath,
                statement
              )
              results.push({
                kind: 'rows',
                sql: statement,
                columns: preview.columns,
                rows: preview.rows,
                message:
                  preview.rows.length > 0
                    ? `${preview.rows.length} row(s)`
                    : '0 row(s)',
                error: '',
              })
            } else {
              const affectedRows = await runSqliteChangesQuery(
                localDatabasePath,
                statement
              )
              results.push({
                kind: 'message',
                sql: statement,
                columns: [],
                rows: [],
                message:
                  affectedRows === null
                    ? 'Statement executed successfully'
                    : `Statement executed successfully (${affectedRows} row(s) affected)`,
                error: '',
              })
            }
          } catch (err) {
            results.push({
              kind: 'error',
              sql: statement,
              columns: [],
              rows: [],
              message: '',
              error: getErrorMessage(err),
            })
            return createExecutionResult({
              containsWrite,
              results,
            })
          }
        }

        if (containsWrite) {
          try {
            await syncDatabaseToDevice(
              context.deviceId,
              context.databasePath,
              localDatabasePath
            )
            results.push({
              kind: 'message',
              sql: '',
              columns: [],
              rows: [],
              message: 'Changes synced back to device',
              error: '',
            })
          } catch (err) {
            results.push({
              kind: 'error',
              sql: '',
              columns: [],
              rows: [],
              message: '',
              error: `Failed to sync changes back to device: ${getErrorMessage(err)}`,
            })
          }
        }

        return createExecutionResult({
          containsWrite,
          results,
        })
      }
    )
  } catch (err) {
    return createExecutionResult({
      containsWrite,
      error: normalizeDatabaseLoadError(err),
    })
  }
}

async function inspectDatabase<T>(
  deviceId: string,
  databasePath: string,
  inspect: (localDatabasePath: string) => Promise<T>
) {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'aya-database-'))
  const localDatabasePath = path.join(tempDir, path.basename(databasePath))

  try {
    await pullFile(deviceId, databasePath, localDatabasePath)
    await pullOptionalDatabaseSidecar(
      deviceId,
      `${databasePath}-wal`,
      `${localDatabasePath}-wal`
    )
    await pullOptionalDatabaseSidecar(
      deviceId,
      `${databasePath}-shm`,
      `${localDatabasePath}-shm`
    )

    return await inspect(localDatabasePath)
  } finally {
    await fs.remove(tempDir).catch(() => {})
  }
}

async function pullOptionalDatabaseSidecar(
  deviceId: string,
  remotePath: string,
  localPath: string
) {
  try {
    await pullFile(deviceId, remotePath, localPath)
  } catch {
    // ignore missing or inaccessible WAL/SHM sidecars
  }
}

async function syncDatabaseToDevice(
  deviceId: string,
  remotePath: string,
  localPath: string
) {
  await pushFile(deviceId, localPath, remotePath)

  for (const suffix of ['-wal', '-shm']) {
    const localSidecar = `${localPath}${suffix}`
    const remoteSidecar = `${remotePath}${suffix}`

    if (await fs.pathExists(localSidecar)) {
      await pushFile(deviceId, localSidecar, remoteSidecar)
    } else {
      await deleteFile(deviceId, remoteSidecar).catch(() => {})
    }
  }
}

async function runSqliteJsonQuery(
  databasePath: string,
  query: string,
  readonly = false
) {
  const output = await runSqliteCommand(databasePath, query, 'json', readonly)
  if (!output.trim()) {
    return []
  }

  return JSON.parse(output)
}

async function runSqliteTableQuery(
  databasePath: string,
  columns: string[],
  query: string,
  readonly = false
) {
  const output = await runSqliteCommand(databasePath, query, 'quote', readonly)

  if (!output.trim()) {
    return []
  }

  return parseSqliteTableOutput(columns, output)
}

async function runSqliteTableWithHeaderQuery(
  databasePath: string,
  query: string,
  readonly = false
) {
  const output = await runSqliteCommand(
    databasePath,
    query,
    'quote-header',
    readonly
  )

  if (!output.trim()) {
    return { columns: [], rows: [] }
  }

  return parseSqliteTableWithHeaderOutput(output)
}

async function runSqliteChangesQuery(databasePath: string, statement: string) {
  const rows = await runSqliteJsonQuery(
    databasePath,
    `${statement}; SELECT changes() AS affectedRows`
  )
  const affectedRows = rows[rows.length - 1]?.affectedRows

  if (typeof affectedRows === 'number') {
    return affectedRows
  }

  return null
}

async function runSqliteCommand(
  databasePath: string,
  query: string,
  mode: 'plain' | 'json' | 'quote' | 'quote-header' = 'plain',
  readonly = false
) {
  const sqlitePath = getSqlite3Path()
  const args: string[] = []

  if (readonly) {
    args.push('-readonly')
  }
  if (mode === 'json') {
    args.push('-json')
  } else if (mode === 'quote' || mode === 'quote-header') {
    args.push('-quote')
    if (mode === 'quote-header') {
      args.push('-header')
    }
  }
  args.push(databasePath, query)

  return new Promise<string>((resolve, reject) => {
    const sqlite = childProcess.spawn(sqlitePath, args, {
      env: { ...process.env },
    })

    let stdout = ''
    let stderr = ''

    sqlite.stdout.on('data', (data) => {
      stdout += data.toString()
    })
    sqlite.stderr.on('data', (data) => {
      stderr += data.toString()
    })
    sqlite.on('error', reject)
    sqlite.on('close', (code) => {
      if (code !== 0) {
        reject(new Error(stderr.trim() || stdout.trim() || 'sqlite3 failed'))
        return
      }

      resolve(stdout.trim())
    })
  })
}

function getSqlite3Path() {
  const adbPath = getAdbPath()
  const sqlitePath = path.join(
    path.dirname(adbPath),
    process.platform === 'win32' ? 'sqlite3.exe' : 'sqlite3'
  )

  if (fs.existsSync(sqlitePath)) {
    return sqlitePath
  }

  return 'sqlite3'
}

function getDatabaseRootPath(pkg: string) {
  return `/data/data/${pkg}/`
}

function isPackageDatabasePath(pkg: string, databasePath: string) {
  return databasePath.startsWith(getDatabaseRootPath(pkg))
}

function isRowsStatement(statement: string) {
  const keyword = getLeadingKeyword(statement)

  return (
    keyword === 'select' ||
    keyword === 'pragma' ||
    keyword === 'explain' ||
    keyword === 'with'
  )
}

function getLeadingKeyword(statement: string) {
  const normalized = statement.trim()
  return normalized.match(/^[A-Za-z]+/)?.[0]?.toLowerCase() || ''
}

function createExecutionResult(
  overrides: Partial<IDatabaseSqlExecutionResult> = {}
): IDatabaseSqlExecutionResult {
  return {
    requiresConfirmation: false,
    containsWrite: false,
    error: null,
    results: [],
    ...overrides,
  }
}

function isDatabaseAccessErr(err: unknown) {
  const message = err instanceof Error ? err.message : String(err)
  const normalized = message.toLowerCase()

  return (
    contain(normalized, 'not debuggable') ||
    contain(normalized, 'permission denied') ||
    contain(normalized, 'run-as') ||
    contain(normalized, 'failed to stat file')
  )
}

function normalizeDatabaseLoadError(err: unknown) {
  if (isDatabaseAccessErr(err)) {
    return 'inaccessible'
  }

  const message = getErrorMessage(err).toLowerCase()

  if (
    contain(message, 'not a database') ||
    contain(message, 'malformed') ||
    contain(message, 'file is not a database')
  ) {
    return 'invalid'
  }

  if (
    contain(message, 'enoent') ||
    contain(message, 'not found') ||
    contain(message, 'command not found') ||
    contain(message, 'unknown option')
  ) {
    return 'sqliteUnavailable'
  }

  return 'unknown'
}

function getErrorMessage(err: unknown) {
  return err instanceof Error ? err.message : String(err)
}

export function init() {
  handleEvent('getDatabaseStatus', getDatabaseStatus)
  handleEvent('getDatabaseTables', getDatabaseTables)
  handleEvent('getDatabaseTablePreview', getDatabaseTablePreview)
  handleEvent('showDatabaseQueryWindow', showDatabaseQueryWindow)
  handleEvent('executeDatabaseSql', executeDatabaseSql)
}
