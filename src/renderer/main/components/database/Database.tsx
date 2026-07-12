import { observer } from 'mobx-react-lite'
import LunaToolbar, {
  LunaToolbarInput,
  LunaToolbarSeparator,
  LunaToolbarSpace,
  LunaToolbarText,
} from 'luna-toolbar/react'
import LunaSplitPane, { LunaSplitPaneItem } from 'luna-split-pane/react'
import className from 'licia/className'
import dateFormat from 'licia/dateFormat'
import fileSize from 'licia/fileSize'
import DataGrid from 'luna-data-grid'
import LunaDataGrid from 'luna-data-grid/react'
import toEl from 'licia/toEl'
import { useEffect, useRef, useState } from 'react'
import { t } from 'common/util'
import {
  IDatabaseFile,
  IDatabaseLoadError,
  IDatabaseTableItem,
  IDatabaseTablePreview,
} from 'common/types'
import ToolbarIcon from 'share/renderer/components/ToolbarIcon'
import { useWindowResize } from 'share/renderer/lib/hooks'
import sqliteIcon from '../../../icon/sqlite.svg'
import Style from './Database.module.scss'
import {
  formatDatabaseNameHtml,
  formatPreviewCellHtml,
} from './format.js'
import store from '../../store'

const emptyTopPackage = {
  name: '',
  label: '',
}

const emptyPreview: IDatabaseTablePreview = {
  columns: [],
  rows: [],
}

