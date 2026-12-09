import { describe, expect, it } from 'vitest'
import { PILL_SKINS } from '@shared/profileSkins'
import indexCss from '../../index.css?raw'
import { pillSkinClassName, pillSkinTone } from './pillSkins'

/** index.css에서 .pill-skin-*::after를 선언한 모든 효과 클래스 추출 */
function extractAfterEffectClasses(css: string): Set<string> {
  const matches = css.matchAll(/\.(pill-skin-[a-z0-9-]+)::after\b/g)
  return new Set(Array.from(matches, (m) => m[1]))
}

/** index.css의 모든 @media (prefers-reduced-motion: reduce) 블록 본문 합치기 */
function extractReducedMotionBlocks(css: string): string {
  const blocks: string[] = []
  const marker = '@media (prefers-reduced-motion: reduce)'
  let cursor = 0
  while (cursor < css.length) {
    const start = css.indexOf(marker, cursor)
    if (start < 0) break
    const open = css.indexOf('{', start)
    if (open < 0) break
    let depth = 1
    let i = open + 1
    while (i < css.length && depth > 0) {
      if (css[i] === '{') depth += 1
      else if (css[i] === '}') depth -= 1
      i += 1
    }
    blocks.push(css.slice(open, i))
    cursor = i
  }
  return blocks.join('\n')
}

/** 특정 단일 셀렉터(.pill-skin-<id>)의 CSS 선언 블록 본문 추출 */
function extractRuleBody(css: string, className: string): string {
  const escaped = className.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const regex = new RegExp(`\\.${escaped}\\s*\\{([^}]*)\\}`, 'g')
  return Array.from(css.matchAll(regex), (m) => m[1]).join('\n')
}

describe('프로필 배경 스타일 정합성', () => {
  it('모든 프로필 배경에 고유 클래스·밝기 톤·CSS 규칙이 정의되어 있고 효과 계약이 유효하다', () => {
    const plainClass = pillSkinClassName('plain')
    expect(pillSkinTone('plain')).toBeNull()

    const afterEffectClasses = extractAfterEffectClasses(indexCss)
    expect(afterEffectClasses.size).toBeGreaterThanOrEqual(8)

    for (const skin of PILL_SKINS) {
      if (skin.id === 'plain') continue
      const tone = pillSkinTone(skin.id)
      expect(tone === 'light' || tone === 'dark', skin.id).toBe(true)

      const className = pillSkinClassName(skin.id)
      const tokens = className.split(/\s+/)
      expect(className, skin.id).not.toBe(plainClass)
      expect(tokens, skin.id).toContain(`pill-skin-${skin.id}`)
      expect(tokens, skin.id).toContain(`pill-tone-${tone}`)

      // 모든 pill-skin-* 토큰(주 클래스 + 효과 조합 클래스)이 index.css에 실제 정의되어 있어야 한다
      for (const token of tokens) {
        if (!token.startsWith('pill-skin-')) continue
        expect(indexCss, `${skin.id} -> .${token}`).toMatch(new RegExp(`\\.${token}(?![a-z0-9-])`))
      }

      // ::after 효과는 한 배경에 최대 1개만 사용해 덮어쓰기 충돌을 막는다
      const afterEffects = tokens.filter((token) => afterEffectClasses.has(token))
      expect(afterEffects.length, `${skin.id}: ${afterEffects.join(', ')}`).toBeLessThanOrEqual(1)

      // pill-skin-flow를 쓰는 배경은 --pill-rim과 바탕(--pill-surface 또는 --pill-surface-bg)을 반드시 정의한다
      if (tokens.includes('pill-skin-flow')) {
        const body = extractRuleBody(indexCss, `pill-skin-${skin.id}`)
        expect(body, `${skin.id} --pill-rim`).toContain('--pill-rim:')
        expect(
          body.includes('--pill-surface:') || body.includes('--pill-surface-bg:'),
          `${skin.id} --pill-surface(-bg)`
        ).toBe(true)
      }
    }
  })

  it('알 수 없는 배경 id는 기본 배경과 null 톤으로 안전하게 폴백한다', () => {
    expect(pillSkinTone('unknown-skin')).toBeNull()
    expect(pillSkinClassName('unknown-skin')).toBe(pillSkinClassName('plain'))
  })

  it('index.css에 선언된 모든 프로필 배경 애니메이션은 prefers-reduced-motion에서 멈춘다', () => {
    const pillSection = indexCss.slice(indexCss.indexOf('/* ─── 프로필 배경 효과'))
    const reducedBlocks = extractReducedMotionBlocks(indexCss)

    // animation: 을 선언한 모든 .pill-skin-* 셀렉터를 자동 수집해 reduced-motion 누락을 탐지한다
    const animatedSelectors = Array.from(
      pillSection.matchAll(
        /(\.pill-skin-[a-z0-9-]+(?:::(?:before|after))?)\s*\{[^}]*animation\s*:\s*([^;]+);/g
      )
    )
      .filter((m) => !m[2].trim().startsWith('none'))
      .map((m) => m[1])
    expect(animatedSelectors.length).toBeGreaterThanOrEqual(9)
    for (const selector of animatedSelectors) {
      expect(reducedBlocks, selector).toContain(selector)
    }
  })
})
