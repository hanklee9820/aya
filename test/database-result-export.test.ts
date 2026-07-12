import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createDatabaseResultExport,
  getDatabaseResultExportFileName,
} from '../src/renderer/database-query/resultExport.ts'

const result = {
  kind: 'rows' as const,
  sql: 'SELECT * FROM customer',
  columns: ['name', 'remark'],
  rows: [
    { name: '上海门店', remark: '包含,逗号' },
    { name: 'O\'Brien', remark: '包含"双引号"' },
  ],
  message: '2 row(s)',
  error: '',
}

test('exports query rows as formatted JSON', () => {
  assert.equal(
    createDatabaseResultExport('json', result),
    '[\n  {\n    "name": "上海门店",\n    "remark": "包含,逗号"\n  },\n  {\n    "name": "O\'Brien",\n    "remark": "包含\\\"双引号\\\""\n  }\n]\n'
  )
})

test('exports query rows as UTF-8 CSV with escaped cells', () => {
  assert.equal(
    createDatabaseResultExport('csv', result),
    '\ufeffname,remark\r\n上海门店,"包含,逗号"\r\nO\'Brien,"包含""双引号"""\r\n'
  )
})

test('uses a filesystem-safe database name for exported files', () => {
  assert.equal(
    getDatabaseResultExportFileName('customer/main.db', 'json'),
    'customer_main.db.json'
  )
})
