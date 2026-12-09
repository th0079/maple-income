import { describe, expect, it } from 'vitest'
import { parseSavedWindowState, resolveWindowBounds } from './windowBounds'

const MIN = { width: 960, height: 600 }
const primary = { x: 0, y: 0, width: 1920, height: 1040 }
const secondary = { x: 1920, y: 0, width: 2560, height: 1400 }

describe('parseSavedWindowState', () => {
  it('숫자 네 개가 모두 있어야 읽는다', () => {
    expect(parseSavedWindowState({ x: 10.4, y: 20, width: 1200, height: 900 })).toEqual({
      x: 10,
      y: 20,
      width: 1200,
      height: 900,
      maximized: false
    })
    expect(parseSavedWindowState({ x: 0, y: 0, width: 1200 })).toBeNull()
    expect(parseSavedWindowState({ x: 0, y: 0, width: 0, height: 900 })).toBeNull()
    expect(parseSavedWindowState('x')).toBeNull()
  })
})

describe('resolveWindowBounds', () => {
  it('보조 모니터에 있던 창은 그 자리 그대로 연다', () => {
    const saved = { x: 2200, y: 100, width: 1400, height: 1000, maximized: false }
    expect(resolveWindowBounds(saved, [primary, secondary], MIN)).toEqual({
      x: 2200,
      y: 100,
      width: 1400,
      height: 1000
    })
  })

  it('모니터를 빼서 보이지 않으면 위치는 버리고 주 화면에 맞춘 크기로 연다', () => {
    const saved = { x: 2200, y: 100, width: 2400, height: 1300, maximized: false }
    expect(resolveWindowBounds(saved, [primary], MIN)).toEqual({ width: 1920, height: 1040 })
  })

  it('제목 줄이 조금만 걸쳐 있으면 보이지 않는 것으로 본다', () => {
    const saved = { x: 1850, y: 100, width: 1200, height: 900, maximized: false }
    expect(resolveWindowBounds(saved, [primary], MIN)).toEqual({ width: 1200, height: 900 })
  })

  it('최소 크기보다 작게 저장됐으면 최소 크기로 연다', () => {
    const saved = { x: 100, y: 100, width: 500, height: 300, maximized: true }
    expect(resolveWindowBounds(saved, [primary], MIN)).toEqual({
      x: 100,
      y: 100,
      width: 960,
      height: 600
    })
  })
})
