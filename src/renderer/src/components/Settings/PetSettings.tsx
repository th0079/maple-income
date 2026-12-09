import React, { useState } from 'react'
import {
  CalendarCheck,
  CalendarDays,
  CheckCircle2,
  Flame,
  Lock,
  Mountain,
  PawPrint,
  Trophy
} from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import {
  ATTENDANCE_BASE_XP,
  PETS,
  STREAK_BONUS_MAX,
  STREAK_BONUS_PER_DAY,
  WEEKLY_ATTENDANCE_BONUS,
  currentStreak,
  currentWeekAttendance,
  accountLevelInfo,
  nextWeeklyBonus,
  resolveActivePet,
  resolveActiveTown,
  TOWNS
} from '@shared/attendance'
import { useProgressStore } from '../../stores/progressStore'
import { toKstDateStr } from '../../utils/resetTracker'
import { cx } from '../../design-system'
import { PetArt } from '../Pet/petArt'
import { getPetBehavior } from '../Pet/petBehaviors'
import { TownTerrain } from '../Pet/petTowns'
import { DEFAULT_TERRAIN_VALUES, buildTerrain, type Terrain } from '../Pet/petTerrain'
import { userErrorMessage } from '../../utils/ipcErrorMessage'

/** 마을 미리보기 지면 (기본 언덕, 카드 크기에 맞춰 늘려 그린다) */
const TOWN_PREVIEW_TERRAIN = buildTerrain(DEFAULT_TERRAIN_VALUES, 180, 64, 44) as Terrain

/** 마을·펫을 대시보드에 보여 줄지 고르는 스위치 */
function DashboardToggle({
  checked,
  label,
  onClassName,
  onToggle
}: {
  checked: boolean
  /** 화면 낭독용 이름 */
  label: string
  /** 켜졌을 때 바탕색 */
  onClassName: string
  onToggle: () => void
}): React.JSX.Element {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-xs text-gray-600 dark:text-gray-300">
      대시보드에 표시
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={onToggle}
        className={cx(
          'relative h-6 w-11 rounded-full transition-colors',
          checked ? onClassName : 'bg-gray-200 dark:bg-gray-600'
        )}
      >
        <span
          className={cx(
            'absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform',
            checked ? 'translate-x-5' : 'translate-x-0'
          )}
        />
      </button>
    </label>
  )
}

