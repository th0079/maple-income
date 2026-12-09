import { migrateLedgerCategoryName } from '@shared/ledgerMigration'
import type { LedgerCategory, LedgerPreset } from '@shared/types'
import type { LedgerType } from './ledgerCategories'

export const LEDGER_PRESET_NAME_MAX_LENGTH = 20
export const LEDGER_PRESET_MAX_COUNT = 20
export const LEDGER_PRESET_MIN_QUANTITY = 1
export const LEDGER_PRESET_MAX_QUANTITY = 999

/** 프리셋 등록 개수를 1~999 정수로 보정한다 (비유한 수는 1) */
export function clampLedgerPresetQuantity(value: number): number {
  if (!Number.isFinite(value)) return LEDGER_PRESET_MIN_QUANTITY
  const floored = Math.floor(value)
  if (floored < LEDGER_PRESET_MIN_QUANTITY) return LEDGER_PRESET_MIN_QUANTITY
  if (floored > LEDGER_PRESET_MAX_QUANTITY) return LEDGER_PRESET_MAX_QUANTITY
  return floored
}

/** 개수 입력 문자열을 파싱한다 (빈 값·0 이하는 null, 양수는 최대 999) */
export function parseLedgerPresetQuantityInput(raw: string): number | null {
  const digits = raw.replace(/\D/g, '')
  if (!digits) return null
  const parsed = Number(digits)
  if (!Number.isFinite(parsed) || parsed < LEDGER_PRESET_MIN_QUANTITY) return null
  return clampLedgerPresetQuantity(parsed)
}

/** 단가와 개수로 등록할 총액을 계산한다 (안전 정수 범위 초과·무효 입력은 0) */
export function resolveLedgerPresetTotalAmount(unitAmount: number, quantity: number): number {
  if (!Number.isFinite(unitAmount) || unitAmount <= 0) return 0
  if (!Number.isFinite(quantity) || quantity < LEDGER_PRESET_MIN_QUANTITY) return 0
  const total = Math.floor(unitAmount) * clampLedgerPresetQuantity(quantity)
  return Number.isSafeInteger(total) && total > 0 ? total : 0
}

function parseNonNegativeInt(value: unknown): number | null {
  const numeric = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(numeric) || numeric < 0) return null
  return Math.floor(numeric)
}

function hasValidPresetPayload(input: Omit<LedgerPreset, 'id'>): boolean {
  if (input.type !== 'income' && input.type !== 'expense') return false
  if (!input.category.trim()) return false
  if (!Number.isFinite(input.amount) || input.amount < 0) return false
  return true
}

function sanitizePresetInput(input: LedgerPreset): LedgerPreset {
  const description = input.description?.trim()
  const characterId = input.characterId?.trim()
  return {
    id: input.id.trim(),
    name: input.name.trim(),
    type: input.type,
    category: migrateLedgerCategoryName(input.category.trim() as LedgerCategory, input.type),
    amount: Math.floor(input.amount),
    ...(description ? { description } : {}),
    ...(characterId ? { characterId } : {})
  }
}

/**
 * 저장된 가계부 프리셋 목록에서 잘못된 항목·중복 ID를 걸러 내고 레거시 카테고리를 정리한다.
 */
export function normalizeLedgerPresets(value: unknown): LedgerPreset[] {
  if (!Array.isArray(value)) return []
  const result: LedgerPreset[] = []
  const seenIds = new Set<string>()

  for (const raw of value) {
    if (result.length >= LEDGER_PRESET_MAX_COUNT) break
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue
    const record = raw as Record<string, unknown>

    const id = typeof record.id === 'string' ? record.id.trim() : ''
    if (!id || seenIds.has(id)) continue

    const type = record.type === 'income' || record.type === 'expense' ? record.type : null
    if (!type) continue

    const name =
      typeof record.name === 'string'
        ? record.name.trim().slice(0, LEDGER_PRESET_NAME_MAX_LENGTH)
        : ''
    if (!name) continue

    const rawCategory = typeof record.category === 'string' ? record.category.trim() : ''
    if (!rawCategory) continue
    const category = migrateLedgerCategoryName(rawCategory as LedgerCategory, type)

    const amount = parseNonNegativeInt(record.amount)
    if (amount === null) continue

    const description =
      typeof record.description === 'string' && record.description.trim()
        ? record.description.trim()
        : undefined
    const characterId =
      typeof record.characterId === 'string' && record.characterId.trim()
        ? record.characterId.trim()
        : undefined

    seenIds.add(id)
    result.push({
      id,
      name,
      type,
      category,
      amount,
      ...(description ? { description } : {}),
      ...(characterId ? { characterId } : {})
    })
  }

  return result
}

/**
 * 프리셋 이름을 검증한다. 쓸 수 없으면 오류 문구, 쓸 수 있으면 null 반환.
 */
export function ledgerPresetNameError(
  name: string,
  presets: readonly LedgerPreset[],
  exceptId?: string
): string | null {
  const trimmed = name.trim()
  if (!trimmed) return '이름을 입력하세요'
  if (trimmed.length > LEDGER_PRESET_NAME_MAX_LENGTH) {
    return `${LEDGER_PRESET_NAME_MAX_LENGTH}자까지`
  }
  return presets.some((preset) => preset.id !== exceptId && preset.name === trimmed)
    ? '이미 있는 이름'
    : null
}

/** 프리셋 목록에 새 항목을 추가한다 (한도·유효성 위반 시 원본 참조 유지) */
export function withAddedLedgerPreset(
  presets: readonly LedgerPreset[],
  preset: LedgerPreset
): LedgerPreset[] {
  if (presets.length >= LEDGER_PRESET_MAX_COUNT) return presets as LedgerPreset[]
  const id = preset.id.trim()
  if (!id || presets.some((item) => item.id === id)) return presets as LedgerPreset[]
  if (ledgerPresetNameError(preset.name, presets) !== null) return presets as LedgerPreset[]
  if (!hasValidPresetPayload(preset)) return presets as LedgerPreset[]
  return [...presets, sanitizePresetInput(preset)]
}

/** 프리셋을 수정한다 (없는 ID·유효성 위반 시 원본 참조 유지) */
export function withUpdatedLedgerPreset(
  presets: readonly LedgerPreset[],
  id: string,
  updates: Omit<LedgerPreset, 'id'>
): LedgerPreset[] {
  if (!presets.some((item) => item.id === id)) return presets as LedgerPreset[]
  if (ledgerPresetNameError(updates.name, presets, id) !== null) return presets as LedgerPreset[]
  if (!hasValidPresetPayload(updates)) return presets as LedgerPreset[]
  return presets.map((item) => (item.id === id ? sanitizePresetInput({ id, ...updates }) : item))
}

/** 프리셋을 삭제한다 (없는 ID면 원본 참조 유지) */
export function withRemovedLedgerPreset(
  presets: readonly LedgerPreset[],
  id: string
): LedgerPreset[] {
  if (!presets.some((item) => item.id === id)) return presets as LedgerPreset[]
  return presets.filter((item) => item.id !== id)
}

/** 카테고리 이름 변경·삭제 시 해당 종류 프리셋의 카테고리를 일괄 교체한다 (바뀐 것이 없으면 원본 참조 유지) */
export function withReplacedPresetCategory(
  presets: readonly LedgerPreset[],
  type: LedgerType,
  from: string,
  to: LedgerCategory
): LedgerPreset[] {
  let changed = false
  const next = presets.map((item) => {
    if (item.type !== type || item.category !== from) return item
    changed = true
    return { ...item, category: to }
  })
  return changed ? next : (presets as LedgerPreset[])
}
