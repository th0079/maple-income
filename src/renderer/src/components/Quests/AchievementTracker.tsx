import { useEffect } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { newlyMetAchievementIds } from '@shared/achievements'
import { unlockAchievements, useProgressStore } from '../../stores/progressStore'
import { useAchievementStats } from '../../hooks/useAchievementStats'

/** 기록이 잠시 멈춘 뒤 판정한다 (불러오기·연속 기록 중 여러 번 부르지 않게) */
const SETTLE_MS = 800

/**
 * 기록이 바뀔 때마다 새로 조건을 채운 업적을 찾아 달성으로 남긴다 (화면에는 아무것도 그리지 않는다).
 * 앱 전체가 다시 그려지지 않도록 App이 아닌 이 컴포넌트에서 스토어를 구독한다
 */
export default function AchievementTracker({
  enabled
}: {
  /** 데이터를 모두 불러온 뒤에만 판정한다 */
  enabled: boolean
}): null {
  const stats = useAchievementStats()
  const { loaded, unlocked } = useProgressStore(
    useShallow((state) => ({ loaded: state.loaded, unlocked: state.progress.achievements }))
  )

  useEffect(() => {
    if (!enabled || !loaded) return
    const ids = newlyMetAchievementIds(stats, unlocked)
    if (ids.length === 0) return
    const timer = setTimeout(() => {
      void unlockAchievements(ids).catch((error) =>
        console.error('[AchievementTracker] 업적 기록 실패:', error)
      )
    }, SETTLE_MS)
    return () => clearTimeout(timer)
  }, [enabled, loaded, stats, unlocked])

  return null
}
