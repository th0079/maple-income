import type { Character, CharacterLookupResponse, MapleIdGroupItem } from '@shared/types'
import { nexonApi } from '../services/bridge'

/**
 * 이름으로 검색해 보기만 하는 캐릭터(등록하지 않음)의 id 앞머리.
 * 다른 넥슨 계정 캐릭터도 기본 정보·장비·스탯·유니온·랭킹은 ocid로 조회되므로 스펙·장비 화면에서 검색해 본다
 */
export const LOOKUP_CHARACTER_ID_PREFIX = 'lookup:'

export function isLookupCharacter(character: Pick<Character, 'id'> | null | undefined): boolean {
  return !!character?.id.startsWith(LOOKUP_CHARACTER_ID_PREFIX)
}

/** 검색 결과 → 화면에서만 쓰는 캐릭터 (저장하지 않는다) */
export function toLookupCharacter(lookup: CharacterLookupResponse): Character {
  return {
    id: `${LOOKUP_CHARACTER_ID_PREFIX}${lookup.ocid}`,
    name: lookup.character_name,
    ocid: lookup.ocid,
    worldName: lookup.world_name ?? null,
    className: lookup.character_class ?? null,
    level: lookup.character_level ?? null,
    avatarUrl: lookup.character_image || null,
    guildName: lookup.character_guild_name ?? null,
    bosses: []
  }
}

/**
 * 이름으로 캐릭터를 찾는다. 이미 등록한 캐릭터면 그 캐릭터를, 아니면 화면에서만 쓰는 캐릭터를 돌려준다.
 * 찾지 못하면 Main이 바꿔 준 한국어 오류를 던진다
 */
export async function lookupCharacterByName(
  name: string,
  registered: readonly Character[]
): Promise<Character> {
  const lookup = (await nexonApi.lookupCharacter(name.trim())) as CharacterLookupResponse | null
  if (!lookup?.ocid || !lookup.character_name) throw new Error('캐릭터를 찾을 수 없습니다.')
  return registered.find((character) => character.ocid === lookup.ocid) ?? toLookupCharacter(lookup)
}

function findGroup(items: MapleIdGroupItem[] | null | undefined, ocid: string): string | null {
  if (!Array.isArray(items)) return null
  return items.find((item) => item.ocid === ocid)?.mapleIdGroup ?? null
}

/**
 * API 키 계정 캐릭터면 그 메이플 ID 묶음 키, 다른 넥슨 계정 캐릭터면 null.
 * 목록에 없으면 막 만든 캐릭터일 수 있어 Main 캐시를 건너뛰고 한 번 더 확인한다. 조회 오류는 그대로 던진다
 */
export async function findOwnMapleIdGroup(ocid: string): Promise<string | null> {
  const cached = findGroup(await nexonApi.getMapleIdGroups(), ocid)
  if (cached) return cached
  return findGroup(await nexonApi.getMapleIdGroups(true), ocid)
}
