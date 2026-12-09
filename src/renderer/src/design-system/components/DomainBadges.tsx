import { Calendar, Flame } from 'lucide-react'
import type { Difficulty } from '@shared/types'
import { cx } from '../cx'
import {
  BADGE_LEADING_LAYOUT,
  bossCycleBadgeClassName,
  bossCycleDotClassName,
  bossCycleTagClassName,
  difficultyTagClassName,
  enhanceChipClassName,
  normalizePartySize,
  partyBadgeClassName,
  type DifficultyTagSize,
  type EnhanceChipKind
} from '../recipes/badge'
import { BOSS_CYCLE_ICON, type BossCycleState, type BossCycleTagKind } from '../tokens/colors'

/** 글자를 컴포넌트가 정하는 뱃지의 공통 속성 (title 등 span 속성은 그대로 전달) */
type SpanProps = Omit<React.ComponentProps<'span'>, 'children'>

/** 파티 인원 꼬리표 — 1인 스카이블루 / 2인 이상 퍼플. 0·미지정은 1인으로 표시한다 */
export function PartyBadge({
  partySize,
  className,
  ...rest
}: SpanProps & {
  partySize: number | null | undefined
}): React.JSX.Element {
  const size = normalizePartySize(partySize)
  // 글자 노드 구성을 기존 화면과 맞춘다 (1인은 한 노드, N인은 숫자·'인' 두 노드).
  // Chromium은 노드 경계에 따라 글자 가장자리 렌더링이 미세하게 달라진다
  return (
    <span className={cx(partyBadgeClassName(partySize), className)} {...rest}>
      {size === 1 ? '1인' : <>{size}인</>}
    </span>
  )
}

export type BossCycle = 'weekly' | 'seasonal' | 'monthly'

const BOSS_CYCLE_LABEL: Record<BossCycle, string> = {
  weekly: '주간',
  seasonal: '시즌',
  monthly: '월간'
}

/**
 * 캡슐 글자. 글자 노드 구성을 기존 WeeklyScoreboard와 똑같이 맞춘다 — Chromium은 노드 경계와
 * 글자가 놓인 위치에 따라 글자 가장자리 렌더링이 미세하게 달라져, 한 가지 규칙으로는 모든 자리에서
 * 기존 화면과 같게 그릴 수 없었다 (스크린샷 비교로 확인)
 */
function bossCycleText(
  state: BossCycleState,
  label: string,
  cleared: number,
  total: number
): React.ReactNode {
  switch (state) {
    case 'weekly': // 기존: 주간 {n}/12
      return [`${label} `, cleared, `/${total}`]
    case 'seasonal': // 기존: 시즌 {n}/{m}
    case 'monthly': // 기존: 월간 {n}/{n}
      return [`${label} `, cleared, '/', total]
    default: // 기존: '월간 1/1', '월간 0/1' 리터럴
      return `${label} ${cleared}/${total}`
  }
}

function resolveBossCycleState(
  cycle: BossCycle,
  cleared: number,
  carryover: boolean
): BossCycleState {
  if (cycle !== 'monthly') return cycle
  if (carryover) return 'carryover'
  return cleared > 0 ? 'monthly' : 'pending'
}

/**
 * 보스 주기별 처치 캡슐 (`주간 N/M`, 불꽃 `시즌 N/M`, `월간 N/M`).
 * 월간은 carryover(이번 달 이전 주 처치로 잠김)면 달력 아이콘 회색, 처치 전이면 흐린 회색이다.
 */
export function BossCycleBadge({
  cycle,
  cleared,
  total,
  carryover = false,
  className,
  ...rest
}: SpanProps & {
  cycle: BossCycle
  cleared: number
  total: number
  /** (월간만) 이번 달 이전 주에 처치해 이번 주 수익에서 빠진 상태 */
  carryover?: boolean
}): React.JSX.Element {
  const state = resolveBossCycleState(cycle, cleared, carryover)
  return (
    <span className={cx(bossCycleBadgeClassName(state), className)} {...rest}>
      {state === 'seasonal' ? (
        <Flame size={10} className={cx(BOSS_CYCLE_ICON.seasonal, 'shrink-0')} />
      ) : state === 'carryover' ? (
        <Calendar size={10} className={cx(BOSS_CYCLE_ICON.carryover, 'shrink-0')} />
      ) : (
        <span className={bossCycleDotClassName(state)} />
      )}
      {bossCycleText(state, BOSS_CYCLE_LABEL[cycle], cleared, total)}
    </span>
  )
}

/** 8px 월간/시즌 구분 꼬리표 */
export function BossCycleTag({
  cycle,
  className,
  ...rest
}: SpanProps & {
  cycle: BossCycleTagKind
}): React.JSX.Element {
  return (
    <span className={cx(bossCycleTagClassName(cycle), className)} {...rest}>
      {BOSS_CYCLE_LABEL[cycle]}
    </span>
  )
}

/** 난이도 꼬리표. 예전 기록처럼 알 수 없는 난이도 문자열은 회색으로 표시한다 */
export function DifficultyBadge({
  difficulty,
  size = 'md',
  className,
  ...rest
}: SpanProps & {
  /** 난이도 자동 완성을 유지하면서 예전 기록의 임의 문자열도 받는다 */
  difficulty: Difficulty | (string & Record<never, never>)
  /** sm 8px (활동 달력 상세), md 8.5px (주간 결산) */
  size?: DifficultyTagSize
}): React.JSX.Element {
  return (
    <span className={cx(difficultyTagClassName(difficulty, size), className)} {...rest}>
      {difficulty}
    </span>
  )
}

/** 강화 기록 칩 (스타포스 이벤트·강화권·펄스 인핸서·미라클 타임 등). shining은 앞에 ✦를 붙인다 */
export function EnhanceChip({
  kind,
  size = 'sm',
  leading,
  className,
  children,
  ...rest
}: SpanProps & {
  kind: EnhanceChipKind
  /** sm은 PotentialCard·이벤트 칩(px-2), md는 StarforceHistoryCard 상태 칩(px-2.5) */
  size?: 'sm' | 'md'
  /** 글자 앞 아이콘 (큐브 이미지 등) */
  leading?: React.ReactNode
  children?: React.ReactNode
}): React.JSX.Element {
  return (
    <span
      className={cx(
        enhanceChipClassName(kind, size),
        leading ? BADGE_LEADING_LAYOUT : null,
        className
      )}
      {...rest}
    >
      {leading}
      {kind === 'shining' && '✦ '}
      {children}
    </span>
  )
}
