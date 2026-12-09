import { describe, expect, it } from 'vitest'
import type { OcrLine, OcrWord } from '@shared/ocr'
import {
  buildDropItemDictionary,
  buildDropOnlyDictionary,
  correctItemName,
  parseLevelSuffixItemName,
  resolveAllowedDropItem
} from './dictionary'
import { filterSearchPlaceholderLines, stripSearchPlaceholderText } from './layout'
import {
  describeAuctionEnhancement,
  extractEquipmentEnhancement,
  filterSolErdaFragmentRows,
  findSolErdaPriceRowIndex,
  formatEnhancedItemName,
  isSolErdaFragmentRow,
  normalizeAuctionItemName,
  parseAuctionOcr,
  pickAuctionUnitPrice,
  type ParsedAuctionRow
} from './parseAuction'
import { parseBattleAnalysisOcr } from './parseBattleAnalysis'
import { parseHuntingStatusOcr } from './parseHuntingStatus'
import {
  findMiniErdaFragmentBounds,
  findWhiteCoreBounds,
  isDarkBackground,
  maskAuctionIconBox,
  transformOcrPixels
} from './preprocessImage'

function w(text: string, x: number, y: number, width = 40, height = 24): OcrWord {
  return { text, box: { x, y, width, height } }
}

describe('OCR preprocessing pixel transforms', () => {
  it('detects dark background and inverts white text to black-on-white', () => {
    // 4x4 dark canvas with 1px padding = inner 2x2 pixels are dark gray (30,30,30) except one white text pixel
    const width = 4
    const height = 4
    const data = new Uint8ClampedArray(width * height * 4).fill(255)
    const setPixel = (x: number, y: number, r: number, g: number, b: number): void => {
      const i = (y * width + x) * 4
      data[i] = r
      data[i + 1] = g
      data[i + 2] = b
      data[i + 3] = 255
    }
    setPixel(1, 1, 30, 30, 30)
    setPixel(2, 1, 30, 30, 30)
    setPixel(1, 2, 240, 240, 240)
    setPixel(2, 2, 30, 30, 30)

    expect(isDarkBackground(data, width, height, 1)).toBe(true)
    transformOcrPixels(data, width, height, 1, true, 'maxChannel', 1.5)

    // Background (30 -> inverted 225 -> stretched 255) becomes white; text (240 -> inverted 15 -> stretched 0) becomes black
    expect(data[(1 * width + 1) * 4]).toBe(255)
    expect(data[(2 * width + 1) * 4]).toBe(0)
  })

  it('masks bright left auction icon box without touching item text or cropped text-only rows', () => {
    const pad = 4
    const innerW = 240
    const innerH = 40
    const width = innerW + pad * 2
    const height = innerH + pad * 2
    const data = new Uint8ClampedArray(width * height * 4).fill(255)

    // Fill dark auction row background (48, 56, 64)
    for (let y = pad; y < height - pad; y++) {
      for (let x = pad; x < width - pad; x++) {
        const i = (y * width + x) * 4
        data[i] = 48
        data[i + 1] = 56
        data[i + 2] = 64
        data[i + 3] = 255
      }
    }

    // Bright left icon box at col 2..36 (35px wide), dark gap 37..47, white text at col 52..90
    for (let y = pad + 2; y < height - pad - 2; y++) {
      for (let col = 2; col <= 36; col++) {
        const i = (y * width + (pad + col)) * 4
        data[i] = 205
        data[i + 1] = 205
        data[i + 2] = 205
      }
    }
    for (let y = pad + 14; y <= pad + 24; y++) {
      for (let col = 52; col <= 90; col++) {
        const i = (y * width + (pad + col)) * 4
        data[i] = 245
        data[i + 1] = 245
        data[i + 2] = 245
      }
    }

    expect(maskAuctionIconBox(data, width, height, pad)).toBe(true)
    // Icon column masked to dark background; text column preserved
    expect(data[((pad + 10) * width + (pad + 15)) * 4]).toBe(48)
    expect(data[((pad + 18) * width + (pad + 65)) * 4]).toBe(245)

    // After icon is gone (simulating tightly cropped text), maskAuctionIconBox returns false
    expect(maskAuctionIconBox(data, width, height, pad)).toBe(false)
  })

  it('strips purple/blue aura in minChannel mode while keeping pure white digit cores black', () => {
    const width = 4
    const height = 3
    const data = new Uint8ClampedArray(width * height * 4).fill(255)
    const setPixel = (x: number, y: number, r: number, g: number, b: number): void => {
      const i = (y * width + x) * 4
      data[i] = r
      data[i + 1] = g
      data[i + 2] = b
      data[i + 3] = 255
    }
    // Inner 2x1: left pixel = purple gauge (100, 60, 255), right pixel = white digit core (255, 255, 255)
    setPixel(1, 1, 100, 60, 255)
    setPixel(2, 1, 255, 255, 255)

    transformOcrPixels(data, width, height, 1, true, 'minChannel', 2.2)

    expect(data[(1 * width + 1) * 4]).toBe(255)
    expect(data[(1 * width + 2) * 4]).toBe(0)
  })

  it('finds tight white digit-core bounds while ignoring purple aura and dark pixels', () => {
    const width = 10
    const height = 8
    const data = new Uint8ClampedArray(width * height * 4)
    const setPixel = (x: number, y: number, r: number, g: number, b: number): void => {
      const i = (y * width + x) * 4
      data[i] = r
      data[i + 1] = g
      data[i + 2] = b
      data[i + 3] = 255
    }
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        setPixel(x, y, 30, 30, 30)
      }
    }
    // Purple/blue glow around digits (min channel < 140)
    setPixel(2, 2, 120, 80, 255)
    setPixel(7, 5, 130, 110, 240)
    // White digit core (min channel >= 140) at x=3..6, y=3..4
    setPixel(3, 3, 255, 255, 255)
    setPixel(6, 4, 210, 220, 255)

    expect(findWhiteCoreBounds(data, width, height, 140)).toEqual({
      x: 3,
      y: 3,
      width: 4,
      height: 2
    })
  })

  it('locates Mini Sol Erda fragment pill across combined inventory layouts and skips plain meso screenshots', () => {
    type FillRectFn = (
      x0: number,
      y0: number,
      w: number,
      h: number,
      r: number,
      g: number,
      b: number
    ) => void

    const makeCanvas = (
      width: number,
      height: number
    ): { data: Uint8ClampedArray; fillRect: FillRectFn } => {
      const data = new Uint8ClampedArray(width * height * 4)
      const fillRect: FillRectFn = (x0, y0, w, h, r, g, b): void => {
        for (let y = y0; y < y0 + h; y++) {
          for (let x = x0; x < x0 + w; x++) {
            const i = (y * width + x) * 4
            data[i] = r
            data[i + 1] = g
            data[i + 2] = b
            data[i + 3] = 255
          }
        }
      }
      fillRect(0, 0, width, height, 35, 38, 42)
      return { data, fillRect }
    }

    const drawMiniErdaRow = (
      fillRect: FillRectFn,
      baseX: number,
      baseY: number
    ): { x: number; y: number; width: number; height: number } => {
      // Dark mini-window shell
      fillRect(baseX, baseY, 220, 40, 28, 28, 30)
      // Left gauge pill (`500/1000`): violet aura width 85, height 10
      fillRect(baseX + 12, baseY + 14, 85, 10, 120, 80, 250)
      fillRect(baseX + 16, baseY + 16, 75, 6, 245, 245, 255)
      // Right fragment pill (`90`): 54px dark gap, violet aura width 18, height 10 with white core
      const fragX = baseX + 12 + 85 + 54
      fillRect(fragX, baseY + 14, 18, 10, 120, 80, 250)
      fillRect(fragX + 3, baseY + 16, 12, 6, 250, 250, 255)
      return { x: fragX, y: baseY + 14, width: 18, height: 10 }
    }

    // 1) Inventory meso strip on top, Mini Sol Erda window at bottom-left
    const bottomLeft = makeCanvas(280, 190)
    bottomLeft.fillRect(20, 15, 230, 28, 238, 240, 244)
    const expectedLeft = drawMiniErdaRow(bottomLeft.fillRect, 2, 145)
    expect(findMiniErdaFragmentBounds(bottomLeft.data, 280, 190)).toEqual(expectedLeft)

    // 2) Inventory on left, Mini Sol Erda window at bottom-right
    const bottomRight = makeCanvas(560, 165)
    bottomRight.fillRect(15, 10, 260, 90, 238, 240, 244)
    const expectedRight = drawMiniErdaRow(bottomRight.fillRect, 336, 122)
    expect(findMiniErdaFragmentBounds(bottomRight.data, 560, 165)).toEqual(expectedRight)

    // 3) Pure inventory meso + MP screenshot without Mini Sol Erda returns null
    const mesoOnly = makeCanvas(300, 100)
    mesoOnly.fillRect(15, 10, 260, 28, 238, 240, 244)
    mesoOnly.fillRect(15, 48, 260, 28, 238, 240, 244)
    expect(findMiniErdaFragmentBounds(mesoOnly.data, 300, 100)).toBeNull()
  })
})

