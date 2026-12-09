import '../../../test/fakeWindow'
import { describe, expect, it } from 'vitest'
import { getCubeImageKey, getCubeImageUrl } from './itemImages'

describe('getCubeImageKey', () => {
  it('프라임 큐브는 pc, 프라임 에디셔널 큐브는 pac 키를 반환한다', () => {
    expect(getCubeImageKey('프라임 큐브')).toBe('pc')
    expect(getCubeImageKey('프라임 에디셔널 큐브')).toBe('pac')
  })

  it('파생 접두어가 붙은 프라임 큐브도 정확히 분류한다', () => {
    expect(getCubeImageKey('카르마 프라임 큐브')).toBe('pc')
    expect(getCubeImageKey('대적자의 프라임 큐브')).toBe('pc')
    expect(getCubeImageKey('카르마 프라임 에디셔널 큐브')).toBe('pac')
    expect(getCubeImageKey('대적자의 프라임 에디셔널 큐브')).toBe('pac')
  })

  it('기존 다른 큐브들의 키 매핑이 유지된다', () => {
    expect(getCubeImageKey('블랙 큐브')).toBe('bc')
    expect(getCubeImageKey('레드 큐브')).toBe('rc')
    expect(getCubeImageKey('화이트 에디셔널 큐브')).toBe('wac')
    expect(getCubeImageKey('에디셔널 큐브')).toBe('ac')
    expect(getCubeImageKey('수상한 큐브')).toBe('sc')
    expect(getCubeImageKey('수상한 에디셔널 큐브')).toBe('sac')
    expect(getCubeImageKey('명장의 큐브')).toBe('mc')
    expect(getCubeImageKey('장인의 큐브')).toBe('jc')
    expect(getCubeImageKey('펄스 인핸서')).toBe('pulse_enhancer')
  })
})

describe('getCubeImageUrl', () => {
  it('프라임 큐브와 프라임 에디셔널 큐브의 이미지 URL을 반환한다', () => {
    const pcUrl = getCubeImageUrl('프라임 큐브')
    const pacUrl = getCubeImageUrl('프라임 에디셔널 큐브')

    expect(pcUrl).toBeTruthy()
    expect(pcUrl).toContain('pc')
    expect(pacUrl).toBeTruthy()
    expect(pacUrl).toContain('pac')
  })
})
