import type { Character } from '@shared/types'

export type FirstRunStepId = 'apiKey' | 'character' | 'boss'

export interface FirstRunStep {
  id: FirstRunStepId
  done: boolean
  /** 지금 누를 수 있는지 (보스 설정은 캐릭터가 있어야 한다) */
  available: boolean
}

/** 시작하기 카드를 닫았는지 (기기별) */
const DISMISSED_STORAGE_KEY = 'dashboard.firstRunGuideDismissed'

export function readFirstRunGuideDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISSED_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

export function storeFirstRunGuideDismissed(): void {
  try {
    localStorage.setItem(DISMISSED_STORAGE_KEY, '1')
  } catch {
    // 기억하지 못해도 지금은 닫힌다
  }
}

/**
 * 대시보드 시작 안내 단계 (API 키 입력 → 캐릭터 등록 → 보스 설정).
 * 보스를 설정한 캐릭터(자동 모드 포함)가 하나라도 있으면 시작을 마친 것으로 보고 null — API 키 없이 쓰던 기존 사용자에게는 띄우지 않는다
 */
export function getFirstRunSteps(input: {
  hasApiKey: boolean
  characters: ReadonlyArray<Pick<Character, 'bosses' | 'bossMode'>>
}): FirstRunStep[] | null {
  const { hasApiKey, characters } = input
  const hasBossSetup = characters.some((c) => c.bosses.length > 0 || c.bossMode === 'auto')
  if (hasBossSetup) return null
  const hasCharacter = characters.length > 0
  return [
    { id: 'apiKey', done: hasApiKey, available: true },
    { id: 'character', done: hasCharacter, available: true },
    { id: 'boss', done: false, available: hasCharacter }
  ]
}
