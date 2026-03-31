import test from 'node:test'
import assert from 'node:assert/strict'

import {
  containsWriteStatements,
  getExecutableSqlSegment,
  parseSqlStatements,
} from '../../src/common/databaseQueryShared.js'

test('parseSqlStatements ignores semicolons inside strings and comments', () => {
  const sql = `
    -- keep; comment
    SELECT 'a;b';
    /* another; comment */
    PRAGMA table_info("users;archive");
  `

  assert.deepEqual(
    parseSqlStatements(sql).map((statement) => statement.sql),
    ["SELECT 'a;b'", 'PRAGMA table_info("users;archive")']
  )
})

test('getExecutableSqlSegment returns selected text when a selection exists', () => {
  const sql = 'SELECT 1;\nSELECT 2;\nSELECT 3;'

  assert.equal(
    getExecutableSqlSegment(sql, 10, 19),
    'SELECT 2;'
  )
})

test('getExecutableSqlSegment returns the statement at the cursor', () => {
  const sql = 'SELECT 1;\n\nSELECT 2;\nSELECT 3;'

  assert.equal(
    getExecutableSqlSegment(sql, 15, 15),
    'SELECT 2'
  )
})

test('containsWriteStatements detects write sql and ignores read pragmas', () => {
  assert.equal(containsWriteStatements(['SELECT * FROM users']), false)
  assert.equal(containsWriteStatements(['PRAGMA table_info(users)']), false)
  assert.equal(containsWriteStatements(['PRAGMA user_version = 2']), true)
  assert.equal(containsWriteStatements(['/* note */ UPDATE users SET name = 1']), true)
})
