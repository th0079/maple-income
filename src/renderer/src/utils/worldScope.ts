import type {
  BossTemplate,
  Character,
  DropItem,
  DropRecord,
  LedgerEntry,
  WeeklyIncomeBossIncome,
  WeeklyIncomeCharacterIncome,
  WeeklyIncomeRecord
} from '@shared/types'
import {
  collectWeekClears,
  crystalWorldKey,
  scopeCrystalIncomeSummary,
  summarizeBossIncomes,
  summarizeCrystalIncome,
  type CrystalIncomeSummary,
  type CrystalShareFilter
} from '@shared/crystalIncome'
import { stripLockSuffix } from '@shared/bossLock'
import { calcAccountIncome, crystalLimitGroupLabel, representativeMember } from './crystalOptimizer'
import { getDropRecordTotal } from './dropAnalytics'
import { getLedgerNetByRange, getWeekRangeMs } from './incomePage'
import { getCurrentWeekKey } from './resetTracker'

// ── 월드별 보기 ─────────────────────────────────────────────
// 메소는 월드 사이로 옮길 수 없어서, 두 월드 이상을 키우면 수익을 월드마다 따로 본다.
// 화면은 계산 함수를 그대로 쓰고, 넘기는 데이터(캐릭터·드롭·결산·가계부·사냥 기록)만 한 월드로 거른다.
// 결정 판매 한도(캐릭터당 12개, 묶음당 90개)는 모든 월드 캐릭터로 먼저 적용하고 그 월드 캐릭터의 몫만 남긴다
// (scopeCrystalIncomeSummary, 계산 함수의 pool). 2026-11-19 주차부터 90개는 메이플 ID 전체가 나눠 쓰므로 월드만 걸러
// 다시 계산하면 다른 월드와 나눠 쓰는 몫이 빠진다. 월드 몫을 모두 더하면 전체 보기 합계와 같다.
// 보스 처치는 캐릭터의 지금 월드가 아니라 잡은 월드(characterWorldAt)로 거른다 — 리프한 주에는 한 캐릭터가 두 월드에 나뉜다.
// 리프·삭제로 캐릭터가 없어진 월드도 기록이 남아 있으면 `지난 월드`(listPastWorlds)로 고를 수 있다.

// ── 메이플 ID별 보기 ────────────────────────────────────────
// 보기 값(scope)은 월드 이름이거나 `id:<메이플 ID 묶음>`(toMapleIdScope)이다. ID 보기는 메이플 ID가 둘 이상일 때만
// 고를 수 있고, 캐릭터·기록을 캐릭터의 지금 메이플 ID로 거른다 (기록에는 메이플 ID가 남지 않는다 — 결산 처치 기록만
// 남으므로 캐릭터가 지워졌으면 그 값을 쓴다). 메이플 ID를 모르는 캐릭터(다른 넥슨 계정·직접 입력)와 그 기록은 전체 보기에만 남는다.

/** 모든 월드 (거르지 않음) */
export const ALL_WORLDS = ''

/** 메이플 ID 보기 값의 앞머리 (월드 이름과 겹치지 않게) */
export const MAPLE_ID_SCOPE_PREFIX = 'id:'

/** 메이플 ID 묶음 → 보기 값 (묶음을 모르면 '' — 어떤 ID 보기에도 들지 않는다) */
export function toMapleIdScope(mapleIdGroup: string | null | undefined): string {
  const group = typeof mapleIdGroup === 'string' ? mapleIdGroup.trim() : ''
  return group ? `${MAPLE_ID_SCOPE_PREFIX}${group}` : ''
}

export function isMapleIdScope(scope: string): boolean {
  return scope.startsWith(MAPLE_ID_SCOPE_PREFIX)
}

/** 캐릭터들의 지금 월드 (처음 나온 순서, 월드를 모르는 캐릭터는 뺀다) */
export function listCharacterWorlds(characters: readonly Character[]): string[] {
  const worlds: string[] = []
  for (const character of characters) {
    const world = crystalWorldKey(character.worldName)
    if (world && !worlds.includes(world)) worlds.push(world)
  }
  return worlds
}

