import {
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from 'react'
import LunaModal from 'luna-modal'
import LunaToolbar, {
  LunaToolbarSeparator,
  LunaToolbarSpace,
  LunaToolbarText,
} from 'luna-toolbar/react'
import LunaSplitPane, { LunaSplitPaneItem } from 'luna-split-pane/react'
import getUrlParam from 'licia/getUrlParam'
import className from 'licia/className'
import { t } from 'common/util'
import { getExecutableSqlSegment } from 'common/databaseQueryShared'
import {
  createDatabaseResultExport,
  DatabaseResultExportFormat,
  getDatabaseResultExportFileName,
} from './resultExport'
import {
  IDatabaseLoadError,
  IDatabaseQueryContext,
  IDatabaseSqlStatementResult,
} from 'common/types'
import ToolbarIcon from 'share/renderer/components/ToolbarIcon'
import queryDatabaseIcon from '../icon/query-database.svg'
import { notify } from 'share/renderer/lib/util'
import Style from './App.module.scss'

const context: IDatabaseQueryContext = {
  deviceId: getUrlParam('deviceId') || '',
  pkg: getUrlParam('pkg') || '',
  databasePath: getUrlParam('databasePath') || '',
  appName: getUrlParam('appName') || '',
  databaseName: getUrlParam('databaseName') || '',
}
const isPreviewMode = getUrlParam('preview') === '1'

export default function App() {
  const [sql, setSql] = useState(t('databaseQuerySelectExample'))
  const [results, setResults] = useState<IDatabaseSqlStatementResult[]>([])
  const [isExecuting, setIsExecuting] = useState(false)
  const textAreaRef = useRef<HTMLTextAreaElement>(null)
  const rowResult = getRowResult(results)

  useEffect(() => {
    preload.setTitle(
      `${context.databaseName || context.databasePath} - ${t('databaseQuery')}`
    )
  }, [])

  useEffect(() => {
    if (isPreviewMode) {
      setResults(createPreviewResults())
    }
  }, [])

  async function execute(confirmed = false, sqlText?: string) {
    const textArea = textAreaRef.current
    const executableSql =
      sqlText ??
      getExecutableSqlSegment(
        sql,
        textArea?.selectionStart ?? 0,
        textArea?.selectionEnd ?? 0
      )

    if (!executableSql.trim()) {
      notify(t('databaseQueryNoSql'), { icon: 'error' })
      return
    }

    setIsExecuting(true)

    try {
      if (isPreviewMode) {
        setResults(createPreviewResults(executableSql))
        return
      }

      const result = await main.executeDatabaseSql(
        context,
        executableSql,
        confirmed
      )

      if (result.requiresConfirmation) {
        const confirmedWrite = await LunaModal.confirm(
          t('databaseQueryWriteConfirm')
        )
        if (confirmedWrite) {
          await execute(true, executableSql)
        }
        return
      }

      if (result.error) {
        setResults([
          createErrorResult(getDatabaseLoadErrorMessage(result.error)),
        ])
        return
      }

      setResults(result.results)

      const syncError = result.results.find(
        (item) => item.kind === 'error' && item.sql === ''
      )
      if (syncError) {
        notify(t('databaseQuerySyncFailed'), { icon: 'error' })
      } else if (result.containsWrite) {
        notify(t('databaseQuerySyncSuccess'), { icon: 'success' })
      }
    } catch {
      setResults([createErrorResult(t('commonErr'))])
      notify(t('commonErr'), { icon: 'error' })
    } finally {
      setIsExecuting(false)
    }
  }

  function clearAll() {
    setSql('')
    setResults([])
    textAreaRef.current?.focus()
  }

  async function exportResults(format: DatabaseResultExportFormat) {
    if (!rowResult) {
      return
    }

    try {
      const { canceled, filePath } = await main.showSaveDialog({
        title: t('databaseQueryExport'),
        defaultPath: getDatabaseResultExportFileName(
          context.databaseName,
          format
        ),
        filters: [
          {
            name: format.toUpperCase(),
            extensions: [format],
          },
        ],
      })
      if (canceled || !filePath) {
        return
      }

      await node.writeFile(filePath, createDatabaseResultExport(format, rowResult))
      notify(t('databaseQueryExported', { path: filePath }), {
        icon: 'success',
      })
    } catch {
      notify(t('databaseQueryExportFailed'), { icon: 'error' })
    }
  }

  return (
    <div className={Style.app}>
      <LunaToolbar className="panel-toolbar">
        <ToolbarIcon
          icon="text"
          iconSrc={queryDatabaseIcon}
          className={Style.queryAction}
          title={t('start')}
          disabled={isExecuting}
          onClick={() => execute()}
        />
        <LunaToolbarSeparator />
        <ToolbarIcon
          icon="clear"
          title={t('clear')}
          disabled={isExecuting && results.length === 0 && !sql}
          onClick={clearAll}
        />
        <LunaToolbarSeparator />
        <LunaToolbarText text={`${t('currentApp')}: ${context.appName || '-'}`} />
        <LunaToolbarSeparator />
        <LunaToolbarText text={`${t('database')}: ${context.databaseName || '-'}`} />
        <LunaToolbarSpace />
        <LunaToolbarText text={t('databaseQueryHint')} />
      </LunaToolbar>
      <div className={Style.body}>
        <LunaSplitPane direction="vertical">
          <LunaSplitPaneItem minSize={180} weight={38}>
            <div className={Style.section}>
              <div className={Style.sectionHeader}>{t('databaseQuery')}</div>
              <div className={Style.sectionBody}>
                <textarea
                  ref={textAreaRef}
                  className={Style.editor}
                  value={sql}
                  spellCheck={false}
                  onChange={(e) => setSql(e.target.value)}
                />
              </div>
            </div>
          </LunaSplitPaneItem>
          <LunaSplitPaneItem minSize={220} weight={62}>
            <div className={Style.section}>
              <div className={`${Style.sectionHeader} ${Style.resultHeader}`}>
                <span>{t('databaseQueryRows')}</span>
                {rowResult && (
                  <div className={Style.exportActions}>
                    <button
                      type="button"
                      className={Style.exportButton}
                      onClick={() => exportResults('json')}
                    >
                      {t('databaseQueryExportJson')}
                    </button>
                    <button
                      type="button"
                      className={Style.exportButton}
                      onClick={() => exportResults('csv')}
                    >
                      {t('databaseQueryExportCsv')}
                    </button>
                  </div>
                )}
              </div>
              <div className={Style.results}>
                <ResultPanel results={results} />
              </div>
            </div>
          </LunaSplitPaneItem>
        </LunaSplitPane>
      </div>
    </div>
  )
}

function ResultPanel({
  results,
}: {
  results: IDatabaseSqlStatementResult[]
}) {
  const rowResult = getRowResult(results)
  const errorResult = [...results]
    .reverse()
    .find((result) => result.kind === 'error')
  const messageResult = [...results]
    .reverse()
    .find((result) => result.kind === 'message')

  if (rowResult) {
    return <ResultTable result={rowResult} />
  }

  if (errorResult) {
    return <div className={Style.empty}>{errorResult.error || t('commonErr')}</div>
  }

  if (messageResult) {
    return (
      <div className={Style.empty}>
        {messageResult.message || t('databaseQueryNoRows')}
      </div>
    )
  }

  return <div className={Style.empty}>{t('databaseQueryHint')}</div>
}

function getRowResult(results: IDatabaseSqlStatementResult[]) {
  return [...results]
    .reverse()
    .find((result) => result.kind === 'rows')
}

function ResultTable({ result }: { result: IDatabaseSqlStatementResult }) {
  const defaultColumnWidth = 180
  const minColumnWidth = 96
  const [columnWidths, setColumnWidths] = useState<Record<string, number>>({})
  const resizeRef = useRef<{
    column: string
    startX: number
    startWidth: number
  } | null>(null)
  const tableMinWidth = Math.max(
    result.columns.reduce(
      (total, column) => total + (columnWidths[column] || defaultColumnWidth),
      0
    ),
    720
  )

  useEffect(() => {
    const nextWidths: Record<string, number> = {}

    result.columns.forEach((column) => {
      nextWidths[column] = columnWidths[column] || defaultColumnWidth
    })

    setColumnWidths(nextWidths)
  }, [result.columns.join('|')])

  useEffect(() => {
    const onMouseMove = (event: MouseEvent) => {
      const activeResize = resizeRef.current
      if (!activeResize) {
        return
      }

      const nextWidth = Math.max(
        minColumnWidth,
        activeResize.startWidth + event.clientX - activeResize.startX
      )

      setColumnWidths((prev) => ({
        ...prev,
        [activeResize.column]: nextWidth,
      }))
    }

    const stopResize = () => {
      if (!resizeRef.current) {
        return
      }

      resizeRef.current = null
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
    }

    window.addEventListener('mousemove', onMouseMove)
    window.addEventListener('mouseup', stopResize)

    return () => {
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('mouseup', stopResize)
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
    }
  }, [])

  if (result.columns.length === 0) {
    return <div className={Style.empty}>{t('databaseQueryNoRows')}</div>
  }

  function startResize(column: string, event: ReactMouseEvent<HTMLSpanElement>) {
    event.preventDefault()
    event.stopPropagation()

    resizeRef.current = {
      column,
      startX: event.clientX,
      startWidth: columnWidths[column] || defaultColumnWidth,
    }

    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'
  }

  return (
    <div className={Style.tableScroll}>
      <table className={Style.table} style={{ minWidth: `${tableMinWidth}px` }}>
        <colgroup>
          {result.columns.map((column) => (
            <col
              key={column}
              style={{ width: `${columnWidths[column] || defaultColumnWidth}px` }}
            />
          ))}
        </colgroup>
        <thead>
          <tr>
            {result.columns.map((column) => (
              <th key={column}>
                <div className={Style.columnHeader}>
                  <span className={Style.columnTitle}>{column}</span>
                  <span
                    className={Style.resizeHandle}
                    onMouseDown={(event) => startResize(column, event)}
                  />
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {result.rows.length > 0 ? (
            result.rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {result.columns.map((column) => (
                  <td key={column}>
                    <span
                      className={className(Style.cell, {
                        [Style.nullCell]: row[column] === 'NULL',
                      })}
                      title={row[column] || ''}
                    >
                      {row[column] || ''}
                    </span>
                  </td>
                ))}
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={result.columns.length}>
                <div className={Style.emptyInline}>{t('databaseQueryNoRows')}</div>
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}

function createErrorResult(error: string): IDatabaseSqlStatementResult {
  return {
    kind: 'error',
    sql: '',
    columns: [],
    rows: [],
    message: '',
    error,
  }
}

function createPreviewResults(
  sqlText = t('databaseQuerySelectExample')
): IDatabaseSqlStatementResult[] {
  return [
    {
      kind: 'rows',
      sql: sqlText,
      columns: [
        'id',
        'customer_name',
        'phone',
        'city',
        'order_no',
        'status',
        'updated_at',
        'remark',
      ],
      rows: [
        {
          id: '1024',
          customer_name: 'Shanghai Retail',
          phone: '13800138000',
          city: 'Shanghai',
          order_no: 'SO-20260331-0001',
          status: 'Synced',
          updated_at: '2026-03-31 10:24:18',
          remark: 'Chrome preview sample row for database query layout',
        },
        {
          id: '1025',
          customer_name: 'Suzhou Market',
          phone: '13900139000',
          city: 'Suzhou',
          order_no: 'SO-20260331-0002',
          status: 'Pending',
          updated_at: '2026-03-31 10:25:41',
          remark: 'This row intentionally keeps more columns visible for scroll check',
        },
        {
          id: '1026',
          customer_name: 'Nanjing Branch',
          phone: '13700137000',
          city: 'Nanjing',
          order_no: 'SO-20260331-0003',
          status: 'NULL',
          updated_at: '2026-03-31 10:29:07',
          remark: 'NULL status demonstrates empty-state styling in preview',
        },
      ],
      message: '3 rows (preview)',
      error: '',
    },
  ]
}

function getDatabaseLoadErrorMessage(error: IDatabaseLoadError) {
  switch (error) {
    case 'inaccessible':
      return t('databaseInaccessible')
    case 'invalid':
      return t('databaseInvalid')
    case 'sqliteUnavailable':
      return t('databaseQuerySqliteUnavailable')
    default:
      return t('databaseLoadFailed')
  }
}