export default observer(function Database() {
  const [topPackage, setTopPackage] = useState(emptyTopPackage)
  const [files, setFiles] = useState<DatabaseFileRow[]>([])
  const [tables, setTables] = useState<IDatabaseTableItem[]>([])
  const [preview, setPreview] = useState<IDatabaseTablePreview>(emptyPreview)
  const [filter, setFilter] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isTableLoading, setIsTableLoading] = useState(false)
  const [isPreviewLoading, setIsPreviewLoading] = useState(false)
  const [refreshToken, setRefreshToken] = useState(0)
  const [databaseWeights, setDatabaseWeights] = useState([50, 50])
  const [selectedDatabasePath, setSelectedDatabasePath] = useState('')
  const [selectedTableName, setSelectedTableName] = useState('')
  const [tableError, setTableError] = useState<IDatabaseLoadError | null>(null)
  const [previewError, setPreviewError] = useState<IDatabaseLoadError | null>(
    null
  )
  const databaseGridRef = useRef<DataGrid>(null)
  const databasePaneRef = useRef<HTMLDivElement>(null)
  const tableGridRef = useRef<DataGrid>(null)
  const previewGridRef = useRef<DataGrid>(null)
  const selectedDatabasePathRef = useRef('')
  const topPackageNameRef = useRef('')
  const autoLoadedDeviceIdRef = useRef('')
  const handledRefreshTokenRef = useRef(0)
  const { device } = store

  useEffect(() => {
    selectedDatabasePathRef.current = selectedDatabasePath
  }, [selectedDatabasePath])

  useWindowResize(() => {
    databaseGridRef.current?.fit()
    tableGridRef.current?.fit()
    previewGridRef.current?.fit()
  })

  useEffect(() => {
    databaseGridRef.current?.fit()
    tableGridRef.current?.fit()
    previewGridRef.current?.fit()
  }, [files.length, tables.length, preview.columns.length, preview.rows.length])

  useEffect(() => {
    const pane = databasePaneRef.current
    if (!pane) {
      return
    }

    // LunaSplitPane assigns the real item height after children mount. Keep
    // the list grid fitted to that height so its columns fill the top half.
    const observer = new ResizeObserver(() => databaseGridRef.current?.fit())
    observer.observe(pane)

    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (store.panel !== 'database') {
      return
    }

    if (!device) {
      autoLoadedDeviceIdRef.current = ''
      topPackageNameRef.current = ''
      setTopPackage(emptyTopPackage)
      setFiles([])
      setIsLoading(false)
      resetDetails()
      return
    }

    const shouldAutoRefresh = autoLoadedDeviceIdRef.current !== device.id
    const shouldManualRefresh =
      refreshToken !== handledRefreshTokenRef.current

    if (!shouldAutoRefresh && !shouldManualRefresh) {
      return
    }

    autoLoadedDeviceIdRef.current = device.id
    handledRefreshTokenRef.current = refreshToken

    let destroyed = false

    const refresh = async () => {
      if (!destroyed) {
        setIsLoading(true)
      }

      try {
        const currentTopPackage = await main.getTopPackage(device.id)
        if (!currentTopPackage.name) {
          if (!destroyed) {
            topPackageNameRef.current = ''
            setTopPackage(emptyTopPackage)
            setFiles([])
            resetDetails()
          }
        } else {
          let label = currentTopPackage.name
          try {
            const packageInfos = await main.getPackageInfos(device.id, [
              currentTopPackage.name,
            ])
            label = packageInfos[0]?.label || label
          } catch {
            // ignore
          }

          if (topPackageNameRef.current !== currentTopPackage.name) {
            topPackageNameRef.current = currentTopPackage.name
            if (!destroyed) {
              resetDetails()
            }
          }

          if (!destroyed) {
            setTopPackage({
              name: currentTopPackage.name,
              label,
            })
          }

          const result = await main.getDatabaseStatus(
            device.id,
            currentTopPackage.name
          )
          if (!destroyed) {
            const nextFiles = result.files.map(toDatabaseFileRow)

            setFiles(nextFiles)

            if (
              selectedDatabasePathRef.current &&
              !nextFiles.some(
                (file) => file.path === selectedDatabasePathRef.current
              )
            ) {
              resetDetails()
            }
          }
        }
      } catch {
        if (!destroyed) {
          setFiles([])
          resetDetails()
        }
      } finally {
        if (!destroyed) {
          setIsLoading(false)
        }
      }
    }

    void refresh()

    return () => {
      destroyed = true
    }
  }, [device, refreshToken, store.panel])

  useEffect(() => {
    if (
      store.panel !== 'database' ||
      !device ||
      !topPackage.name ||
      !selectedDatabasePath
    ) {
      setTables([])
      setTableError(null)
      setSelectedTableName('')
      setPreview(emptyPreview)
      setPreviewError(null)
      setIsTableLoading(false)
      return
    }

    let destroyed = false

    const loadTables = async () => {
      setIsTableLoading(true)
      setTableError(null)
      setTables([])
      setSelectedTableName('')
      setPreview(emptyPreview)
      setPreviewError(null)

      try {
        const result = await main.getDatabaseTables(
          device.id,
          topPackage.name,
          selectedDatabasePath
        )
        if (destroyed) {
          return
        }

        setTables(result.tables)
        setTableError(result.error)
        setSelectedTableName(result.tables[0]?.name || '')
      } catch {
        if (!destroyed) {
          setTables([])
          setTableError('unknown')
        }
      } finally {
        if (!destroyed) {
          setIsTableLoading(false)
        }
      }
    }

    loadTables()

    return () => {
      destroyed = true
    }
  }, [device, topPackage.name, selectedDatabasePath, refreshToken, store.panel])

  useEffect(() => {
    if (
      store.panel !== 'database' ||
      !device ||
      !topPackage.name ||
      !selectedDatabasePath ||
      !selectedTableName
    ) {
      setPreview(emptyPreview)
      setPreviewError(null)
      setIsPreviewLoading(false)
      return
    }

    let destroyed = false

    const loadPreview = async () => {
      setIsPreviewLoading(true)
      setPreview(emptyPreview)
      setPreviewError(null)

      try {
        const result = await main.getDatabaseTablePreview(
          device.id,
          topPackage.name,
          selectedDatabasePath,
          selectedTableName
        )
        if (destroyed) {
          return
        }

        setPreview({
          columns: result.columns,
          rows: result.rows,
        })
        setPreviewError(result.error)
      } catch {
        if (!destroyed) {
          setPreview(emptyPreview)
          setPreviewError('unknown')
        }
      } finally {
        if (!destroyed) {
          setIsPreviewLoading(false)
        }
      }
    }

    loadPreview()

    return () => {
      destroyed = true
    }
  }, [
    device,
    topPackage.name,
    selectedDatabasePath,
    selectedTableName,
    refreshToken,
    store.panel,
  ])

  const previewColumns = preview.columns.map((column) => ({
    id: column,
    title: column,
    sortable: true,
    weight: Math.max(12, Math.round(100 / Math.max(preview.columns.length, 1))),
  }))

  const previewRows = preview.rows.map((row, index) => {
    const normalizedRow: Record<string, string | HTMLElement> = {
      __id: `${selectedTableName}-${index}`,
    }

    for (const column of preview.columns) {
      const value = row[column] ?? ''
      normalizedRow[column] = toEl(
        formatPreviewCellHtml(value, value === 'NULL')
      )
    }

    return normalizedRow
  })
  const previewMinWidth = Math.max(preview.columns.length * 180, 720)
  const selectedDatabase =
    files.find((file) => file.path === selectedDatabasePath) || null

  return (
    <div className="panel-with-toolbar">
      <LunaToolbar className="panel-toolbar">
        <LunaToolbarInput
          keyName="filter"
          value={filter}
          placeholder={t('filter')}
          onChange={(val) => setFilter(val)}
        />
        <LunaToolbarSeparator />
        <ToolbarIcon
          icon="refresh"
          title={t('refresh')}
          onClick={() => {
            topPackageNameRef.current = ''
            setTopPackage(emptyTopPackage)
            setFiles([])
            resetDetails()
            setRefreshToken((token) => token + 1)
          }}
          disabled={!device || isLoading}
        />
        <LunaToolbarSeparator />
        <ToolbarIcon
          icon="text"
          iconSrc={sqliteIcon}
          title={t('databaseQuery')}
          onClick={() => {
            if (!device || !selectedDatabasePath || !topPackage.name) {
              return
            }

            main.showDatabaseQueryWindow({
              deviceId: device.id,
              pkg: topPackage.name,
              databasePath: selectedDatabasePath,
              appName: topPackage.label || topPackage.name,
              databaseName:
                selectedDatabase?.name || getPathName(selectedDatabasePath),
            })
          }}
          disabled={!device || !selectedDatabasePath || !topPackage.name}
        />
        <LunaToolbarSeparator />
        <LunaToolbarText
          text={`${t('currentApp')}: ${topPackage.label || '-'}`}
        />
        <LunaToolbarSpace />
        <LunaToolbarText text={t('totalDatabase', { total: files.length })} />
      </LunaToolbar>
      <div className={className('panel-body', Style.body)}>
        <LunaSplitPane
          className={Style.split}
          direction="vertical"
          onResize={(weights) => {
            setDatabaseWeights(weights)
            databaseGridRef.current?.fit()
            tableGridRef.current?.fit()
            previewGridRef.current?.fit()
          }}
        >
          <LunaSplitPaneItem minSize={170} weight={databaseWeights[0]}>
            <div className={Style.section}>
              <div className={Style.sectionHeader}>
                <span>{t('database')}</span>
              </div>
              <div className={Style.sectionBody}>
                <div ref={databasePaneRef} className={Style.databasePane}>
                  <LunaDataGrid
                    className={Style.databases}
                    filter={filter}
                    data={files}
                    columns={databaseColumns}
                    selectable={true}
                    uniqueId="path"
                    onSelect={(node) => {
                      setSelectedDatabasePath(String(node.data.path || ''))
                    }}
                    onDeselect={() => resetDetails()}
                    onCreate={(dataGrid) => {
                      databaseGridRef.current = dataGrid
                      dataGrid.fit()
                    }}
                  />
                </div>
              </div>
            </div>
          </LunaSplitPaneItem>
          <LunaSplitPaneItem minSize={180} weight={databaseWeights[1]}>
            <LunaSplitPane className={Style.split}>
              <LunaSplitPaneItem minSize={180} weight={28}>
                <div className={Style.section}>
                  <div className={Style.sectionHeader}>
                    <span>{getTablesTitle(selectedDatabasePath, tables)}</span>
                  </div>
                  <div className={Style.sectionBody}>
                    {tables.length > 0 ? (
                      <LunaDataGrid
                        className={Style.tables}
                        data={tables}
                        columns={tableColumns}
                        selectable={true}
                        uniqueId="name"
                        onSelect={(node) =>
                          setSelectedTableName(String(node.data.name || ''))
                        }
                        onDeselect={() => {
                          setSelectedTableName('')
                          setPreview(emptyPreview)
                          setPreviewError(null)
                        }}
                        onCreate={(dataGrid) => {
                          tableGridRef.current = dataGrid
                          dataGrid.fit()
                        }}
                      />
                    ) : (
                      <EmptyState text={getTablesEmptyText()} />
                    )}
                  </div>
                </div>
              </LunaSplitPaneItem>
              <LunaSplitPaneItem minSize={260} weight={72}>
                <div className={Style.section}>
                  <div className={Style.sectionHeader}>
                    <span>{getPreviewTitle(selectedTableName)}</span>
                  </div>
                  <div className={Style.sectionBody}>
                    {previewColumns.length > 0 ? (
                      <div className={Style.previewScroll}>
                        <div
                          className={Style.previewWrap}
                          style={{ minWidth: `${previewMinWidth}px` }}
                        >
                          <LunaDataGrid
                            className={Style.preview}
                            data={previewRows}
                            columns={previewColumns}
                            uniqueId="__id"
                            onCreate={(dataGrid) => {
                              previewGridRef.current = dataGrid
                              dataGrid.fit()
                            }}
                          />
                        </div>
                      </div>
                    ) : (
                      <EmptyState text={getPreviewEmptyText()} />
                    )}
                  </div>
                </div>
              </LunaSplitPaneItem>
            </LunaSplitPane>
          </LunaSplitPaneItem>
        </LunaSplitPane>
      </div>
    </div>
  )

  function resetDetails() {
    selectedDatabasePathRef.current = ''
    setSelectedDatabasePath('')
    setTables([])
    setSelectedTableName('')
    setPreview(emptyPreview)
    setTableError(null)
    setPreviewError(null)
    setIsTableLoading(false)
    setIsPreviewLoading(false)
  }

  function getTablesEmptyText() {
    if (isTableLoading) {
      return t('loading')
    }

    if (!selectedDatabasePath) {
      return t('selectDatabase')
    }

    if (tableError === 'invalid') {
      return t('databaseInvalid')
    }

    if (tableError) {
      return t('databaseLoadFailed')
    }

    return t('databaseNoTable')
  }

  function getPreviewEmptyText() {
    if (isPreviewLoading) {
      return t('loading')
    }

    if (!selectedDatabasePath) {
      return t('selectDatabase')
    }

    if (!selectedTableName) {
      return tables.length > 0 ? t('selectTable') : t('databaseNoTable')
    }

    if (previewError === 'invalid') {
      return t('databaseInvalid')
    }

    if (previewError) {
      return t('databaseLoadFailed')
    }

    return t('databasePreviewEmpty')
  }
})

