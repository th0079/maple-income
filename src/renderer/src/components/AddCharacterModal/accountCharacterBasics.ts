/**
 * 계정 내 빠른 등록 그리드의 캐릭터 이미지·길드.
 * 넥슨 캐릭터 목록 API는 이미지를 주지 않으므로 캐릭터마다 기본 정보(character/basic)를 따로 받는다.
 * 계정 캐릭터가 많아도 API를 한꺼번에 두드리지 않도록 동시 요청 수를 제한하고, 받는 대로 화면에 채운다.
 */

export interface AccountCharacterBasic {
  image: string | null
  guildName: string | null
}

interface BasicResponseLike {
  character_image?: string | null
  character_guild_name?: string | null
}

/** 기본 정보 응답에서 이미지·길드만 꺼낸다. 넥슨은 데이터가 없으면 모든 필드를 null로 준다 */
export function toAccountCharacterBasic(response: unknown): AccountCharacterBasic {
  const basic = (response ?? {}) as BasicResponseLike
  return {
    image:
      typeof basic.character_image === 'string' && basic.character_image
        ? basic.character_image
        : null,
    guildName:
      typeof basic.character_guild_name === 'string' && basic.character_guild_name
        ? basic.character_guild_name
        : null
  }
}

/**
 * ocid 목록의 기본 정보를 최대 concurrency개씩 받아 하나 끝날 때마다 onResult로 알린다.
 * 실패한 캐릭터는 null로 알린다. isCancelled가 true가 되면 새 요청을 더 시작하지 않고 알림도 멈춘다.
 */
export async function loadAccountCharacterBasics(
  ocids: string[],
  fetchBasic: (ocid: string) => Promise<unknown>,
  onResult: (ocid: string, basic: AccountCharacterBasic | null) => void,
  options: { concurrency?: number; isCancelled?: () => boolean } = {}
): Promise<void> {
  const { concurrency = 3, isCancelled = () => false } = options
  let next = 0

  const worker = async (): Promise<void> => {
    while (next < ocids.length && !isCancelled()) {
      const ocid = ocids[next++]
      let basic: AccountCharacterBasic | null
      try {
        basic = toAccountCharacterBasic(await fetchBasic(ocid))
      } catch {
        basic = null
      }
      if (isCancelled()) return
      onResult(ocid, basic)
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(Math.max(1, concurrency), ocids.length) }, worker)
  )
}
