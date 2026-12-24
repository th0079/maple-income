import { useMemo } from 'react'
import type { ZeroLook } from '@shared/types'
import { useCharacterStore } from '../stores/characterStore'
import { useNotesStore } from '../stores/notesStore'
import { findZeroLook, getZeroPair, type ZeroPair } from '../utils/zeroLook'

type CharacterState = ReturnType<typeof useCharacterStore.getState>
type NotesState = ReturnType<typeof useNotesStore.getState>

const findOwn = (state: CharacterState, avatarUrl?: string | null): ZeroLook | null =>
  findZeroLook(state.characters, avatarUrl)

/** 저장한 파티원·파티에 넣은 파티원 */
function findMember(state: NotesState, avatarUrl?: string | null): ZeroLook | null {
  const { savedPartyMembers, bossParties } = state.data
  const saved = findZeroLook(savedPartyMembers, avatarUrl)
  if (saved) return saved
  for (const party of bossParties) {
    const look = findZeroLook(party.members, avatarUrl)
    if (look) return look
  }
  return null
}

/** 그 이미지가 제로면 함께 그릴 알파·베타 이미지 (등록한 캐릭터 → 파티원 순서로 찾는다) */
export function findZeroPair(avatarUrl: string | null | undefined): ZeroPair | null {
  return getZeroPair(
    findOwn(useCharacterStore.getState(), avatarUrl) ??
      findMember(useNotesStore.getState(), avatarUrl)
  )
}

/** look을 주면 그 값을 먼저 쓴다 (이름으로 찾기만 한 캐릭터처럼 저장하지 않은 경우) */
export function useZeroPair(
  avatarUrl: string | null | undefined,
  look?: ZeroLook | null
): ZeroPair | null {
  const own = useCharacterStore((state) => (look ? null : findOwn(state, avatarUrl)))
  const member = useNotesStore((state) => (look || own ? null : findMember(state, avatarUrl)))
  const found = look ?? own ?? member
  return useMemo(() => getZeroPair(found), [found])
}