/**
 * 지금은 캐릭터가 없고 기록에만 남은 월드 (처음 나온 순서) — 리프로 떠난 월드, 지운 캐릭터의 월드.
 * 기록 당시 월드가 남은 기록만 본다
 */
export function listPastWorlds(
  characters: readonly Character[],
  records: readonly (readonly { worldName?: string }[])[],
  history: readonly WeeklyIncomeRecord[]
): string[] {
  const current = new Set(listCharacterWorlds(characters))
  const past = new Set<string>()
  const add = (item: { worldName?: string }): void => {
    const world = crystalWorldKey(item.worldName)
    if (world && !current.has(world)) past.add(world)
  }
  for (const character of characters) character.previousWorlds?.forEach(add)
  for (const items of records) items.forEach(add)
  for (const record of history) {
    record.bossIncomes?.forEach(add)
    record.dropItems?.forEach(add)
  }
  return [...past]
}

/** 메이플 ID 보기 하나 — 메이플 ID는 화면에 쓸 수 없어 대표 캐릭터로 부른다 */
export interface MapleIdScopeOption {
  scope: string
  /** 메이플 ID 묶음 키 (Character.mapleIdGroup) — 이름을 바꿀 때 쓴다 */
  mapleIdGroup: string
  /** 사용자가 붙인 이름, 없으면 대표 캐릭터(레벨이 가장 높은 캐릭터) 이름과 `외 N` */
  label: string
  /** 사용자가 붙인 이름, 없으면 대표 캐릭터 이름만 (좁은 사이드바 단추에 쓴다) */
  representativeName: string
  /** 이름을 붙이지 않았을 때의 이름 (대표 캐릭터 `외 N`) — 이름 입력칸의 예시로 쓴다 */
  defaultLabel: string
  /** 사용자가 붙인 이름 (없으면 '') */
  customName: string
  /** 이 ID 캐릭터들의 월드 (처음 나온 순서) */
  worldNames: string[]
}

/**
 * 캐릭터들의 메이플 ID (처음 나온 순서, 메이플 ID를 모르는 캐릭터는 뺀다).
 * mapleIdNames는 사용자가 붙인 이름 (설정 mapleIdNames)
 */
export function listCharacterMapleIds(
  characters: readonly Character[],
  mapleIdNames: Readonly<Record<string, string>> = {}
): MapleIdScopeOption[] {
  const groups = new Map<string, { worldNames: string[]; members: Character[] }>()
  for (const character of characters) {
    const scope = toMapleIdScope(character.mapleIdGroup)
    if (!scope) continue
    const group = groups.get(scope) ?? { worldNames: [], members: [] }
    const world = crystalWorldKey(character.worldName)
    if (world && !group.worldNames.includes(world)) group.worldNames.push(world)
    group.members.push(character)
    groups.set(scope, group)
  }
  return [...groups].map(([scope, { worldNames, members }]) => {
    const group = {
      members: members.map((member) => ({
        characterId: member.id,
        name: member.name,
        level: member.level,
        crystalCount: 0
      }))
    }
    const mapleIdGroup = scope.slice(MAPLE_ID_SCOPE_PREFIX.length)
    const customName = mapleIdNames[mapleIdGroup]?.trim() ?? ''
    const defaultLabel = crystalLimitGroupLabel(group)
    return {
      scope,
      mapleIdGroup,
      label: customName || defaultLabel,
      representativeName: customName || (representativeMember(group)?.name ?? ''),
      defaultLabel,
      customName,
      worldNames
    }
  })
}

/**
 * 기록의 월드: 기록 당시 월드, 없으면(예전 기록) 캐릭터의 지금 월드. 둘 다 모르면 ''.
 * mapleIdGroupOf는 메이플 ID 보기에서 캐릭터의 지금 메이플 ID 묶음을 찾는다 (모르면 '')
 */
