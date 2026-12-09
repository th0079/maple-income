import { describe, expect, it, vi } from 'vitest'
import type { NoticeListItem, NoticeWithDetail } from '@shared/types'

vi.mock('./noticeFetcher', () => ({
  fetchRecentUpdateNotices: vi.fn()
}))

import {
  analyzeNotice,
  analyzeNotices,
  extractBossPriceChanges,
  filterNoticeRelevance,
  parseMesoAmount,
  stripHtmlTags
} from './impactAnalyzer'

describe('ImpactAnalyzer (영향도 분석 & 필터링 엔진)', () => {
  describe('stripHtmlTags', () => {
    it('HTML 태그 및 특수문자 엔티티를 제거하고 텍스트만 추출한다', () => {
      const html =
        '<div><p>■ <b>강렬한 힘의 결정</b> 가격이 &nbsp;조정됩니다.&lt;안내&gt;</p></div>'
      const result = stripHtmlTags(html)
      expect(result).toBe('■ 강렬한 힘의 결정 가격이 조정됩니다.<안내>')
    })
  })

  describe('parseMesoAmount', () => {
    it('쉼표가 포함된 순수 숫자 문자열을 파싱한다', () => {
      expect(parseMesoAmount('5,680,000,000')).toBe(5_680_000_000)
      expect(parseMesoAmount('465,000,000 메소')).toBe(465_000_000)
    })

    it('억/만/조 단위가 포함된 한글 금액을 파싱한다', () => {
      expect(parseMesoAmount('56억 8000만')).toBe(5_680_000_000)
      expect(parseMesoAmount('56억 8천만 메소')).toBe(5_680_000_000)
      expect(parseMesoAmount('4억 6천500만')).toBe(465_000_000)
      expect(parseMesoAmount('1조 2000억')).toBe(1_200_000_000_000)
    })

    it('유효하지 않은 문자열은 null을 반환한다', () => {
      expect(parseMesoAmount('무료')).toBeNull()
      expect(parseMesoAmount('')).toBeNull()
    })
  })

  describe('filterNoticeRelevance (1차 키워드 필터링)', () => {
    it('캐시샵/로얄스타일 등 무관한 공지는 isRelevant: false로 즉시 제외한다', () => {
      const notice: NoticeListItem = {
        notice_id: 1,
        title: '[캐시샵] 로얄스타일 120기 및 스페셜 라벨 판매 안내',
        url: 'url-1',
        date: '2026-10-01'
      }
      const contents = '<p>신규 로얄스타일과 마네킹 헤어룸 쿠폰이 출시되었습니다.</p>'

      const result = filterNoticeRelevance(notice, contents)
      expect(result.isRelevant).toBe(false)
      expect(result.matchedCategories).toHaveLength(0)
    })

    it('결정석 가격 조정 공지는 isRelevant: true 및 boss_price 카테고리로 통과한다', () => {
      const notice: NoticeListItem = {
        notice_id: 2,
        title: '[업데이트] 2026년 10월 패치 안내',
        url: 'url-2',
        date: '2026-10-01'
      }
      const contents = '<p>강렬한 힘의 결정 판매 가격이 아래와 같이 조정됩니다.</p>'

      const result = filterNoticeRelevance(notice, contents)
      expect(result.isRelevant).toBe(true)
      expect(result.matchedCategories.map((c) => c.category)).toContain('boss_price')
    })

    it('심볼 및 보스 증뎀 공지는 symbol_spec 카테고리로 통과한다', () => {
      const notice: NoticeListItem = {
        notice_id: 3,
        title: '[업데이트] 신규 그란디스 지역 안내',
        url: 'url-3',
        date: '2026-10-01'
      }
      const contents =
        '<p>아르테리아 어센틱심볼에 보스 벨로나 공격 시 데미지 +20% 효과가 추가됩니다.</p>'

      const result = filterNoticeRelevance(notice, contents)
      expect(result.isRelevant).toBe(true)
      expect(result.matchedCategories.map((c) => c.category)).toContain('symbol_spec')
    })
  })

  describe('extractBossPriceChanges (2차 결정석 파싱)', () => {
    it('공지 본문에서 보스명과 난이도, 새 가격을 추출하여 현재와 다른 항목만 생성한다', () => {
      // 가상으로 스우 노멀(현재 835만)의 가격이 9,000,000으로 바뀌었다고 가정
      const content = `
        ■ 강렬한 힘의 결정 판매 가격이 아래와 같이 조정됩니다.
        - 스우 (노멀) : 9,000,000 메소
        - 자쿰 (이지) : 114,000 메소
      `

      const changes = extractBossPriceChanges(content)
      // 스우(노멀)은 현재 8,350,000이므로 9,000,000과 달라 추출되어야 함
      const suwoo = changes.find((c) => c.target.name === '스우' && c.target.difficulty === '노멀')
      expect(suwoo).toBeDefined()
      expect(suwoo?.newValue).toBe(9_000_000)
      expect(suwoo?.currentValue).toBe(8_350_000)

      // 자쿰(이지)는 현재 114,000으로 동일하므로 변경 목록에 없어야 함
      const zakum = changes.find((c) => c.target.name === '자쿰' && c.target.difficulty === '이지')
      expect(zakum).toBeUndefined()
    })

    it('텍스트 본문에서 진 힐라와 일반 힐라를 명확하게 구별하여 파싱한다', () => {
      // 1. 진 힐라(하드)만 있을 때, 일반 힐라(하드)로 잘못 매칭되지 않아야 함
      const textOnlyJinHilla = `
        ■ 보스 결정석 개편 안내
        - 진 힐라 (하드) : 150,000,000 메소
      `
      const result1 = extractBossPriceChanges(textOnlyJinHilla)
      expect(result1).toHaveLength(1)
      expect(result1[0].target.name).toBe('진 힐라')
      expect(result1[0].target.difficulty).toBe('하드')
      expect(result1[0].newValue).toBe(150_000_000)

      // 일반 힐라(하드)는 전혀 매칭되지 않아야 함
      const normalHilla1 = result1.find((c) => c.target.name === '힐라')
      expect(normalHilla1).toBeUndefined()

      // 2. 화살표 패턴에서도 진 힐라와 일반 힐라가 각각 올바르게 매칭되어야 함
      const textBothArrow = `
        - 진 힐라 (하드) 100,000,000 -> 130,000,000 메소
        - 힐라 (하드) 1,280,000 -> 1,800,000 메소
      `
      const result2 = extractBossPriceChanges(textBothArrow)
      expect(result2).toHaveLength(2)

      const jinHilla2 = result2.find((c) => c.target.name === '진 힐라')
      expect(jinHilla2?.newValue).toBe(130_000_000)
      expect(jinHilla2?.oldPriceInNotice).toBe(100_000_000)

      const normalHilla2 = result2.find((c) => c.target.name === '힐라')
      expect(normalHilla2?.newValue).toBe(1_800_000)
      expect(normalHilla2?.oldPriceInNotice).toBe(1_280_000)
    })
  })

  describe('analyzeNotice & analyzeNotices', () => {
    it('관련 없는 공지는 null을 반환한다', () => {
      const notice: NoticeWithDetail = {
        notice_id: 99,
        title: '[이벤트] PC방 접속 이벤트 안내',
        url: 'url-99',
        date: '2026-10-01',
        contents: 'PC방 접속 시 마네킹과 뷰티룸을 드립니다.'
      }

      const spec = analyzeNotice(notice)
      expect(spec).toBeNull()
    })

    it('결정석 변경 공지를 GameUpdateDiffSpec으로 구조화한다', () => {
      const notice: NoticeWithDetail = {
        notice_id: 101,
        title: '[업데이트] 보스 결정석 개편 안내',
        url: 'url-101',
        date: '2026-10-01',
        contents: `
          <p>■ 강렬한 힘의 결정 판매 가격 조정</p>
          <p>데미안(하드) : 50,000,000 메소</p>
        `
      }

      const spec = analyzeNotice(notice)
      expect(spec).not.toBeNull()
      expect(spec?.noticeId).toBe(101)
      expect(spec?.matchedCategories).toContain('boss_price')
      expect(spec?.changes).toHaveLength(1)
      expect(spec?.changes[0].target.name).toBe('데미안')
      expect(spec?.changes[0].newValue).toBe(50_000_000)
      expect(spec?.summary).toContain('감지된 변경점: 1건')
    })

    it('실제 메이플스토리 HTML 테이블 구조에서 기존 가격과 변경 가격을 정확히 구분하여 파싱한다', () => {
      const htmlContent = `
        <p>■ 강렬한 힘의 결정 판매 가격이 조정됩니다.</p>
        <table>
          <tr>
            <th>보스</th>
            <th>기존 가격</th>
            <th>변경 가격</th>
          </tr>
          <tr>
            <td>자쿰 (카오스)</td>
            <td>8,080,000</td>
            <td>4,040,000</td>
          </tr>
          <tr>
            <td>진 힐라 (노멀)</td>
            <td>71,200,000</td>
            <td>67,600,000</td>
          </tr>
          <tr>
            <td>스우 (노멀)</td>
            <td>16,700,000</td>
            <td>9,999,999</td>
          </tr>
        </table>
      `

      // 1. diff만 추출 시: 현재 스우(노멀) 가격은 8,350,000이므로 9,999,999와 달라 1건만 검출되어야 함
      // 자쿰(카오스) 4,040,000, 진 힐라(노멀) 67,600,000은 현재 앱 데이터와 이미 동일하므로 diff에서 제외
      const diffOnly = extractBossPriceChanges(htmlContent)
      expect(diffOnly).toHaveLength(1)
      expect(diffOnly[0].target.name).toBe('스우')
      expect(diffOnly[0].target.difficulty).toBe('노멀')
      expect(diffOnly[0].oldPriceInNotice).toBe(16_700_000)
      expect(diffOnly[0].newValue).toBe(9_999_999)
      expect(diffOnly[0].currentValue).toBe(8_350_000)

      // 2. includeUpToDate=true일 때: 3건 모두 추출되고, 진 힐라가 일반 힐라로 오인되지 않아야 함
      const allPrices = extractBossPriceChanges(htmlContent, { includeUpToDate: true })
      expect(allPrices).toHaveLength(3)

      const jinHilla = allPrices.find((c) => c.target.name === '진 힐라')
      expect(jinHilla).toBeDefined()
      expect(jinHilla?.target.difficulty).toBe('노멀')
      expect(jinHilla?.oldPriceInNotice).toBe(71_200_000)
      expect(jinHilla?.newValue).toBe(67_600_000)
      expect(jinHilla?.isUpToDate).toBe(true)

      const normalHilla = allPrices.find((c) => c.target.name === '힐라')
      expect(normalHilla).toBeUndefined() // 진 힐라가 힐라로 잘못 매칭되지 않아야 함
    })

    it('analyzeNotice는 이미 일치하는 결정석 가격도 isUpToDate=true로 changes에 보존한다', () => {
      const notice: NoticeWithDetail = {
        notice_id: 200,
        title: '[업데이트] 보스 결정석 개편 안내',
        url: 'url-200',
        date: '2026-10-01',
        contents: `
          <p>■ 강렬한 힘의 결정 판매 가격이 조정됩니다.</p>
          <table>
            <tr><th>보스</th><th>기존 가격</th><th>변경 가격</th></tr>
            <tr><td>자쿰 (카오스)</td><td>8,080,000</td><td>4,040,000</td></tr>
            <tr><td>스우 (노멀)</td><td>16,700,000</td><td>9,000,000</td></tr>
          </table>
        `
      }

      const spec = analyzeNotice(notice)
      expect(spec).not.toBeNull()
      expect(spec?.changes).toHaveLength(2)

      const zakum = spec?.changes.find((c) => c.target.name === '자쿰')
      expect(zakum?.isUpToDate).toBe(true) // 현재 4,040,000으로 일치

      const suwoo = spec?.changes.find((c) => c.target.name === '스우')
      expect(suwoo?.isUpToDate).toBe(false) // 현재 8,350,000 vs 9,000,000으로 갱신 대상
    })

    it('analyzeNotices는 여러 공지 중 관련 있는 공지만 모아 반환한다', () => {
      const notices: NoticeWithDetail[] = [
        {
          notice_id: 1,
          title: '[캐시샵] 로얄스타일',
          url: 'url-1',
          date: '2026-10-01',
          contents: '로얄스타일 안내'
        },
        {
          notice_id: 2,
          title: '[업데이트] 스타포스 개편',
          url: 'url-2',
          date: '2026-10-01',
          contents: '스타포스 강화 시 파괴 확률이 조정됩니다.'
        }
      ]

      const specs = analyzeNotices(notices)
      expect(specs).toHaveLength(1)
      expect(specs[0].noticeId).toBe(2)
      expect(specs[0].matchedCategories).toContain('starforce')
    })
  })
})
