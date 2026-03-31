import test from 'node:test'
import assert from 'node:assert/strict'

import {
  getDatabaseFileType,
  isDatabaseFile,
  listDatabaseFiles,
} from '../../src/main/lib/adb/databaseShared.js'

test('isDatabaseFile matches supported sqlite extensions case-insensitively', () => {
  assert.equal(isDatabaseFile('main.db'), true)
  assert.equal(isDatabaseFile('archive.db3'), true)
  assert.equal(isDatabaseFile('main.db-wal'), true)
  assert.equal(isDatabaseFile('cache.SQLITE'), true)
  assert.equal(isDatabaseFile('user.sqlite3'), true)
  assert.equal(isDatabaseFile('notes.txt'), false)
})

test('getDatabaseFileType maps supported sqlite extensions', () => {
  assert.equal(getDatabaseFileType('main.db'), 'DB')
  assert.equal(getDatabaseFileType('archive.db3'), 'DB')
  assert.equal(getDatabaseFileType('main.db-wal'), 'DB')
  assert.equal(getDatabaseFileType('cache.sqlite'), 'SQLITE')
  assert.equal(getDatabaseFileType('user.sqlite3'), 'SQLITE3')
})

test('listDatabaseFiles scans nested directories and returns all matches with paths', async () => {
  const filesByPath = new Map([
    ['/data/data/com.example.app/', [{ name: 'files', directory: true }]],
    ['/data/data/com.example.app/files/', [
      { name: 'logs', directory: true },
      { name: 'data.db', directory: false },
    ]],
    ['/data/data/com.example.app/files/logs/', [
      { name: 'cache.sqlite3', directory: false },
      { name: 'cache.db3', directory: false },
      { name: 'cache.db-wal', directory: false },
      { name: 'notes.txt', directory: false },
    ]],
  ])

  const result = await listDatabaseFiles('/data/data/com.example.app', async (path) => {
    return filesByPath.get(path) || []
  })

  assert.deepEqual(result, [
    {
      name: 'data.db',
      path: '/data/data/com.example.app/files/data.db',
      type: 'DB',
    },
    {
      name: 'cache.sqlite3',
      path: '/data/data/com.example.app/files/logs/cache.sqlite3',
      type: 'SQLITE3',
    },
    {
      name: 'cache.db3',
      path: '/data/data/com.example.app/files/logs/cache.db3',
      type: 'DB',
    },
    {
      name: 'cache.db-wal',
      path: '/data/data/com.example.app/files/logs/cache.db-wal',
      type: 'DB',
    },
  ])
})

test('listDatabaseFiles returns an empty list when no sqlite files are found', async () => {
  const result = await listDatabaseFiles('/data/data/com.example.app/', async (path) => {
    if (path === '/data/data/com.example.app/') {
      return [
        { name: 'cache', directory: true },
        { name: 'plain.txt', directory: false },
      ]
    }

    return [{ name: 'image.png', directory: false }]
  })

  assert.deepEqual(result, [])
})