function EmptyState({ text }: { text: string }) {
  return <div className={Style.empty}>{text}</div>
}

function toDatabaseFileRow(file: IDatabaseFile): DatabaseFileRow {
  return {
    ...file,
    nameHtml: toEl(formatDatabaseNameHtml(file.name)),
    mtimeText: file.mtime
      ? dateFormat(new Date(file.mtime), 'yyyy-mm-dd HH:MM:ss')
      : '-',
    sizeText: fileSize(file.size),
  }
}

function getTablesTitle(
  selectedDatabasePath: string,
  tables: IDatabaseTableItem[]
) {
  const name = getPathName(selectedDatabasePath)

  if (!name) {
    return t('tables')
  }

  return `${t('tables')} · ${name} (${tables.length})`
}

function getPreviewTitle(selectedTableName: string) {
  if (!selectedTableName) {
    return t('tableData')
  }

  return `${t('tableData')} · ${selectedTableName}`
}

function getPathName(path: string) {
  const segments = path.split('/')
  return segments[segments.length - 1] || ''
}

type DatabaseFileRow = IDatabaseFile & {
  nameHtml: HTMLElement
  mtimeText: string
  sizeText: string
}

const databaseColumns = [
  {
    id: 'nameHtml',
    title: t('name'),
    sortable: true,
    weight: 12,
  },
  {
    id: 'mode',
    title: t('permissions'),
    sortable: true,
    weight: 10,
  },
  {
    id: 'mtimeText',
    title: t('dateModified'),
    sortable: true,
    comparator: (a: string, b: string) => a.localeCompare(b),
    weight: 14,
  },
  {
    id: 'type',
    title: t('type'),
    sortable: true,
    weight: 8,
  },
  {
    id: 'sizeText',
    title: t('size'),
    sortable: true,
    comparator: (a: string, b: string) =>
      parseFileSizeText(a) - parseFileSizeText(b),
    weight: 8,
  },
  {
    id: 'path',
    title: t('path'),
    sortable: true,
    weight: 28,
  },
]

const tableColumns = [
  {
    id: 'name',
    title: t('name'),
    sortable: true,
    weight: 100,
  },
]

function parseFileSizeText(text: string) {
  if (!text || text === '-') {
    return 0
  }

  const match = String(text).trim().match(/^([\d.]+)\s*([A-Za-z]+)?$/)
  if (!match) {
    return 0
  }

  const value = Number(match[1])
  const unit = (match[2] || 'B').toUpperCase()
  const units = {
    B: 1,
    KB: 1024,
    MB: 1024 ** 2,
    GB: 1024 ** 3,
    TB: 1024 ** 4,
  }

  return value * (units[unit as keyof typeof units] || 1)
}
