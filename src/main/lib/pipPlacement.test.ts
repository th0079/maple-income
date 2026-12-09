import { describe, expect, it } from 'vitest'
import { PIP_EDGE_MARGIN, PIP_GAP, computePipBounds } from './pipPlacement'

const SIZE = { width: 360, height: 720 }
const WORK_AREA = { x: 0, y: 0, width: 1920, height: 1040 }

describe('사냥 위젯 처음 위치', () => {
  it('앱 창 오른쪽에 자리가 있으면 오른쪽에 붙이고 위쪽 끝을 맞춘다', () => {
    const parent = { x: 200, y: 100, width: 1200, height: 800 }
    expect(computePipBounds(parent, WORK_AREA, SIZE)).toEqual({
      x: 200 + 1200 + PIP_GAP,
      y: 100,
      width: 360,
      height: 720
    })
  })

  it('오른쪽에 자리가 없으면 왼쪽에 붙인다', () => {
    const parent = { x: 600, y: 50, width: 1200, height: 800 }
    expect(computePipBounds(parent, WORK_AREA, SIZE)).toMatchObject({
      x: 600 - PIP_GAP - 360,
      y: 50
    })
  })

  it('양쪽 다 자리가 없으면(최대화) 앱 창 안 오른쪽 위에 겹친다', () => {
    expect(computePipBounds(WORK_AREA, WORK_AREA, SIZE)).toMatchObject({
      x: 1920 - 360 - PIP_EDGE_MARGIN,
      y: PIP_EDGE_MARGIN
    })
  })

  it('앱 창 위쪽이 화면 아래쪽이라 위젯이 넘치면 화면 안으로 올린다', () => {
    const parent = { x: 100, y: 600, width: 800, height: 400 }
    expect(computePipBounds(parent, WORK_AREA, SIZE)).toMatchObject({ x: 908, y: 1040 - 720 })
  })

  it('앱 창을 모르면 화면 오른쪽 위', () => {
    expect(computePipBounds(null, WORK_AREA, SIZE)).toEqual({
      x: 1920 - 360 - PIP_EDGE_MARGIN,
      y: PIP_EDGE_MARGIN,
      width: 360,
      height: 720
    })
  })

  it('화면이 위젯보다 작으면 높이를 화면에 맞춘다', () => {
    const small = { x: 0, y: 0, width: 1280, height: 680 }
    expect(computePipBounds(null, small, SIZE)).toMatchObject({ height: 680, y: 0 })
  })

  it('두 번째 모니터(음수 좌표)에서도 그 모니터 안에 놓는다', () => {
    const left = { x: -1920, y: 0, width: 1920, height: 1040 }
    const parent = { x: -1700, y: 80, width: 1000, height: 700 }
    expect(computePipBounds(parent, left, SIZE)).toMatchObject({ x: -1700 + 1000 + PIP_GAP, y: 80 })
  })
})
