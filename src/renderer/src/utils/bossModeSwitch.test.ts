import { describe, expect, it } from 'vitest'
import { manualModeSwitchLines } from './bossModeSwitch'

describe('수동 모드 전환 안내', () => {
  it('자동 모드 전 수동 목록이 있으면 복구, 없으면 지금 목록 그대로', () => {
    expect(manualModeSwitchLines(true)).toEqual([
      '보스 목록: 자동 모드 전 수동 목록으로 복구',
      '이번 주 처치: 목록에 남는 보스는 유지',
      '이후 처치: 직접 체크 (스케줄러 동기화 안 함)'
    ])
    expect(manualModeSwitchLines(false)[0]).toBe('보스 목록: 지금 목록 그대로')
  })
})
