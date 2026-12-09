import type { Character } from '@shared/types'
import { crystalWorldKey } from '@shared/crystalIncome'

// 캐릭터 id → 지금 월드. 드롭·가계부·사냥 기록을 저장할 때 그 캐릭터의 당시 월드를 함께 남기려고 쓴다.
// 기록 스토어가 characterStore를 직접 불러오면 순환 참조(characterStore → dropStore)가 생기고,
// 사냥 위젯 창은 characterStore 없이 캐릭터를 따로 불러오므로, 캐릭터를 읽는 쪽이 이 표를 채운다
let worldById = new Map<string, string>()

/** 캐릭터 목록을 읽거나 바꿀 때마다 부른다 (characterStore, 사냥 위젯) */
export function setCharacterWorlds(
  characters: readonly Pick<Character, 'id' | 'worldName'>[]
): void {
  const next = new Map<string, string>()
  for (const character of characters) {
    const worldName = crystalWorldKey(character.worldName)
    if (worldName) next.set(character.id, worldName)
  }
  worldById = next
}

/** 캐릭터의 지금 월드 (캐릭터가 없거나 월드를 모르면 undefined) */
export function getCharacterWorldName(characterId: string | null | undefined): string | undefined {
  return characterId ? worldById.get(characterId) : undefined
}

/** 기록에 펼쳐 넣을 월드 필드 (월드를 모르면 필드를 넣지 않는다) */
export function worldField(worldName: string | undefined): { worldName?: string } {
  return worldName ? { worldName } : {}
}
