import type { Difficulty } from '@shared/types'

/**
 * 색 토큰 — 기존 화면에서 실제로 쓰는 Tailwind 색 클래스·Hex 값을 그대로 모은 것.
 * 각 레시피 옆 주석은 값을 가져온 화면이다.
 *
 * 규칙
 * - Tailwind는 소스의 "완성된 클래스 문자열"만 CSS로 만든다. `bg-${tone}-600`처럼 조합하지 말고
 *   tone마다 완성된 문자열을 적는다.
 * - Tailwind 기본 팔레트에 없는 원시 색(난이도 hex)은 ../theme.css의 @theme 변수로 두고 여기서는
 *   그 유틸리티(bg-difficulty-hard 등)를 쓴다.
 * - 레시피가 비슷해도 실제 화면 값이 다르면 합치지 않고 따로 둔다 (외형 유지). 외형을 바꾸는 통일은
 *   디자인 결정을 받은 뒤 하고, 아직 옮기지 않은 것은 .planning/codebase/DESIGN_SYSTEM.md "남은 후보"에 적는다.
 */

// ─── 페이지 정체성 색 ─────────────────────────────────────────────────────────

export type PageTone =
  | 'blue'
  | 'emerald'
  | 'amber'
  | 'yellow'
  | 'violet'
  | 'cyan'
  | 'indigo'
  | 'slate'

/** 페이지 → tone (PROJECT.md §4.2 페이지 제목 통일) */
export const PAGE_TONE = {
  income: 'emerald',
  drop: 'amber',
  ledger: 'blue',
  equipment: 'blue',
  hunting: 'violet',
  calendar: 'cyan',
  history: 'cyan',
  spec: 'indigo',
  enhance: 'yellow',
  notes: 'amber',
  boss: 'violet',
  events: 'violet',
  settings: 'slate'
} as const satisfies Record<string, PageTone>

export type PageKey = keyof typeof PAGE_TONE

/** 페이지 제목 아이콘 타일 그라데이션 (Common/PageHeader) */
export const PAGE_TONE_GRADIENT: Record<PageTone, string> = {
  blue: 'from-blue-500 to-sky-500 shadow-blue-500/15',
  emerald: 'from-emerald-500 to-teal-500 shadow-emerald-500/15',
  amber: 'from-amber-500 to-orange-500 shadow-amber-500/15',
  yellow: 'from-yellow-400 to-amber-500 shadow-yellow-500/15',
  violet: 'from-violet-500 to-fuchsia-500 shadow-violet-500/15',
  cyan: 'from-cyan-500 to-sky-500 shadow-cyan-500/15',
  indigo: 'from-indigo-500 to-blue-500 shadow-indigo-500/15',
  slate: 'from-slate-500 to-slate-700 shadow-slate-500/15'
}

// ─── 재화 · 표면 ──────────────────────────────────────────────────────────────

/** 재화 금액 글자색 — 메소 금색, 솔 에르다 조각 파랑 (PotionSession) */
export const CURRENCY_TEXT = {
  meso: 'text-amber-600 dark:text-amber-400',
  solErda: 'text-blue-600 dark:text-blue-400'
} as const

export type Currency = keyof typeof CURRENCY_TEXT

/**
 * 대시보드 요약 카드 그라데이션 — 예상 수익·목표 자산·실현 수익·메이플포인트 환산 (Dashboard).
 * 색은 ../theme.css의 --color-card-*: 화이트·다크는 기존 화면 색, 팔레트·커스텀 테마는 테마 팔레트 색.
 * 글자는 카드마다 text-white (방향은 기존 화면 그대로: 목표 자산만 오른쪽 아래로)
 */
export const SUMMARY_CARD_GRADIENT = {
  forecast: 'bg-gradient-to-r from-card-forecast-start to-card-forecast-end',
  goal: 'bg-gradient-to-br from-card-goal-start to-card-goal-end',
  realized: 'bg-gradient-to-r from-card-realized-start to-card-realized-end',
  point: 'bg-gradient-to-r from-card-point-start to-card-point-end'
} as const

export type SummaryCard = keyof typeof SUMMARY_CARD_GRADIENT

/** 표면 색 */
export const SURFACE = {
  /** 모달 헤더·툴바·푸터 구분선 (BossConfigModal, PartySplitModal) */
  divider: 'border-gray-200 dark:border-gray-700'
} as const

// ─── 버튼 ─────────────────────────────────────────────────────────────────────

