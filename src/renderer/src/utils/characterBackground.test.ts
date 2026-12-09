import { describe, expect, it } from 'vitest'
import {
  formatCssUrl,
  getCharacterBackgroundImageUrl,
  normalizeJobName
} from './characterBackground'

describe('characterBackground', () => {
  describe('formatCssUrl', () => {
    it('기본 URL을 url("...") 형식으로 감싼다', () => {
      expect(formatCssUrl('/assets/hero.webp')).toBe('url("/assets/hero.webp")')
    })

    it('괄호 및 한글이 포함된 아크메이지 불독/썬콜 URL도 안전하게 감싼다', () => {
      expect(formatCssUrl('/assets/캐릭터배경/아크메이지(불,독).webp')).toBe(
        'url("/assets/캐릭터배경/아크메이지(불,독).webp")'
      )
      expect(formatCssUrl('/assets/캐릭터배경/아크메이지(썬,콜).webp')).toBe(
        'url("/assets/캐릭터배경/아크메이지(썬,콜).webp")'
      )
    })

    it('큰따옴표나 역슬래시가 포함된 경우 이스케이프한다', () => {
      expect(formatCssUrl('/assets/test"image.webp')).toBe('url("/assets/test\\"image.webp")')
      expect(formatCssUrl('/assets/test\\image.webp')).toBe('url("/assets/test\\\\image.webp")')
    })
  })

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
})
