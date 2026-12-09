import { useMemo } from 'react'
import type { AccountIncome } from '@shared/types'
import { useCharacterStore } from '../stores/characterStore'
import { useIncomeStore } from '../stores/incomeStore'
import { useWorldFilterStore } from '../stores/worldFilterStore'
import { useSettingsStore } from '../stores/settingsStore'
import { calcAccountIncome } from '../utils/crystalOptimizer'
import {
  ALL_WORLDS,
  createWorldResolver,
  isMapleIdScope,
  listCharacterMapleIds,
  listCharacterWorlds,
  scopeCharacters,
  type MapleIdScopeOption,
  type WorldResolver
} from '../utils/worldScope'
import { useBossMap } from './useBossMap'

export interface WorldScope {
  /** 지금 보는 월드 또는 메이플 ID(`id:` 앞머리, isMapleIdScope) — ALL_WORLDS = 전체 */
  world: string
  /** 캐릭터들의 월드 목록 (두 개 이상일 때만 월드를 골라 볼 수 있다) */
  worlds: string[]
  /** 캐릭터들의 메이플 ID 목록 (두 개 이상일 때만 메이플 ID를 골라 볼 수 있다) */
  mapleIds: MapleIdScopeOption[]
  /** 기록의 월드를 찾는다 (기록 당시 월드, 없으면 캐릭터의 지금 월드) — 화면에 월드를 적을 때도 쓴다 */
  resolve: WorldResolver
  isFiltered: boolean
  /** 메이플 ID로 보는 중 */
  isMapleIdView: boolean
}

/**
 * 월드(또는 메이플 ID) 보기. 고른 값이 지금 캐릭터들에 없거나(캐릭터 삭제·리프) 고를 수 있는 값이 하나뿐이면 전체로 본다
 */
export function useWorldScope(): WorldScope {
  const characters = useCharacterStore((state) => state.characters)
  const selected = useWorldFilterStore((state) => state.world)
  const mapleIdNames = useSettingsStore((state) => state.mapleIdNames)
  return useMemo(() => {
    const worlds = listCharacterWorlds(characters)
    const mapleIds = listCharacterMapleIds(characters, mapleIdNames)
    const valid = isMapleIdScope(selected)
      ? mapleIds.length >= 2 && mapleIds.some((option) => option.scope === selected)
      : worlds.length >= 2 && worlds.includes(selected)
    const world = valid ? selected : ALL_WORLDS
    return {
      world,
      worlds,
      mapleIds,
      resolve: createWorldResolver(characters),
      isFiltered: world !== ALL_WORLDS,
      isMapleIdView: isMapleIdScope(world)
    }
  }, [characters, selected, mapleIdNames])
}

/** 지금 보는 월드의 이번 주 결정 수익 (전체 보기면 계정 수익 그대로) */
export function useWorldIncome(world: string): AccountIncome | null {
  const income = useIncomeStore((state) => state.income)
  const characters = useCharacterStore((state) => state.characters)
  const bossMap = useBossMap()
  return useMemo(
    () =>
      world === ALL_WORLDS
        ? income
        : // 판매 한도(메이플 ID당 90개)는 모든 캐릭터로 적용하고 이 월드(메이플 ID) 몫만 본다
          calcAccountIncome(scopeCharacters(characters, world), bossMap, undefined, characters),
    [world, income, characters, bossMap]
  )
}
