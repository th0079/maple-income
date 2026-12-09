import '../test/fakeWindow'
import { describe, expect, it } from 'vitest'
import {
  CUBE_CATALOG,
  areCubePricesEqual,
  collectExtraCubeNames,
  getCubeUnitPrice,
  normalizeCubePrices,
  resolveCubeCatalogKey
} from './cubePrices'
import { MAX_MESO_AMOUNT } from './koreanNumber'
import { getCubeImageKey, getCubeImageUrl } from '../components/EnhanceHistory/lib/itemImages'

describe('CUBE_CATALOG', () => {
  it('모든 기본 카탈로그 큐브는 중복 없는 이름과 대응 아이콘을 가진다', () => {
    const names = CUBE_CATALOG.map((cube) => cube.name)
    expect(new Set(names).size).toBe(names.length)
    for (const cube of CUBE_CATALOG) {
      expect(getCubeImageKey(cube.name)).toBeTruthy()
      expect(getCubeImageUrl(cube.name)).toBeTruthy()
    }
  })

  it('프라임 큐브 계열은 잠재능력·에디셔널 일반 2종만 카탈로그에 포함한다', () => {
    const primeCubes = CUBE_CATALOG.filter((cube) => cube.name.includes('프라임'))
    expect(primeCubes).toEqual([
      { name: '프라임 큐브', group: 'main' },
      { name: '프라임 에디셔널 큐브', group: 'additional' }
    ])
  })
})

describe('normalizeCubePrices', () => {
  it('잘못된 값·0 이하·특수 재화·프로토타입 키를 버리고 정수·상한으로 정리한다', () => {
    const raw = JSON.parse(
      '{"  블랙   큐브 ":12345678.9,"레드 큐브":0,"명장의 큐브":-5,"장인의 큐브":999999999999999,"펄스 인핸서":50000,"__proto__":100,"constructor":200,"toString":300,"":"100","수상한 큐브":"5000"}'
    ) as unknown
    expect(normalizeCubePrices(raw)).toEqual({
      '블랙 큐브': 12_345_678,
      '장인의 큐브': MAX_MESO_AMOUNT,
      toString: 300
    })
    expect(normalizeCubePrices(null)).toEqual({})
    expect(normalizeCubePrices([])).toEqual({})
  })
})

describe('getCubeUnitPrice', () => {
  const prices = {
    '블랙 큐브': 50_000_000,
    '메멘토 골드 큐브': 10_000_000,
    '메멘토 실버 큐브': 5_000_000,
    '메멘토 실버 큐브 (200제)': 7_000_000
  }

  it('정확한 이름을 먼저 찾고, 없으면 뒤 괄호 설명을 뗀 이름으로 찾는다', () => {
    expect(getCubeUnitPrice('블랙 큐브', prices)).toBe(50_000_000)
    expect(getCubeUnitPrice('메멘토 골드 큐브 (200제)', prices)).toBe(10_000_000)
    expect(getCubeUnitPrice('메멘토 실버 큐브 (200제)', prices)).toBe(7_000_000)
    expect(getCubeUnitPrice('카르마 블랙 큐브', prices)).toBe(0)
  })

  it('펄스 인핸서·프로토타입 키·빈 이름은 항상 0을 돌려준다', () => {
    expect(getCubeUnitPrice('펄스 인핸서', { '펄스 인핸서': 1_000_000 })).toBe(0)
    expect(getCubeUnitPrice('toString', prices)).toBe(0)
    expect(getCubeUnitPrice('constructor', prices)).toBe(0)
    expect(getCubeUnitPrice('', prices)).toBe(0)
  })
})

describe('collectExtraCubeNames & resolveCubeCatalogKey', () => {
  it('카탈로그 큐브와 괄호 변형·펄스 인핸서를 제외하고 새 큐브 이름만 가나다순으로 모은다', () => {
    expect(resolveCubeCatalogKey('메멘토 골드 큐브 (200제)')).toBe('메멘토 골드 큐브')
    expect(
      collectExtraCubeNames(
        [
          '블랙 큐브',
          '메멘토 골드 큐브 (200제)',
          '펄스 인핸서',
          '신규 이벤트 큐브 (250제)',
          '가나다 큐브'
        ],
        { '저장된 미등록 큐브': 1_000_000, '블랙 큐브': 2_000_000 }
      )
    ).toEqual(['가나다 큐브', '신규 이벤트 큐브', '저장된 미등록 큐브'])
  })
})

describe('areCubePricesEqual', () => {
  it('같은 키·값 맵만 true를 반환한다', () => {
    expect(areCubePricesEqual({ a: 1, b: 2 }, { b: 2, a: 1 })).toBe(true)
    expect(areCubePricesEqual({ a: 1 }, { a: 2 })).toBe(false)
    expect(areCubePricesEqual({ a: 1 }, { a: 1, b: 2 })).toBe(false)
    expect(areCubePricesEqual({}, {})).toBe(true)
  })
})
