import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { TOWNS } from '@shared/attendance'
import { TownSky, TownTerrain } from './petTowns'
import { buildTerrain, DEFAULT_TERRAIN_VALUES, type Terrain } from './petTerrain'

const CARD = buildTerrain(DEFAULT_TERRAIN_VALUES, 600, 190) as Terrain
const PREVIEW = buildTerrain(DEFAULT_TERRAIN_VALUES, 180, 64, 44) as Terrain
const BUMPY = buildTerrain([10, 28, 18, 42, 36, 55, 48, 72], 290, 140) as Terrain
const TINY = buildTerrain(DEFAULT_TERRAIN_VALUES, 120, 14, 14) as Terrain

describe('마을 그림', () => {
  it('모든 마을을 한 화면에 그려도 숫자가 깨지거나 음수 치수가 나오지 않고 id가 겹치지 않는다', () => {
    for (const [terrain, fitToBox] of [
      [CARD, false],
      [PREVIEW, true],
      [BUMPY, false],
      [TINY, true]
    ] as const) {
      const markup = renderToStaticMarkup(
        <>
          <TownTerrain town={null} terrain={terrain} fitToBox={fitToBox} />
          {TOWNS.map((town) => (
            <TownTerrain key={town.id} town={town} terrain={terrain} fitToBox={fitToBox} />
          ))}
        </>
      )
      expect(markup).not.toMatch(/NaN|undefined|Infinity/)
      expect(markup).not.toMatch(/\b(?:width|height|r|rx|ry)="-/)
      const ids = [...markup.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1])
      expect(new Set(ids).size).toBe(ids.length)
      const idSet = new Set(ids)
      for (const [, refId] of markup.matchAll(/url\(#([^)]+)\)/g)) {
        expect(idSet.has(refId), `missing SVG def #${refId}`).toBe(true)
      }
    }
  })

  it('마을을 끄면 하늘·베일·지형 클립·바닥 패턴 없이 흰 추세 그래프만 그리고, 미리보기에서는 베일을 생략한다', () => {
    const plain = renderToStaticMarkup(<TownTerrain town={null} terrain={CARD} />)
    expect(plain).not.toContain('-sky')
    expect(plain).not.toContain('-scrim')
    expect(plain).not.toContain('<clipPath')
    expect(plain).not.toContain('<pattern')

    const henesys = TOWNS[0]
    const cardMarkup = renderToStaticMarkup(<TownTerrain town={henesys} terrain={CARD} />)
    const previewMarkup = renderToStaticMarkup(
      <TownTerrain town={henesys} terrain={PREVIEW} fitToBox />
    )
    expect(cardMarkup).toContain('-scrim')
    expect(previewMarkup).not.toContain('-scrim')
    // 리사이즈 중에도 카드 전체를 빈 틈 없이 채우도록 SVG는 100% 크기와 preserveAspectRatio를 유지한다
    expect(cardMarkup).toContain('width="100%"')
    expect(cardMarkup).toContain('height="100%"')
    expect(cardMarkup).toContain('preserveAspectRatio="none"')
    expect(previewMarkup).toContain('preserveAspectRatio="xMidYMax slice"')
  })

  it('마을 하늘 CSS 바탕은 모든 마을에 그라데이션을 그리고 마을을 끄면 비운다', () => {
    expect(renderToStaticMarkup(<TownSky town={null} />)).toBe('')
    for (const town of TOWNS) {
      expect(renderToStaticMarkup(<TownSky town={town} />), town.id).toContain(
        'background:linear-gradient(180deg,'
      )
    }
  })

  it('마을마다 그림이 다르다', () => {
    const markups = TOWNS.map((town) =>
      renderToStaticMarkup(<TownTerrain town={town} terrain={CARD} />).replace(
        /id="[^"]+"|url\(#[^)]+\)/g,
        ''
      )
    )
    expect(new Set(markups).size).toBe(TOWNS.length)
  })
})