describe('Dictionary typo correction', () => {
  const dict = buildDropItemDictionary(['커스텀 반지'])

  it('fixes minor OCR typos using app drop dictionary', () => {
    expect(correctItemName('몽환의 별트', dict)).toMatchObject({
      name: '몽환의 벨트',
      corrected: true
    })
    expect(correctItemName('루즈 컨트롤 머신 마크', dict)).toMatchObject({
      name: '루즈 컨트롤 머신 마크',
      corrected: false
    })
  })

  it('preserves unknown cash/event item names without forcing wrong match', () => {
    expect(correctItemName('부티크 티켓', dict)).toMatchObject({
      name: '부티크 티켓',
      corrected: false
    })
  })

  it('restricts DropManagementPanel to registered or quick/boss drop items', () => {
    const registered = [{ id: 'user-1', name: '커스텀 반지' }]
    expect(resolveAllowedDropItem('커스텀 반지', registered)).toEqual({
      allowed: true,
      source: 'registered',
      id: 'user-1',
      name: '커스텀 반지'
    })
    expect(resolveAllowedDropItem('몽환의 벨트', registered)).toEqual({
      allowed: true,
      source: 'quick',
      id: 'catalog__몽환의 벨트',
      name: '몽환의 벨트'
    })
    expect(resolveAllowedDropItem('에스텔라 이어링', registered)).toEqual({
      allowed: true,
      source: 'quick',
      id: 'catalog__에스텔라 이어링',
      name: '에스텔라 이어링'
    })
    expect(resolveAllowedDropItem('부티크 티켓', registered)).toEqual({ allowed: false })
    expect(resolveAllowedDropItem('솔 에르다 조각', registered)).toEqual({ allowed: false })
    expect(buildDropOnlyDictionary(['커스텀 반지'])).not.toContain('솔 에르다 조각')
  })

  it('auto-maps Eternel armor pieces, Cursed Grimoires, and Mitra emblems to box targets', () => {
    const emptyRegistered: Array<{ id: string; name: string }> = []
    expect(resolveAllowedDropItem('에테르넬 나이트아머', emptyRegistered)).toEqual({
      allowed: true,
      source: 'quick',
      id: 'catalog__에테르넬 모자/상의/하의/견장 상자',
      name: '에테르넬 모자/상의/하의/견장 상자',
      mappedFrom: '에테르넬 나이트아머'
    })
    expect(resolveAllowedDropItem('에테르넬 파이렛글러브', emptyRegistered)).toEqual({
      allowed: true,
      source: 'quick',
      id: 'catalog__에테르넬 장갑/신발/망토 상자',
      name: '에테르넬 장갑/신발/망토 상자',
      mappedFrom: '에테르넬 파이렛글러브'
    })
    expect(resolveAllowedDropItem('에테르넬 메이지케이프', emptyRegistered)).toEqual({
      allowed: true,
      source: 'quick',
      id: 'catalog__에테르넬 장갑/신발/망토 상자',
      name: '에테르넬 장갑/신발/망토 상자',
      mappedFrom: '에테르넬 메이지케이프'
    })
    expect(resolveAllowedDropItem('저주받은 적의 마도서', emptyRegistered)).toEqual({
      allowed: true,
      source: 'quick',
      id: 'catalog__저주받은 마도서',
      name: '저주받은 마도서',
      mappedFrom: '저주받은 적의 마도서'
    })
    expect(resolveAllowedDropItem('미트라의 분노 : 전사', emptyRegistered)).toEqual({
      allowed: true,
      source: 'quick',
      id: 'catalog__미트라의 분노',
      name: '미트라의 분노',
      mappedFrom: '미트라의 분노 : 전사'
    })
    expect(resolveAllowedDropItem('미트라의 분노 전사', emptyRegistered)).toEqual({
      allowed: true,
      source: 'quick',
      id: 'catalog__미트라의 분노',
      name: '미트라의 분노',
      mappedFrom: '미트라의 분노 : 전사'
    })

    // Prefers user-registered target box/alias when available
    const withRegisteredAlias = [{ id: 'box-1', name: '저주받은 마도서 선택 상자' }]
    expect(resolveAllowedDropItem('저주받은 청의 마도서', withRegisteredAlias)).toEqual({
      allowed: true,
      source: 'registered',
      id: 'box-1',
      name: '저주받은 마도서 선택 상자',
      mappedFrom: '저주받은 청의 마도서'
    })

    // Prefers directly registered exact variant without mapping
    const withDirectVariant = [{ id: 'armor-1', name: '에테르넬 나이트아머' }]
    expect(resolveAllowedDropItem('에테르넬 나이트아머', withDirectVariant)).toEqual({
      allowed: true,
      source: 'registered',
      id: 'armor-1',
      name: '에테르넬 나이트아머'
    })

    // Includes all 44 variants in drop dictionary for OCR typo correction
    const dropDict = buildDropOnlyDictionary([])
    expect(correctItemName('에테르넬 나이트아미', dropDict)).toMatchObject({
      name: '에테르넬 나이트아머',
      corrected: true
    })
    expect(correctItemName('저주받은 적의 마도사', dropDict)).toMatchObject({
      name: '저주받은 적의 마도서',
      corrected: true
    })
  })

  it('resolves level-less special skill rings against registered and catalog LvN items', () => {
    expect(parseLevelSuffixItemName('리스트레인트 링 Lv4')).toEqual({
      baseName: '리스트레인트 링',
      level: 4,
      levelLabel: 'Lv4'
    })
    expect(parseLevelSuffixItemName('웨폰퍼프 - D링 Lv.3')).toEqual({
      baseName: '웨폰퍼프 - D링',
      level: 3,
      levelLabel: 'Lv3'
    })
    expect(parseLevelSuffixItemName('몽환의 벨트')).toBeNull()

    // Base ring names are added to dictionary for exact & typo matching
    const dropDict = buildDropOnlyDictionary(['웨폰퍼프 - D링 Lv4'])
    expect(correctItemName('리스트레인트 링', dropDict)).toMatchObject({
      name: '리스트레인트 링',
      corrected: false
    })
    expect(correctItemName('리스트레인트 림', dropDict)).toMatchObject({
      name: '리스트레인트 링',
      corrected: true
    })
    expect(correctItemName('컨티뉴어스 림', dropDict)).toMatchObject({
      name: '컨티뉴어스 링',
      corrected: true
    })
    expect(correctItemName('웨폰퍼프 - D링', dropDict)).toMatchObject({
      name: '웨폰퍼프 - D링',
      corrected: false
    })

    // Single quick-catalog Lv4 candidate resolves automatically without candidate picker
    expect(resolveAllowedDropItem('리스트레인트 링', [])).toEqual({
      allowed: true,
      source: 'quick',
      id: 'catalog__리스트레인트 링 Lv4',
      name: '리스트레인트 링 Lv4'
    })
    expect(resolveAllowedDropItem('컨티뉴어스 링', [])).toEqual({
      allowed: true,
      source: 'quick',
      id: 'catalog__컨티뉴어스 링 Lv4',
      name: '컨티뉴어스 링 Lv4'
    })

    // Registered Lv4 (even with dot notation) deduplicates against quick catalog Lv4
    expect(
      resolveAllowedDropItem('리스트레인트 링', [{ id: 'r4', name: '리스트레인트 링 Lv.4' }])
    ).toEqual({
      allowed: true,
      source: 'registered',
      id: 'r4',
      name: '리스트레인트 링 Lv.4'
    })

    // Multiple registered levels: default Lv4, sorted candidates, overridable by preferredCandidate
    const multiRegistered = [
      { id: 'r5', name: '리스트레인트 링 Lv5' },
      { id: 'r3', name: '리스트레인트 링 Lv3' },
      { id: 'r4', name: '리스트레인트 링 Lv4' }
    ]
    const multiDefault = resolveAllowedDropItem('리스트레인트 링', multiRegistered)
    expect(multiDefault).toEqual({
      allowed: true,
      source: 'registered',
      id: 'r4',
      name: '리스트레인트 링 Lv4',
      candidates: [
        { source: 'registered', id: 'r3', name: '리스트레인트 링 Lv3', levelLabel: 'Lv3' },
        { source: 'registered', id: 'r4', name: '리스트레인트 링 Lv4', levelLabel: 'Lv4' },
        { source: 'registered', id: 'r5', name: '리스트레인트 링 Lv5', levelLabel: 'Lv5' }
      ]
    })
    expect(
      resolveAllowedDropItem('리스트레인트 링', multiRegistered, '리스트레인트 링 Lv3')
    ).toMatchObject({
      allowed: true,
      source: 'registered',
      id: 'r3',
      name: '리스트레인트 링 Lv3'
    })
    // Stale preferred candidate falls back safely to default
    expect(
      resolveAllowedDropItem('리스트레인트 링', multiRegistered, '리스트레인트 링 Lv2')
    ).toMatchObject({
      allowed: true,
      id: 'r4',
      name: '리스트레인트 링 Lv4'
    })

    // Registered Lv3 only prefers registered Lv3 while offering quick catalog Lv4
    expect(
      resolveAllowedDropItem('리스트레인트 링', [{ id: 'r3', name: '리스트레인트 링 Lv3' }])
    ).toEqual({
      allowed: true,
      source: 'registered',
      id: 'r3',
      name: '리스트레인트 링 Lv3',
      candidates: [
        { source: 'registered', id: 'r3', name: '리스트레인트 링 Lv3', levelLabel: 'Lv3' },
        {
          source: 'quick',
          id: 'catalog__리스트레인트 링 Lv4',
          name: '리스트레인트 링 Lv4',
          levelLabel: 'Lv4'
        }
      ]
    })

    // Custom registered non-catalog ring resolves automatically
    expect(
      resolveAllowedDropItem('웨폰퍼프 - D링', [{ id: 'w4', name: '웨폰퍼프 - D링 Lv4' }])
    ).toEqual({
      allowed: true,
      source: 'registered',
      id: 'w4',
      name: '웨폰퍼프 - D링 Lv4'
    })

    // Direct level-less registration takes exact priority
    expect(
      resolveAllowedDropItem('리스트레인트 링', [
        { id: 'r-plain', name: '리스트레인트 링' },
        { id: 'r4', name: '리스트레인트 링 Lv4' }
      ])
    ).toEqual({
      allowed: true,
      source: 'registered',
      id: 'r-plain',
      name: '리스트레인트 링'
    })

    // Explicit unregistered Lv3 text does not mis-resolve to Lv4
    expect(resolveAllowedDropItem('리스트레인트 링 Lv3', [])).toEqual({ allowed: false })
  })
})

