import test from 'node:test'
import assert from 'node:assert/strict'
import { parseSqliteTableOutput } from '../../src/main/lib/adb/sqliteTableOutputShared.js'

test('parseSqliteTableOutput preserves 64-bit integers as strings', async () => {
  assert.deepEqual(
    parseSqliteTableOutput(
      ['ProdId', 'WarehouseId', 'remark'],
      "1567079879105646592,1567079879105646592,'same value'\n"
    ),
    [
      {
        ProdId: '1567079879105646592',
        WarehouseId: '1567079879105646592',
        remark: 'same value',
      },
    ]
  )
})

test('parseSqliteTableOutput keeps NULL distinct from empty strings', async () => {
  assert.deepEqual(parseSqliteTableOutput(['a', 'b'], "NULL,''\n"), [
    { a: null, b: '' },
  ])
})
