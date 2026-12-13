import React, { useEffect, useState } from 'react'
import { Bell, MonitorDown, Plus, Sun, Users } from 'lucide-react'
import { v4 as uuidv4 } from 'uuid'
import {
  AUTO_REFRESH_MINUTES,
  BOSS_CHECK_MINUTES,
  BOSS_PARTY_REMINDER_LEAD_MINUTES,
  DEFAULT_AUTO_REFRESH_MINUTES,
  DEFAULT_BOSS_CHECK_MINUTES,
  DEFAULT_BOSS_PARTY_REMINDER,
  DEFAULT_SUNDAY_MAPLE_NOTICE,
  type BossPartyReminderPreference,
  MAX_REMINDERS,
  REMINDER_MESSAGE_MAX_LENGTH,
  type DesktopPreferences,
  type DesktopPreferencesPatch,
  type ReminderKind,
  type ReminderSchedule
} from '@shared/desktopPreferences'
import { appApi } from '../../services/bridge'
import { Button, cx } from '../../design-system'
import InlineDeleteConfirm from '../Common/InlineDeleteConfirm'
import { notifyUndoable } from '../../stores/noticeStore'
import { getNow } from '../../utils/resetTracker'
import { WEEKDAY_LABELS } from '../../utils/reminders'
import {
  announceDesktopPreferences,
  onDesktopPreferencesChanged
} from '../../utils/desktopPreferencesEvents'
import TimeField from './TimeField'

function Switch({
  checked,
  label,
  disabled,
  onToggle,
  hideLabel = false
}: {
  checked: boolean
  label: string
  disabled?: boolean
  onToggle: () => void
  /** 글자 없이 스위치만 (화면 낭독용 이름은 그대로) */
  hideLabel?: boolean
}): React.JSX.Element {
  const button = (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onToggle}
      className={cx(
        'relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:cursor-not-allowed',
        checked ? 'bg-blue-500' : 'bg-gray-200 dark:bg-gray-600'
      )}
    >
      <span
        className={cx(
          'absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform',
          checked ? 'translate-x-5' : 'translate-x-0'
        )}
      />
    </button>
  )
  if (hideLabel) return button
  return (
    <label
      className={cx(
        'flex items-center justify-between gap-3 py-2 text-sm text-gray-700 dark:text-gray-200',
        disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'
      )}
    >
      {label}
      {button}
    </label>
  )
}

const CARD_CLASS =
  'rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-800'
const TITLE_CLASS =
  'mb-2 flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-100'
const FIELD_CLASS =
  'rounded-lg border border-gray-300 bg-white px-2 py-1 text-sm disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100'

const KIND_LABEL: Record<ReminderKind, string> = {
  bosses: '남은 보스',
  custom: '직접 입력'
}

const pad = (value: number): string => String(value).padStart(2, '0')

/** 되돌리기 알림에 쓰는 이름 — `21:00 남은 보스` · `19:30 우르스 가기` */
function describeReminder(reminder: ReminderSchedule): string {
  const what =
    reminder.kind === 'custom' ? reminder.message || KIND_LABEL.custom : KIND_LABEL.bosses
  return `${pad(reminder.hour)}:${pad(reminder.minute)} ${what}`
}

/** 되돌리기로 알림 목록을 되살렸을 때 설정 화면이 열려 있으면 다시 그리게 알린다 */
const PREFERENCES_RESTORED_EVENT = 'msi:desktop-preferences-restored'

/**
 * 지운 알림 되돌리기 — 지금 알림 목록이 지운 직후(after) 그대로일 때만 지우기 전(before)으로 되돌린다.
 * 지울 때 그 알림의 알린 기록도 함께 지워졌으므로, 되살린 알림은 바꾼 시각을 지금으로 해 이미 알린 회차를 또 알리지 않게 한다
 */
async function restoreRemovedReminder(
  before: ReminderSchedule[],
  after: ReminderSchedule[],
  removedId: string
): Promise<boolean> {
  const current = await appApi.getDesktopPreferences()
  if (JSON.stringify(current.reminders) !== JSON.stringify(after)) return false
  const restored = before.map((reminder) =>
    reminder.id === removedId ? { ...reminder, updatedAt: getNow().toISOString() } : reminder
  )
  const saved = await appApi.setDesktopPreferences({ reminders: restored })
  window.dispatchEvent(
    new CustomEvent<DesktopPreferences>(PREFERENCES_RESTORED_EVENT, { detail: saved })
  )
  return true
}

