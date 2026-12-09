import type { Difficulty } from '@shared/types'
import { cx } from '../cx'
import {
  BADGE_STAT,
  BADGE_TINT,
  BOSS_CYCLE_CAPSULE,
  BOSS_CYCLE_DOT,
  BOSS_CYCLE_TAG,
  DIFFICULTY_TAG,
  DIFFICULTY_TAG_FALLBACK,
  ENHANCE_CHIP_TONE,
  PARTY_TAG,
  SHINING_CHIP,
  SOFT,
  type BossCycleState,
  type BossCycleTagKind,
  type PartyKind,
  type SoftTone,
  type StatTone,
  type TintTone
} from '../tokens/colors'
import { GAP, RADIUS } from '../tokens/spacing'
import { FONT_SIZE, FONT_WEIGHT, NUMERIC, type FontWeightToken } from '../tokens/typography'

/**
 * 범용 뱃지 변형. 변형마다 모양(패딩·글자 크기)이 정해져 있고 tone은 실제 화면에 있는 것만 고른다.
 * - soft: 라벨 칩 (강화 기록 칩 등) — 12px
 * - stat: 툴바 요약 칩 (선택 수·합계 금액) — 11/12/13px, 고정폭 숫자
 * - tint: 반투명 테두리 집계 뱃지 (결산 섹션 헤더) — 11px
 */
export type BadgeAppearance =
  | { variant: 'soft'; tone: SoftTone; size?: 'sm' | 'md' }
  | { variant: 'stat'; tone: StatTone; size?: 'sm' | 'md' | 'lg' }
  | { variant: 'tint'; tone: TintTone; size?: never }

export type BadgeVariant = BadgeAppearance['variant']

export interface BadgeStyle {
  /** 글자 굵기 (기본 semibold). 금액처럼 강조할 값은 bold */
  weight?: FontWeightToken
}

/**
 * 앞 아이콘·점이 있을 때만 붙이는 정렬. 글자만 있는 뱃지는 기존처럼 인라인 요소로 둔다
 * (flex 컨테이너에는 text-overflow가 적용되지 않아 truncate 말줄임이 사라지기 때문).
 */
export const BADGE_LEADING_LAYOUT = cx('inline-flex items-center', GAP.tight)

const PILL = RADIUS.pill

/** 라벨 칩: sm은 PotentialCard·이벤트 칩, md는 StarforceHistoryCard 상태 칩 */
const SOFT_GEOMETRY = {
  sm: cx('px-2 py-0.5', FONT_SIZE['12px']),
  md: cx('px-2.5 py-0.5', FONT_SIZE['12px'])
} as const

/** 요약 칩: sm은 BossConfigModal 툴바, lg는 DropManagementPanel 합계 */
const STAT_GEOMETRY = {
  sm: cx('px-2.5 py-1', FONT_SIZE['11px']),
  md: cx('px-2.5 py-1', FONT_SIZE['12px']),
  lg: cx('px-2.5 py-1', FONT_SIZE['13px'])
} as const

const TINT_GEOMETRY = cx('border px-2 py-0.5', FONT_SIZE['11px'])

export function badgeClassName(options: BadgeAppearance & BadgeStyle): string {
  const weight = FONT_WEIGHT[options.weight ?? 'semibold']
  switch (options.variant) {
    case 'soft':
      return cx(PILL, SOFT_GEOMETRY[options.size ?? 'md'], weight, SOFT[options.tone])
    case 'stat':
      return cx(
        PILL,
        STAT_GEOMETRY[options.size ?? 'sm'],
        weight,
        NUMERIC,
        BADGE_STAT[options.tone]
      )
    case 'tint':
      return cx(PILL, TINT_GEOMETRY, weight, BADGE_TINT[options.tone])
  }
}

// ─── 도메인 뱃지 ──────────────────────────────────────────────────────────────

/** 파티 인원 (0·미지정은 1인으로 본다 — 예전 기록 호환) */
export function normalizePartySize(partySize: number | null | undefined): number {
  return Math.max(1, partySize || 1)
}

export function partyKind(partySize: number | null | undefined): PartyKind {
  return normalizePartySize(partySize) === 1 ? 'solo' : 'group'
}

/** 8px 파티 인원 꼬리표 — 1인 extrabold 스카이블루 / N인 black 퍼플 */
export function partyBadgeClassName(partySize: number | null | undefined): string {
  const kind = partyKind(partySize)
  return cx(
    'shrink-0 whitespace-nowrap px-1.5 shadow-2xs',
    RADIUS.tag,
    FONT_SIZE['8px'],
    kind === 'solo' ? FONT_WEIGHT.extrabold : FONT_WEIGHT.black,
    PARTY_TAG[kind]
  )
}

/** 10px 보스 주기 캡슐 (앞에 항상 점·아이콘) — 미처치(pending)만 medium, 나머지 bold */
export function bossCycleBadgeClassName(state: BossCycleState): string {
  return cx(
    BADGE_LEADING_LAYOUT,
    PILL,
    'border px-2 py-0.5',
    FONT_SIZE['10px'],
    state === 'pending' ? FONT_WEIGHT.medium : FONT_WEIGHT.bold,
    BOSS_CYCLE_CAPSULE[state]
  )
}

/** 캡슐 앞 점 */
export function bossCycleDotClassName(state: keyof typeof BOSS_CYCLE_DOT): string {
  return cx('h-1.5 w-1.5 shrink-0', RADIUS.pill, BOSS_CYCLE_DOT[state])
}

/** 8px 월간/시즌 구분 꼬리표 */
export function bossCycleTagClassName(cycle: BossCycleTagKind): string {
  return cx(
    'shrink-0 whitespace-nowrap px-1',
    RADIUS.tag,
    FONT_SIZE['8px'],
    FONT_WEIGHT.bold,
    BOSS_CYCLE_TAG[cycle]
  )
}

export function isDifficulty(value: string): value is Difficulty {
  return Object.hasOwn(DIFFICULTY_TAG, value)
}

/** 난이도 꼬리표 크기: sm 8px (DateDetailPanel), md 8.5px (WeeklyScoreboard) */
export type DifficultyTagSize = 'sm' | 'md'

/** 난이도 꼬리표 — 알 수 없는 난이도는 회색 */
export function difficultyTagClassName(difficulty: string, size: DifficultyTagSize = 'md'): string {
  return cx(
    'inline-block shrink-0 whitespace-nowrap px-1.5 tracking-tight shadow-2xs',
    RADIUS.tag,
    size === 'sm' ? FONT_SIZE['8px'] : FONT_SIZE['8.5px'],
    FONT_WEIGHT.bold,
    isDifficulty(difficulty) ? DIFFICULTY_TAG[difficulty] : DIFFICULTY_TAG_FALLBACK
  )
}

/** 강화 기록 칩 종류. shining은 샤이닝 스타포스 강조 칩 */
export type EnhanceChipKind = keyof typeof ENHANCE_CHIP_TONE | 'shining'

export function enhanceChipClassName(kind: EnhanceChipKind, size: 'sm' | 'md' = 'sm'): string {
  if (kind === 'shining') {
    return cx(PILL, SOFT_GEOMETRY[size], FONT_WEIGHT.semibold, SHINING_CHIP)
  }
  return badgeClassName({ variant: 'soft', tone: ENHANCE_CHIP_TONE[kind], size })
}
