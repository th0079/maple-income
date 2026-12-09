import { ipcMain, type IpcMainInvokeEvent } from 'electron'
import { is } from '@electron-toolkit/utils'

/**
 * 앱 자체 화면에서 온 요청인지. 패키징된 앱은 file://로 out/renderer/index.html을 열고,
 * 개발 모드는 ELECTRON_RENDERER_URL(Vite 개발 서버)을 연다. 외부 페이지는 창에서 열지 않지만,
 * 혹시 열리더라도 저장·API·계정 요청을 보내지 못하게 한다.
 */
export function isTrustedSender(event: IpcMainInvokeEvent): boolean {
  const url = event.senderFrame?.url ?? ''
  if (url.startsWith('file://')) return true
  const devUrl = process.env['ELECTRON_RENDERER_URL']
  return is.dev && !!devUrl && url.startsWith(devUrl)
}

/** ipcMain.handle과 같지만 앱 자체 화면이 아닌 곳에서 온 요청은 거부한다 */
export function handleTrusted(
  channel: string,
  listener: (event: IpcMainInvokeEvent, ...args: never[]) => unknown
): void {
  ipcMain.handle(channel, (event, ...args) => {
    if (!isTrustedSender(event)) {
      throw new Error(`허용되지 않은 요청입니다 (${channel})`)
    }
    return listener(event, ...(args as never[]))
  })
}
