import { describe, expect, it, vi } from 'vitest'

vi.mock('./logger', () => ({
  createLogger: () => ({ warn: vi.fn(), info: vi.fn(), error: vi.fn() })
}))

import {
  getPotentialOptionTable,
  getSoulPotentialOptionTable,
  parsePotentialOptionTable
} from './potentialProbability'

function table(rows: Array<[string, string]>): string {
  return `<table class="cube_data _1"><thead><tr><th>옵션</th><th>확률</th></tr></thead><tbody>${rows
    .map(([name, rate]) => `<tr>\n<td>${name}</td>\n\n<td>${rate}</td>\n</tr>`)
    .join('')}</tbody></table>`
}

describe('parsePotentialOptionTable', () => {
  it('세 줄의 옵션 이름과 확률을 읽고 HTML 문자를 되돌린다', () => {
    const html = [
      table([
        ['STR +12%', '50.0000%'],
        ['&lt;쓸만한 샤프 아이즈&gt; 스킬 사용 가능', '50.0000%']
      ]),
      table([['STR +9%', '100%']]),
      table([['DEX +9%', '100.0000%']])
    ].join('<div></div>')
    expect(parsePotentialOptionTable(html)).toEqual({
      lines: [
        [
          { name: 'STR +12%', rate: 50 },
          { name: '<쓸만한 샤프 아이즈> 스킬 사용 가능', rate: 50 }
        ],
        [{ name: 'STR +9%', rate: 100 }],
        [{ name: 'DEX +9%', rate: 100 }]
      ]
    })
  })

  it('표가 세 개가 아니거나 비어 있으면 읽지 않는다', () => {
    expect(parsePotentialOptionTable(table([['STR +12%', '100%']]))).toBeNull()
    expect(parsePotentialOptionTable([table([]), table([]), table([])].join(''))).toBeNull()
    expect(parsePotentialOptionTable('<p>점검 중</p>')).toBeNull()
  })
})

describe('getPotentialOptionTable', () => {
  it('모르는 확률표·범위 밖 조건은 요청하지 않는다', () => {
    expect(() =>
      getPotentialOptionTable({ cubeItemId: '1', grade: 4, partsType: 6, level: 200 })
    ).toThrow('옵션 확률을 찾을 조건이 올바르지 않습니다.')
    expect(() =>
      getPotentialOptionTable({ cubeItemId: '5062010', grade: 5, partsType: 6, level: 200 })
    ).toThrow()
    expect(() =>
      getPotentialOptionTable({ cubeItemId: '5062010', grade: 4, partsType: 21, level: 200 })
    ).toThrow()
    expect(() =>
      getPotentialOptionTable({ cubeItemId: '5062010', grade: 4, partsType: 6, level: 251 })
    ).toThrow()
  })
})

describe('getSoulPotentialOptionTable', () => {
  it('등급 1~4·증폭 단계 1~4 밖의 조건은 요청하지 않는다', () => {
    expect(() => getSoulPotentialOptionTable({ grade: 0, amplification: 1 })).toThrow(
      '옵션 확률을 찾을 조건이 올바르지 않습니다.'
    )
    expect(() => getSoulPotentialOptionTable({ grade: 4, amplification: 5 })).toThrow()
    expect(() => getSoulPotentialOptionTable({ grade: 4, amplification: 1.5 })).toThrow()
  })

  it('등급·증폭 단계로 소울 잠재능력 확률표를 요청해 같은 형식으로 읽는다', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      text: async () =>
        [
          table([['STR +12', '100%']]),
          table([['STR +8', '100%']]),
          table([['DEX +8', '100%']])
        ].join('')
    }))
    vi.stubGlobal('fetch', fetchMock)
    try {
      const result = await getSoulPotentialOptionTable({ grade: 4, amplification: 2 })
      expect(result.lines.map((line) => line.map((option) => option.name))).toEqual([
        ['STR +12'],
        ['STR +8'],
        ['DEX +8']
      ])
      const [url, init] = fetchMock.mock.calls[0] as unknown as [string, { body: URLSearchParams }]
      expect(url).toContain('GetSoulPotentialProbList')
      expect(init.body.get('nGrade')).toBe('4')
      expect(init.body.get('nLevel')).toBe('2')
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

describe('isEmptySearchResult', () => {
  it('검색 화면만 오고 결과 표 자리가 없으면 옵션 확률이 없는 조건이다', async () => {
    const { isEmptySearchResult } = await import('./potentialProbability')
    const searchForm = '<div class="rank_sel_custom" id="selectPartsType"></div>'
    expect(isEmptySearchResult(searchForm)).toBe(true)
    expect(
      isEmptySearchResult(
        `${searchForm}<div class="cube_option"></div><table class="cube_data _1">`
      )
    ).toBe(false)
    // 검색 화면조차 없으면 형식이 바뀐 것으로 본다
    expect(isEmptySearchResult('<p>점검 중</p>')).toBe(false)
  })
})
