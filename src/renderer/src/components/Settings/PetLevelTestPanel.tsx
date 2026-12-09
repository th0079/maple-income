import React, { useEffect, useMemo, useState } from 'react'
import { ChevronDown, ChevronUp, PawPrint, RotateCcw, Trophy, X } from 'lucide-react'
import {
  MAX_LEVEL,
  PETS,
  TOWNS,
  accountLevelInfo,
  resolveActivePet,
  resolveActiveTown
} from '@shared/attendance'
import { ACHIEVEMENTS } from '@shared/achievements'
import { PILL_SKINS, resolveActivePillSkin, unlockedAchievementCount } from '@shared/profileSkins'
import { pillSkinProgressOf } from '@shared/attendance'
import { useProgressStore } from '../../stores/progressStore'
import { profileApi } from '../../services/bridge'
import { Button, cx } from '../../design-system'
import { userErrorMessage } from '../../utils/ipcErrorMessage'

/**
 * 설정 > 테스트: 출석 레벨을 올리고 내려 펫 해금·마을 변화·대시보드 계정 레벨 카드를 바로 확인하고,
 * 업적을 모두 달성하거나 지워 칭호·프로필 배경·업적 팝업을 확인한다 (개발 모드 전용).
 * 처음 바꿀 때 Main이 실제 기록을 백업하고(레벨·업적 테스트 공통), [원래대로]로 되돌린다
 */
