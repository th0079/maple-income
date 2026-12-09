import { describe, expect, it } from 'vitest'
import { isChallengersWorld, isWorldLeapOf, mergePreviousOcids } from './characterLineage'

const challengers = { name: '제로캐릭', ocid: 'old', worldName: '챌린저스', className: '제로' }
const leaped = { name: '제로캐릭', ocid: 'new', worldName: '오로라', className: '제로' }

describe('월드 리프 판정', () => {
  it('챌린저스 월드 이름을 알아본다', () => {
    expect(isChallengersWorld('챌린저스')).toBe(true)
    expect(isChallengersWorld('챌린저스2')).toBe(true)
    expect(isChallengersWorld('오로라')).toBe(false)
    expect(isChallengersWorld(null)).toBe(false)
  })

  it('챌린저스 → 일반 월드, 같은 이름·직업, 다른 ocid면 리프다', () => {
    expect(isWorldLeapOf(challengers, leaped)).toBe(true)
  })

  it('일반 월드 → 다른 일반 월드, 같은 이름·직업, 다른 ocid면 리프다 (오로라 → 엘리시움)', () => {
    const elysium = { ...leaped, ocid: 'newer', worldName: '엘리시움' }
    expect(isWorldLeapOf(leaped, elysium)).toBe(true)
    expect(isWorldLeapOf({ ...leaped, level: 285 }, { ...elysium, level: 285 })).toBe(true)
  })

  it('직업·이름이 다르거나 월드 방향이 다르면 리프가 아니다', () => {
    expect(isWorldLeapOf(challengers, { ...leaped, className: '아델' })).toBe(false)
    expect(isWorldLeapOf(challengers, { ...leaped, name: '다른캐릭' })).toBe(false)
    expect(isWorldLeapOf(challengers, { ...leaped, worldName: '챌린저스2' })).toBe(false)
    expect(isWorldLeapOf(leaped, challengers)).toBe(false)
  })

  it('같은 월드거나 월드를 모르면 리프가 아니다 (지우고 같은 이름으로 다시 만든 캐릭터)', () => {
    expect(isWorldLeapOf(leaped, { ...leaped, ocid: 'newer' })).toBe(false)
    expect(isWorldLeapOf({ ...leaped, worldName: null }, { ...leaped, ocid: 'newer' })).toBe(false)
  })

  it('리프 후 레벨이 더 낮으면 이름을 이어받은 다른 캐릭터로 본다', () => {
    const elysium = { ...leaped, ocid: 'newer', worldName: '엘리시움' }
    expect(isWorldLeapOf({ ...leaped, level: 285 }, { ...elysium, level: 10 })).toBe(false)
    expect(isWorldLeapOf({ ...leaped, level: null }, { ...elysium, level: 10 })).toBe(true)
  })

  it('ocid가 같거나 직업을 모르면 리프로 보지 않는다', () => {
    expect(isWorldLeapOf(challengers, { ...leaped, ocid: 'old' })).toBe(false)
    expect(isWorldLeapOf({ ...challengers, className: null }, { ...leaped, className: null })).toBe(
      false
    )
    expect(isWorldLeapOf({ ...challengers, ocid: null }, leaped)).toBe(false)
  })
})

describe('이전 ocid 목록', () => {
  it('새로 추가한 ocid를 앞에 두고 중복·현재 ocid·빈 값은 뺀다', () => {
    expect(mergePreviousOcids('cur', ['b'], ['a', 'b', 'cur', null, undefined])).toEqual(['a', 'b'])
    expect(mergePreviousOcids('cur', undefined, [])).toEqual([])
  })
})
