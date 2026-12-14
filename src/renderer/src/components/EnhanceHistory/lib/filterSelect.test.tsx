import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import HistoryFilterSelect from '../components/HistoryFilterSelect'
import {
  isFilterSearchable,
  moveActiveIndex,
  resolveSelectedOption,
  searchFilterOptions,
  type HistoryFilterOption
} from './filterSelect'

const OPTIONS: HistoryFilterOption[] = [
  { value: 'all', label: '모든 아이템', image: 'all' },
  { value: '몽환의 벨트', label: '몽환의 벨트', image: 'belt' },
  { value: '거대한 공포', label: '거대한 공포', image: 'ring' }
]

describe('강화 기록 거르기 선택 상자', () => {
  it('검색하면 모든 항목을 빼고 이름·초성이 맞는 것만 남긴다', () => {
    expect(searchFilterOptions(OPTIONS, ' ')).toBe(OPTIONS)
    expect(searchFilterOptions(OPTIONS, 'ㅁㅎ').map((option) => option.value)).toEqual([
      '몽환의 벨트'
    ])
    expect(searchFilterOptions(OPTIONS, '모든')).toEqual([])
  })

  it('검색칸은 모든 항목을 뺀 개수가 10개를 넘을 때만 둔다', () => {
    const withCount = (count: number): HistoryFilterOption[] =>
      Array.from({ length: count + 1 }, (_, i) => ({ value: `${i}`, label: `${i}`, image: null }))
    expect(isFilterSearchable(withCount(10))).toBe(false)
    expect(isFilterSearchable(withCount(11))).toBe(true)
  })

  it('고른 값이 아직 목록에 없으면 모든 항목이 아니라 고른 이름을 보여 준다', () => {
    expect(resolveSelectedOption(OPTIONS, '거대한 공포').image).toBe('ring')
    expect(resolveSelectedOption(OPTIONS, '고통의 근원')).toEqual({
      value: '고통의 근원',
      label: '고통의 근원',
      image: 'all'
    })
    const html = renderToStaticMarkup(
      <HistoryFilterSelect
        label="아이템"
        options={OPTIONS}
        value="고통의 근원"
        onChange={() => undefined}
        widthClassName="w-52"
      />
    )
    expect(html).toContain('아이템: 고통의 근원')
    expect(html).not.toContain('모든 아이템')
  })

  it('방향키는 끝에서 돌고, 가리킨 항목이 없거나 목록이 줄었으면 끝에서 시작한다', () => {
    expect(moveActiveIndex(2, 1, 3)).toBe(0)
    expect(moveActiveIndex(0, -1, 3)).toBe(2)
    expect(moveActiveIndex(-1, 1, 3)).toBe(0)
    expect(moveActiveIndex(-1, -1, 3)).toBe(2)
    expect(moveActiveIndex(8, 1, 3)).toBe(0)
    expect(moveActiveIndex(0, 1, 0)).toBe(-1)
  })
})
