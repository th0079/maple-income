import { useEffect, useRef, useState } from 'react'
import {
  Bell,
  BellOff,
  Play,
  Repeat,
  RotateCcw,
  Sparkles,
  Volume1,
  Volume2,
  VolumeX
} from 'lucide-react'
import { IconButton } from '../../design-system'
import {
  BUFF_INTERVAL_MS,
  alarmCycle,
  alarmRemainingMs,
  clampMinutesInput,
  clampSecondsInput,
  clampVolume,
  customIntervalMs,
  formatCountdown,
  readAlarmsState,
  writeAlarmsState,
  type AlarmId,
  type AlarmsState
} from './alarmSchedule'
import { playAlarmSound, primeAlarmSound } from './alarmSound'

/** 알람이 울린 뒤 줄을 깜빡이는 시간 */
const RING_MS = 5_000
/** 남은 시간 갱신·알람 확인 간격 (초가 밀려 보이지 않게 1초보다 촘촘히) */
const TICK_MS = 250
const ALARM_LABEL: Record<AlarmId, string> = { buff: '버프 리필', custom: '반복 알람' }
const STARTED_AT_KEY = {
  buff: 'buffStartedAt',
  custom: 'customStartedAt'
} as const satisfies Record<AlarmId, keyof AlarmsState>

const intervalInputClass =
  'w-9 rounded-md border border-gray-300 bg-white px-1 py-0.5 text-center text-xs text-gray-900 focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500 disabled:opacity-50 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100'

function AlarmRow({
  id,
  icon: Icon,
  running,
  ringing,
  countdown,
  canStart,
  onToggle,
  onRestart,
  children
}: {
  id: AlarmId
  icon: typeof Bell
  running: boolean
  ringing: boolean
  countdown: string
  /** 꺼져 있을 때 켤 수 있는지 (간격이 너무 짧으면 false) */
  canStart: boolean
  onToggle: (id: AlarmId) => void
  onRestart: (id: AlarmId) => void
  children: React.ReactNode
}): React.JSX.Element {
  const label = ALARM_LABEL[id]
  return (
    <div
      data-alarm={id}
      data-ringing={ringing || undefined}
      className={`flex items-center gap-1.5 rounded-lg px-1.5 py-1 transition-colors ${
        ringing ? 'animate-pulse bg-amber-100 dark:bg-amber-500/25' : ''
      }`}
    >
      <Icon
        size={14}
        className={`shrink-0 ${running ? 'text-violet-500 dark:text-violet-300' : 'text-gray-400 dark:text-gray-500'}`}
      />
      <div className="flex min-w-0 flex-1 items-center gap-1 text-xs">{children}</div>
      <span
        className={`shrink-0 font-mono text-sm font-bold tabular-nums ${
          ringing
            ? 'text-amber-600 dark:text-amber-300'
            : running
              ? 'text-violet-600 dark:text-violet-300'
              : 'text-gray-300 dark:text-gray-600'
        }`}
        title={running ? '다음 알람까지 남은 시간' : '알람 간격'}
      >
        {countdown}
      </span>
      <IconButton
        icon={RotateCcw}
        tone="muted"
        iconSize={13}
        aria-label={`${label} 처음부터 다시 세기`}
        title={`${label} 처음부터 다시 세기`}
        disabled={!running}
        onClick={() => onRestart(id)}
      />
      <IconButton
        icon={running ? Bell : BellOff}
        tone={running ? 'violet' : 'muted'}
        iconSize={14}
        aria-label={label}
        aria-pressed={running}
        title={
          running ? `${label} 끄기` : canStart ? `${label} 켜기` : '간격을 5초 이상으로 정해 주세요'
        }
        disabled={!running && !canStart}
        onClick={() => onToggle(id)}
      />
      {/* 화면 낭독기에도 알람을 알린다 */}
      <span role="status" className="sr-only">
        {ringing ? `${label} 시간입니다` : ''}
      </span>
    </div>
  )
}

