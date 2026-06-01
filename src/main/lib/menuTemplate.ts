import type { MenuItemConstructorOptions } from 'electron'

export function getMacWindowMenuTemplate(): MenuItemConstructorOptions {
  return {
    role: 'window',
    submenu: [
      {
        role: 'close',
        accelerator: 'Command+W',
      },
    ],
  }
}
