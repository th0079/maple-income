import { useEffect } from 'react'
import type { ReminderMessage } from '@shared/desktopPreferences'
import { appApi } from '../services/bridge'
import { useCharacterStore } from '../stores/characterStore'
import { useSettingsStore } from '../stores/settingsStore'
import { getNow } from '../utils/resetTracker'
import {
  buildBossReminderMessage,
  buildCustomReminderMessage,
  countRemainingWeeklyBosses,
  getDueReminders
} from '../utils/reminders'

const CHECK_INTERVAL_MS = 60_000

/** 남은 보스를 센다. 자동 모드 캐릭터가 있으면 스케줄러를 먼저 동기화한다(실패해도 마지막 상태로) */
async function buildCurrentBossMessage(occurrence: Date): Promise<ReminderMessage | null> {
  const characterStore = useCharacterStore.getState()
  const hasAutoCharacter = characterStore.characters.some((c) => c.bossMode === 'auto')
  if (hasAutoCharacter && useSettingsStore.getState().hasApiKey) {
    await characterStore.syncAllAutoSchedulers().catch(() => undefined)
  }
  const now = getNow()
  return buildBossReminderMessage(
    countRemainingWeeklyBosses(useCharacterStore.getState().characters, now),
    now,
    occurrence
  )
}

/**
 * 설정 > 알림의 알림들. 1분마다(그리고 절전에서 돌아오면) 알릴 회차가 있는지 보고 Windows 알림을 띄운다.
 * 남은 보스 알림은 그때 남은 주간·시즌 보스를 세며(남은 보스가 없으면 알리지 않음), 직접 쓴 문구 알림은 문구 그대로.
 * 회차마다 한 번만 알린다(Main이 계정·알림별로 기록). 같은 때 남은 보스 알림이 여럿이면 하나만 띄운다.
 * 창을 트레이에 숨겨도 화면은 살아 있어 그대로 돈다. enabled는 스토어를 다 불러온 뒤 true
 */
export function useReminders(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return
    let running = false
    const check = async (): Promise<void> => {
      if (running || !useCharacterStore.getState().loaded) return
      running = true
      try {
        const preferences = await appApi.getDesktopPreferences()
        const due = getDueReminders(preferences.reminders, preferences.reminderNotified, getNow())
        // 남은 보스는 한 번만 센다 (같은 때 여럿이면 첫 알림만 띄우고 나머지는 회차만 끝낸다)
        let bossMessage: ReminderMessage | null | undefined
        for (const { reminder, occurrence } of due) {
          let message: ReminderMessage | null = null
          if (reminder.kind === 'custom') {
            message = buildCustomReminderMessage(reminder)
          } else if (bossMessage === undefined) {
            bossMessage = await buildCurrentBossMessage(occurrence)
            message = bossMessage
          }
          await appApi.completeReminder(reminder.id, occurrence.toISOString(), message)
        }
      } catch (error) {
        console.warn('[reminders] 알림을 확인하지 못했습니다:', error)
      } finally {
        running = false
      }
    }

    void check()
    const timer = setInterval(() => void check(), CHECK_INTERVAL_MS)
    const offResumed = window.appApi?.onResumed?.(() => void check())
    return () => {
      clearInterval(timer)
      offResumed?.()
    }
  }, [enabled])
}