/**
 * 사냥 위젯 반복 알람: 30분마다 버프 리필, 원하는 간격(분·초)마다 반복.
 * 켠 시각을 기억해 창을 닫았다 열어도 같은 주기로 이어진다 (닫혀 있던 동안 지난 알람은 울리지 않는다).
 */
/** 알람 묶음 상태 (위젯을 접었을 때 알림 탭에 보여 준다) */
export interface HuntingAlarmStatus {
  /** 켜져 있는 알람 수 */
  running: number
  /** 지금 울리는 알람이 있는지 */
  ringing: boolean
}

export default function HuntingAlarms({
  onStatusChange
}: {
  /** 켜진 알람 수·울림이 바뀔 때 부른다 */
  onStatusChange?: (status: HuntingAlarmStatus) => void
} = {}): React.JSX.Element {
  const [alarms, setAlarms] = useState<AlarmsState>(readAlarmsState)
  const [now, setNow] = useState(() => Date.now())
  const [ringUntil, setRingUntil] = useState<Record<AlarmId, number>>({ buff: 0, custom: 0 })
  // 마지막으로 확인한 주기. null이면 아직 모르는 상태(창을 다시 연 직후)라 첫 확인에서 맞추기만 하고 울리지 않는다
  const lastCycleRef = useRef<Record<AlarmId, number | null>>({ buff: null, custom: null })

  useEffect(() => {
    writeAlarmsState(alarms)
  }, [alarms])

  const intervals: Record<AlarmId, number> = {
    buff: BUFF_INTERVAL_MS,
    custom: customIntervalMs(alarms.customMinutes, alarms.customSeconds)
  }
  const { buffStartedAt, customStartedAt, volume } = alarms
  const customMs = intervals.custom

  useEffect(() => {
    const schedules: Array<[AlarmId, number | null, number]> = [
      ['buff', buffStartedAt, BUFF_INTERVAL_MS],
      ['custom', customStartedAt, customMs]
    ]
    if (schedules.every(([, startedAt]) => startedAt === null)) return
    const timer = setInterval(() => {
      const current = Date.now()
      setNow(current)
      const fired: AlarmId[] = []
      for (const [id, startedAt, intervalMs] of schedules) {
        if (startedAt === null || intervalMs <= 0) continue
        const cycle = alarmCycle(startedAt, intervalMs, current)
        const last = lastCycleRef.current[id]
        lastCycleRef.current[id] = cycle
        // 절전 등으로 여러 주기를 건너뛰어도 한 번만 울린다
        if (last !== null && cycle > last) fired.push(id)
      }
      if (fired.length === 0) return
      setRingUntil((prev) => {
        const next = { ...prev }
        for (const id of fired) next[id] = current + RING_MS
        return next
      })
      // 동시에 울리면 버프 소리를 낸다
      playAlarmSound(fired.includes('buff') ? 'buff' : 'custom', volume)
    }, TICK_MS)
    return () => clearInterval(timer)
  }, [buffStartedAt, customStartedAt, customMs, volume])

  /** 켜거나, 켜진 알람을 지금부터 다시 센다 */
  function startAlarm(id: AlarmId): void {
    const current = Date.now()
    primeAlarmSound()
    setNow(current)
    lastCycleRef.current[id] = 0
    setRingUntil((prev) => ({ ...prev, [id]: 0 }))
    setAlarms((prev) => ({ ...prev, [STARTED_AT_KEY[id]]: current }))
  }

  function toggleAlarm(id: AlarmId): void {
    if (alarms[STARTED_AT_KEY[id]] === null) {
      if (intervals[id] > 0) startAlarm(id)
      return
    }
    lastCycleRef.current[id] = null
    setRingUntil((prev) => ({ ...prev, [id]: 0 }))
    setAlarms((prev) => ({ ...prev, [STARTED_AT_KEY[id]]: null }))
  }

  function rowState(
    id: AlarmId
  ): Pick<
    React.ComponentProps<typeof AlarmRow>,
    'id' | 'running' | 'ringing' | 'countdown' | 'canStart'
  > {
    const startedAt = alarms[STARTED_AT_KEY[id]]
    const intervalMs = intervals[id]
    const running = startedAt !== null
    return {
      id,
      running,
      ringing: running && now < ringUntil[id],
      countdown:
        intervalMs <= 0
          ? '-:--'
          : formatCountdown(running ? alarmRemainingMs(startedAt, intervalMs, now) : intervalMs),
      canStart: intervalMs > 0
    }
  }

  const customRunning = customStartedAt !== null
  const runningCount = (buffStartedAt !== null ? 1 : 0) + (customRunning ? 1 : 0)
  const anyRinging = rowState('buff').ringing || rowState('custom').ringing
  // 켜진 알람 수나 울림이 바뀔 때만 알린다 (위젯은 바뀌지 않는 setState를 넘긴다)
  useEffect(() => {
    onStatusChange?.({ running: runningCount, ringing: anyRinging })
  }, [runningCount, anyRinging, onStatusChange])
  const VolumeIcon = volume <= 0 ? VolumeX : volume < 50 ? Volume1 : Volume2

  return (
    <div className="rounded-2xl border border-gray-200 bg-white px-1.5 py-1 dark:border-gray-700 dark:bg-gray-800">
      <AlarmRow icon={Sparkles} {...rowState('buff')} onToggle={toggleAlarm} onRestart={startAlarm}>
        <span className="truncate font-semibold">버프 리필</span>
        <span className="shrink-0 text-gray-400 dark:text-gray-500">30분</span>
      </AlarmRow>
      <AlarmRow icon={Repeat} {...rowState('custom')} onToggle={toggleAlarm} onRestart={startAlarm}>
        {/* 켜져 있는 동안에는 간격을 바꾸지 않는다 (끄고 바꾼 뒤 다시 켠다) */}
        <input
          value={alarms.customMinutes}
          onChange={(event) =>
            setAlarms((prev) => ({ ...prev, customMinutes: clampMinutesInput(event.target.value) }))
          }
          inputMode="numeric"
          placeholder="0"
          aria-label="반복 알람 간격 (분)"
          disabled={customRunning}
          className={intervalInputClass}
        />
        <span className="shrink-0 text-gray-400 dark:text-gray-500">분</span>
        <input
          value={alarms.customSeconds}
          onChange={(event) =>
            setAlarms((prev) => ({ ...prev, customSeconds: clampSecondsInput(event.target.value) }))
          }
          inputMode="numeric"
          placeholder="0"
          aria-label="반복 알람 간격 (초)"
          disabled={customRunning}
          className={intervalInputClass}
        />
        <span className="shrink-0 text-gray-400 dark:text-gray-500">초</span>
      </AlarmRow>
      {/* 소리 크기: 0%면 소리 없이 줄이 깜빡이기만 한다. 미리 듣기는 버프 리필 소리 */}
      <div className="flex items-center gap-1.5 px-1.5 py-1">
        <VolumeIcon
          size={14}
          className={`shrink-0 ${volume > 0 ? 'text-violet-500 dark:text-violet-300' : 'text-gray-400 dark:text-gray-500'}`}
          aria-hidden="true"
        />
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={volume}
          onChange={(event) =>
            setAlarms((prev) => ({ ...prev, volume: clampVolume(event.target.value) }))
          }
          aria-label="알람 소리 크기"
          aria-valuetext={volume > 0 ? `${volume}%` : '소리 끔'}
          className="h-1.5 min-w-0 flex-1 cursor-pointer accent-violet-500"
        />
        <span className="w-9 shrink-0 text-right text-[11px] font-semibold tabular-nums text-gray-500 dark:text-gray-400">
          {volume > 0 ? `${volume}%` : '끔'}
        </span>
        <IconButton
          icon={Play}
          tone="muted"
          iconSize={12}
          aria-label="알람 소리 미리 듣기"
          title="알람 소리 미리 듣기"
          disabled={volume <= 0}
          onClick={() => playAlarmSound('buff', volume)}
        />
      </div>
    </div>
  )
}
