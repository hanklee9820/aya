import { BrowserWindow } from 'electron'
import { createHash } from 'node:crypto'
import * as window from 'share/main/lib/window'
import { IDatabaseQueryContext } from 'common/types'

const wins = new Map<string, BrowserWindow>()

export function showWin(context: IDatabaseQueryContext) {
  const key = getWindowKey(context)
  const existingWin = wins.get(key)

  if (existingWin && !existingWin.isDestroyed()) {
    existingWin.focus()
    return
  }

  const win = window.create({
    name: key,
    width: 1100,
    height: 760,
    minWidth: 900,
    minHeight: 620,
  })

  wins.set(key, win)

  win.on('close', () => {
    if (!win.isDestroyed()) {
      win.destroy()
    }
    wins.delete(key)
  })

  window.loadPage(win, {
    page: 'database-query',
    deviceId: context.deviceId,
    pkg: context.pkg,
    databasePath: context.databasePath,
    appName: context.appName,
    databaseName: context.databaseName,
  })
}

function getWindowKey(context: IDatabaseQueryContext) {
  const hash = createHash('sha1')
    .update(
      [
        context.deviceId,
        context.pkg,
        context.databasePath,
      ].join('\n')
    )
    .digest('hex')
    .slice(0, 12)

  return `database-query-${hash}`
}
