import type { LedgerEntry } from '@shared/types'

/** 캐릭터 한 명의 가계부 항목 묶음. 캐릭터 없이 남은 예전 항목은 characterId가 빈 문자열 */
export interface LedgerCharacterGroup {
  characterId: string
  entries: LedgerEntry[]
  /** 수입 - 지출 */
  net: number
}

/**
 * 가계부 항목을 캐릭터별로 묶는다. 항목 순서는 그대로 두고, 묶음은 먼저 나온 캐릭터 순(최신순 목록이면 최근에 기록한 캐릭터부터).
 * 캐릭터가 없는 항목은 맨 뒤에 둔다
 */
export function groupLedgerByCharacter(entries: readonly LedgerEntry[]): LedgerCharacterGroup[] {
  const groups = new Map<string, LedgerCharacterGroup>()
  for (const entry of entries) {
    const characterId = entry.characterId ?? ''
    const group = groups.get(characterId) ?? { characterId, entries: [], net: 0 }
    group.entries.push(entry)
    group.net += entry.type === 'income' ? entry.amount : -entry.amount
    groups.set(characterId, group)
  }
  const list = [...groups.values()]
  return [
    ...list.filter((group) => group.characterId),
    ...list.filter((group) => !group.characterId)
  ]
}

/**
 * 새로 추가했거나 방금 고친 항목(ids)이 가려지지 않게 펼쳐야 할 묶음을 찾는다.
 * open은 접혀 있으면 열 묶음, full은 먼저 보여 주는 줄 수(previewCount) 밖에 있어 전부 펼칠 묶음
 */
export function findGroupsToReveal(
  groups: readonly LedgerCharacterGroup[],
  ids: ReadonlySet<string>,
  previewCount: number
): { open: string[]; full: string[] } {
  const open: string[] = []
  const full: string[] = []
  for (const group of groups) {
    if (!group.entries.some((entry) => ids.has(entry.id))) continue
    open.push(group.characterId)
    if (group.entries.slice(previewCount).some((entry) => ids.has(entry.id))) {
      full.push(group.characterId)
    }
  }
  return { open, full }
}