export interface WorldResolver {
  (characterId: string | null | undefined, recordedWorld?: string | null): string
  mapleIdGroupOf?: (characterId: string | null | undefined) => string
}

export function createWorldResolver(characters: readonly Character[]): WorldResolver {
  const worldById = new Map(
    characters.map((character) => [character.id, crystalWorldKey(character.worldName)])
  )
  const groupById = new Map(
    characters.map((character) => [character.id, character.mapleIdGroup?.trim() ?? ''])
  )
  const resolve = (characterId: string | null | undefined, recordedWorld?: string | null): string =>
    crystalWorldKey(recordedWorld) || (characterId ? (worldById.get(characterId) ?? '') : '')
  return Object.assign(resolve, {
    mapleIdGroupOf: (characterId: string | null | undefined): string =>
      characterId ? (groupById.get(characterId) ?? '') : ''
  })
}

/**
 * 기록의 보기 값: 월드 보기면 기록의 월드(resolve), 메이플 ID 보기면 캐릭터의 지금 메이플 ID
 * (캐릭터가 없으면 기록에 남은 메이플 ID — 결산 처치 기록만 있다)
 */
export function scopeKeyOf(
  resolve: WorldResolver,
  scope: string,
  characterId: string | null | undefined,
  recordedWorld?: string | null,
  recordedMapleIdGroup?: string | null
): string {
  if (!isMapleIdScope(scope)) return resolve(characterId, recordedWorld)
  return toMapleIdScope(resolve.mapleIdGroupOf?.(characterId) || recordedMapleIdGroup)
}

export function scopeCharacters(characters: Character[], world: string): Character[] {
  if (world === ALL_WORLDS) return characters
  if (isMapleIdScope(world)) {
    return characters.filter((character) => toMapleIdScope(character.mapleIdGroup) === world)
  }
  return characters.filter((character) => crystalWorldKey(character.worldName) === world)
}

/** 이 보기에 드는 결정 몫 — 월드 보기는 잡은 월드로, 메이플 ID 보기는 캐릭터로 고른다 */
export function crystalShareFilter(characters: Character[], scope: string): CrystalShareFilter {
  if (scope === ALL_WORLDS) return () => true
  if (!isMapleIdScope(scope)) return (_characterId, worldName) => worldName === scope
  const ids = new Set(scopeCharacters(characters, scope).map((character) => character.id))
  return (characterId) => ids.has(characterId)
}

/** 모든 캐릭터의 한 주차 처치 중 이 보기에 드는 처치 (collectWeekClears와 같은 형식) */
export function collectScopedWeekClears(
  characters: Character[],
  scope: string,
  bossMap: Map<string, BossTemplate>,
  weekKey: string
): WeeklyIncomeBossIncome[] {
  const include = crystalShareFilter(characters, scope)
  return collectWeekClears(characters, bossMap, weekKey, {
    includeClear: (clear) => include(clear.characterId, crystalWorldKey(clear.worldName))
  })
}

/** 모든 캐릭터로 판매 한도를 적용한 한 주차 결정 수익에서 이 보기의 몫만 남긴다 */
export function summarizeScopedWeek(
  characters: Character[],
  scope: string,
  bossMap: Map<string, BossTemplate>,
  weekKey: string
): CrystalIncomeSummary {
  return scopeCrystalIncomeSummary(
    summarizeCrystalIncome(collectWeekClears(characters, bossMap, weekKey)),
    crystalShareFilter(characters, scope)
  )
}

/** 처치 기록에 남은 캐릭터의 월드 (캐릭터 id → 가장 늦은 처치의 월드, 월드가 없는 예전 기록은 뺀다) */
export function latestWorldByCharacter(
  bossIncomes: readonly WeeklyIncomeBossIncome[] | undefined
): Map<string, string> {
  const latest = new Map<string, { worldName: string; time: number }>()
  for (const { characterId, worldName, clearedAt } of bossIncomes ?? []) {
    if (!worldName) continue
    const time = Date.parse(stripLockSuffix(clearedAt ?? '')) || 0
    const current = latest.get(characterId)
    if (!current || time > current.time) latest.set(characterId, { worldName, time })
  }
  return new Map([...latest].map(([characterId, { worldName }]) => [characterId, worldName]))
}

