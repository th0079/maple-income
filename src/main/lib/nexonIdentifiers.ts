import store from '../store'
import { createLogger } from './logger'
import { NexonApiError } from './nexonErrors'
import {
  hashIdentifier,
  isHashedIdentifier,
  mapIdentifierFields,
  restoreIdentifierKeyFragment
} from './nexonResponse'

/**
 * 넥슨 식별자(ocid·ouid)는 Main에만 둔다 (넥슨 Open API AI 에이전트 가이드 「식별자는 비밀로 취급합니다」).
 * Renderer에는 원문 대신 대리 값(hashIdentifier)을 보내고, Renderer가 보낸 대리 값은 넥슨을 부르기 직전이나
 * 저장하기 직전에 원문으로 되돌린다. 대리 값은 원문이 같으면 같으므로 Renderer의 같은 캐릭터 판정은 그대로 된다.
 * 저장소·백업·클라우드에는 지금처럼 원문을 둔다 (Main 쪽 저장)
 */

const logger = createLogger('nexonIdentifiers')

/** 대리 값 → 원문 (앱을 켠 동안만 메모리에 둔다) */
const identifiers = new Map<string, string>()

function toHandle(identifier: string): string {
  const handle = hashIdentifier(identifier)
  if (handle !== identifier) identifiers.set(handle, identifier)
  return handle
}

/** 저장된 캐릭터·성장 기록의 식별자로 표를 다시 채운다 (앱을 다시 켜면 표가 비어 있다) */
function rememberStoredIdentifiers(): void {
  // 성장 기록은 같은 ocid가 날짜마다 반복되므로 겹친 것을 빼고 해시한다
  const stored = new Set<string>()
  for (const character of store.getCharacters()) {
    if (character.ocid) stored.add(character.ocid)
    for (const ocid of character.previousOcids ?? []) stored.add(ocid)
  }
  for (const snapshot of store.getCharacterProgressHistory()) {
    if (snapshot.ocid) stored.add(snapshot.ocid)
  }
  for (const ocid of stored) toHandle(ocid)
}

/** 대리 값이면 원문, 원문이면 그대로. 모르는 대리 값은 null */
function lookupIdentifier(value: string): string | null {
  if (!isHashedIdentifier(value)) return value
  const known = identifiers.get(value)
  if (known) return known
  rememberStoredIdentifiers()
  return identifiers.get(value) ?? null
}

/**
 * 넥슨 API 주소에 넣을 식별자. 모르는 대리 값은 넥슨의 '유효하지 않은 식별자'와 같게 다룬다
 * (날짜 조회·스케줄러는 null, 새로고침은 이름으로 다시 찾는다)
 */
export function resolveIdentifier(value: string): string {
  const identifier = lookupIdentifier(value)
  if (identifier === null) {
    throw new NexonApiError(
      'NOT_FOUND',
      '캐릭터 정보를 찾을 수 없습니다. 캐릭터를 새로고침해 주세요.'
    )
  }
  // 키 없이 불러온 백업의 식별자는 API 키 조각 자리가 표시로 남아 있다
  return restoreIdentifierKeyFragment(identifier, store.getSettings().apiKey)
}

/**
 * 키 없이 불러온 백업은 식별자의 API 키 조각 자리에 표시가 남는다. API 키를 저장한 뒤 부르면 저장된 캐릭터·성장 기록의
 * 식별자를 새 키로 되돌린다. 화면이 들고 있는 옛 대리 값(표시가 남은 식별자)도 되돌린 식별자를 가리키게 해,
 * 다시 불러오기 전에 저장해도 표시가 다시 들어가지 않는다. 바꾼 것이 있으면 true
 */
export function restoreStoredIdentifierKeyFragments(): boolean {
  const apiKey = store.getSettings().apiKey
  const convert = (identifier: string): string => {
    const restored = restoreIdentifierKeyFragment(identifier, apiKey)
    if (restored !== identifier) {
      identifiers.set(hashIdentifier(identifier), restored)
      toHandle(restored)
    }
    return restored
  }
  const characters = store.getCharacters()
  const history = store.getCharacterProgressHistory()
  const nextCharacters = mapIdentifierFields(characters, convert) as typeof characters
  const nextHistory = mapIdentifierFields(history, convert) as typeof history
  if (nextCharacters !== characters) store.setCharacters(nextCharacters)
  if (nextHistory !== history) store.setCharacterProgressHistory(nextHistory)
  return nextCharacters !== characters || nextHistory !== history
}

/** Renderer로 보내기 전: 식별자 칸을 대리 값으로 */
export function maskIdentifiers<T>(value: T): T {
  return mapIdentifierFields(value, toHandle) as T
}

/**
 * Renderer가 보낸 값을 저장하기 전: 대리 값을 원문으로. 모르는 대리 값은 그대로 두고(저장을 막지 않는다),
 * 나중에 넥슨을 부를 때 resolveIdentifier가 못 찾은 캐릭터로 다룬다
 */
export function unmaskIdentifiers<T>(value: T): T {
  let unresolved = 0
  const result = mapIdentifierFields(value, (handle) => {
    const identifier = lookupIdentifier(handle)
    if (identifier !== null) return identifier
    unresolved += 1
    return handle
  }) as T
  if (unresolved > 0) logger.warn(`unknown identifier handles kept as-is: ${unresolved}`)
  return result
}

/** 테스트 전용: 표 비우기 (앱을 다시 켠 상태) */
export function resetIdentifiersForTest(): void {
  identifiers.clear()
}