/** 채움 버튼 — bg-600 · hover 700 (slate만 700/800) */
export const BUTTON_SOLID = {
  /** 저장·추가 (BossConfigModal 저장, AddCharacterModal, AppErrorBoundary — 14곳) */
  blue: 'bg-blue-600 text-white hover:bg-blue-700',
  /** 새로고침·적용 (CharacterHistoryPage, AvatarCropModal, Settings) */
  cyan: 'bg-cyan-600 text-white hover:bg-cyan-700',
  /** 이미지 저장 (SharePreviewModal) */
  emerald: 'bg-emerald-600 text-white hover:bg-emerald-700',
  /** 경고 확인 (BossConfigModal·BossChecklist 월간 보스 경고) */
  amber: 'bg-amber-600 text-white hover:bg-amber-700',
  /** 사냥 위젯 추가 (HuntingPip) */
  violet: 'bg-violet-600 text-white hover:bg-violet-700',
  /** 사냥 기록·설정 (PotionSession, Settings, DropItemSettings) */
  purple: 'bg-purple-600 text-white hover:bg-purple-700',
  /** 프리셋 저장·적용 (BossConfigModal) */
  indigo: 'bg-indigo-600 text-white hover:bg-indigo-700',
  /** 캐릭터 추가 (AddCharacterModal, DropItemSettings) */
  green: 'bg-green-600 text-white hover:bg-green-700',
  /** 삭제 확인 (InlineDeleteConfirm, Dashboard, DropItemSettings) */
  red: 'bg-red-600 text-white hover:bg-red-700',
  /** 테스트 옵션 레코드 검색 (Settings) */
  slate: 'bg-slate-700 text-white hover:bg-slate-800'
} as const

export type SolidTone = keyof typeof BUTTON_SOLID

/** 테두리 버튼 */
export const BUTTON_OUTLINE = {
  /** 보조 액션 (Settings 업데이트 확인·로그 폴더·실시간 복귀) */
  neutral:
    'border border-gray-300 text-gray-600 hover:bg-gray-100 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-700',
  /** 흰 바탕 보조 액션 (EnhanceHistory 새로고침) */
  surface:
    'border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700',
  /** 회청색 바탕 보조 액션 (Settings 백업 파일 내보내기·가져오기, 클라우드 불러오기) */
  slate:
    'border border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700',
  /** 옅은 앰버 강조 액션 (DropItemSettings 파티 분배금 계산, 샘플 데이터 월 경계 재현) */
  amber:
    'border border-amber-200 bg-amber-50 text-amber-700 hover:border-amber-300 hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300 dark:hover:border-amber-500/50 dark:hover:bg-amber-500/20',
  /** 옅은 로즈 지출 기록 액션 (Ledger 드롭 아이템 구매) — amber와 같은 모양, 지출 색 */
  rose: 'border border-rose-200 bg-rose-50 text-rose-700 hover:border-rose-300 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300 dark:hover:border-rose-500/50 dark:hover:bg-rose-500/20',
  /** 파랑 보조 액션 (Settings 패치내역 보기) */
  blue: 'border border-blue-200 text-blue-600 hover:bg-blue-50 dark:border-blue-800 dark:text-blue-300 dark:hover:bg-blue-950/30',
  /** 항상 어두운 모달의 보조 액션 — 테마와 관계없이 slate (AvatarCrop·SharePreview·Update·ProfileEdit·ExitConfirm) */
  dark: 'border border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700'
} as const

export type OutlineTone = keyof typeof BUTTON_OUTLINE

/** 배경 없는 버튼 */
export const BUTTON_GHOST = {
  /** 취소 (BossConfigModal·BossChecklist·Dashboard 확인 창) */
  neutral: 'text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700',
  /** 툴바의 꺼진 토글 (BossConfigModal 프리셋) */
  muted: 'text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-700',
  /** 항상 어두운 모달의 취소·나중에 (ProfileEdit·ExitConfirm·DataOverwriteConfirm·MigrationConfirm) */
  dark: 'text-slate-400 hover:bg-slate-800/80 hover:text-slate-200',
  /** 항상 어두운 모달의 지우기 (ProfileEditModal 프로필 이미지 제거) */
  darkDanger: 'text-rose-400 hover:bg-rose-500/10'
} as const

export type GhostTone = keyof typeof BUTTON_GHOST

/**
 * 빛나는 채움 버튼 — 그림자로 띄우고 hover에서 한 단계 밝아진다(500). 항상 어두운 모달의 주 액션과
 * 어두운 글자의 앰버 버튼(클라우드 저장·덮어쓰기)이 쓴다.
 */