/** 알림 한 줄 — 켜기·종류·시각·삭제 / 요일 / (직접 입력) 문구 */
function ReminderRow({
  reminder,
  onChange,
  onRemove
}: {
  reminder: ReminderSchedule
  onChange: (patch: Partial<ReminderSchedule>) => void
  onRemove: () => void
}): React.JSX.Element {
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  // 문구는 칸을 벗어나거나 Enter를 누를 때 저장한다
  const [messageDraft, setMessageDraft] = useState(reminder.message)
  useEffect(() => setMessageDraft(reminder.message), [reminder.message])
  const commitMessage = (): void => {
    if (messageDraft.trim() !== reminder.message) onChange({ message: messageDraft.trim() })
  }

  const toggleDay = (day: number): void => {
    const days = reminder.days.includes(day)
      ? reminder.days.filter((candidate) => candidate !== day)
      : [...reminder.days, day].sort((a, b) => a - b)
    if (days.length > 0) onChange({ days })
  }

  return (
    <li
      className={cx(
        'space-y-2 rounded-xl border border-gray-200 p-3 dark:border-gray-700',
        !reminder.enabled && 'opacity-60'
      )}
    >
      {/* 왼쪽: 언제(시각·요일) / 오른쪽: 무엇을(종류)·켜기·삭제 — 켜기 스위치는 아래 백그라운드 실행 카드처럼 오른쪽 */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <TimeField
          hour={reminder.hour}
          minute={reminder.minute}
          className={FIELD_CLASS}
          onChange={(time) => onChange(time)}
        />
        <div className="flex gap-1" role="group" aria-label="알림 요일">
          {WEEKDAY_LABELS.map((label, day) => {
            const selected = reminder.days.includes(day)
            return (
              <button
                key={label}
                type="button"
                aria-pressed={selected}
                onClick={() => toggleDay(day)}
                className={cx(
                  'h-7 w-7 rounded-full text-xs font-semibold transition',
                  selected
                    ? 'bg-blue-500 text-white'
                    : 'bg-gray-100 text-gray-500 hover:bg-gray-200 dark:bg-gray-700 dark:text-gray-400 dark:hover:bg-gray-600'
                )}
              >
                {label}
              </button>
            )
          })}
        </div>
        <div className="ml-auto flex items-center gap-2">
          <select
            aria-label="알림 종류"
            value={reminder.kind}
            onChange={(e) => onChange({ kind: e.target.value as ReminderKind })}
            className={FIELD_CLASS}
          >
            {(Object.keys(KIND_LABEL) as ReminderKind[]).map((kind) => (
              <option key={kind} value={kind}>
                {KIND_LABEL[kind]}
              </option>
            ))}
          </select>
          <Switch
            hideLabel
            label="알림 켜기"
            checked={reminder.enabled}
            onToggle={() => onChange({ enabled: !reminder.enabled })}
          />
          {/* 켜기 스위치와 붙어 있으면 잘못 누르기 쉬워 구분선으로 띄우고, 누르면 [삭제]/[취소]로 한 번 더 묻는다 */}
          <span aria-hidden className="mx-1 h-5 w-px bg-gray-200 dark:bg-gray-700" />
          <InlineDeleteConfirm
            confirming={confirmingDelete}
            onRequestConfirm={() => setConfirmingDelete(true)}
            onCancel={() => setConfirmingDelete(false)}
            onConfirm={() => {
              setConfirmingDelete(false)
              onRemove()
            }}
          />
        </div>
      </div>
      {reminder.kind === 'custom' && (
        <input
          type="text"
          aria-label="알림 문구"
          placeholder="알림 문구"
          maxLength={REMINDER_MESSAGE_MAX_LENGTH}
          value={messageDraft}
          onChange={(e) => setMessageDraft(e.target.value)}
          onBlur={commitMessage}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
          }}
          className={cx(FIELD_CLASS, 'w-full')}
        />
      )}
    </li>
  )
}

