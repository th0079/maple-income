import { describe, expect, it } from 'vitest'
import { readWheelStep, stepWheelValue } from './timeFieldWheel'

describe('시각 선택 휠', () => {
  it('마우스 휠 한 칸은 크기와 관계없이 딱 한 칸', () => {
    expect(readWheelStep(0, 100, false)).toEqual({ step: 1, accumulated: 0 })
    expect(readWheelStep(0, -360, false)).toEqual({ step: -1, accumulated: 0 })
    expect(readWheelStep(30, 3, true)).toEqual({ step: 1, accumulated: 0 })
  })

  it('터치패드처럼 작은 값은 100만큼 모이면 한 칸', () => {
    let state = { step: 0 as -1 | 0 | 1, accumulated: 0 }
    const steps: number[] = []
    for (let i = 0; i < 9; i += 1) {
      state = readWheelStep(state.accumulated, 30, false)
      steps.push(state.step)
    }
    expect(steps).toEqual([0, 0, 0, 1, 0, 0, 0, 1, 0])
  })

  it('끝에서 넘기면 처음·마지막으로 돈다', () => {
    const hours = Array.from({ length: 24 }, (_, hour) => hour)
    expect(stepWheelValue(hours, 21, 1)).toBe(22)
    expect(stepWheelValue(hours, 23, 1)).toBe(0)
    expect(stepWheelValue(hours, 0, -1)).toBe(23)
  })
})
