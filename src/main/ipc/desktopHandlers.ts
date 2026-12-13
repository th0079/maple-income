import { powerMonitor } from 'electron'
import {
  parseDesktopPreferencesPatch,
  parseReminderMessage,
  type DesktopPreferences
} from '@shared/desktopPreferences'
import { setTrayEnabled } from '../lib/appTray'
import {
  completeReminder,
  getDesktopPreferences,
  updateDesktopPreferences
} from '../lib/desktopPreferences'
import { showMainWindow } from '../lib/mainWindow'
import { getLinkFavicon } from '../lib/linkFavicons'
import { handleTrusted } from './trustedIpc'

function applyTray(enabled: boolean): void {
  setTrayEnabled(enabled, showMainWindow)
}

/** 이 PC 설정(트레이 상주·Windows 시작 시 실행·주간 초기화 알림). 앱 시작 때 저장된 설정대로 트레이를 둔다 */
export function registerDesktopHandlers(): void {
  applyTray(getDesktopPreferences().closeToTray)

  handleTrusted('desktop:get-preferences', (): DesktopPreferences => getDesktopPreferences())

  // 마지막 키보드·마우스 입력 뒤 지난 시간(초) — 입력이 없었으면 자동 갱신의 남은 보스 확인을 건너뛴다
  handleTrusted('desktop:get-idle-seconds', (): number => powerMonitor.getSystemIdleTime())

  // 노트 > 링크 모음의 사이트 아이콘 (https만, 사이트마다 파일 저장본 우선)
  handleTrusted('desktop:get-link-favicon', (_event, url: unknown) => getLinkFavicon(url))

  handleTrusted(
    'desktop:set-preferences',
    (_event, patch: unknown): DesktopPreferences =>
      updateDesktopPreferences(parseDesktopPreferencesPatch(patch), applyTray)
  )

  handleTrusted(
    'desktop:complete-reminder',
    (_event, reminderId: unknown, occurrence: unknown, message: unknown): boolean => {
      if (
        typeof reminderId !== 'string' ||
        reminderId.length > 64 ||
        typeof occurrence !== 'string' ||
        Number.isNaN(Date.parse(occurrence))
      ) {
        throw new Error('잘못된 요청입니다.')
      }
      return completeReminder(reminderId, occurrence, parseReminderMessage(message), showMainWindow)
    }
  )
}
