import { describe, expect, it } from 'vitest'
import type { LedgerPreset } from '@shared/types'
import {
  LEDGER_PRESET_MAX_COUNT,
  LEDGER_PRESET_MAX_QUANTITY,
  LEDGER_PRESET_MIN_QUANTITY,
  LEDGER_PRESET_NAME_MAX_LENGTH,
  clampLedgerPresetQuantity,
  ledgerPresetNameError,
  normalizeLedgerPresets,
  parseLedgerPresetQuantityInput,
  resolveLedgerPresetTotalAmount,
  withAddedLedgerPreset,
  withRemovedLedgerPreset,
  withReplacedPresetCategory,
  withUpdatedLedgerPreset
} from './ledgerPresets'

const preset = (overrides: Partial<LedgerPreset> = {}): LedgerPreset => ({
  id: 'preset-1',
  name: '에픽 던전 보너스',
  type: 'income',
  category: '사냥',
  amount: 30_000_000,
  description: '하이마운틴',
  characterId: 'char-1',
  ...overrides
})

describe('normalizeLedgerPresets', () => {
  it('잘못된 항목과 중복 ID를 걸러 내고 레거시 카테고리 및 최대 개수(20)를 정리한다', () => {
    expect(normalizeLedgerPresets(null)).toEqual([])

    const raw = [
      { id: ' ', name: '빈 ID', type: 'income', category: '사냥', amount: 100 },
      { id: 'bad-type', name: '잘못된 구분', type: 'other', category: '사냥', amount: 100 },
      { id: 'neg', name: '음수', type: 'expense', category: '기타', amount: -1 },
      {
        id: 'p1',
        name: '  스킬코어 강화분  ',
        type: 'expense',
        category: '스킬코어 강화',
        amount: 6_500_000.9,
        description: '  메모  ',
        characterId: '  '
      },
      { id: 'p1', name: '중복 ID', type: 'income', category: '사냥', amount: 500 },
      { id: 'p2', name: '가'.repeat(30), type: 'income', category: '기타 수입', amount: 0 }
    ]

    const normalized = normalizeLedgerPresets(raw)
    expect(normalized).toEqual([
      {
        id: 'p1',
        name: '스킬코어 강화분',
        type: 'expense',
        category: '솔 에르다 조각 구매',
        amount: 6_500_000,
        description: '메모'
      },
      {
        id: 'p2',
        name: '가'.repeat(LEDGER_PRESET_NAME_MAX_LENGTH),
        type: 'income',
        category: '기타',
        amount: 0
      }
    ])

    const tooMany = Array.from({ length: 25 }, (_, i) =>
      preset({ id: `id-${i}`, name: `항목${i}` })
    )
    expect(normalizeLedgerPresets(tooMany)).toHaveLength(LEDGER_PRESET_MAX_COUNT)
  })
})

describe('ledgerPresetNameError', () => {
  const existing = [preset({ id: 'p1', name: '길드 도핑' })]

  it('빈 값·길이 초과·중복 이름을 막고 자기 자신 수정은 허용한다', () => {
    expect(ledgerPresetNameError('   ', existing)).toBe('이름을 입력하세요')
    expect(ledgerPresetNameError('가'.repeat(LEDGER_PRESET_NAME_MAX_LENGTH + 1), existing)).toBe(
      `${LEDGER_PRESET_NAME_MAX_LENGTH}자까지`
    )
    expect(ledgerPresetNameError(' 길드 도핑 ', existing)).toBe('이미 있는 이름')
    expect(ledgerPresetNameError('길드 도핑', existing, 'p1')).toBeNull()
    expect(ledgerPresetNameError('도핑 구매', existing)).toBeNull()
  })
})

describe('프리셋 추가·수정·삭제·카테고리 교체', () => {
  it('추가·수정·삭제가 불변 배열을 반환하고 무효 시 원본 참조를 유지한다', () => {
    const base = [preset()]
    expect(withAddedLedgerPreset(base, preset({ id: 'p2', name: '에픽 던전 보너스' }))).toBe(base)
    expect(withAddedLedgerPreset(base, preset({ id: 'preset-1', name: '중복ID' }))).toBe(base)

    const added = withAddedLedgerPreset(
      base,
      preset({ id: 'preset-2', name: ' 도핑 구매 ', type: 'expense', category: '기타', amount: 0 })
    )
    expect(added).toHaveLength(2)
    expect(added[1]).toEqual({
      id: 'preset-2',
      name: '도핑 구매',
      type: 'expense',
      category: '기타',
      amount: 0,
      description: '하이마운틴',
      characterId: 'char-1'
    })

    const updated = withUpdatedLedgerPreset(added, 'preset-2', {
      name: '물약 구매',
      type: 'expense',
      category: '기타',
      amount: 2_000_000
    })
    expect(updated[1]).toEqual({
      id: 'preset-2',
      name: '물약 구매',
      type: 'expense',
      category: '기타',
      amount: 2_000_000
    })
    expect(withUpdatedLedgerPreset(updated, 'missing', { ...updated[1] })).toBe(updated)

    expect(withRemovedLedgerPreset(updated, 'missing')).toBe(updated)
    expect(withRemovedLedgerPreset(updated, 'preset-2')).toEqual(base)
  })

  it('카테고리 교체는 해당 구분·카테고리만 바꾸고 바뀐 항목이 없으면 원본 참조를 유지한다', () => {
    const items = [
      preset({ id: '1', type: 'income', category: '커스텀' }),
      preset({ id: '2', type: 'expense', category: '커스텀' })
    ]
    const untouched = withReplacedPresetCategory(items, 'income', '없는이름', '기타')
    expect(untouched).toBe(items)

    const replaced = withReplacedPresetCategory(items, 'expense', '커스텀', '기타')
    expect(replaced).toEqual([items[0], { ...items[1], category: '기타' }])
  })
})

describe('프리셋 등록 개수 계산', () => {
  it('개수를 1~999 범위로 보정하고 무효 입력은 null을 반환한다', () => {
    expect(clampLedgerPresetQuantity(NaN)).toBe(LEDGER_PRESET_MIN_QUANTITY)
    expect(clampLedgerPresetQuantity(0)).toBe(LEDGER_PRESET_MIN_QUANTITY)
    expect(clampLedgerPresetQuantity(3.8)).toBe(3)
    expect(clampLedgerPresetQuantity(1500)).toBe(LEDGER_PRESET_MAX_QUANTITY)

    expect(parseLedgerPresetQuantityInput('')).toBeNull()
    expect(parseLedgerPresetQuantityInput('0')).toBeNull()
    expect(parseLedgerPresetQuantityInput('abc')).toBeNull()
    expect(parseLedgerPresetQuantityInput('05')).toBe(5)
    expect(parseLedgerPresetQuantityInput('1200')).toBe(LEDGER_PRESET_MAX_QUANTITY)
  })

  it('단가와 개수로 총액을 계산하고 안전 정수 범위 초과는 0을 반환한다', () => {
    expect(resolveLedgerPresetTotalAmount(29_000_000, 1)).toBe(29_000_000)
    expect(resolveLedgerPresetTotalAmount(29_000_000, 3)).toBe(87_000_000)
    expect(resolveLedgerPresetTotalAmount(0, 3)).toBe(0)
    expect(resolveLedgerPresetTotalAmount(1000, 0)).toBe(0)
    expect(resolveLedgerPresetTotalAmount(Number.MAX_SAFE_INTEGER, 2)).toBe(0)
  })
})
