import { describe, expect, it } from 'vitest'
import type { UnionArtifactResponse } from '@shared/types'
import { restoreCooldownSkipDecimal } from './cooldownSkipStat'

const artifact = (...names: string[]): UnionArtifactResponse =>
  ({ union_artifact_effect: names.map((name) => ({ name, level: 10 })) }) as UnionArtifactResponse

describe('재사용 대기시간 미적용 소수점', () => {
  it('아티팩트 효과의 소수 부분을 되돌린다', () => {
    const full = artifact('올스탯 150 증가', '재사용 대기시간 미적용 확률 7.50% 증가')
    expect(restoreCooldownSkipDecimal('7', full)).toBe('7.50')
    // 다른 효과(정수)가 더해진 값
    expect(restoreCooldownSkipDecimal('17', full)).toBe('17.50')
    expect(
      restoreCooldownSkipDecimal('6', artifact('재사용 대기시간 미적용 확률 6.75% 증가'))
    ).toBe('6.75')
    // 레벨 1 (0.75%)은 '0'으로 온다
    expect(
      restoreCooldownSkipDecimal('0', artifact('재사용 대기시간 미적용 확률 0.75% 증가'))
    ).toBe('0.75')
  })

  it('소수 부분이 없거나 알 수 없으면 받은 값을 그대로 둔다', () => {
    const full = artifact('재사용 대기시간 미적용 확률 7.50% 증가')
    expect(
      restoreCooldownSkipDecimal('6', artifact('재사용 대기시간 미적용 확률 6.00% 증가'))
    ).toBe('6')
    expect(restoreCooldownSkipDecimal('7.50', full)).toBe('7.50')
    expect(restoreCooldownSkipDecimal('5', full)).toBe('5')
    expect(restoreCooldownSkipDecimal('7', artifact('데미지 15.00% 증가'))).toBe('7')
    expect(restoreCooldownSkipDecimal('7', null)).toBe('7')
    expect(restoreCooldownSkipDecimal('7', { union_artifact_effect: null } as never)).toBe('7')
  })
})