export const BUTTON_GLOW = {
  /** 종료 확인 (ExitConfirmModal), 업데이트 (UpdateModal) */
  blue: 'bg-blue-600 text-white shadow-md shadow-blue-500/20 hover:bg-blue-500',
  /** 프로필 저장·이미지 적용 (ProfileEditModal, AvatarCropModal) */
  cyan: 'bg-cyan-600 text-white shadow-md shadow-cyan-500/20 hover:bg-cyan-500',
  /** 이미지 저장 (SharePreviewModal) */
  emerald: 'bg-emerald-600 text-white shadow-md shadow-emerald-500/20 hover:bg-emerald-500',
  /** 데이터 덮어쓰기 (DataOverwriteConfirmModal), 클라우드 저장 (Settings) */
  amber: 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20 hover:bg-amber-400'
} as const

export type GlowTone = keyof typeof BUTTON_GLOW

/**
 * 옅은 채움 — 버튼(켜진 토글)과 라벨 뱃지가 같은 레시피를 쓴다: 100/700 · 다크 900/40 · 300.
 * slate만 다크 배경이 800 (StarforceHistoryCard 캐릭터·월드 캡슐).
 */
export const SOFT = {
  /** 등급 보장, 찬스타임 */
  amber: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  /** 펄스 인핸서 */
  cyan: 'bg-cyan-100 text-cyan-700 dark:bg-cyan-900/40 dark:text-cyan-300',
  /** 에디셔널, 스타포스 이벤트 효과 */
  emerald: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  /** 미라클 타임 */
  fuchsia: 'bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-900/40 dark:text-fuchsia-300',
  /** 켜진 툴바 토글 (BossConfigModal 프리셋), 슈페리얼 장비 */
  indigo: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300',
  /** 파괴방지 */
  rose: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300',
  /** 스타캐치, 잠재능력 재설정 종류 */
  sky: 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300',
  /** 스타포스 강화권, 소울 잠재능력 */
  violet: 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300',
  /** 중립 정보 (캐릭터·월드 이름) */
  slate: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
} as const

export type SoftTone = keyof typeof SOFT

// ─── 아이콘 버튼 ──────────────────────────────────────────────────────────────

export const ICON_BUTTON_GHOST = {
  /** 이동 화살표 (Ledger·PotionSession 월 이동) */
  neutral: 'text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700',
  /** 닫기 — 흐리게 두다가 올리면 진해짐 (BossConfigModal) */
  muted:
    'text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:text-gray-500 dark:hover:bg-gray-700 dark:hover:text-gray-200',
  /** 삭제 (DropItemSettings, HuntingPip) */
  danger: 'text-gray-400 hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-900/30',
  /** 켜진 토글 — 사냥 위젯 항상 위 고정 (HuntingPip) */
  violet: 'text-violet-600 hover:bg-violet-50 dark:text-violet-300 dark:hover:bg-violet-900/30',
  /** 항상 어두운 모달의 닫기 (AvatarCrop·SharePreview·Update·ProfileEdit·Auth·ExitConfirm 등) */
  dark: 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
} as const

export type IconGhostTone = keyof typeof ICON_BUTTON_GHOST

export const ICON_BUTTON_OUTLINE = {
  /** 기간 이동 (DropManagementPanel) */
  neutral: 'border border-gray-200 hover:bg-gray-100 dark:border-gray-700 dark:hover:bg-gray-800',
  /** 행 삭제 (DropManagementPanel) */
  danger:
    'border border-red-200 text-red-500 hover:bg-red-50 dark:border-red-900/60 dark:text-red-300 dark:hover:bg-red-950/30'
} as const

export type IconOutlineTone = keyof typeof ICON_BUTTON_OUTLINE

// ─── 뱃지 ─────────────────────────────────────────────────────────────────────

/** 툴바 요약 칩 — 선택 수·합계 금액 (BossConfigModal 툴바, DropManagementPanel 상단 바) */
export const BADGE_STAT = {
  neutral: 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-200',
  emerald: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/45 dark:text-emerald-200',
  amber: 'bg-amber-100 text-amber-700 dark:bg-amber-900/45 dark:text-amber-200'
} as const

export type StatTone = keyof typeof BADGE_STAT