export default function PetLevelTestPanel(): React.JSX.Element {
  const progress = useProgressStore((state) => state.progress)
  const setLevelForTest = useProgressStore((state) => state.setLevelForTest)
  const setAchievementsForTest = useProgressStore((state) => state.setAchievementsForTest)
  const restoreForTest = useProgressStore((state) => state.restoreForTest)
  const [busy, setBusy] = useState(false)
  const [hasBackup, setHasBackup] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const { level } = accountLevelInfo(progress)

  useEffect(() => {
    void profileApi
      .testHasProgressBackup()
      .then(setHasBackup)
      .catch(() => setHasBackup(false))
  }, [])

  const achievementCount = unlockedAchievementCount(progress.achievements)
  const activeSkin = resolveActivePillSkin(
    progress.selectedPillSkinId,
    pillSkinProgressOf(progress)
  )

  /** 펫·마을·레벨 보상 프로필 배경이 바뀌는 레벨 (바로 가기) */
  const milestones = useMemo(
    () =>
      [
        ...new Set([
          ...PETS.map((pet) => pet.unlockLevel),
          ...TOWNS.map((town) => town.unlockLevel),
          ...PILL_SKINS.filter((skin) => skin.requirement.kind === 'level').map(
            (skin) => skin.requirement.value
          )
        ])
      ].sort((a, b) => a - b),
    []
  )

  const run = async (action: () => Promise<void>): Promise<void> => {
    setBusy(true)
    setMessage(null)
    try {
      await action()
    } catch (error) {
      setMessage(userErrorMessage(error, '레벨을 바꾸지 못했습니다.'))
    } finally {
      setBusy(false)
    }
  }

  const goTo = (target: number): Promise<void> =>
    run(async () => {
      await setLevelForTest(target)
      setHasBackup(true)
    })

  const setAchievements = (mode: 'all' | 'none'): Promise<void> =>
    run(async () => {
      await setAchievementsForTest(mode)
      setHasBackup(true)
      if (mode === 'none') {
        setMessage('기록으로 조건을 채운 업적은 잠시 뒤 다시 달성됩니다 (가상 시간 중에는 그대로).')
      }
    })

  const restore = (): Promise<void> =>
    run(async () => {
      const restored = await restoreForTest()
      setHasBackup(false)
      setMessage(restored ? '테스트 전 출석 기록으로 되돌렸습니다.' : '되돌릴 기록이 없습니다.')
    })

  return (
    <div className="mt-6 border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-2xl p-5">
      <h3 className="text-sm font-semibold mb-1 flex items-center gap-2">
        <PawPrint size={16} className="text-pink-500" />
        출석 레벨·업적 테스트
      </h3>
      <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">
        레벨을 올리고 내려 펫 해금, 대시보드 마을·펫, 계정 레벨 카드, 레벨 보상 프로필 배경이 바뀌는
        것을 확인하고, 업적을 모두 달성하거나 지워 칭호·업적 보상 프로필 배경·업적 팝업을
        확인합니다. 처음 바꿀 때 실제 출석·업적 기록을 따로 저장해 두고 [원래대로]로 되돌립니다.
      </p>

      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          tone="slate"
          size="sm"
          icon={ChevronDown}
          disabled={busy || level <= 1}
          onClick={() => void goTo(level - 1)}
        >
          레벨 하락
        </Button>
        <p className="min-w-24 text-center">
          <span className="text-lg font-extrabold tabular-nums">Lv.{level}</span>
        </p>
        <Button
          variant="outline"
          tone="slate"
          size="sm"
          icon={ChevronUp}
          disabled={busy || level >= MAX_LEVEL}
          onClick={() => void goTo(level + 1)}
        >
          레벨 상승
        </Button>
        <Button
          variant="ghost"
          tone="muted"
          size="sm"
          icon={RotateCcw}
          disabled={busy || !hasBackup}
          onClick={() => void restore()}
          className="ml-auto"
        >
          원래대로
        </Button>
      </div>

      <p className="mt-3 text-[11px] text-gray-500 dark:text-gray-400">
        지금 마을 <span className="font-semibold">{resolveActiveTown(progress).name}</span> ·
        대시보드 펫 <span className="font-semibold">{resolveActivePet(progress).name}</span>
      </p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {milestones.map((milestone) => {
          const pets = PETS.filter((pet) => pet.unlockLevel === milestone).map((pet) => pet.name)
          const towns = TOWNS.filter((town) => town.unlockLevel === milestone).map(
            (town) => town.name
          )
          return (
            <button
              key={milestone}
              type="button"
              disabled={busy}
              onClick={() => void goTo(milestone)}
              title={[...pets, ...towns].join(' · ')}
              className={cx(
                'rounded-full border px-2 py-0.5 text-[11px] font-medium tabular-nums transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-50',
                milestone === level
                  ? 'border-pink-400 bg-pink-500/10 text-pink-600 dark:text-pink-300'
                  : 'border-gray-200 text-gray-600 hover:border-pink-300 dark:border-gray-700 dark:text-gray-300'
              )}
            >
              Lv.{milestone}
            </button>
          )
        })}
      </div>

      {/* 업적: 모두 달성 / 모두 지우기 (경험치는 그대로) */}
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-gray-200 pt-3 dark:border-gray-700">
        <span className="mr-1 flex items-center gap-1 text-xs font-semibold text-gray-600 dark:text-gray-300">
          <Trophy size={13} className="text-amber-500" />
          업적{' '}
          <span className="tabular-nums">
            {achievementCount} / {ACHIEVEMENTS.length}
          </span>
        </span>
        <Button
          variant="outline"
          tone="slate"
          size="sm"
          icon={Trophy}
          disabled={busy || achievementCount >= ACHIEVEMENTS.length}
          onClick={() => void setAchievements('all')}
        >
          업적 모두 달성
        </Button>
        <Button
          variant="outline"
          tone="slate"
          size="sm"
          icon={X}
          disabled={busy || achievementCount === 0}
          onClick={() => void setAchievements('none')}
        >
          업적 모두 지우기
        </Button>
        <span className="text-[11px] text-gray-500 dark:text-gray-400">
          프로필 배경 <span className="font-semibold">{activeSkin.name}</span> · 경험치는 그대로
        </span>
      </div>
      {message && <p className="mt-2 text-[11px] text-gray-600 dark:text-gray-300">{message}</p>}
    </div>
  )
}
