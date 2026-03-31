export function getDatabaseIconSvg() {
  return `
    <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <ellipse cx="8" cy="3.5" rx="5.5" ry="2.5"></ellipse>
      <path d="M2.5 3.5v9c0 1.38 2.46 2.5 5.5 2.5s5.5-1.12 5.5-2.5v-9"></path>
      <path d="M2.5 8c0 1.38 2.46 2.5 5.5 2.5s5.5-1.12 5.5-2.5"></path>
    </svg>
  `.trim()
}

export function formatDatabaseNameHtml(name) {
  return `
    <span class="database-name">
      ${getDatabaseIconSvg()}
      <span>${escapeHtml(name)}</span>
    </span>
  `.trim()
}

export function formatPreviewCellHtml(value, isNull = false) {
  const text = isNull ? 'NULL' : value ?? ''
  const className = isNull ? 'database-cell database-null' : 'database-cell'

  return `
    <span class="${className}" title="${escapeHtml(text)}">
      ${escapeHtml(text)}
    </span>
  `.trim()
}

function escapeHtml(text) {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}