/** 반투명 테두리 집계 뱃지 — 결산 섹션 헤더 (WeeklyScoreboard 결정·드롭·가계부) */
export const BADGE_TINT = {
  blue: 'border-blue-500/30 bg-blue-500/15 text-blue-700 dark:text-blue-300',
  emerald: 'border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  amber: 'border-amber-500/30 bg-amber-500/15 text-amber-700 dark:text-amber-300',
  /** 중립 (설정 > 계정의 `기본` 계정) */
  slate: 'border-slate-400/40 bg-slate-500/10 text-slate-600 dark:text-slate-300'
} as const

export type TintTone = keyof typeof BADGE_TINT

// ─── 도메인: 파티 인원 · 보스 주기 ───────────────────────────────────────────

/** 파티 인원 꼬리표 — 1인 스카이블루 / 2인 이상 퍼플 (WeeklyScoreboard·DateDetailPanel, 예전 getPartyBadge) */
export const PARTY_TAG = {
  solo: 'border border-sky-300 bg-sky-100 text-sky-800 dark:border-sky-700 dark:bg-sky-950/90 dark:text-sky-200',
  group:
    'border border-purple-300 bg-purple-100 text-purple-800 dark:border-purple-700 dark:bg-purple-950/90 dark:text-purple-200'
} as const

export type PartyKind = keyof typeof PARTY_TAG

/**
 * 보스 주기별 처치 캡슐 (WeeklyScoreboard 캐릭터 행: 주간 N/12 · 시즌 N/M · 월간 N/N).
 * 주간 파랑, 시즌 앰버, 월간 퍼플. 월간 보스는 이전 주 처치로 잠기면 회색(carryover),
 * 아직 처치하지 않았으면 흐린 회색(pending)이다.
 */
export const BOSS_CYCLE_CAPSULE = {
  weekly:
    'border-blue-300/80 bg-blue-500/15 text-blue-600 shadow-xs dark:border-blue-500/40 dark:bg-blue-950/70 dark:text-blue-300',
  seasonal:
    'border-amber-300/80 bg-amber-500/15 text-amber-600 shadow-xs dark:border-amber-500/40 dark:bg-amber-950/70 dark:text-amber-300',
  monthly:
    'border-purple-400/70 bg-purple-500/15 text-purple-600 shadow-xs dark:border-purple-500/50 dark:bg-purple-950/70 dark:text-purple-300',
  carryover:
    'border-slate-300/80 bg-slate-500/15 text-slate-600 shadow-xs dark:border-slate-600/50 dark:bg-slate-800/80 dark:text-slate-300',
  pending:
    'border-slate-200 bg-slate-100/90 text-slate-400 shadow-2xs dark:border-slate-700/60 dark:bg-slate-800/50 dark:text-slate-500'
} as const

export type BossCycleState = keyof typeof BOSS_CYCLE_CAPSULE

/** 캡슐 앞 점 (주간·월간·미처치) */
export const BOSS_CYCLE_DOT = {
  weekly: 'bg-blue-500',
  monthly: 'bg-purple-500 shadow-xs',
  pending: 'bg-slate-400/70 dark:bg-slate-500/70'
} as const

/** 캡슐 앞 아이콘 (시즌 불꽃, 이전 주 처치 달력) */
export const BOSS_CYCLE_ICON = {
  seasonal: 'text-amber-500',
  carryover: 'text-slate-500 dark:text-slate-400'
} as const

/** 월간/시즌 구분 꼬리표 (WeeklyScoreboard 월간·시즌 보스 행) */
export const BOSS_CYCLE_TAG = {
  monthly:
    'border border-purple-200 bg-purple-100 text-purple-600 dark:border-purple-500/30 dark:bg-purple-950/80 dark:text-purple-300',
  seasonal:
    'border border-amber-200 bg-amber-100 text-amber-600 dark:border-amber-500/30 dark:bg-amber-950/80 dark:text-amber-300'
} as const

export type BossCycleTagKind = keyof typeof BOSS_CYCLE_TAG

// ─── 도메인: 보스 난이도 (theme.css --color-difficulty-*) ────────────────────

/** 난이도 채움 — 선택 칩·체크리스트 카드 라벨 (BossConfigModal, BossChecklist) */
export const DIFFICULTY_FILL: Record<Difficulty, string> = {
  이지: 'bg-difficulty-easy text-white',
  노멀: 'bg-difficulty-normal text-white',
  하드: 'bg-difficulty-hard text-white',
  카오스: 'bg-difficulty-chaos text-difficulty-chaos-gold',
  익스트림: 'bg-difficulty-extreme text-red-500'
}

