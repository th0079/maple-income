import { describe, expect, it } from 'vitest'
import { getChoseong, isChoseongOnly, matchItemSearch } from './koreanSearch'

describe('koreanSearch utility', () => {
  it('한글 문자열에서 올바른 초성을 추출한다', () => {
    expect(getChoseong('마력이 깃든 안대')).toBe('ㅁㄹㅇ ㄱㄷ ㅇㄷ')
    expect(getChoseong('트와일라이트 마크')).toBe('ㅌㅇㅇㄹㅇㅌ ㅁㅋ')
    expect(getChoseong('100%')).toBe('100%')
  })

  it('초성 전용 문자열을 올바르게 판별한다', () => {
    expect(isChoseongOnly('ㅁㄱㅇ')).toBe(true)
    expect(isChoseongOnly('ㅌㅇㅁ')).toBe(true)
    expect(isChoseongOnly('마깃안')).toBe(false)
    expect(isChoseongOnly('abc')).toBe(false)
  })

  it('일반 텍스트 부분 일치를 판별한다', () => {
    expect(matchItemSearch('마력이 깃든 안대', '안대')).toBe(true)
    expect(matchItemSearch('마력이 깃든 안대', '마력')).toBe(true)
    expect(matchItemSearch('마력이 깃든 안대', '깃든안대')).toBe(true)
  })

  it('초성 검색으로 아이템을 찾는다', () => {
    expect(matchItemSearch('마력이 깃든 안대', 'ㅁㄹㅇ')).toBe(true)
    expect(matchItemSearch('트와일라이트 마크', 'ㅌㅇㅁ')).toBe(true)
    expect(matchItemSearch('거울세계의 코어 젬스톤', 'ㄱㅇㅅㄱ')).toBe(true)
  })

  it('유저 약어(별칭)로 아이템을 찾는다', () => {
    expect(matchItemSearch('마력이 깃든 안대', '마깃안')).toBe(true)
    expect(matchItemSearch('루즈 컨트롤 머신 마크', '루컨마')).toBe(true)
    expect(matchItemSearch('가디언 엔젤 링', '가엔링')).toBe(true)
    expect(matchItemSearch('거울세계의 코어 젬스톤', '거코젬')).toBe(true)
  })
})
