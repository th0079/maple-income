import { toKstDateStr } from '@shared/kstTime'
import type { Character, ZeroLook } from '@shared/types'
import { buildZeroLookQuery, isZeroClass, mergeZeroLook } from '../utils/zeroLook'
import { nexonApi } from './bridge'

/**
 * 제로의 알파·베타 이미지를 받는다. 제로가 아니거나 받지 못하면 null (가지고 있던 이미지를 그대로 쓴다).
 * 처음에는 날짜별 데이터를 거슬러 올라가느라 몇 초 걸릴 수 있어, 화면이 기다리지 않는 곳에서 부른다
 */
export async function fetchZeroLook(
  character: Pick<Character, 'ocid' | 'className' | 'avatarUrl' | 'zeroLook'>
): Promise<ZeroLook | null> {
  const { ocid, className, avatarUrl, zeroLook } = character
  if (!ocid || !avatarUrl || !isZeroClass(className)) return null
  try {
    // 넥슨 날짜 데이터를 보므로 가상 시간이 아니라 실제 날짜를 쓴다
    const update = await nexonApi.getZeroLook(
      buildZeroLookQuery(ocid, zeroLook, toKstDateStr(new Date()))
    )
    return update ? mergeZeroLook(zeroLook, update, avatarUrl) : null
  } catch (error) {
    console.warn('[zeroLook] 제로 이미지 조회 실패:', error)
    return null
  }
}

/** 이름으로 찾은(등록하지 않은) 제로의 이미지를 뒤편에서 받아 화면의 캐릭터에 붙인다 */
export function attachZeroLook(
  character: Character,
  setCharacter: (updater: (current: Character | null) => Character | null) => void
): void {
  void fetchZeroLook(character).then((zeroLook) => {
    if (!zeroLook) return
    setCharacter((current) => (current?.id === character.id ? { ...current, zeroLook } : current))
  })
}
