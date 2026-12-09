import { app, Menu, Tray } from 'electron'
import { getAppIcon } from './appIcon'

/** 트레이 상주를 켰을 때 작업 표시줄 알림 영역에 두는 아이콘 (누르면 창 열기, 메뉴에서 종료) */
let tray: Tray | null = null

export function setTrayEnabled(enabled: boolean, onOpen: () => void): void {
  if (!enabled) {
    tray?.destroy()
    tray = null
    return
  }
  if (tray) return
  tray = new Tray(getAppIcon(16))
  tray.setToolTip(app.isPackaged ? 'Maple Income' : 'Maple Income (개발)')
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: '열기', click: onOpen },
      { type: 'separator' },
      { label: '종료', click: () => app.quit() }
    ])
  )
  tray.on('click', onOpen)
}
