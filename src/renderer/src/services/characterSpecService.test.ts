import '../test/fakeWindow'
import { describe, expect, it } from 'vitest'
import {
  buildClassRankingCandidates,
  CLASS_TO_RANKING_CLASS,
  EMPTY_SPEC_DATA,
  getRankingDateCandidates,
  mergeWithCachedSpec,
  type SpecData,
  isRankingFilterApplied,
  isSameRankingClass,
  pickTargetRankingRow
} from './characterSpecService'

describe('characterSpecService - 랭킹 쿼리 빌더', () => {
  describe('CLASS_TO_RANKING_CLASS 사전 매핑', () => {
    it('모험가 직업군의 대분류-소분류가 정확히 매핑된다', () => {
      expect(CLASS_TO_RANKING_CLASS['히어로']).toBe('전사-히어로')
      expect(CLASS_TO_RANKING_CLASS['아크메이지(불,독)']).toBe('마법사-아크메이지(불,독)')
      expect(CLASS_TO_RANKING_CLASS['아크메이지(썬,콜)']).toBe('마법사-아크메이지(썬,콜)')
      expect(CLASS_TO_RANKING_CLASS['비숍']).toBe('마법사-비숍')
      expect(CLASS_TO_RANKING_CLASS['바이퍼']).toBe('해적-바이퍼')
      expect(CLASS_TO_RANKING_CLASS['캐논슈터']).toBe('해적-캐논마스터')
      expect(CLASS_TO_RANKING_CLASS['캐논마스터']).toBe('해적-캐논마스터')
      expect(CLASS_TO_RANKING_CLASS['듀얼블레이드']).toBe('도적-듀얼블레이더')
      expect(CLASS_TO_RANKING_CLASS['듀얼블레이더']).toBe('도적-듀얼블레이더')
    })

    it('시그너스, 레지스탕스 및 데몬 직업군이 정확히 매핑된다', () => {
      expect(CLASS_TO_RANKING_CLASS['소울마스터']).toBe('기사단-소울마스터')
      expect(CLASS_TO_RANKING_CLASS['블래스터']).toBe('레지스탕스-블래스터')
      expect(CLASS_TO_RANKING_CLASS['데몬슬레이어']).toBe('데몬-데몬슬레이어')
      expect(CLASS_TO_RANKING_CLASS['데몬어벤져']).toBe('데몬-데몬어벤져')
    })

    it('단일 직업군(아델, 아란 등)은 "직업명-전체 직업"으로 매핑된다', () => {
      expect(CLASS_TO_RANKING_CLASS['아델']).toBe('아델-전체 직업')
      expect(CLASS_TO_RANKING_CLASS['아란']).toBe('아란-전체 직업')
      expect(CLASS_TO_RANKING_CLASS['호영']).toBe('호영-전체 직업')
      expect(CLASS_TO_RANKING_CLASS['라라']).toBe('라라-전체 직업')
    })
  })

  describe('buildClassRankingCandidates', () => {
    it('종합 랭킹 응답에서 대분류와 세부분류가 있는 경우 1순위로 생성한다', () => {
      const candidates = buildClassRankingCandidates({
        selectedClassName: '아크메이지(불,독)',
        overallClassName: '마법사',
        overallSubClassName: '아크메이지(불,독)'
      })

      expect(candidates[0]).toBe('마법사-아크메이지(불,독)')
    })

    it('캐논슈터 캐릭터의 종합 랭킹 응답이 "해적-캐논마스터"인 경우 정상 우선순위로 매핑한다', () => {
      const candidates = buildClassRankingCandidates({
        selectedClassName: '캐논슈터',
        overallClassName: '해적',
        overallSubClassName: '캐논마스터'
      })

      expect(candidates[0]).toBe('해적-캐논마스터')
    })

    it('종합 랭킹 조회가 실패하여 overall 응답이 없어도 selectedClassName으로 공식 랭킹 클래스를 도출한다', () => {
      const heroCandidates = buildClassRankingCandidates({
        selectedClassName: '히어로'
      })
      expect(heroCandidates[0]).toBe('전사-히어로')

      const cannonCandidates = buildClassRankingCandidates({
        selectedClassName: '캐논슈터'
      })
      expect(cannonCandidates[0]).toBe('해적-캐논마스터')

      const adeleCandidates = buildClassRankingCandidates({
        selectedClassName: '아델'
      })
      expect(adeleCandidates[0]).toBe('아델-전체 직업')
    })

    it('단일 직업군의 종합 랭킹 응답(sub_class_name이 비어있거나 동일)인 경우 "직업명-전체 직업"이 1순위가 된다', () => {
      const candidates = buildClassRankingCandidates({
        selectedClassName: '아델',
        overallClassName: '아델',
        overallSubClassName: ''
      })

      expect(candidates[0]).toBe('아델-전체 직업')
    })
  })

  describe('getRankingDateCandidates - KST 기준 날짜 계산', () => {
    it('KST 09:30 이전에는 당일 데이터가 없으므로 어제 날짜부터 후보를 반환한다', () => {
      // 2026-10-03 02:00:00 KST = 2026-10-02 17:00:00 UTC
      const earlyMorning = new Date('2026-10-02T17:00:00.000Z')
      const dates = getRankingDateCandidates(3, earlyMorning)

      expect(dates[0]).toBe('2026-10-02')
      expect(dates[1]).toBe('2026-10-01')
      expect(dates[2]).toBe('2026-09-30')
    })

    it('KST 09:30 이후에는 당일 날짜부터 후보를 반환한다', () => {
      // 2026-10-03 14:00:00 KST = 2026-10-03 05:00:00 UTC
      const afternoon = new Date('2026-10-03T05:00:00.000Z')
      const dates = getRankingDateCandidates(3, afternoon)

      expect(dates[0]).toBe('2026-10-03')
      expect(dates[1]).toBe('2026-10-02')
      expect(dates[2]).toBe('2026-10-01')
    })
  })
})