describe('parseAuctionOcr (real screenshot #1 fixture)', () => {
  const dict = buildDropItemDictionary([])

  it('parses item name, quantity, total, per-unit, trade type, date, and ignores icon noise', () => {
    const lines: OcrLine[] = [
      { text: 'Ⅳ최아(특 : ;', words: [w('Ⅳ최아(특', 65, 105, 70), w(':', 142, 106, 8)] },
      { text: '45', words: [w('45', 43, 140, 22)] },
      { text: '부티크 티켓', words: [w('부티크', 217, 54, 90), w('티켓', 334, 54, 65)] },
      { text: '45개', words: [w('45개', 216, 124, 55)] },
      {
        text: '20역 2499만 9955',
        words: [w('20역', 1271, 54, 70), w('2499만', 1360, 54, 100), w('9955', 1493, 57, 75)]
      },
      {
        text: '개당 4499만 9999',
        words: [w('개당', 1273, 124, 65), w('4499만', 1351, 123, 100), w('9999', 1486, 127, 75)]
      },
      {
        text: '0 구매 완료',
        words: [w('0', 2005, 54, 20), w('구매', 2063, 55, 65), w('완료', 2144, 55, 65)]
      },
      { text: '2026•11-27', words: [w('2026•11-27', 2064, 127, 140)] },
      {
        text: '0 물품 수령',
        words: [w('0', 2586, 54, 20), w('물품', 2647, 55, 65), w('수령', 2726, 55, 65)]
      },
      { text: '2026-11•27', words: [w('2026-11•27', 2646, 127, 140)] }
    ]

    const rows = parseAuctionOcr(lines, dict)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      itemName: '부티크 티켓',
      nameCorrected: false,
      quantity: 45,
      totalPrice: 2_024_999_955,
      unitPrice: 44_999_999,
      tradeType: 'buy',
      date: '2026-11-27',
      priceCrossChecked: true
    })
  })

  it('handles multiple auction rows and corrects boss drop typos', () => {
    const lines: OcrLine[] = [
      { text: '몽환의 별트', words: [w('몽환의', 200, 50), w('별트', 270, 50)] },
      { text: '19역 5000만', words: [w('19역', 1000, 50), w('5000만', 1060, 50)] },
      { text: '판매 완료', words: [w('판매', 1500, 50), w('완료', 1560, 50)] },
      { text: '1개', words: [w('1개', 200, 100)] },
      { text: '2026-11-26', words: [w('2026-11-26', 1500, 100)] },
      {
        text: '솔 에르다 조각',
        words: [w('솔', 200, 220), w('에르다', 230, 220), w('조각', 290, 220)]
      },
      { text: '4억 5000만', words: [w('4억', 1000, 220), w('5000만', 1050, 220)] },
      { text: '판매 완료', words: [w('판매', 1500, 220), w('완료', 1560, 220)] },
      { text: '100개', words: [w('100개', 200, 270)] },
      { text: '개당 450만', words: [w('개당', 1000, 270), w('450만', 1060, 270)] },
      { text: '2026-11-27', words: [w('2026-11-27', 1500, 270)] }
    ]

    const rows = parseAuctionOcr(lines, dict)
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({
      itemName: '몽환의 벨트',
      nameCorrected: true,
      quantity: 1,
      totalPrice: 1_950_000_000,
      tradeType: 'sell',
      date: '2026-11-26'
    })
    expect(rows[1]).toMatchObject({
      itemName: '솔 에르다 조각',
      quantity: 100,
      unitPrice: 4_500_000,
      totalPrice: 450_000_000,
      tradeType: 'sell',
      priceCrossChecked: true
    })
  })

  it('parses single-row sell settlement with 대금 수령 and ignores 보관만료 date', () => {
    const lines: OcrLine[] = [
      {
        text: '에테르낼 나이트아머',
        words: [w('에테르낼', 201, 82, 126, 34), w('나이트아머', 339, 81, 156, 36)]
      },
      {
        text: '0 899만 9999',
        words: [w('0', 1104, 78, 39, 41), w('899만', 1157, 82, 91, 33), w('9999', 1259, 84, 79, 30)]
      },
      {
        text: '0 2026-11-27',
        words: [w('0', 1887, 50, 36, 36), w('2026-11-27', 1940, 52, 188, 29)]
      },
      { text: '대금 수령', words: [w('대금', 2659, 83, 56, 31), w('수령', 2726, 83, 56, 32)] },
      {
        text: '보관만료 2027-11•26',
        words: [w('보관만료', 1935, 115, 125, 32), w('2027-11•26', 2072, 116, 182, 29)]
      }
    ]

    const rows = parseAuctionOcr(lines, dict)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      itemName: '에테르넬 나이트아머',
      nameCorrected: true,
      quantity: 1,
      totalPrice: 8_999_999,
      tradeType: 'sell',
      date: '2026-11-27'
    })
  })

  it('parses multi-quantity buy settlement with 물품 수령 and corrects 솔 에르다 조각', () => {
    const lines: OcrLine[] = [
      { text: '물품 수령', words: [w('물품', 2661, 88, 57, 30), w('수령', 2728, 87, 56, 32)] },
      { text: '3', words: [w('3', 43, 132, 16, 28)] },
      {
        text: '졸 에르다 조각',
        words: [w('졸', 202, 54, 29, 33), w('에르다', 243, 53, 95, 34), w('조각', 348, 53, 64, 34)]
      },
      { text: '3개', words: [w('3개', 201, 119, 48, 31)] },
      {
        text: '0 1943만 3331',
        words: [
          w('0', 1104, 50, 40, 41),
          w('1943만', 1159, 53, 111, 34),
          w('3331', 1280, 56, 79, 30)
        ]
      },
      {
        text: '개당 647만 7777',
        words: [
          w('개당', 1159, 118, 61, 33),
          w('647만', 1232, 118, 92, 33),
          w('7777', 1334, 121, 81, 28)
        ]
      },
      {
        text: '4) 2026-11•27',
        words: [w('4)', 1888, 54, 37, 36), w('2026-11•27', 1941, 57, 188, 29)]
      },
      {
        text: '보관만료 2027-11-26',
        words: [w('보관만료', 1937, 118, 125, 33), w('2027-11-26', 2074, 121, 181, 28)]
      }
    ]

    const rows = parseAuctionOcr(lines, dict)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      itemName: '솔 에르다 조각',
      nameCorrected: true,
      quantity: 3,
      totalPrice: 19_433_331,
      unitPrice: 6_477_777,
      tradeType: 'buy',
      date: '2026-11-27',
      priceCrossChecked: true
    })
  })

  it('parses mixed 2-row trade history screenshot (2-line buy + centered 1-line sell)', () => {
    const lines: OcrLine[] = [
      { text: '3', words: [w('3', 39, 128, 16, 27)] },
      {
        text: '솔 에르다 조각',
        words: [w('솔', 197, 50, 30, 34), w('에르다', 238, 49, 96, 35), w('조각', 344, 50, 64, 34)]
      },
      { text: '3개', words: [w('3개', 197, 114, 48, 33)] },
      {
        text: '에테르녶 나이트아머',
        words: [w('에테르녶', 197, 259, 126, 34), w('나이트아머', 334, 258, 157, 35)]
      },
      {
        text: '01943만 3331',
        words: [w('01943만', 1109, 47, 166, 40), w('3331', 1285, 52, 79, 30)]
      },
      {
        text: '개당 647만 7777',
        words: [
          w('개당', 1164, 115, 61, 32),
          w('647만', 1237, 114, 92, 33),
          w('7777', 1340, 116, 81, 29)
        ]
      },
      {
        text: '0 899만 9999',
        words: [
          w('0', 1109, 254, 40, 41),
          w('899만', 1163, 259, 91, 33),
          w('9999', 1265, 261, 79, 29)
        ]
      },
      {
        text: '0 구매 완료',
        words: [w('0', 1836, 49, 37, 37), w('구매', 1890, 50, 61, 34), w('완료', 1965, 50, 61, 33)]
      },
      { text: '2026-11•27', words: [w('2026-11•27', 1890, 116, 182, 29)] },
      {
        text: '0 판매 완료',
        words: [
          w('0', 1836, 226, 37, 37),
          w('판매', 1890, 227, 61, 33),
          w('완료', 1965, 227, 61, 33)
        ]
      },
      { text: '2026•11-27', words: [w('2026•11-27', 1890, 293, 182, 28)] },
      {
        text: '0 물품 수령',
        words: [w('0', 2369, 49, 37, 37), w('물품', 2424, 51, 61, 32), w('수령', 2497, 50, 60, 34)]
      },
      { text: '2026•11-27', words: [w('2026•11-27', 2423, 116, 181, 29)] },
      {
        text: '0 대금 수령',
        words: [
          w('0', 2369, 226, 37, 37),
          w('대금', 2424, 227, 61, 33),
          w('수령', 2497, 227, 60, 33)
        ]
      },
      { text: '2026•11-27', words: [w('2026•11-27', 2423, 293, 181, 28)] }
    ]

    const rows = parseAuctionOcr(lines, dict)
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({
      itemName: '솔 에르다 조각',
      nameCorrected: false,
      quantity: 3,
      totalPrice: 19_433_331,
      unitPrice: 6_477_777,
      tradeType: 'buy',
      date: '2026-11-27',
      priceCrossChecked: true
    })
    expect(rows[1]).toMatchObject({
      itemName: '에테르넬 나이트아머',
      nameCorrected: true,
      quantity: 1,
      totalPrice: 8_999_999,
      tradeType: 'sell',
      date: '2026-11-27'
    })
  })

  it('infers exact integer quantity from total and unit price when N개 is omitted', () => {
    const lines: OcrLine[] = [
      {
        text: '솔 에르다 조각',
        words: [w('솔', 200, 50, 30, 34), w('에르다', 240, 50, 95, 34), w('조각', 345, 50, 64, 34)]
      },
      {
        text: '1943만 3331',
        words: [w('1943만', 1159, 53, 111, 34), w('3331', 1280, 56, 79, 30)]
      },
      {
        text: '개당 647만 7777',
        words: [
          w('개당', 1159, 118, 61, 33),
          w('647만', 1232, 118, 92, 33),
          w('7777', 1334, 121, 81, 28)
        ]
      },
      { text: '물품 수령', words: [w('물품', 2661, 88, 57, 30), w('수령', 2728, 87, 56, 32)] }
    ]

    const rows = parseAuctionOcr(lines, dict)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      itemName: '솔 에르다 조각',
      quantity: 3,
      totalPrice: 19_433_331,
      unitPrice: 6_477_777,
      tradeType: 'buy',
      priceCrossChecked: true
    })
  })

  it('parses 3-row mixed history screenshot (buy fragment + single-line sell armor + buy ticket)', () => {
    const lines: OcrLine[] = [
      {
        text: '졸 에르다 조각',
        words: [w('졸', 197, 52, 30, 34), w('에르다', 238, 51, 96, 35), w('조각', 343, 51, 65, 35)]
      },
      { text: '3개', words: [w('3개', 197, 116, 48, 33)] },
      {
        text: '에테르낼 나이트아머',
        words: [w('에테르낼', 197, 261, 126, 34), w('나이트아머', 334, 260, 157, 35)]
      },
      {
        text: '부티크 티켓',
        words: [w('부티크', 197, 405, 94, 34), w('티켓', 303, 405, 62, 34)]
      },
      { text: '45개', words: [w('45개', 196, 468, 68, 34)] },
      {
        text: '01943만 3331',
        words: [w('01943만', 1109, 49, 166, 40), w('3331', 1285, 55, 80, 29)]
      },
      {
        text: '개당 647만 7777',
        words: [
          w('개당', 1164, 117, 61, 33),
          w('647만', 1237, 115, 92, 35),
          w('7777', 1340, 119, 81, 28)
        ]
      },
      {
        text: '0 899만 9999',
        words: [
          w('0', 1109, 256, 40, 41),
          w('899만', 1163, 260, 91, 34),
          w('9999', 1265, 263, 79, 30)
        ]
      },
      {
        text: '0 20억 2499만 9955',
        words: [
          w('0', 1109, 401, 41, 41),
          w('20억', 1163, 404, 69, 35),
          w('2499만', 1245, 405, 112, 33),
          w('9955', 1367, 407, 79, 29)
        ]
      },
      {
        text: '개당 4499만 9999',
        words: [
          w('개당', 1164, 468, 62, 34),
          w('4499만', 1236, 468, 114, 34),
          w('9999', 1360, 471, 81, 28)
        ]
      },
      {
        text: '0 구매 완료',
        words: [w('0', 1836, 51, 37, 38), w('구매', 1890, 52, 61, 34), w('완료', 1964, 53, 62, 32)]
      },
      { text: '2026-11-27', words: [w('2026-11-27', 1890, 118, 182, 29)] },
      {
        text: '0 판매 완료',
        words: [
          w('0', 1836, 229, 37, 36),
          w('판매', 1890, 229, 61, 33),
          w('완료', 1965, 229, 61, 33)
        ]
      },
      { text: '2026•11-27', words: [w('2026•11-27', 1890, 295, 182, 28)] },
      {
        text: '0 구매 완료',
        words: [
          w('0', 1836, 403, 37, 38),
          w('구매', 1890, 405, 61, 34),
          w('완료', 1964, 405, 62, 33)
        ]
      },
      { text: '2026•11•27', words: [w('2026•11•27', 1890, 471, 182, 28)] },
      {
        text: '0 물품 수령',
        words: [w('0', 2369, 51, 37, 38), w('물품', 2424, 53, 61, 32), w('수령', 2497, 52, 60, 33)]
      },
      { text: '2026-11-27', words: [w('2026-11-27', 2423, 118, 182, 29)] },
      {
        text: '0 대금 수렁',
        words: [
          w('0', 2369, 229, 37, 36),
          w('대금', 2424, 229, 61, 33),
          w('수렁', 2497, 229, 60, 34)
        ]
      },
      { text: '2026•11-27', words: [w('2026•11-27', 2423, 295, 182, 28)] },
      {
        text: '0 물품 수령',
        words: [
          w('0', 2369, 403, 37, 38),
          w('물품', 2423, 405, 62, 33),
          w('수령', 2497, 405, 60, 34)
        ]
      }
    ]

    const rows = parseAuctionOcr(lines, dict)
    expect(rows).toHaveLength(3)
    expect(rows[0]).toMatchObject({
      itemName: '솔 에르다 조각',
      quantity: 3,
      totalPrice: 19_433_331,
      tradeType: 'buy'
    })
    expect(rows[1]).toMatchObject({
      itemName: '에테르넬 나이트아머',
      quantity: 1,
      totalPrice: 8_999_999,
      tradeType: 'sell',
      date: '2026-11-27'
    })
    expect(rows[2]).toMatchObject({
      itemName: '부티크 티켓',
      quantity: 45,
      totalPrice: 2_024_999_955,
      unitPrice: 44_999_999,
      tradeType: 'buy'
    })
  })

  it('never leaks 판매 완료 into itemName when item title is missing and handles 대금 수렁 typo', () => {
    const lines: OcrLine[] = [
      {
        text: '0 899만 9999',
        words: [
          w('0', 1109, 256, 40, 41),
          w('899만', 1163, 260, 91, 34),
          w('9999', 1265, 263, 79, 30)
        ]
      },
      {
        text: '0 판매 완료',
        words: [
          w('0', 1836, 229, 37, 36),
          w('판매', 1890, 229, 61, 33),
          w('완료', 1965, 229, 61, 33)
        ]
      },
      {
        text: '0 대금 수렁',
        words: [
          w('0', 2369, 229, 37, 36),
          w('대금', 2424, 229, 61, 33),
          w('수렁', 2497, 229, 60, 34)
        ]
      },
      { text: '2026-11-27', words: [w('2026-11-27', 1890, 295, 182, 28)] }
    ]

    const rows = parseAuctionOcr(lines, dict)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      itemName: '인식된 아이템',
      totalPrice: 8_999_999,
      tradeType: 'sell',
      date: '2026-11-27'
    })
  })

  it('ignores tooltip combat power delta lines (`전투력 증가량`) in pure tooltips and mixed screenshots', () => {
    const pureTooltip: OcrLine[] = [
      {
        text: '전투력 증가량 +1234만 5678',
        words: [
          w('전투력', 120, 40, 70, 28),
          w('증가량', 200, 40, 70, 28),
          w('+1234만', 310, 40, 110, 28),
          w('5678', 430, 40, 70, 28)
        ]
      },
      {
        text: '전투력 증가량 1234만 5678',
        words: [
          w('전투력', 120, 90, 70, 28),
          w('증가량', 200, 90, 70, 28),
          w('1234만', 310, 90, 100, 28),
          w('5678', 420, 90, 70, 28)
        ]
      }
    ]
    expect(parseAuctionOcr(pureTooltip, dict)).toEqual([])

    const mixedWithTooltip: OcrLine[] = [
      {
        text: '에테르넬 나이트아머',
        words: [w('에테르넬', 200, 80, 126, 34), w('나이트아머', 338, 80, 156, 36)]
      },
      {
        text: '899만 9999',
        words: [w('899만', 1157, 82, 91, 33), w('9999', 1259, 84, 79, 30)]
      },
      { text: '대금 수령', words: [w('대금', 2659, 83, 56, 31), w('수령', 2726, 83, 56, 32)] },
      {
        text: '전투력 증가량',
        words: [w('전투력', 420, 210, 70, 28), w('증가량', 500, 210, 70, 28)]
      },
      {
        text: '-567만 8900',
        words: [w('-567만', 440, 250, 95, 28), w('8900', 545, 250, 70, 28)]
      }
    ]
    const rows = parseAuctionOcr(mixedWithTooltip, dict)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      itemName: '에테르넬 나이트아머',
      totalPrice: 8_999_999,
      tradeType: 'sell'
    })
  })

  it('formats equipment scroll upgrade (+n) and starforce (★ n) as "아이템 이름 +n n성"', () => {
    const eternelGlovesListing: OcrLine[] = [
      {
        text: '에테르밀 나이트글러브 (+8) *17',
        words: [
          w('에테르밀', 251, 66, 150, 32),
          w('나이트글러브', 436, 66, 220, 32),
          w('(+8)', 707, 64, 90, 32),
          w('*17', 831, 72, 75, 28)
        ]
      },
      {
        text: '전투력 증가량 -1027만8771',
        words: [
          w('전투력', 251, 130, 100, 26),
          w('증가량', 360, 130, 100, 26),
          w('-1027만8771', 470, 130, 180, 26)
        ]
      },
      {
        text: '205억 0000만 0000',
        words: [
          w('205억', 1180, 92, 110, 30),
          w('0000만', 1300, 92, 110, 30),
          w('0000', 1420, 92, 85, 30)
        ]
      },
      {
        text: '구매하기',
        words: [w('구매하기', 2380, 90, 140, 34)]
      }
    ]

    const rows = parseAuctionOcr(eternelGlovesListing, dict)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      itemName: '에테르넬 나이트글러브 (+8) 17성',
      baseItemName: '에테르넬 나이트글러브',
      scrollUpgrade: 8,
      starforce: 17,
      totalPrice: 20_500_000_000,
      tradeType: 'buy',
      nameCorrected: true
    })
  })

  it('handles split star glyph + number and skips non-enhancement suffixes', () => {
    const splitStarListing: OcrLine[] = [
      {
        text: '에테르넬 나이트글러브 (+8) ★ 18',
        words: [
          w('에테르넬', 240, 60, 130, 30),
          w('나이트글러브', 380, 60, 190, 30),
          w('(+8)', 580, 60, 70, 30),
          w('★', 660, 62, 24, 24),
          w('18', 692, 62, 42, 26)
        ]
      },
      {
        text: '120억',
        words: [w('120억', 1100, 60, 110, 30)]
      },
      {
        text: '판매완료',
        words: [w('판매완료', 1500, 60, 110, 30)]
      }
    ]

    const rows = parseAuctionOcr(splitStarListing, dict)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      itemName: '에테르넬 나이트글러브 (+8) 18성',
      baseItemName: '에테르넬 나이트글러브',
      scrollUpgrade: 8,
      starforce: 18,
      totalPrice: 12_000_000_000,
      tradeType: 'sell'
    })
  })

  it('extracts scroll/starforce enhancements accurately and preserves non-enhancement suffixes', () => {
    expect(extractEquipmentEnhancement('에테르넬 나이트글러브 (+8) ★ 18')).toEqual({
      baseName: '에테르넬 나이트글러브',
      scrollUpgrade: 8,
      starforce: 18
    })
    expect(extractEquipmentEnhancement('에테르넬 나이트글러브 (+8) 18')).toEqual({
      baseName: '에테르넬 나이트글러브',
      scrollUpgrade: 8,
      starforce: 18
    })
    expect(extractEquipmentEnhancement('에테르넬 나이트글러브 (+8)')).toEqual({
      baseName: '에테르넬 나이트글러브',
      scrollUpgrade: 8,
      starforce: undefined
    })
    expect(extractEquipmentEnhancement('에테르넬 나이트글러브 ★ 22')).toEqual({
      baseName: '에테르넬 나이트글러브',
      starforce: 22
    })
    expect(extractEquipmentEnhancement('리스트레인트 링 Lv4')).toEqual({
      baseName: '리스트레인트 링 Lv4'
    })
    expect(extractEquipmentEnhancement('익셉셔널 해머 (벨트)')).toEqual({
      baseName: '익셉셔널 해머 (벨트)'
    })
    expect(extractEquipmentEnhancement('놀라운 긍정의 혼돈 주문서 60%')).toEqual({
      baseName: '놀라운 긍정의 혼돈 주문서 60%'
    })
    expect(formatEnhancedItemName('에테르넬 나이트글러브', 8, 18)).toBe(
      '에테르넬 나이트글러브 (+8) 18성'
    )
    expect(formatEnhancedItemName('에테르넬 나이트글러브', 8, undefined)).toBe(
      '에테르넬 나이트글러브 (+8)'
    )
    expect(formatEnhancedItemName('에테르넬 나이트글러브', undefined, 22)).toBe(
      '에테르넬 나이트글러브 22성'
    )
  })

  it('normalizes frequent set-item OCR misreads such as 업솔램스 -> 앱솔랩스', () => {
    expect(normalizeAuctionItemName('업솔램스 나이트글러브')).toBe('앱솔랩스 나이트글러브')
    expect(normalizeAuctionItemName('앱솔램스 나이트케이프')).toBe('앱솔랩스 나이트케이프')
    expect(normalizeAuctionItemName('업솔랩스 시프슈즈')).toBe('앱솔랩스 시프슈즈')
    expect(normalizeAuctionItemName('아케인세이드 아처글러브')).toBe('아케인셰이드 아처글러브')
    expect(normalizeAuctionItemName('앱솔랩스 나이트글러브')).toBe('앱솔랩스 나이트글러브')

    const absolListing: OcrLine[] = [
      {
        text: '업솔램스 나이트글러브 (+8) *17',
        words: [
          w('업솔램스', 240, 60, 140, 30),
          w('나이트글러브', 390, 60, 190, 30),
          w('(+8)', 590, 60, 70, 30),
          w('*17', 670, 62, 65, 26)
        ]
      },
      {
        text: '15억 0000만 0000',
        words: [w('15억', 1100, 60, 100, 30), w('0000만', 1210, 60, 100, 30)]
      },
      {
        text: '구매하기',
        words: [w('구매하기', 1500, 60, 110, 30)]
      }
    ]
    const rows = parseAuctionOcr(absolListing, dict)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      itemName: '앱솔랩스 나이트글러브 (+8) 17성',
      baseItemName: '앱솔랩스 나이트글러브',
      scrollUpgrade: 8,
      starforce: 17,
      totalPrice: 1_500_000_000,
      tradeType: 'buy',
      nameCorrected: true
    })
  })

  it('picks unit price and Sol Erda fragment rows accurately for price updates', () => {
    const stackRow = {
      itemName: '솔 에르다 조각',
      originalItemName: '솔 에르다 조각',
      nameCorrected: false,
      quantity: 100,
      unitPrice: 8_500_000,
      totalPrice: 850_000_000,
      priceCrossChecked: true
    }
    const singleRow = {
      itemName: '거대한 공포',
      originalItemName: '거대한 공포',
      nameCorrected: false,
      quantity: 1,
      totalPrice: 420_000_000,
      priceCrossChecked: false
    }
    const zeroRow = {
      itemName: '빈 줄',
      originalItemName: '빈 줄',
      nameCorrected: false,
      quantity: 1,
      totalPrice: 0,
      priceCrossChecked: false
    }

    expect(pickAuctionUnitPrice(stackRow)).toBe(8_500_000)
    expect(pickAuctionUnitPrice(singleRow)).toBe(420_000_000)
    expect(pickAuctionUnitPrice(zeroRow)).toBeUndefined()

    expect(findSolErdaPriceRowIndex([singleRow, stackRow])).toBe(1)
    // 솔 에르다 조각이 없으면 다른 아이템으로 대신하지 않는다
    expect(findSolErdaPriceRowIndex([zeroRow, singleRow])).toBe(-1)
    expect(findSolErdaPriceRowIndex([zeroRow])).toBe(-1)
  })

  it('솔 에르다 조각만 시세 줄로 인정한다 (솔 에르다·다른 조각·금액 없는 줄은 뺀다)', () => {
    const row = (itemName: string, unitPrice?: number): ParsedAuctionRow => ({
      itemName,
      baseItemName: itemName,
      originalItemName: itemName,
      nameCorrected: false,
      quantity: 1,
      ...(unitPrice !== undefined && { unitPrice, totalPrice: unitPrice }),
      priceCrossChecked: false
    })
    expect(isSolErdaFragmentRow(row('솔 에르다 조각'))).toBe(true)
    expect(isSolErdaFragmentRow(row('솔에르다조각'))).toBe(true)
    expect(isSolErdaFragmentRow(row('솔 에르다'))).toBe(false)
    expect(isSolErdaFragmentRow(row('경험치 조각'))).toBe(false)
    expect(isSolErdaFragmentRow(row('솔 에르다 조각 교환권'))).toBe(false)

    const rows = [
      row('솔 에르다', 2_000_000_000),
      row('솔 에르다 조각', 8_500_000),
      row('경험치 조각', 100_000),
      row('솔 에르다 조각'),
      row('솔 에르다 조각', 8_400_000)
    ]
    expect(filterSolErdaFragmentRows(rows).map((r) => r.unitPrice)).toEqual([8_500_000, 8_400_000])
  })

  it('OCR이 한 글자 틀린 이름은 사전 보정으로 솔 에르다 조각이 되고, 솔 에르다는 그대로 둔다', () => {
    const lines: OcrLine[] = [
      {
        text: '솔 에르다 조긱 850만',
        words: [w('솔', 40, 20), w('에르다', 70, 20), w('조긱', 130, 20), w('850만', 400, 20)]
      },
      { text: '솔 에르다 20억', words: [w('솔', 40, 80), w('에르다', 70, 80), w('20억', 400, 80)] }
    ]
    const parsed = parseAuctionOcr(lines, ['솔 에르다 조각'])
    expect(parsed.map((r) => r.baseItemName)).toEqual(['솔 에르다 조각', '솔 에르다'])
    expect(filterSolErdaFragmentRows(parsed).map((r) => pickAuctionUnitPrice(r))).toEqual([
      8_500_000
    ])
  })
})

