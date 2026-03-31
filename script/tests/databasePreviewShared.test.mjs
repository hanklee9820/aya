import test from 'node:test'
import assert from 'node:assert/strict'

import {
  createTablePreview,
  escapeSqliteIdentifier,
  getUserTableNames,
} from '../../src/main/lib/adb/databasePreviewShared.js'

test('getUserTableNames hides sqlite system tables', () => {
  assert.deepEqual(
    getUserTableNames([
      { name: 'users' },
      { name: 'sqlite_sequence' },
      { name: 'android_metadata' },
      { name: 'orders' },
    ]),
    ['users', 'orders']
  )
})

test('escapeSqliteIdentifier quotes table names safely', () => {
  assert.equal(escapeSqliteIdentifier('users'), '"users"')
  assert.equal(
    escapeSqliteIdentifier('odd"name'),
    '"odd""name"'
  )
})

test('createTablePreview keeps pragma column order and normalizes values', () => {
  assert.deepEqual(
    createTablePreview(
      [{ name: 'id' }, { name: 'name' }, { name: 'active' }],
      [
        { id: 1, name: null, active: true },
        { id: 2, name: 'Aya', active: false },
      ]
    ),
    {
      columns: ['id', 'name', 'active'],
      rows: [
        { id: '1', name: 'NULL', active: 'true' },
        { id: '2', name: 'Aya', active: 'false' },
      ],
    }
  )
})
