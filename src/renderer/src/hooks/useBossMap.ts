import type { BossTemplate } from '@shared/types'
import { useSettingsStore } from '../stores/settingsStore'
import { getPricedBossMap } from '../utils/bossData'

/** 설정의 시즌 보스 가격을 반영한 보스 맵. 가격이 바뀌면 컴포넌트가 다시 그려진다 */
export function useBossMap(): Map<string, BossTemplate> {
  const seasonBossPrices = useSettingsStore((state) => state.seasonBossPrices)
  const bossPriceOverrides = useSettingsStore((state) => state.bossPriceOverrides)
  return getPricedBossMap(seasonBossPrices, bossPriceOverrides)
}