describe('parseHuntingStatusOcr (real screenshots #2~#5 fixtures)', () => {
  it('screenshot #2: extracts meso and classifies MP separately without confusing fragments', () => {
    const lines: OcrLine[] = [
      { text: '7역', words: [w('7역', 500, 74)] },
      { text: '0', words: [w('0', 84, 173)] },
      { text: '1335만 157', words: [w('1335만', 606, 74), w('157', 796, 78)] },
      { text: '2094', words: [w('2094', 757, 179)] }
    ]
    const parsed = parseHuntingStatusOcr(lines, lines.map((l) => l.text).join('\n'))
    expect(parsed.meso).toBe(713_350_157)
    expect(parsed.maplePoints).toBe(2094)
    expect(parsed.solErdaFragments).toBeUndefined()
  })

  it('screenshot #3: extracts standalone meso line', () => {
    const lines: OcrLine[] = [
      {
        text: '7역 1335만 157',
        words: [w('7역', 358, 58), w('1335만', 463, 59), w('157', 653, 62)]
      }
    ]
    const parsed = parseHuntingStatusOcr(lines, '7역 1335만 157')
    expect(parsed.meso).toBe(713_350_157)
  })

  it('extracts Sol Erda fragments from empty and purple-filled mini Sol Erda UI', () => {
    const emptyLines: OcrLine[] = [
      { text: '0/1000', words: [w('0/1000', 120, 40)] },
      { text: '90', words: [w('90', 380, 40)] }
    ]
    expect(parseHuntingStatusOcr(emptyLines, '0/1000\n90')).toMatchObject({
      solErdaGauge: '0/1000',
      solErdaFragments: 90
    })

    const filledLines: OcrLine[] = [
      { text: "C500'/ 1000", words: [w("C500'/", 90, 40), w('1000', 160, 40)] },
      { text: '93', words: [w('93', 380, 40)] }
    ]
    expect(parseHuntingStatusOcr(filledLines, "C500'/ 1000\n93")).toMatchObject({
      solErdaGauge: '500/1000',
      solErdaFragments: 93
    })

    // Bilinear scaling can misread `/` as `7` (`C50071000`) or split `1 000`
    const slashAsSevenLines: OcrLine[] = [
      { text: 'C50071000', words: [w('C50071000', 90, 40)] },
      { text: '93', words: [w('93', 380, 40)] }
    ]
    expect(parseHuntingStatusOcr(slashAsSevenLines, 'C50071000\n93')).toMatchObject({
      solErdaGauge: '500/1000',
      solErdaFragments: 93
    })

    const spacedThousandLines: OcrLine[] = [
      { text: '0/ 1 000', words: [w('0/', 100, 40), w('1', 140, 40), w('000', 160, 40)] },
      { text: '90', words: [w('90', 380, 40)] }
    ]
    expect(parseHuntingStatusOcr(spacedThousandLines, '0/ 1 000\n90')).toMatchObject({
      solErdaGauge: '0/1000',
      solErdaFragments: 90
    })

    // Unrelated plain 1000 without `/` must not be treated as a mini gauge
    expect(
      parseHuntingStatusOcr([{ text: '1000', words: [w('1000', 100, 40)] }], '1000').solErdaGauge
    ).toBeUndefined()

    // Direct fragment-mode extraction from tight right-pill OCR (`93`) without needing `/1000`
    expect(
      parseHuntingStatusOcr([{ text: '93', words: [w('93', 40, 40)] }], '93', {
        expectTarget: 'fragment'
      })
    ).toMatchObject({
      solErdaFragments: 93
    })
  })

  it('screenshot #5: extracts Sol Erda fragment count from HEXA material window', () => {
    const lines: OcrLine[] = [
      { text: '보유 재료', words: [w('보유', 177, 22), w('재료', 219, 22)] },
      { text: '07 30', words: [w('07', 104, 134), w('30', 145, 134)] },
      { text: '90', words: [w('90', 290, 134)] }
    ]
    const parsed = parseHuntingStatusOcr(lines, '보유 재료\n07 30\n90')
    expect(parsed.solErdaFragments).toBe(90)
  })
})

