import { app, Notification } from 'electron'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  BOSS_PARTY_REMINDER_ID_PREFIX,
  parseDesktopPreferencesFile,
  type DesktopPreferences,
  type DesktopPreferencesFile,
  type DesktopPreferencesPatch,
  type ReminderMessage
} from '@shared/desktopPreferences'
import { getAppIcon } from './appIcon'
import { buildReminderToastXml } from './reminderToast'
import { getActiveProfileId } from './profiles'
import { createLogger } from './logger'

/**
 * 이 PC 설정 (트레이 상주·Windows 시작 시 실행·주간 초기화 알림) 읽기·쓰기와 주간 초기화 알림 띄우기.
 * 값 모양은 @shared/desktopPreferences. Windows 시작 시 실행은 파일에 두지 않고 Windows 시작 프로그램 등록 상태를 그대로 쓴다
 */

const logger = createLogger('desktopPreferences')

/** Windows 시작 시 실행으로 켜졌다는 표시 — 트레이 상주를 켰으면 창을 띄우지 않고 트레이에서 시작한다 */
export const LAUNCHED_AT_LOGIN_ARG = '--hidden'

let cachedReminderIconUrl: string | null | undefined

/** Windows 알림 아이콘 — Windows가 직접 읽으므로 앱 묶음 밖(userData)에 PNG로 한 번 써 둔다. 쓰지 못하면 null(아이콘 없이) */
function reminderIconUrl(): string | null {
  if (cachedReminderIconUrl !== undefined) return cachedReminderIconUrl
  try {
    const filePath = join(app.getPath('userData'), 'reminder-icon.png')
    writeFileSync(filePath, getAppIcon(96).toPNG())
    cachedReminderIconUrl = pathToFileURL(filePath).href
  } catch (error) {
    logger.warn('[desktopPreferences] 알림 아이콘을 만들지 못했습니다:', error)
    cachedReminderIconUrl = null
  }
  return cachedReminderIconUrl
}

/** 클릭을 받기 전에 알림 객체가 사라지지 않게 잡아 둔다 */
const shownNotifications = new Set<Notification>()

function preferencesPath(): string {
  return join(app.getPath('userData'), 'desktop-preferences.json')
}

export function readDesktopPreferencesFile(): DesktopPreferencesFile {
  try {
    return parseDesktopPreferencesFile(JSON.parse(readFileSync(preferencesPath(), 'utf8')))
  } catch {
    return parseDesktopPreferencesFile(null)
  }
}

function writeDesktopPreferencesFile(file: DesktopPreferencesFile): void {
  const filePath = preferencesPath()
  writeFileSync(`${filePath}.tmp`, JSON.stringify(file, null, 2), 'utf8')
  renameSync(`${filePath}.tmp`, filePath)
}

function loginItemOptions(): { path: string; args: string[] } {
  return { path: process.execPath, args: [LAUNCHED_AT_LOGIN_ARG] }
}

export function getDesktopPreferences(): DesktopPreferences {
  const file = readDesktopPreferencesFile()
  return {
    closeToTray: file.closeToTray,
    launchAtLogin: app.isPackaged && app.getLoginItemSettings(loginItemOptions()).openAtLogin,
    canLaunchAtLogin: app.isPackaged,
    autoRefreshMinutes: file.autoRefreshMinutes,
    bossCheckMinutes: file.bossCheckMinutes,
    reminders: file.reminders,
    bossPartyReminder: file.bossPartyReminder,
    sundayMapleNotice: file.sundayMapleNotice,
    reminderNotified: file.reminderNotified[getActiveProfileId()] ?? {}
  }
}

/** 지운 알림의 기록은 함께 지운다 (보스 파티 알림 기록은 예약 알림 목록과 상관없어 남긴다) */
function pruneNotified(
  notified: DesktopPreferencesFile['reminderNotified'],
  reminders: DesktopPreferencesFile['reminders']
): DesktopPreferencesFile['reminderNotified'] {
  const ids = new Set(reminders.map((reminder) => reminder.id))
  return Object.fromEntries(
    Object.entries(notified).map(([profileId, byReminder]) => [
      profileId,
      Object.fromEntries(
        Object.entries(byReminder).filter(
          ([id]) => ids.has(id) || id.startsWith(BOSS_PARTY_REMINDER_ID_PREFIX)
        )
      )
    ])
  )
}

/** 설정을 바꾸고 트레이를 맞춘다(onTrayChange). Windows 시작 시 실행은 설치한 앱에서만 등록한다 */
export function updateDesktopPreferences(
  patch: DesktopPreferencesPatch,
  onTrayChange: (enabled: boolean) => void
): DesktopPreferences {
  const file = readDesktopPreferencesFile()
  const next: DesktopPreferencesFile = {
    ...file,
    ...(patch.closeToTray !== undefined && { closeToTray: patch.closeToTray }),
    ...(patch.autoRefreshMinutes !== undefined && {
      autoRefreshMinutes: patch.autoRefreshMinutes
    }),
    ...(patch.bossCheckMinutes !== undefined && { bossCheckMinutes: patch.bossCheckMinutes }),
    ...(patch.bossPartyReminder !== undefined && {
      bossPartyReminder: patch.bossPartyReminder
    }),
    ...(patch.sundayMapleNotice !== undefined && {
      sundayMapleNotice: patch.sundayMapleNotice
    }),
    ...(patch.reminders !== undefined && {
      reminders: patch.reminders,
      reminderNotified: pruneNotified(file.reminderNotified, patch.reminders)
    })
  }
  writeDesktopPreferencesFile(next)
  if (patch.launchAtLogin !== undefined && app.isPackaged) {
    app.setLoginItemSettings({ ...loginItemOptions(), openAtLogin: patch.launchAtLogin })
  }
  if (next.closeToTray !== file.closeToTray) onTrayChange(next.closeToTray)
  return getDesktopPreferences()
}

/**
 * 지금 계정에서 알림(reminderId)의 이 회차(occurrence — 알림 시각 ISO)를 끝냈다고 남기고,
 * message가 있으면 Windows 알림을 띄운다(누르면 onClick). 이미 끝낸 회차면 아무것도 하지 않고 false
 */
export function completeReminder(
  reminderId: string,
  occurrence: string,
  message: ReminderMessage | null,
  onClick: () => void
): boolean {
  const file = readDesktopPreferencesFile()
  const profileId = getActiveProfileId()
  const byReminder = file.reminderNotified[profileId] ?? {}
  if (byReminder[reminderId] === occurrence) return false
  writeDesktopPreferencesFile({
    ...file,
    reminderNotified: {
      ...file.reminderNotified,
      [profileId]: { ...byReminder, [reminderId]: occurrence }
    }
  })
  if (!message) return true
  if (!Notification.isSupported()) {
    logger.warn('[desktopPreferences] 이 PC에서는 알림을 띄울 수 없습니다')
    return true
  }
  // Windows는 진행률 막대·셋째 줄·둥근 아이콘을 담은 알림 XML로, 그 밖에는 제목·본문만
  const notification = new Notification(
    process.platform === 'win32'
      ? { toastXml: buildReminderToastXml(message, reminderIconUrl()) }
      : { title: message.title, body: message.body, icon: getAppIcon(64) }
  )
  shownNotifications.add(notification)
  notification.on('click', onClick)
  notification.on('close', () => shownNotifications.delete(notification))
  notification.show()
  return true
}