/** 설정 > 알림 — 알림 목록(남은 보스·직접 입력)과 트레이 상주·Windows 시작 시 실행 (이 PC 설정) */
export default function DesktopSettings(): React.JSX.Element {
  const [preferences, setPreferences] = useState<DesktopPreferences | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    appApi
      .getDesktopPreferences()
      .then(setPreferences)
      .catch(() => setError('설정을 불러오지 못했습니다.'))
    const handleRestored = (event: Event): void =>
      setPreferences((event as CustomEvent<DesktopPreferences>).detail)
    window.addEventListener(PREFERENCES_RESTORED_EVENT, handleRestored)
    // 상단 공지를 ✕로 닫으면 여기 값도 맞춘다 (이전 값으로 덮어쓰지 않게)
    const offChanged = onDesktopPreferencesChanged(setPreferences)
    return () => {
      window.removeEventListener(PREFERENCES_RESTORED_EVENT, handleRestored)
      offChanged()
    }
  }, [])

  const update = (patch: DesktopPreferencesPatch): void => {
    setError(null)
    // 응답을 기다리지 않고 먼저 반영해, 연달아 바꿔도 앞선 변경 위에 쌓이게 한다 (시작 프로그램 등록은 응답으로만)
    const optimistic: DesktopPreferencesPatch = { ...patch }
    delete optimistic.launchAtLogin
    setPreferences((current) => (current ? { ...current, ...optimistic } : current))
    appApi
      .setDesktopPreferences(patch)
      .then((saved) => {
        setPreferences(saved)
        announceDesktopPreferences(saved)
      })
      .catch(() => setError('설정을 저장하지 못했습니다.'))
  }

  const reminders = preferences?.reminders ?? []
  const partyReminder = preferences?.bossPartyReminder ?? DEFAULT_BOSS_PARTY_REMINDER
  const updatePartyReminder = (patch: Partial<BossPartyReminderPreference>): void =>
    update({ bossPartyReminder: { ...partyReminder, ...patch } })
  const sundayMapleNotice = preferences?.sundayMapleNotice ?? DEFAULT_SUNDAY_MAPLE_NOTICE
  // 바꾼 알림은 바꾼 시각을 남겨, 이미 지난 시각으로 바꿔도 바로 알리지 않게 한다
  const saveReminders = (next: ReminderSchedule[]): void => update({ reminders: next })
  const changeReminder = (id: string, patch: Partial<ReminderSchedule>): void =>
    saveReminders(
      reminders.map((reminder) =>
        reminder.id === id ? { ...reminder, ...patch, updatedAt: getNow().toISOString() } : reminder
      )
    )
  const removeReminder = (target: ReminderSchedule): void => {
    setError(null)
    const before = reminders
    const next = before.filter((reminder) => reminder.id !== target.id)
    setPreferences((current) => (current ? { ...current, reminders: next } : current))
    appApi
      .setDesktopPreferences({ reminders: next })
      .then((saved) => {
        setPreferences(saved)
        notifyUndoable(`${describeReminder(target)} 알림 삭제`, () =>
          restoreRemovedReminder(before, saved.reminders, target.id)
        )
      })
      .catch(() => setError('설정을 저장하지 못했습니다.'))
  }
  const addReminder = (): void =>
    saveReminders([
      ...reminders,
      {
        id: uuidv4(),
        kind: 'bosses',
        enabled: true,
        days: [3],
        hour: 21,
        minute: 0,
        message: '',
        updatedAt: getNow().toISOString()
      }
    ])

  return (
    <div className="space-y-6">
      <section className={CARD_CLASS}>
        <div className="mb-3 flex items-center justify-between gap-2">
          {/* 앱이 1분마다 직접 확인해 띄우므로 꺼져 있으면 오지 않는다 (사용자 요청으로 넣은 안내 문구) */}
          <div>
            <h3 className={cx(TITLE_CLASS, 'mb-0')}>
              <Bell size={16} className="text-orange-500" />
              알림
            </h3>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              앱 실행 중(트레이 포함)에만 알림
            </p>
          </div>
          <Button
            size="sm"
            variant="outline"
            tone="neutral"
            icon={Plus}
            disabled={!preferences || reminders.length >= MAX_REMINDERS}
            onClick={addReminder}
          >
            알림 추가
          </Button>
        </div>
        {reminders.length > 0 && (
          <ul className="space-y-2">
            {reminders.map((reminder) => (
              <ReminderRow
                key={reminder.id}
                reminder={reminder}
                onChange={(patch) => changeReminder(reminder.id, patch)}
                onRemove={() => removeReminder(reminder)}
              />
            ))}
          </ul>
        )}
      </section>

      <section className={CARD_CLASS}>
        <h3 className={TITLE_CLASS}>
          <Users size={16} className="text-violet-500" />
          보스 파티
        </h3>
        <label className="flex items-center justify-between gap-3 py-2 text-sm text-gray-700 dark:text-gray-200">
          알림 시점
          <select
            aria-label="보스 파티 알림 시점"
            value={partyReminder.leadMinutes}
            disabled={!preferences}
            onChange={(e) => updatePartyReminder({ leadMinutes: Number(e.target.value) })}
            className={FIELD_CLASS}
          >
            {BOSS_PARTY_REMINDER_LEAD_MINUTES.map((minutes) => (
              <option key={minutes} value={minutes}>
                시작 {minutes}분 전
              </option>
            ))}
          </select>
        </label>
        <Switch
          label="앱 상단 알림"
          checked={partyReminder.banner}
          disabled={!preferences}
          onToggle={() => updatePartyReminder({ banner: !partyReminder.banner })}
        />
        <Switch
          label="Windows 알림"
          checked={partyReminder.windows}
          disabled={!preferences}
          onToggle={() => updatePartyReminder({ windows: !partyReminder.windows })}
        />
      </section>

      <section className={CARD_CLASS}>
        <h3 className={TITLE_CLASS}>
          <Sun size={16} className="text-amber-500" />
          썬데이 메이플
        </h3>
        <Switch
          label="앱 상단 공지"
          checked={sundayMapleNotice.enabled}
          disabled={!preferences}
          onToggle={() =>
            update({
              sundayMapleNotice: { ...sundayMapleNotice, enabled: !sundayMapleNotice.enabled }
            })
          }
        />
      </section>

      <section className={CARD_CLASS}>
        <h3 className={TITLE_CLASS}>
          <MonitorDown size={16} className="text-blue-500" />
          백그라운드 실행
        </h3>
        <label className="flex items-center justify-between gap-3 py-2 text-sm text-gray-700 dark:text-gray-200">
          자동 갱신
          <select
            value={preferences?.autoRefreshMinutes ?? DEFAULT_AUTO_REFRESH_MINUTES}
            disabled={!preferences}
            onChange={(e) => update({ autoRefreshMinutes: Number(e.target.value) })}
            className={FIELD_CLASS}
          >
            {AUTO_REFRESH_MINUTES.map((minutes) => (
              <option key={minutes} value={minutes}>
                {minutes === 0 ? '끔' : `${minutes}분마다`}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center justify-between gap-3 py-2 text-sm text-gray-700 dark:text-gray-200">
          보스 처치 확인
          <select
            value={preferences?.bossCheckMinutes ?? DEFAULT_BOSS_CHECK_MINUTES}
            disabled={!preferences?.autoRefreshMinutes}
            onChange={(e) => update({ bossCheckMinutes: Number(e.target.value) })}
            className={FIELD_CLASS}
          >
            {BOSS_CHECK_MINUTES.map((minutes) => (
              <option key={minutes} value={minutes}>
                {minutes === 0 ? '끔' : `${minutes}분마다`}
              </option>
            ))}
          </select>
        </label>
        <Switch
          label="닫으면 트레이로"
          checked={preferences?.closeToTray ?? false}
          disabled={!preferences}
          onToggle={() => update({ closeToTray: !preferences?.closeToTray })}
        />
        <Switch
          label="Windows 시작 시 실행"
          checked={preferences?.launchAtLogin ?? false}
          disabled={!preferences?.canLaunchAtLogin}
          onToggle={() => update({ launchAtLogin: !preferences?.launchAtLogin })}
        />
      </section>

      {error && <p className="text-xs text-rose-500 dark:text-rose-400">{error}</p>}
    </div>
  )
}