/** 난이도 선택 칩 테두리 (BossConfigModal border-2와 함께 씀) */
export const DIFFICULTY_FILL_BORDER: Record<Difficulty, string> = {
  이지: 'border-difficulty-easy',
  노멀: 'border-difficulty-normal',
  하드: 'border-difficulty-hard',
  카오스: 'border-difficulty-chaos',
  익스트림: 'border-difficulty-extreme-rim'
}

/** 알 수 없는 난이도의 선택 칩 (BossConfigModal) */
export const DIFFICULTY_CHIP_FALLBACK = 'border-blue-400 bg-blue-50 text-blue-700'

/** 난이도 글자 그림자 — 인라인 style.textShadow 값 (BossConfigModal, BossChecklist) */
export const DIFFICULTY_TEXT_SHADOW: Record<Difficulty, string> = {
  이지: '0 1px 2px rgba(0,0,0,0.6), 0 -1px 0 rgba(255,255,255,0.15)',
  노멀: '0 1px 2px rgba(0,80,90,0.9), 0 -1px 0 rgba(255,255,255,0.15)',
  하드: '0 1px 2px rgba(100,0,40,0.9), 0 -1px 0 rgba(255,255,255,0.2)',
  카오스: '0 1px 3px rgba(0,0,0,0.9), 0 0 5px rgba(200,160,48,0.6)',
  익스트림: '0 1px 3px rgba(0,0,0,0.9), 0 0 7px rgba(255,60,60,0.7)'
}

/** 처치 기록 난이도 꼬리표 (WeeklyScoreboard·DateDetailPanel) */
export const DIFFICULTY_TAG: Record<Difficulty, string> = {
  이지: 'border border-difficulty-easy-rim/60 bg-difficulty-easy text-white',
  노멀: 'border border-difficulty-normal/60 bg-difficulty-normal-tag text-white',
  하드: 'border border-difficulty-hard-rim/60 bg-difficulty-hard text-white',
  카오스:
    'border border-difficulty-chaos-gold/60 bg-difficulty-chaos text-difficulty-chaos-gold-tag',
  익스트림: 'border border-red-500/60 bg-difficulty-extreme-tag text-difficulty-extreme-red-tag'
}

/** 알 수 없는 난이도 꼬리표 (예전 기록 등) */
export const DIFFICULTY_TAG_FALLBACK = 'border border-slate-500 bg-slate-600 text-white'

// ─── 도메인: 강화 기록 칩 ────────────────────────────────────────────────────

/** 강화 기록 칩 종류 → SOFT tone (StarforceHistoryCard, PotentialCard) */
export const ENHANCE_CHIP_TONE = {
  /** 스타포스 이벤트 효과 (비용 N% 할인 등) */
  event: 'emerald',
  /** N성 강화권 */
  scroll: 'violet',
  /** 펄스 인핸서 */
  pulseEnhancer: 'cyan',
  /** 슈페리얼 장비 */
  superior: 'indigo',
  /** 파괴방지 */
  safeguard: 'rose',
  /** 찬스타임 */
  chanceTime: 'amber',
  /** 스타캐치 */
  starCatch: 'sky',
  /** 에디셔널 잠재능력 */
  additional: 'emerald',
  /** 잠재능력 재설정 종류(큐브 이름) */
  potential: 'sky',
  /** 소울 잠재능력 재설정·증폭 */
  soulPotential: 'violet',
  /** 미라클 타임 */
  miracleTime: 'fuchsia',
  /** 등급 보장 */
  guarantee: 'amber'
} as const satisfies Record<string, SoftTone>

/** 샤이닝 스타포스(비용 30% 할인 + 파괴 확률 30% 감소) 강조 칩 */
export const SHINING_CHIP =
  'bg-gradient-to-r from-amber-100 to-yellow-100 text-amber-700 ring-1 ring-amber-300 dark:from-amber-900/50 dark:to-yellow-900/40 dark:text-amber-200 dark:ring-amber-700/60'

// ─── 탭 · 필드 ───────────────────────────────────────────────────────────────

