import { describe, expect, it } from 'vitest'
import {
  CHARACTER_BODIES,
  getCharacterBackgroundImageUrl,
  getCharacterBackgroundStyle,
  normalizeJobName
} from './characterBackground'

describe('characterBackground', () => {
  describe('normalizeJobName', () => {
    it('공백을 제거하고 소문자로 변환한다', () => {
      expect(normalizeJobName('아크메이지(불, 독)')).toBe('아크메이지(불,독)')
      expect(normalizeJobName(' 데몬  슬레이어 ')).toBe('데몬슬레이어')
    })

    it('빈 값이나 null/undefined는 빈 문자열을 반환한다', () => {
      expect(normalizeJobName('')).toBe('')
      expect(normalizeJobName(null)).toBe('')
      expect(normalizeJobName(undefined)).toBe('')
    })
  })

  describe('getCharacterBackgroundImageUrl', () => {
    const mockAssets: Record<string, string> = {
      '../assets/캐릭터배경/히어로.webp': '/img/hero.webp',
      '../assets/캐릭터배경/아크메이지(불,독).webp': '/img/archmage_fire_poison.webp',
      '../assets/캐릭터배경/아크메이지(썬,콜).webp': '/img/archmage_ice_lightning.webp',
      '../assets/캐릭터배경/캐논슈터.webp': '/img/cannon_shooter.webp',
      '../assets/캐릭터배경/듀얼블레이드.webp': '/img/dual_blade.webp',
      '../assets/캐릭터배경/데몬 슬레이어.webp': '/img/demon_slayer.webp',
      '../assets/캐릭터배경/데몬 어벤져.webp': '/img/demon_avenger.webp'
    }

    it('공식 직업명으로 아크메이지(불,독)과 아크메이지(썬,콜) 배경을 찾는다', () => {
      expect(getCharacterBackgroundImageUrl('아크메이지(불,독)', mockAssets)).toBe(
        '/img/archmage_fire_poison.webp'
      )
      expect(getCharacterBackgroundImageUrl('아크메이지(썬,콜)', mockAssets)).toBe(
        '/img/archmage_ice_lightning.webp'
      )
    })

    it('공백이 포함된 공식 직업명 변형(쉼표 뒤 띄어쓰기 등)을 정규화하여 찾는다', () => {
      expect(getCharacterBackgroundImageUrl('아크메이지(불, 독)', mockAssets)).toBe(
        '/img/archmage_fire_poison.webp'
      )
      expect(getCharacterBackgroundImageUrl('아크메이지(썬, 콜)', mockAssets)).toBe(
        '/img/archmage_ice_lightning.webp'
      )
      expect(getCharacterBackgroundImageUrl(' 아크메이지(불,독) ', mockAssets)).toBe(
        '/img/archmage_fire_poison.webp'
      )
    })

    it('사용자 친화적 별칭(아크메이지 불독, 썬콜 등)도 올바르게 매칭한다', () => {
      expect(getCharacterBackgroundImageUrl('아크메이지 불독', mockAssets)).toBe(
        '/img/archmage_fire_poison.webp'
      )
      expect(getCharacterBackgroundImageUrl('아크메이지불독', mockAssets)).toBe(
        '/img/archmage_fire_poison.webp'
      )
      expect(getCharacterBackgroundImageUrl('불독', mockAssets)).toBe(
        '/img/archmage_fire_poison.webp'
      )
      expect(getCharacterBackgroundImageUrl('아크메이지(불/독)', mockAssets)).toBe(
        '/img/archmage_fire_poison.webp'
      )

      expect(getCharacterBackgroundImageUrl('아크메이지 썬콜', mockAssets)).toBe(
        '/img/archmage_ice_lightning.webp'
      )
      expect(getCharacterBackgroundImageUrl('아크메이지썬콜', mockAssets)).toBe(
        '/img/archmage_ice_lightning.webp'
      )
      expect(getCharacterBackgroundImageUrl('썬콜', mockAssets)).toBe(
        '/img/archmage_ice_lightning.webp'
      )
      expect(getCharacterBackgroundImageUrl('아크메이지(썬/콜)', mockAssets)).toBe(
        '/img/archmage_ice_lightning.webp'
      )
    })

    it('API 직업명(공백 없음)과 파일명(공백 있음) 차이가 있는 데몬 직업군도 매칭한다', () => {
      expect(getCharacterBackgroundImageUrl('데몬슬레이어', mockAssets)).toBe(
        '/img/demon_slayer.webp'
      )
      expect(getCharacterBackgroundImageUrl('데몬 슬레이어', mockAssets)).toBe(
        '/img/demon_slayer.webp'
      )
      expect(getCharacterBackgroundImageUrl('데몬어벤져', mockAssets)).toBe(
        '/img/demon_avenger.webp'
      )
      expect(getCharacterBackgroundImageUrl('데몬 어벤져', mockAssets)).toBe(
        '/img/demon_avenger.webp'
      )
    })

    it('일반 직업(히어로 등)을 정상 매칭한다', () => {
      expect(getCharacterBackgroundImageUrl('히어로', mockAssets)).toBe('/img/hero.webp')
    })

    it('존재하지 않거나 비어있는 직업명인 경우 null을 반환한다', () => {
      expect(getCharacterBackgroundImageUrl(null, mockAssets)).toBeNull()
      expect(getCharacterBackgroundImageUrl(undefined, mockAssets)).toBeNull()
      expect(getCharacterBackgroundImageUrl('', mockAssets)).toBeNull()
      expect(getCharacterBackgroundImageUrl('   ', mockAssets)).toBeNull()
      expect(getCharacterBackgroundImageUrl('존재하지않는직업', mockAssets)).toBeNull()
    })

    it('API 직업명이 캐논마스터인 경우 캐논슈터 배경을 매칭한다', () => {
      expect(getCharacterBackgroundImageUrl('캐논마스터', mockAssets)).toBe(
        '/img/cannon_shooter.webp'
      )
      expect(getCharacterBackgroundImageUrl('캐논슈터', mockAssets)).toBe(
        '/img/cannon_shooter.webp'
      )
      expect(getCharacterBackgroundImageUrl('캐슈', mockAssets)).toBe('/img/cannon_shooter.webp')
    })

    it('듀얼블레이더 별칭도 듀얼블레이드 배경으로 매칭한다', () => {
      expect(getCharacterBackgroundImageUrl('듀얼블레이더', mockAssets)).toBe(
        '/img/dual_blade.webp'
      )
      expect(getCharacterBackgroundImageUrl('듀얼블레이드', mockAssets)).toBe(
        '/img/dual_blade.webp'
      )
    })

    it('실제 assets 번들에 등록된 아크메이지 및 캐논마스터 직업군을 정상 조회한다', () => {
      const fd = getCharacterBackgroundImageUrl('아크메이지(불,독)')
      const il = getCharacterBackgroundImageUrl('아크메이지(썬,콜)')
      const cm = getCharacterBackgroundImageUrl('캐논마스터')
      const cs = getCharacterBackgroundImageUrl('캐논슈터')
      expect(fd).toBeTruthy()
      expect(il).toBeTruthy()
      expect(cm).toBeTruthy()
      expect(cs).toBeTruthy()
      expect(cm).toBe(cs)
    })
  })

  describe('getCharacterBackgroundStyle', () => {
    it('등록된 모든 그림에 몸 위치가 있고, 없는 그림의 몸 위치는 남아 있지 않다', () => {
      const files = Object.keys(import.meta.glob('../assets/캐릭터배경/*.webp')).map((path) =>
        path
          .split('/')
          .pop()!
          .replace(/\.webp$/, '')
      )
      expect(Object.keys(CHARACTER_BODIES).sort()).toEqual(files.sort())
    })

    it('모든 직업의 얼굴 가로 위치와 머리끝·발끝이 같은 자리에 온다', () => {
      for (const [name, body] of Object.entries(CHARACTER_BODIES)) {
        const style = getCharacterBackgroundStyle(name)
        expect([style.left, style.top]).toEqual(['70%', '4%'])
        expect(style.transform).toBe(`translate(-${body.x}%, -${body.top}%)`)
        // 발끝 = 머리끝 + 그림 높이 × 몸 비율
        const feet = 4 + (parseFloat(style.height) * (body.bottom - body.top)) / 100
        expect(feet).toBeCloseTo(97, 0)
      }
    })

    it('몸 위치 값이 그림 안에 있고, 그림이 없는 직업은 기본 위치를 쓴다', () => {
      for (const { x, top, bottom } of Object.values(CHARACTER_BODIES)) {
        expect(x).toBeGreaterThan(0)
        expect(x).toBeLessThan(100)
        expect(top).toBeGreaterThanOrEqual(0)
        expect(bottom).toBeLessThanOrEqual(100)
        expect(bottom - top).toBeGreaterThan(50)
      }
      expect(getCharacterBackgroundStyle('존재하지않는직업')).toEqual(
        getCharacterBackgroundStyle(null)
      )
    })

    it('API 직업명·별칭도 파일명의 몸 위치를 쓴다', () => {
      expect(getCharacterBackgroundStyle('캐논마스터')).toEqual(
        getCharacterBackgroundStyle('캐논슈터')
      )
      expect(getCharacterBackgroundStyle('데몬슬레이어')).toEqual(
        getCharacterBackgroundStyle('데몬 슬레이어')
      )
    })
  })
})