describe('characterSpecService - 랭킹 응답 확인', () => {
  it('ocid로 좁힌 응답이 한 행이면 그 행을, 여러 행이면 이름이 같은 행만 쓴다', () => {
    const me = { character_name: '나', ranking: 57 }
    expect(pickTargetRankingRow([me], ['나'])).toBe(me)
    // ocid 필터가 무시되어 1위부터 온 목록 — 첫 행(다른 캐릭터)을 쓰지 않는다
    const page = [{ character_name: '1위', ranking: 1 }, me]
    expect(pickTargetRankingRow(page, [undefined, '나'])).toBe(me)
    expect(pickTargetRankingRow(page, ['없는 이름'])).toBeNull()
    expect(pickTargetRankingRow([], ['나'])).toBeNull()
    expect(pickTargetRankingRow(undefined, ['나'])).toBeNull()
  })

  it('필터 순위가 바탕 순위와 다르면 확인 없이 믿는다', async () => {
    let verified = false
    const verify = async (): Promise<boolean> => {
      verified = true
      return false
    }
    await expect(isRankingFilterApplied({ ranking: 3 }, { ranking: 57 }, verify)).resolves.toBe(
      true
    )
    expect(verified).toBe(false)
  })

  it('바탕 순위와 같거나 바탕을 모르면 확인 결과를 따른다 (필터가 무시되면 같은 순위가 온다)', async () => {
    await expect(
      isRankingFilterApplied({ ranking: 57 }, { ranking: 57 }, async () => false)
    ).resolves.toBe(false)
    await expect(
      isRankingFilterApplied({ ranking: 2 }, { ranking: 2 }, async () => true)
    ).resolves.toBe(true)
    await expect(isRankingFilterApplied({ ranking: 9 }, null, async () => false)).resolves.toBe(
      false
    )
  })

  it('직업 필터 확인: 세부 직업까지 같아야 하고, "전체 직업"은 대분류만 본다', () => {
    const target = { class_name: '전사', sub_class_name: '히어로' }
    expect(isSameRankingClass(target, target, '전사-히어로')).toBe(true)
    expect(
      isSameRankingClass({ class_name: '전사', sub_class_name: '팔라딘' }, target, '전사-히어로')
    ).toBe(false)
    expect(
      isSameRankingClass({ class_name: '마법사', sub_class_name: '비숍' }, target, '전사-히어로')
    ).toBe(false)
    const xenon = { class_name: '제논', sub_class_name: '' }
    expect(isSameRankingClass(xenon, xenon, '제논-전체 직업')).toBe(true)
  })
})

describe('characterSpecService - API 점검 때 캐시로 채우기', () => {
  const spec = (patch: Partial<SpecData>): SpecData => ({ ...EMPTY_SPEC_DATA, ...patch })
  const cached = spec({
    stat: { date: 'cached' } as unknown as SpecData['stat'],
    union: { union_level: 9000 } as unknown as SpecData['union'],
    overallRanking: { ranking: [] }
  })

  it('일부라도 실패했으면 받지 못한 칸만 캐시로 채운다', () => {
    const fresh = spec({ stat: { date: 'fresh' } as unknown as SpecData['stat'] })
    const { specData, usedCache } = mergeWithCachedSpec(fresh, cached, true)
    expect(usedCache).toBe(true)
    expect(specData.stat).toEqual({ date: 'fresh' })
    expect(specData.union).toEqual({ union_level: 9000 })
    expect(specData.overallRanking).toEqual({ ranking: [] })
  })

  it('점검 중(모두 실패)이면 캐시 그대로', () => {
    const { specData, usedCache } = mergeWithCachedSpec(EMPTY_SPEC_DATA, cached, true)
    expect(usedCache).toBe(true)
    expect(specData).toEqual(cached)
  })

  it('모두 받았거나 캐시가 없으면 이번 조회 그대로 (비어 온 순위도 믿는다)', () => {
    const fresh = spec({ stat: { date: 'fresh' } as unknown as SpecData['stat'] })
    expect(mergeWithCachedSpec(fresh, cached, false)).toEqual({ specData: fresh, usedCache: false })
    expect(mergeWithCachedSpec(fresh, null, true)).toEqual({ specData: fresh, usedCache: false })
  })
})