/** 필터 탭 묶음 색 (변형별 목록 바탕 / 선택 탭 / 나머지 탭) */
export const FILTER_TABS_COLOR = {
  /** 회색 바탕 + 선택 탭 파랑 채움 (BossConfigModal 주간/일간/월간/시즌) */
  solid: {
    list: 'bg-gray-100 dark:bg-gray-700',
    active: 'bg-blue-600 text-white shadow',
    idle: 'text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200'
  },
  /** 회색 바탕 + 선택 탭 흰 카드 (예전 Common/SegmentedControl — 강화 기록·기간 선택·사냥 기록·파티 분배) */
  raised: {
    list: 'bg-gray-100 dark:bg-gray-900/60',
    active: 'bg-white text-blue-600 shadow-sm dark:bg-gray-700 dark:text-blue-300',
    idle: 'text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-100'
  },
  /** 테두리 바탕 + 선택 탭 파랑 채움 (DropManagementPanel 주간/월간/전체) */
  outlined: {
    list: 'border border-gray-200 bg-gray-50 dark:border-gray-700 dark:bg-gray-900/60',
    active: 'bg-blue-600 text-white',
    idle: 'text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200'
  }
} as const

export type FilterTabsVariant = keyof typeof FILTER_TABS_COLOR

/**
 * 테두리 안에 탭을 붙여 놓은 입력 방식 토글 — 선택 탭을 페이지 색으로 채운다
 * (PotionSession 사냥 시간·획득량 입력 방식 purple, HuntingPip violet)
 */
export const FILTER_TABS_JOINED_COLOR = {
  list: 'border border-gray-300 dark:border-gray-600',
  idle: 'bg-white text-gray-500 dark:bg-gray-700 dark:text-gray-300',
  active: {
    purple: 'bg-purple-600 text-white',
    violet: 'bg-violet-600 text-white'
  }
} as const

export type JoinedTabsTone = keyof typeof FILTER_TABS_JOINED_COLOR.active

// ─── 안내 · 모드 스위치 ──────────────────────────────────────────────────────

/**
 * 안내 배너 (Callout) — 상자 / 아이콘 / 제목 아래 본문 색.
 * info 파랑 (BossConfigModal 자동 모드), warning 앰버 (월간 보스 주의, 시즌 가격),
 * danger 빨강 (주간 한도 도달)
 */
export const CALLOUT_COLOR = {
  info: {
    box: 'border-blue-200 bg-blue-50/80 text-blue-800 dark:border-blue-800/50 dark:bg-blue-950/30 dark:text-blue-200',
    icon: 'text-blue-500',
    body: 'text-blue-700/80 dark:text-blue-300/80'
  },
  warning: {
    box: 'border-amber-300 bg-amber-50/80 text-amber-900 dark:border-amber-700/50 dark:bg-amber-950/30 dark:text-amber-200',
    icon: 'text-amber-600 dark:text-amber-400',
    body: 'text-amber-800/90 dark:text-amber-200/90'
  },
  danger: {
    box: 'border-red-200 bg-red-50 text-red-600 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400',
    icon: 'text-red-500 dark:text-red-400',
    body: 'text-red-600/90 dark:text-red-300/90'
  }
} as const

export type CalloutTone = keyof typeof CALLOUT_COLOR

/** 수동/자동 보스 추적 모드 스위치 (BossConfigModal 헤더, Dashboard 캐릭터 카드) */
export const MODE_SWITCH_COLOR = {
  track: 'border-gray-300/70 bg-gray-200/80 dark:border-gray-600/70 dark:bg-gray-700/80',
  thumbManual: 'bg-white shadow-sm dark:bg-gray-800',
  thumbAuto: 'bg-blue-600',
  labelOn: 'text-gray-900 dark:text-gray-100',
  /** 자동 칸이 켜졌을 때 (파랑 위 흰 글자) */
  labelOnAuto: 'text-white',
  labelOff: 'text-gray-500 dark:text-gray-400',
  iconOn: 'fill-white text-white',
  iconOff: 'fill-none text-gray-400'
} as const

/** 선택·입력 필드 색 (Common/CharacterSelect, Common/DateRangeFilter) */
export const FIELD_COLOR = {
  trigger: 'bg-white text-gray-800 dark:bg-gray-800 dark:text-gray-100',
  /** 열린 드롭다운 트리거의 테두리·링 */
  triggerOpen: 'border-blue-400 ring-2 ring-blue-100 dark:border-blue-500 dark:ring-blue-900/40',
  triggerIdle:
    'border-gray-200 hover:border-gray-300 dark:border-gray-700 dark:hover:border-gray-600',
  panel: 'border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800',
  /** 키보드·마우스로 가리킨 항목 */
  optionActive: 'bg-gray-100 dark:bg-gray-700/70',
  optionSelected: 'text-blue-600 dark:text-blue-400',
  optionIdle: 'text-gray-800 dark:text-gray-100',
  dateInput:
    'border-gray-200 bg-white text-gray-900 dark:border-gray-700 dark:bg-gray-900 dark:text-white'
} as const