/**
 * 캐릭터 기록(드롭·보관함·가계부·사냥)을 한 월드(또는 메이플 ID)로 거른다.
 * 월드·메이플 ID를 모르는 기록은 전체 보기에만 남는다
 */
export function scopeRecords<T extends { characterId?: string; worldName?: string }>(
  items: T[],
  world: string,
  resolve: WorldResolver
): T[] {
  if (world === ALL_WORLDS) return items
  return items.filter(
    (item) => scopeKeyOf(resolve, world, item.characterId, item.worldName) === world
  )
}

/**
 * 결산 기록 하나를 한 월드 몫으로 줄인다.
 * - 보스: 처치 기록(bossIncomes)을 거른 뒤 결산과 같은 규칙으로 다시 합산한다. 처치 기록이 없는 예전 결산은
 *   캐릭터별 수익을 더한다 (캐릭터의 월드는 처치 기록의 월드, 없으면 지금 월드). 그 주에 리프해 두 월드에서 잡은
 *   캐릭터는 처치마다 잡은 월드로 나누고, 캐릭터별 수익도 그 월드 몫으로 다시 낸다
 * - 드롭: 결산 묶음을 거른 합계
 * - 가계부: 그 월드 가계부 항목으로 그 주 순수익을 다시 낸다 (결산의 ledgerNet은 모든 월드 합계)
 */
export function scopeWeeklyRecord(
  record: WeeklyIncomeRecord,
  world: string,
  resolve: WorldResolver,
  scopedLedgerEntries: LedgerEntry[]
): WeeklyIncomeRecord {
  if (world === ALL_WORLDS) return record

  const worldByCharacter = new Map<string, string>()
  for (const bossIncome of record.bossIncomes ?? []) {
    if (!worldByCharacter.has(bossIncome.characterId)) {
      worldByCharacter.set(
        bossIncome.characterId,
        resolve(bossIncome.characterId, bossIncome.worldName)
      )
    }
  }
  const characterWorld = (characterId: string): string =>
    worldByCharacter.get(characterId) ?? resolve(characterId)
  // 메이플 ID 보기: 캐릭터의 지금 메이플 ID, 캐릭터가 지워졌으면 처치 기록에 남은 메이플 ID
  const recordedGroupById = new Map<string, string>()
  for (const bossIncome of record.bossIncomes ?? []) {
    if (bossIncome.mapleIdGroup && !recordedGroupById.has(bossIncome.characterId)) {
      recordedGroupById.set(bossIncome.characterId, bossIncome.mapleIdGroup)
    }
  }
  const inScope = (characterId: string): boolean =>
    isMapleIdScope(world)
      ? scopeKeyOf(resolve, world, characterId, undefined, recordedGroupById.get(characterId)) ===
        world
      : characterWorld(characterId) === world

  const bossIncomes = record.bossIncomes?.filter((bossIncome) =>
    isMapleIdScope(world)
      ? inScope(bossIncome.characterId)
      : resolve(bossIncome.characterId, bossIncome.worldName) === world
  )
  // 판매 한도는 그 주의 모든 처치로 적용하고 이 월드(메이플 ID) 몫만 합친다. 월드가 없는 예전 처치 기록은
  // 캐릭터의 지금 월드를 채워 넣어 예전처럼 월드마다 한도를 나눈다
  const crystal =
    record.bossIncomes && record.bossIncomes.length > 0
      ? summarizeBossIncomes(
          record.bossIncomes.map((bossIncome) =>
            bossIncome.worldName
              ? bossIncome
              : { ...bossIncome, worldName: characterWorld(bossIncome.characterId) }
          ),
          (characterId, worldName) =>
            isMapleIdScope(world) ? inScope(characterId) : worldName === world
        )
      : null
  // 그 주에 리프해 두 월드에서 잡은 캐릭터 — 결산의 캐릭터별 수익은 두 월드 합계라 이 월드 몫으로 바꾼다
  const leapedIds = new Set<string>()
  if (!isMapleIdScope(world)) {
    for (const { characterId, worldName } of record.bossIncomes ?? []) {
      if (worldName && crystalWorldKey(worldName) !== characterWorld(characterId)) {
        leapedIds.add(characterId)
      }
    }
  }
  const characterIncomes = record.characterIncomes.flatMap((income) => {
    if (!leapedIds.has(income.characterId)) return inScope(income.characterId) ? [income] : []
    return (crystal?.characterIncomes ?? []).filter(
      (scoped) => scoped.characterId === income.characterId
    )
  })
  const sumIncomes = (pick: (income: WeeklyIncomeCharacterIncome) => number): number =>
    characterIncomes.reduce((sum, income) => sum + pick(income), 0)

  const dropItems = record.dropItems?.filter(
    (dropItem) => scopeKeyOf(resolve, world, dropItem.characterId, dropItem.worldName) === world
  )
  const { startMs, endMs } = getWeekRangeMs(record.weekKey)

  return {
    ...record,
    crystalIncome: crystal?.totalCrystalIncome ?? sumIncomes((income) => income.crystalIncome),
    weeklyBossIncome:
      crystal?.totalWeeklyBossIncome ?? sumIncomes((income) => income.weeklyBossIncome ?? 0),
    monthlyBossIncome:
      crystal?.totalMonthlyBossIncome ?? sumIncomes((income) => income.monthlyBossIncome ?? 0),
    ...(bossIncomes && { bossIncomes }),
    characterIncomes,
    ...(dropItems && { dropItems }),
    dropIncome: (dropItems ?? []).reduce((sum, dropItem) => sum + dropItem.totalPrice, 0),
    ledgerNet: getLedgerNetByRange(scopedLedgerEntries, startMs, endMs)
  }
}

