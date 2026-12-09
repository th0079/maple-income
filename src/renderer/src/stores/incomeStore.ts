import { create } from 'zustand'
import type { AccountIncome } from '@shared/types'
import { calcAccountIncome } from '../utils/crystalOptimizer'
import { getPricedBossMap } from '../utils/bossData'
import { useCharacterStore } from './characterStore'
import { useSettingsStore } from './settingsStore'

interface IncomeState {
  income: AccountIncome | null
  recalculate: () => void
}

export const useIncomeStore = create<IncomeState>((set) => ({
  income: null,

  recalculate: () => {
    const characters = useCharacterStore.getState().characters
    const { seasonBossPrices, bossPriceOverrides } = useSettingsStore.getState()
    const bossMap = getPricedBossMap(seasonBossPrices, bossPriceOverrides)
    const income = calcAccountIncome(characters, bossMap)
    set({ income })
  }
}))

// Subscribe to character changes and auto-recalculate
useCharacterStore.subscribe(() => {
  useIncomeStore.getState().recalculate()
})

// 시즌 보스 가격이나 직접 넣은 결정 가격이 바뀌면 수익을 다시 계산한다
useSettingsStore.subscribe((state, previous) => {
  if (
    state.seasonBossPrices !== previous.seasonBossPrices ||
    state.bossPriceOverrides !== previous.bossPriceOverrides
  ) {
    useIncomeStore.getState().recalculate()
  }
})
