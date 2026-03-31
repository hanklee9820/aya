export const DATABASE_EXTENSIONS = ['.db*', '.sqlite', '.sqlite3']

export function isDatabaseFile(name) {
  const lowerCaseName = name.toLowerCase()

  return /\.db[^/]*$/i.test(lowerCaseName) ||
    lowerCaseName.endsWith('.sqlite') ||
    lowerCaseName.endsWith('.sqlite3')
}

export function getDatabaseFileType(name) {
  const lowerCaseName = name.toLowerCase()

  if (lowerCaseName.endsWith('.sqlite3')) {
    return 'SQLITE3'
  }
  if (lowerCaseName.endsWith('.sqlite')) {
    return 'SQLITE'
  }

  return 'DB'
}

export async function listDatabaseFiles(rootPath, readDir) {
  const pending = [ensureDirPath(rootPath)]
  const visited = new Set(pending)
  const databaseFiles = []

  while (pending.length > 0) {
    const currentPath = pending.shift()
    const files = await readDir(currentPath)

    for (const file of files) {
      if (file.directory) {
        const nextPath = `${currentPath}${file.name}/`
        if (!visited.has(nextPath)) {
          visited.add(nextPath)
          pending.push(nextPath)
        }
        continue
      }

      if (isDatabaseFile(file.name)) {
        databaseFiles.push(toDatabaseFile(currentPath, file))
      }
    }
  }

  return databaseFiles
}

function ensureDirPath(path) {
  return path.endsWith('/') ? path : `${path}/`
}

function toDatabaseFile(currentPath, file) {
  const databaseFile = {
    name: file.name,
    path: `${currentPath}${file.name}`,
    type: getDatabaseFileType(file.name),
  }

  if (typeof file.mode !== 'undefined') {
    databaseFile.mode = file.mode
  }
  if (typeof file.mtime !== 'undefined') {
    databaseFile.mtime = file.mtime
  }
  if (typeof file.size !== 'undefined') {
    databaseFile.size = file.size
  }

  return databaseFile
}