/** 설정 > 출석·펫: 출석 레벨과 해금한 마을·펫 고르기 (모든 계정 공통) */
export default function PetSettings(): React.JSX.Element {
  const { progress, setPetPreference } = useProgressStore(
    useShallow((state) => ({
      progress: state.progress,
      setPetPreference: state.setPetPreference
    }))
  )
  const [error, setError] = useState<{ section: 'town' | 'pet'; message: string } | null>(null)
  const today = toKstDateStr()
  const { level, xpIntoLevel, xpForNextLevel } = accountLevelInfo(progress)
  const checkedInToday = progress.lastAttendanceDate === today
  const streak = currentStreak(progress, today)
  const weekDays = currentWeekAttendance(progress, today)
  const weeklyBonus = nextWeeklyBonus(weekDays)
  const activePetId = resolveActivePet(progress).id
  const activeTownId = resolveActiveTown(progress).id
  const ratio = xpForNextLevel > 0 ? Math.min(1, xpIntoLevel / xpForNextLevel) : 1

  const update = async (
    section: 'town' | 'pet',
    patch: Parameters<typeof setPetPreference>[0]
  ): Promise<void> => {
    setError(null)
    try {
      await setPetPreference(patch)
    } catch (err) {
      setError({
        section,
        message: userErrorMessage(err, '설정을 저장하지 못했습니다.')
      })
    }
  }

  return (
    <div className="space-y-6">
      {/* 계정 레벨 */}
      <section className="rounded-2xl border border-gray-200 bg-white shadow-sm dark:bg-gray-800 p-5 dark:border-gray-700">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
            <CalendarCheck size={16} className="text-emerald-500" />
            계정 레벨
          </h3>
          {checkedInToday ? (
            <span className="flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 size={12} />
              오늘 출석 완료
            </span>
          ) : (
            <span className="text-[11px] text-gray-400 dark:text-gray-500">오늘 출석 전</span>
          )}
        </div>

        <div className="flex items-center gap-4">
          <p className="shrink-0 text-3xl font-extrabold tracking-tight text-slate-900 tabular-nums dark:text-slate-50">
            Lv.{level}
          </p>
          <div className="min-w-0 flex-1">
            <div
              className="h-2.5 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-700"
              role="progressbar"
              aria-label="다음 레벨까지 경험치"
              aria-valuemin={0}
              aria-valuemax={xpForNextLevel}
              aria-valuenow={xpIntoLevel}
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-teal-500 transition-[width] duration-500"
                style={{ width: `${ratio * 100}%` }}
              />
            </div>
            <p className="mt-1 text-[11px] text-gray-500 tabular-nums dark:text-gray-400">
              {xpForNextLevel > 0
                ? `${xpIntoLevel} / ${xpForNextLevel} XP · 다음 레벨까지 ${xpForNextLevel - xpIntoLevel} XP`
                : '최고 레벨입니다'}
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            {
              icon: CalendarDays,
              tone: 'text-violet-500',
              label: '이번 주 출석',
              value: `${weekDays}일`,
              // 다음 주간 보너스까지 남은 일수
              hint: weeklyBonus
                ? `${weeklyBonus.days - weekDays}일 더 → +${weeklyBonus.xp} XP`
                : '보너스 모두 받음'
            },
            { icon: Flame, tone: 'text-orange-500', label: '연속 출석', value: `${streak}일` },
            {
              icon: Trophy,
              tone: 'text-amber-500',
              label: '최고 연속',
              value: `${progress.bestStreak}일`
            },
            {
              icon: CalendarCheck,
              tone: 'text-sky-500',
              label: '총 출석',
              value: `${progress.attendanceDays}일`
            }
          ].map(({ icon: Icon, tone, label, value, hint }) => (
            <div
              key={label}
              className="rounded-xl border border-gray-200 px-3 py-2.5 dark:border-gray-700"
            >
              <p className="flex items-center gap-1 text-[11px] text-gray-500 dark:text-gray-400">
                <Icon size={12} className={tone} />
                {label}
              </p>
              <p className="mt-0.5 text-sm font-bold text-slate-800 tabular-nums dark:text-slate-100">
                {value}
              </p>
              {hint && (
                <p className="mt-0.5 truncate text-[10px] font-semibold text-violet-600 dark:text-violet-400">
                  {hint}
                </p>
              )}
            </div>
          ))}
        </div>

        <p className="mt-3 text-[11px] text-gray-500 dark:text-gray-400">
          하루 한 번 앱을 켜면 {ATTENDANCE_BASE_XP} XP, 연속 출석하면 하루마다 +
          {STREAK_BONUS_PER_DAY} XP씩 더 받습니다 (최대 +{STREAK_BONUS_MAX}).
        </p>
        <p className="mt-1 text-[11px] text-gray-500 dark:text-gray-400">
          주간 출석 보너스: 한 주(목요일 초기화)에{' '}
          {WEEKLY_ATTENDANCE_BONUS.map((bonus) => `${bonus.days}일째 +${bonus.xp} XP`).join(', ')}.
        </p>
        <p className="mt-1 text-[11px] text-gray-500 dark:text-gray-400">
          퀘스트 탭의 퀘스트를 끝내거나 업적 탭의 업적을 달성해도 경험치를 받습니다.
        </p>
      </section>

      {/* 마을: 대시보드 메이플포인트 환산 카드의 그래프 지면 */}
      <section className="rounded-2xl border border-gray-200 bg-white shadow-sm dark:bg-gray-800 p-5 dark:border-gray-700">
        <div className="mb-1 flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
            <Mountain size={16} className="text-teal-500" />
            마을
          </h3>
          <DashboardToggle
            checked={progress.townEnabled}
            label="대시보드에 마을 표시"
            onClassName="bg-teal-500"
            onToggle={() => void update('town', { townEnabled: !progress.townEnabled })}
          />
        </div>
        <p className="mb-4 text-xs text-gray-500 dark:text-gray-400">
          대시보드 메이플포인트 환산 카드의 그래프가 고른 마을이 됩니다. 끄면 원래 그래프로
          보입니다.
        </p>
        <div className="grid grid-cols-3 gap-2">
          {TOWNS.map((town) => {
            const unlocked = level >= town.unlockLevel
            const selected = unlocked && town.id === activeTownId
            return (
              <button
                key={town.id}
                type="button"
                disabled={!unlocked}
                aria-pressed={selected}
                onClick={() => void update('town', { selectedTownId: town.id })}
                className={cx(
                  'overflow-hidden rounded-xl border text-left transition',
                  selected
                    ? 'border-teal-400 ring-1 ring-teal-400 dark:border-teal-500/70 dark:ring-teal-500/70'
                    : 'border-gray-200 dark:border-gray-700',
                  unlocked
                    ? 'cursor-pointer hover:border-teal-300 dark:hover:border-teal-600'
                    : 'cursor-not-allowed'
                )}
              >
                <div
                  className={cx(
                    'relative h-16 bg-gradient-to-r from-card-point-start to-card-point-end',
                    !unlocked && 'opacity-35 grayscale'
                  )}
                >
                  <TownTerrain
                    town={town}
                    terrain={TOWN_PREVIEW_TERRAIN}
                    fitToBox
                    className="absolute inset-0 h-full w-full"
                  />
                </div>
                <div className="flex items-center justify-between gap-1 px-2.5 py-1.5">
                  <span
                    className={cx(
                      'truncate text-xs font-semibold',
                      unlocked
                        ? 'text-slate-800 dark:text-slate-100'
                        : 'text-gray-400 dark:text-gray-500'
                    )}
                  >
                    {town.name}
                  </span>
                  {selected ? (
                    <span className="shrink-0 rounded-full bg-teal-500/15 px-2 py-0.5 text-[10px] font-semibold text-teal-700 dark:text-teal-300">
                      지금 마을
                    </span>
                  ) : unlocked ? (
                    <span className="shrink-0 text-[10px] text-gray-400 dark:text-gray-500">
                      고르기
                    </span>
                  ) : (
                    <span className="flex shrink-0 items-center gap-0.5 text-[10px] text-gray-400 dark:text-gray-500">
                      <Lock size={10} />
                      Lv.{town.unlockLevel}
                    </span>
                  )}
                </div>
              </button>
            )
          })}
        </div>
        {error?.section === 'town' && (
          <p className="mt-2 text-[11px] text-rose-500 dark:text-rose-400">{error.message}</p>
        )}
      </section>

      {/* 펫 */}
      <section className="rounded-2xl border border-gray-200 bg-white shadow-sm dark:bg-gray-800 p-5 dark:border-gray-700">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
            <PawPrint size={16} className="text-pink-500" />펫
          </h3>
          <DashboardToggle
            checked={progress.petEnabled}
            label="대시보드에 펫 표시"
            onClassName="bg-pink-500"
            onToggle={() => void update('pet', { petEnabled: !progress.petEnabled })}
          />
        </div>

        <div className="grid grid-cols-4 gap-2">
          {PETS.map((pet) => {
            const unlocked = level >= pet.unlockLevel
            const selected = unlocked && pet.id === activePetId
            const behavior = getPetBehavior(pet.id)
            return (
              <button
                key={pet.id}
                type="button"
                disabled={!unlocked}
                aria-pressed={selected}
                onClick={() => void update('pet', { selectedPetId: pet.id })}
                className={cx(
                  'flex flex-col items-center gap-1.5 rounded-xl border px-2 pt-3 pb-2.5 transition',
                  selected
                    ? 'border-pink-400 bg-pink-50/70 ring-1 ring-pink-400 dark:border-pink-500/70 dark:bg-pink-950/30 dark:ring-pink-500/70'
                    : 'border-gray-200 dark:border-gray-700',
                  unlocked
                    ? 'cursor-pointer hover:border-pink-300 dark:hover:border-pink-600'
                    : 'cursor-not-allowed'
                )}
              >
                <div
                  data-pet-mode={unlocked ? 'idle' : undefined}
                  data-pet-motion={unlocked ? behavior.motion : undefined}
                  style={
                    unlocked
                      ? ({
                          '--pet-idle-ms': `${behavior.idleMs}ms`,
                          '--pet-move-ms': `${behavior.moveMs}ms`
                        } as React.CSSProperties)
                      : undefined
                  }
                  className={cx('h-12 w-12', !unlocked && 'opacity-35 grayscale')}
                >
                  <div className="pet-motion">
                    <PetArt petId={pet.id} className="block h-full w-full" />
                  </div>
                </div>
                <p
                  className={cx(
                    'text-xs font-semibold',
                    unlocked
                      ? 'text-slate-800 dark:text-slate-100'
                      : 'text-gray-400 dark:text-gray-500'
                  )}
                >
                  {pet.name}
                </p>
                {selected ? (
                  <span className="rounded-full bg-pink-500/15 px-2 py-0.5 text-[10px] font-semibold text-pink-600 dark:text-pink-300">
                    함께하는 중
                  </span>
                ) : unlocked ? (
                  <span className="text-[10px] text-gray-400 dark:text-gray-500">고르기</span>
                ) : (
                  <span className="flex items-center gap-0.5 text-[10px] text-gray-400 dark:text-gray-500">
                    <Lock size={10} />
                    Lv.{pet.unlockLevel} 해금
                  </span>
                )}
              </button>
            )
          })}
        </div>
        {error?.section === 'pet' && (
          <p className="mt-2 text-[11px] text-rose-500 dark:text-rose-400">{error.message}</p>
        )}
      </section>
    </div>
  )
}