export function scopeIncomeHistory(
  history: WeeklyIncomeRecord[],
  world: string,
  resolve: WorldResolver,
  scopedLedgerEntries: LedgerEntry[]
): WeeklyIncomeRecord[] {
  if (world === ALL_WORLDS) return history
  return history.map((record) => scopeWeeklyRecord(record, world, resolve, scopedLedgerEntries))
}

/** 월드 하나의 이번 주 실현 수익 (보스 처치 + 드롭 + 가계부 순수익) */
export interface WorldWeekIncome {
  world: string
  crystal: number
  drop: number
  ledgerNet: number
  total: number
}

/** 이번 주 실현 수익을 월드마다 낸다 (월드별 소계) */
export function summarizeWeekIncomeByWorld({
  worlds,
  characters,
  records,
  items,
  ledgerEntries,
  bossMap
}: {
  worlds: string[]
  characters: Character[]
  records: DropRecord[]
  items: DropItem[]
  ledgerEntries: LedgerEntry[]
  bossMap: Map<string, BossTemplate>
}): WorldWeekIncome[] {
  const resolve = createWorldResolver(characters)
  const weekKey = getCurrentWeekKey()
  const { startMs, endMs } = getWeekRangeMs(weekKey)
  const itemById = new Map(items.map((item) => [item.id, item]))

  return worlds.map((world) => {
    const crystal = calcAccountIncome(
      scopeCharacters(characters, world),
      bossMap,
      undefined,
      characters,
      crystalShareFilter(characters, world)
    ).totalOptimalIncome
    const drop = scopeRecords(records, world, resolve)
      .filter((record) => record.weekKey === weekKey)
      .reduce((sum, record) => sum + getDropRecordTotal(record, itemById.get(record.dropItemId)), 0)
    const ledgerNet = getLedgerNetByRange(
      scopeRecords(ledgerEntries, world, resolve),
      startMs,
      endMs
    )
    return { world, crystal, drop, ledgerNet, total: crystal + drop + ledgerNet }
  })
}
