import { useMemo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { collectAchievementStats, type AchievementStats } from '@shared/achievements'
import { accountLevelInfo } from '@shared/attendance'
import { useProgressStore } from '../stores/progressStore'
import { useCharacterStore } from '../stores/characterStore'
import { useDropStore } from '../stores/dropStore'
import { useLedgerStore } from '../stores/ledgerStore'
import { usePotionSessionStore } from '../stores/potionSessionStore'

/**
 * 업적 판정에 쓰는 통계 — 출석·퀘스트 기록(모든 계정 공통)과 지금 계정의 모든 기록.
 * 월드 보기와 관계없이 전체 기록으로 센다
 */
export function useAchievementStats(): AchievementStats {
  const {
    attendanceDays,
    bestStreak,
    questFullDays,
    questCompleted,
    accountLevel,
    selectedTitleId,
    selectedPillSkinId
  } = useProgressStore(
    useShallow((state) => ({
      accountLevel: accountLevelInfo(state.progress).level,
      attendanceDays: state.progress.attendanceDays,
      bestStreak: state.progress.bestStreak,
      questFullDays: state.progress.quests.totalFullDays,
      questCompleted: state.progress.quests.totalCompleted,
      selectedTitleId: state.progress.selectedTitleId,
      selectedPillSkinId: state.progress.selectedPillSkinId
    }))
  )
  const characters = useCharacterStore((state) => state.characters)
  const { incomeHistory, dropRecords, dropItems, dropStorageCount } = useDropStore(
    useShallow((state) => ({
      incomeHistory: state.history,
      dropRecords: state.records,
      dropItems: state.items,
      dropStorageCount: state.storage.length
    }))
  )
  const ledgerEntries = useLedgerStore((state) => state.entries)
  const potionSessionEntries = usePotionSessionStore((state) => state.entries)

  return useMemo(
    () =>
      collectAchievementStats({
        attendanceDays,
        bestStreak,
        questFullDays,
        questCompleted,
        accountLevel,
        selectedTitleId,
        selectedPillSkinId,
        dropStorageCount,
        characters,
        incomeHistory,
        dropRecords,
        dropItems,
        ledgerEntries,
        potionSessionEntries
      }),
    [
      attendanceDays,
      bestStreak,
      questFullDays,
      questCompleted,
      accountLevel,
      selectedTitleId,
      selectedPillSkinId,
      dropStorageCount,
      characters,
      incomeHistory,
      dropRecords,
      dropItems,
      ledgerEntries,
      potionSessionEntries
    ]
  )
}