describe('parseBattleAnalysisOcr (real screenshot #6 + damage units)', () => {
  it('screenshot #6: extracts duration with bullet separator and zero stats', () => {
    const lines: OcrLine[] = [
      { text: 'BATTLE STATISTICS', words: [w('BATTLE', 60, 77), w('STATISTICS', 254, 77)] },
      { text: '전투 시간', words: [w('전투', 97, 217), w('시간', 215, 217)] },
      { text: '00•00:03', words: [w('00•00:03', 558, 217)] },
      { text: '총합 대미지', words: [w('총합', 95, 298), w('대미지', 215, 301)] },
      { text: '0', words: [w('0', 739, 301)] },
      { text: '몬스터 처지', words: [w('몬스터', 95, 385), w('처지', 265, 385)] },
      { text: '0', words: [w('0', 739, 386)] }
    ]
    const parsed = parseBattleAnalysisOcr(lines, lines.map((l) => l.text).join('\n'))
    expect(parsed.elapsedSeconds).toBe(3)
    expect(parsed.totalDamage).toBe('0')
    expect(parsed.monsterKills).toBe(0)
  })

  it('extracts multi-unit boss damage and hunting meso from battle statistics', () => {
    const lines: OcrLine[] = [
      { text: '전투 시간', words: [w('전투', 40, 60), w('시간', 90, 60)] },
      { text: '00:12:45', words: [w('00:12:45', 300, 60)] },
      { text: '총합 데미지', words: [w('총합', 40, 100), w('데미지', 90, 100)] },
      {
        text: '1경 2345조 6789억 1234만',
        words: [
          w('1경', 240, 100),
          w('2345조', 290, 100),
          w('6789억', 360, 100),
          w('1234만', 430, 100)
        ]
      },
      { text: '획득 메소', words: [w('획득', 40, 140), w('메소', 90, 140)] },
      { text: '1역 2500만', words: [w('1역', 280, 140), w('2500만', 330, 140)] }
    ]
    const parsed = parseBattleAnalysisOcr(lines, '')
    expect(parsed.elapsedSeconds).toBe(12 * 60 + 45)
    expect(parsed.totalDamage).toBe('12345678912340000')
    expect(parsed.mesoEarned).toBe(125_000_000)
  })
})

