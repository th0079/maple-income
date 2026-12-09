/**
 * 간격·크기·모서리 토큰 — 기존 화면에서 반복되는 패딩·높이·곡률을 그대로 모은 규격.
 *
 * 텍스트 버튼은 고정 높이(h-*) 대신 "세로 패딩 + 줄 높이"로 높이를 만든다
 * (text-xs 줄 높이 16px, text-sm 20px). 테두리가 있는 변형(outline)은 위아래 1px씩 더 커지며,
 * 이는 기존 화면과 같다.
 */

/** 텍스트 버튼 크기별 패딩 (높이는 CONTROL_HEIGHT_PX) */
export const CONTROL_PADDING = {
  /** 24px · h-6 — InlineDeleteConfirm, 대시보드 소형 액션 */
  xs: 'px-2 py-1',
  /** 28px · h-7 — 모달·카드 툴바 (BossConfigModal 프리셋, 드롭 아이템 등록) */
  sm: 'px-2.5 py-1.5',
  /** 32px · h-8 — 패널 액션 (대시보드·설정) */
  md: 'px-3 py-2',
  /** 36px · h-9 — 모달 푸터 저장/취소 (BossConfigModal, BossChecklist, Dashboard) */
  lg: 'px-4 py-2',
  /** 40px · h-10 — 페이지 주 액션 (착용 장비 조회, 캐릭터 히스토리 새로고침) */
  xl: 'px-4 py-2.5'
} as const

export type ControlSize = keyof typeof CONTROL_PADDING

/** 텍스트 버튼의 렌더링 높이(px). 문서·테스트용 (테두리 없는 변형 기준) */
export const CONTROL_HEIGHT_PX: Record<ControlSize, number> = {
  xs: 24,
  sm: 28,
  md: 32,
  lg: 36,
  xl: 40
}

/** 아이콘 전용 버튼 크기 */
export const ICON_CONTROL_SIZE = {
  /** 아이콘 + 4px — 모달 닫기 (BossConfigModal) */
  xs: 'p-1',
  /** 아이콘 + 6px — 카드 행 액션·닫기 (DropItemSettings, PartySplitModal) */
  sm: 'p-1.5',
  /** 32px 정사각 — 월 이동 (Ledger, PotionSession), 드롭 행 액션 */
  md: 'h-8 w-8',
  /** 36px 정사각 — 기간 이동 (DropManagementPanel, IncomePage) */
  lg: 'h-9 w-9'
} as const

export type IconControlSize = keyof typeof ICON_CONTROL_SIZE

/** 아이콘 전용 버튼의 기본 아이콘 크기(px) — 닫기 X 18, 이동 화살표 16 */
export const ICON_GLYPH_PX: Record<IconControlSize, number> = {
  xs: 18,
  sm: 18,
  md: 16,
  lg: 16
}

/** 모서리 곡률 */
export const RADIUS = {
  /** 4px — 8px 꼬리표 (파티 인원·난이도) */
  tag: 'rounded',
  /** 6px — 채움형 탭의 탭 */
  tab: 'rounded-md',
  /** 8px — 버튼·입력 등 기본 컨트롤 */
  control: 'rounded-lg',
  /** 12px — 패널·드롭다운, 페이지 주 액션 버튼, 36px 아이콘 버튼 */
  panel: 'rounded-xl',
  /** 16px — 카드·모달 */
  card: 'rounded-2xl',
  /** 캡슐 뱃지 */
  pill: 'rounded-full'
} as const

/** 아이콘과 글자 사이 등 요소 간격 */
export const GAP = {
  /** 4px — 소형 버튼·뱃지 안 아이콘 간격 */
  tight: 'gap-1',
  /** 6px — 버튼 안 아이콘 간격 */
  control: 'gap-1.5',
  /** 8px — 안내 배너 아이콘과 글 사이 */
  item: 'gap-2',
  /** 12px — 모달 헤더·툴바·푸터 양끝 그룹 간격 */
  bar: 'gap-3'
} as const

/** 모달 헤더·툴바·푸터 띠의 패딩 */
export const MODAL_BAR_PADDING = {
  /** 헤더·푸터 기본 (PartySplitModal, SharePreviewModal, ProfileEditModal) */
  regular: 'px-5 py-4',
  /** 헤더·푸터 압축 (BossConfigModal) */
  compact: 'px-5 py-3.5',
  /** 헤더 아래 탭·필터 툴바 (BossConfigModal) */
  toolbar: 'px-5 py-2.5'
} as const
