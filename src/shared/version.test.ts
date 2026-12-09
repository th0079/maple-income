import { describe, expect, it } from 'vitest'
import { compareVersions } from './version'

describe('compareVersions', () => {
  it('자리마다 숫자로 비교한다 (2.10.0 > 2.9.0)', () => {
    expect(compareVersions('2.10.0', '2.9.0')).toBeGreaterThan(0)
    expect(compareVersions('2.9.0', '2.10.0')).toBeLessThan(0)
  })

  it('v 접두사와 꼬리(-beta)는 무시하고 같은 버전이면 0', () => {
    expect(compareVersions('v2.51.0', '2.51.0')).toBe(0)
    expect(compareVersions('2.51.0-beta.1', '2.51.0')).toBe(0)
  })

  it('정렬에 쓰면 최신 버전이 맨 앞에 온다', () => {
    const versions = ['2.49.0', '2.51.0', '2.50.0', '2.9.0']
    expect(versions.sort((a, b) => compareVersions(b, a))).toEqual([
      '2.51.0',
      '2.50.0',
      '2.49.0',
      '2.9.0'
    ])
  })
})
