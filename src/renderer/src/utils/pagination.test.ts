import { describe, expect, it } from 'vitest'
import { buildPageNumbers, findItemPage, paginateItems } from './pagination'

describe('pagination', () => {
  it('페이지 크기에 맞게 목록을 나누고 범위를 벗어난 페이지 번호를 보정한다', () => {
    const items = ['a', 'b', 'c', 'd', 'e', 'f', 'g']
    expect(paginateItems(items, 1, 3)).toEqual({
      page: 1,
      totalPages: 3,
      items: ['a', 'b', 'c']
    })
    expect(paginateItems(items, 3, 3)).toEqual({
      page: 3,
      totalPages: 3,
      items: ['g']
    })
    expect(paginateItems(items, 99, 3)).toEqual({
      page: 3,
      totalPages: 3,
      items: ['g']
    })
    expect(paginateItems(items, 0, 3).page).toBe(1)
    expect(paginateItems([], 2, 3)).toEqual({
      page: 1,
      totalPages: 1,
      items: []
    })
  })

  it('페이지 번호 버튼 목록을 줄임표와 함께 중복 없이 만든다', () => {
    expect(buildPageNumbers(1, 1)).toEqual([1])
    expect(buildPageNumbers(3, 5)).toEqual([1, 2, 3, 4, 5])
    expect(buildPageNumbers(1, 10)).toEqual([1, 2, 'ellipsis', 10])
    expect(buildPageNumbers(5, 10)).toEqual([1, 'ellipsis', 4, 5, 6, 'ellipsis', 10])
    expect(buildPageNumbers(10, 10)).toEqual([1, 'ellipsis', 9, 10])
  })

  it('조건에 맞는 항목이 몇 페이지에 있는지 찾는다', () => {
    const items = [10, 20, 30, 40, 50]
    expect(findItemPage(items, (n) => n === 10, 2)).toBe(1)
    expect(findItemPage(items, (n) => n === 40, 2)).toBe(2)
    expect(findItemPage(items, (n) => n === 50, 2)).toBe(3)
    expect(findItemPage(items, (n) => n === 99, 2)).toBeNull()
  })
})
