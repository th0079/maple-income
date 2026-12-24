import { useMemo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import type { AccountIncome } from '@shared/types'
import type { CrystalShareFilter } from '@shared/crystalIncome'
import { useCharacterStore } from '../stores/characterStore'
import { useDropStore } from '../stores/dropStore'
import { useIncomeStore } from '../stores/incomeStore'
import { useLedgerStore } from '../stores/ledgerStore'
import { usePotionSessionStore } from '../stores/potionSessionStore'
import { useWorldFilterStore } from '../stores/worldFilterStore'
import { useSettingsStore } from '../stores/settingsStore'
import { calcAccountIncome } from '../utils/crystalOptimizer'
import {
  ALL_WORLDS,
  createWorldResolver,
  crystalShareFilter,
  isMapleIdScope,
  listCharacterMapleIds,
  listCharacterWorlds,
  listPastWorlds,
  scopeCharacters,
  type MapleIdScopeOption,
  type WorldResolver
} from '../utils/worldScope'
import { useBossMap } from './useBossMap'

export interface WorldScope {
  /** 지금 보는 월드 또는 메이플 ID(`id:` 앞머리, isMapleIdScope) — ALL_WORLDS = 전체 */
  world: string
  /** 캐릭터들의 월드 목록 (지난 월드와 합쳐 두 개 이상일 때만 월드를 골라 볼 수 있다) */
  worlds: string[]
  /** 지금은 캐릭터가 없고 기록에만 남은 월드 (리프로 떠난 월드·지운 캐릭터의 월드) */
  pastWorlds: string[]
  /** 캐릭터들의 메이플 ID 목록 (두 개 이상일 때만 메이플 ID를 골라 볼 수 있다) */
  mapleIds: MapleIdScopeOption[]
  /** 기록의 월드를 찾는다 (기록 당시 월드, 없으면 캐릭터의 지금 월드) — 화면에 월드를 적을 때도 쓴다 */
  resolve: WorldResolver
  /** 이 보기에 드는 보스 결정 몫 (모든 캐릭터의 처치에서 고른다) */
  includeShare: CrystalShareFilter
  isFiltered: boolean
  /** 메이플 ID로 보는 중 */
  isMapleIdView: boolean
}

/**
 * 월드(또는 메이플 ID) 보기. 고른 값이 지금 캐릭터에도 기록에도 없거나 고를 수 있는 값이 하나뿐이면 전체로 본다
 */
export function useWorldScope(): WorldScope {
  const characters = useCharacterStore((state) => state.characters)
  const selected = useWorldFilterStore((state) => state.world)
  const mapleIdNames = useSettingsStore((state) => state.mapleIdNames)
  const { records, storage, history } = useDropStore(
    useShallow((state) => ({
      records: state.records,
      storage: state.storage,
      history: state.history
    }))
  )
  const ledgerEntries = useLedgerStore((state) => state.entries)
  const potionEntries = usePotionSessionStore((state) => state.entries)
  const pastWorlds = useMemo(
    () => listPastWorlds(characters, [records, storage, ledgerEntries, potionEntries], history),
    [characters, records, storage, ledgerEntries, potionEntries, history]
  )
  // 기록을 더할 때마다 새 배열이 되면 월드 보기를 쓰는 계산이 모두 다시 돌므로 목록이 같으면 그대로 둔다
  const pastWorldsKey = pastWorlds.join('\n')
  return useMemo(() => {
    const worlds = listCharacterWorlds(characters)
    const pastWorlds = pastWorldsKey ? pastWorldsKey.split('\n') : []
    const allWorlds = [...worlds, ...pastWorlds]
    const mapleIds = listCharacterMapleIds(characters, mapleIdNames)
    const valid = isMapleIdScope(selected)
      ? mapleIds.length >= 2 && mapleIds.some((option) => option.scope === selected)
      : allWorlds.length >= 2 && allWorlds.includes(selected)
    const world = valid ? selected : ALL_WORLDS
    return {
      world,
      worlds,
      pastWorlds,
      mapleIds,
      resolve: createWorldResolver(characters),
      includeShare: crystalShareFilter(characters, world),
      isFiltered: world !== ALL_WORLDS,
      isMapleIdView: isMapleIdScope(world)
    }
  }, [characters, pastWorldsKey, selected, mapleIdNames])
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
          calcAccountIncome(
            scopeCharacters(characters, world),
            bossMap,
            undefined,
            characters,
            crystalShareFilter(characters, world)
          ),
    [world, income, characters, bossMap]
  )
}
