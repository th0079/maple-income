import { MAX_REMINDERS, type ReminderSchedule } from '@shared/desktopPreferences'
import { revertListChange } from './undoMerge'

/**
 * 지운 알림을 지금 목록에 되살린다. 그 사이 새 알림을 넣어 최대 개수를 넘으면 null (저장할 때 새 알림이 잘린다).
 * 지울 때 그 알림의 알린 기록도 함께 지워졌으므로, 되살린 알림은 바꾼 시각을 지금으로 해 이미 알린 회차를 또 알리지 않게 한다
 */
export function restoreRemovedReminderList(
  before: ReminderSchedule[],
  after: ReminderSchedule[],
  current: ReminderSchedule[],
  removedId: string,
  nowIso: string
): ReminderSchedule[] | null {
  const reverted = revertListChange(before, after, current, (reminder) => reminder.id)
  if (!reverted || reverted.length > MAX_REMINDERS) return null
  return reverted.map((reminder) =>
    reminder.id === removedId ? { ...reminder, updatedAt: nowIso } : reminder
  )
}
