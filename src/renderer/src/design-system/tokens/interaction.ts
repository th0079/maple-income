/**
 * 상호작용 토큰 — 모든 디자인 시스템 컨트롤이 공통으로 갖는 동작 클래스.
 *
 * 커서: 데스크톱 관례대로 화살표를 유지한다 (Tailwind v4 기본값). 기존 버튼 245개 중
 * cursor-pointer는 82개뿐이고, BossConfigModal 등 대부분의 모달 버튼은 쓰지 않는다.
 * 포커스: index.css의 전역 :focus-visible 규칙(2px 외곽선, 기본 #3b82f6 · 팔레트 테마는 --app-focus-ring)을 따른다.
 */

/** 글자 선택 방지 + 프레임 없는 창의 끌기 영역에서도 클릭을 받는다 (theme.css의 app-no-drag) */
export const DESKTOP_CONTROL = 'select-none app-no-drag'

/** 색·배경 전환 (기존 버튼 245개 중 229개가 transition 사용) */
export const TRANSITION = 'transition'

/** 비활성 상태 */
export const DISABLED = {
  /** 텍스트 버튼 (BossConfigModal 저장 버튼 등) */
  control: 'disabled:cursor-not-allowed disabled:opacity-40',
  /** 아이콘 버튼은 면적이 작아 더 흐리게 (Ledger·PotionSession·DropManagementPanel 이동 버튼) */
  icon: 'disabled:cursor-not-allowed disabled:opacity-30'
} as const
