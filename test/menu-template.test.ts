import test from 'node:test'
import assert from 'node:assert/strict'

import { getMacWindowMenuTemplate } from '../src/main/lib/menuTemplate.ts'

test('mac window menu exposes Command+W close shortcut', () => {
  const menu = getMacWindowMenuTemplate()
  const submenu = Array.isArray(menu.submenu) ? menu.submenu : []

  assert.equal(menu.role, 'window')
  assert.deepEqual(
    submenu.map((item) => ({
      role: item.role,
      accelerator: item.accelerator,
    })),
    [
      {
        role: 'close',
        accelerator: 'Command+W',
      },
    ]
  )
})
