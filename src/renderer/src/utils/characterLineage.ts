import type { Character, CharacterPreviousWorld } from '@shared/types'
import { crystalWorldKey } from '@shared/crystalIncome'

export type LineageFields = Pick<Character, 'name' | 'ocid' | 'worldName' | 'className'> & {
  level?: number | null
}

export function isChallengersWorld(worldName: string | null | undefined): boolean {
  return Boolean(worldName?.includes('챌린저스'))
}

/**
 * 다른 월드로 리프한 같은 캐릭터인지 판정한다 (챌린저스 → 일반 월드, 일반 월드 → 일반 월드).
 * 리프하면 ocid가 새로 발급되지만 이름·직업·레벨은 유지된다. 챌린저스 월드로는 리프할 수 없다.
 * 레벨을 둘 다 알면 리프 후 레벨이 더 낮을 수 없으므로, 낮으면 이름을 이어받은 다른 캐릭터로 본다.
 */
export function isWorldLeapOf(existing: LineageFields, incoming: LineageFields): boolean {
  return (
    Boolean(existing.worldName) &&
    Boolean(incoming.worldName) &&
    existing.worldName !== incoming.worldName &&
    !isChallengersWorld(incoming.worldName) &&
    Boolean(existing.ocid) &&
    Boolean(incoming.ocid) &&
    existing.ocid !== incoming.ocid &&
    existing.name === incoming.name &&
    Boolean(existing.className) &&
    existing.className === incoming.className &&
    !(existing.level != null && incoming.level != null && incoming.level < existing.level)
  )
}

/** 이전 ocid 목록에 앞쪽(최근)으로 추가한다. 현재 ocid·중복·빈 값은 뺀다 */
export function mergePreviousOcids(
  currentOcid: string | null,
  existing: string[] | undefined,
  added: Array<string | null | undefined>
): string[] {
  const merged: string[] = []
  for (const ocid of [...added, ...(existing ?? [])]) {
    if (ocid && ocid !== currentOcid && !merged.includes(ocid)) merged.push(ocid)
  }
  return merged
}

/** 리프로 떠난 월드를 이전 월드 목록 뒤에 남긴다. 월드가 그대로거나 어느 한쪽을 모르면 그대로 둔다 */
export function appendPreviousWorld(
  character: Pick<Character, 'worldName' | 'previousWorlds'>,
  nextWorldName: string | null,
  leftAt: string
): CharacterPreviousWorld[] | undefined {
  const left = crystalWorldKey(character.worldName)
  const next = crystalWorldKey(nextWorldName)
  if (!left || !next || left === next) return character.previousWorlds
  return [...(character.previousWorlds ?? []), { worldName: left, until: leftAt }]
}
