import { BrowserWindow, type WebContents } from 'electron'

/**
 * 저장이 끝났음을 다른 창(메인 창 ↔ 사냥 위젯)에 알린다. 창은 채널별 변경 키(@shared/storeChanges)로
 * 다시 불러올 스토어를 고른다. except를 주면 그 창(저장을 요청한 창)에는 보내지 않는다.
 */
export function notifyStoreChanged(channel: string, except?: WebContents): void {
  for (const window of BrowserWindow.getAllWindows()) {
    if (window.isDestroyed() || window.webContents === except) continue
    window.webContents.send('store:changed', channel)
  }
}