describe('Search bar placeholder filtering', () => {
  it('strips `검색할 내용을 입력해주세요` and OCR variants while preserving normal text', () => {
    expect(stripSearchPlaceholderText('검색할 내용을 입력해주세요')).toBe('')
    expect(stripSearchPlaceholderText("검색큳' 내용을 입력t개주세도")).toBe('')
    expect(stripSearchPlaceholderText('1852만 7000\n검색일 내용을 입력해주세')).toBe('1852만 7000')
    expect(stripSearchPlaceholderText('1852만 7000 검색일 내용을 입력해주세')).toBe('1852만 7000')
    expect(stripSearchPlaceholderText('에테르넬 나이트글러브')).toBe('에테르넬 나이트글러브')

    const mixedLines: OcrLine[] = [
      {
        text: '1852만 7000 검색일 내용을 입력해주세',
        words: [
          w('1852만', 100, 20),
          w('7000', 170, 20),
          w('검색일', 230, 20),
          w('내용을', 300, 20),
          w('입력해주세', 370, 20)
        ]
      },
      {
        text: "검색큳' 내용을 입력t개주세도",
        words: [w("검색큳'", 100, 60), w('내용을', 170, 60), w('입력t개주세도', 240, 60)]
      }
    ]
    const cleaned = filterSearchPlaceholderLines(mixedLines)
    expect(cleaned).toHaveLength(1)
    expect(cleaned[0].text).toBe('1852만 7000')
    expect(cleaned[0].words.map((word) => word.text)).toEqual(['1852만', '7000'])
  })

  it('prevents search placeholder from being parsed as auction item or hunting raw text', () => {
    const dict = buildDropItemDictionary([])
    const auctionWithSearch: OcrLine[] = [
      { text: '1852만 7000', words: [w('1852만', 900, 20), w('7000', 970, 20)] },
      {
        text: '검색할 내용을 입력해주세요',
        words: [w('검색할', 200, 60), w('내용을', 260, 60), w('입력해주세요', 320, 60)]
      }
    ]
    const auctionRows = parseAuctionOcr(auctionWithSearch, dict)
    expect(auctionRows).toHaveLength(1)
    expect(auctionRows[0].itemName).toBe('인식된 아이템')

    const onlySearch: OcrLine[] = [
      {
        text: '검색할 내용을 입력해주세요',
        words: [w('검색할', 200, 60), w('내용을', 260, 60), w('입력해주세요', 320, 60)]
      }
    ]
    expect(parseAuctionOcr(onlySearch, dict)).toEqual([])

    const huntingWithSearch: OcrLine[] = [
      { text: '1852만 7000', words: [w('1852만', 100, 20), w('7000', 170, 20)] },
      {
        text: "검색큳' 내용을 입력배주세",
        words: [w("검색큳'", 100, 60), w('내용을', 170, 60), w('입력배주세', 240, 60)]
      }
    ]
    const parsedHunting = parseHuntingStatusOcr(
      huntingWithSearch,
      "1852만 7000\n검색큳' 내용을 입력배주세"
    )
    expect(parsedHunting.meso).toBe(18_527_000)
    expect(parsedHunting.rawText).toBe('1852만 7000')
  })
})

describe('노작 여부 (시세 스샷 주의)', () => {
  it('주문서 강화 수치·스타포스가 있으면 노작이 아니다', () => {
    expect(describeAuctionEnhancement({ scrollUpgrade: 6, starforce: 18 })).toBe('+6 · 18성')
    expect(describeAuctionEnhancement({ starforce: 22 })).toBe('22성')
    expect(describeAuctionEnhancement({ scrollUpgrade: 0 })).toBe('+0')
    expect(describeAuctionEnhancement({})).toBeNull()
  })
})
