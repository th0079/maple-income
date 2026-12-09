/**
 * 한글 초성 검색 및 메이플스토리 아이템 별칭(약어) 매칭 유틸리티
 */

const CHOSEONG = [
  'ㄱ',
  'ㄲ',
  'ㄴ',
  'ㄷ',
  'ㄸ',
  'ㄹ',
  'ㅁ',
  'ㅂ',
  'ㅃ',
  'ㅅ',
  'ㅆ',
  'ㅇ',
  'ㅈ',
  'ㅉ',
  'ㅊ',
  'ㅋ',
  'ㅌ',
  'ㅍ',
  'ㅎ'
] as const

/** 한글 유니코드에서 초성을 추출합니다 */
export function getChoseong(text: string): string {
  let result = ''
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    if (code >= 0xac00 && code <= 0xd7a3) {
      const choseongIndex = Math.floor((code - 0xac00) / (21 * 28))
      result += CHOSEONG[choseongIndex]
    } else {
      result += text[i]
    }
  }
  return result
}

/** 메이플스토리 유저들이 흔히 사용하는 보스 드롭 아이템 약칭/별칭 맵 */
export const ITEM_ALIASES: Record<string, string[]> = {
  '마력이 깃든 안대': ['마깃안'],
  '루즈 컨트롤 머신 마크': ['루컨마'],
  '트와일라이트 마크': ['트왈마', '트마'],
  '에스텔라 이어링': ['에스텔라', '에텔'],
  '데이브레이크 펜던트': ['데브펜', '데브'],
  '커맨더 포스 이어링': ['커포링', '커포'],
  '거대한 공포': ['거공'],
  '고통의 근원': ['고근'],
  '창세의 뱃지': ['창뱃'],
  '몽환의 벨트': ['몽벨'],
  '미트라의 분노': ['미트라'],
  '근원의 속삭임': ['근속'],
  '거울세계의 코어 젬스톤': ['거코젬', '거코'],
  '태초의 정수': ['태정'],
  '파풀라투스 마크': ['파풀마'],
  '도미네이터 펜던트': ['도미'],
  '가디언 엔젤 링': ['가엔링'],
  '블랙빈 마크': ['블빈마'],
  '응축된 힘의 결정석': ['응축'],
  '아쿠아틱 레터 눈장식': ['아쿠아틱', '눈장식'],
  '실버블라썸 링': ['실블링'],
  '고귀한 이피아의 반지': ['고피아']
}

/** 텍스트가 순수 초성(ㄱ-ㅎ)으로만 이루어져 있는지 판별합니다 */
export function isChoseongOnly(query: string): boolean {
  return /^[ㄱ-ㅎ]+$/.test(query.trim())
}

/** query의 모든 글자가 target에 순서대로 등장하는지 (서브시퀀스 일치) 검사합니다 */
function isSubsequence(query: string, target: string): boolean {
  let qIdx = 0
  for (let tIdx = 0; tIdx < target.length && qIdx < query.length; tIdx++) {
    if (target[tIdx] === query[qIdx]) {
      qIdx++
    }
  }
  return qIdx === query.length
}

/** 아이템 이름이 검색어와 일치(부분일치, 초성일치, 별칭일치)하는지 확인합니다 */
export function matchItemSearch(itemName: string, query: string): boolean {
  const trimmed = query.trim().toLowerCase()
  if (!trimmed) return true

  const normalizedItem = itemName.toLowerCase()
  const strippedItem = normalizedItem.replace(/\s+/g, '')
  const strippedQuery = trimmed.replace(/\s+/g, '')

  // 1. 일반 텍스트 부분 일치 (공백 포함 또는 공백 제거)
  if (normalizedItem.includes(trimmed) || strippedItem.includes(strippedQuery)) {
    return true
  }

  // 2. 별칭(약어) 일치 확인
  const aliases = ITEM_ALIASES[itemName]
  if (aliases) {
    for (const alias of aliases) {
      const normAlias = alias.toLowerCase()
      if (normAlias.includes(trimmed) || trimmed.includes(normAlias)) {
        return true
      }
    }
  }

  // 3. 초성 검색 일치 확인 (연속 포함 또는 서브시퀀스 순서 일치)
  if (isChoseongOnly(strippedQuery)) {
    const itemChoseong = getChoseong(strippedItem)
    if (itemChoseong.includes(strippedQuery) || isSubsequence(strippedQuery, itemChoseong)) {
      return true
    }
  }

  return false
}
