import test from 'node:test'
import assert from 'node:assert/strict'

import {
  formatPreviewCellHtml,
  formatDatabaseNameHtml,
  getDatabaseIconSvg,
} from '../../src/renderer/main/components/database/format.js'

test('getDatabaseIconSvg returns an inline svg icon', () => {
  const svg = getDatabaseIconSvg()

  assert.equal(svg.includes('<svg'), true)
  assert.equal(svg.includes('viewBox="0 0 16 16"'), true)
})

test('formatDatabaseNameHtml prepends the database icon to the file name', () => {
  const html = formatDatabaseNameHtml('main.db')

  assert.equal(html.includes('main.db'), true)
  assert.equal(html.includes('<svg'), true)
  assert.equal(html.includes('database-name'), true)
})

test('formatPreviewCellHtml marks NULL values and escapes text for the title', () => {
  const nullHtml = formatPreviewCellHtml('A "quoted" value', true)
  const textHtml = formatPreviewCellHtml('A "quoted" value')

  assert.equal(nullHtml.includes('database-null'), true)
  assert.equal(nullHtml.includes('NULL'), true)
  assert.equal(textHtml.includes('&quot;'), true)
})
