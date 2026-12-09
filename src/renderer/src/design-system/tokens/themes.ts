/**
 * 앱 테마 — 설정 화면에서 하나를 고른다 (기본: 다크).
 *
 * - 화이트·다크는 기존 화면 그대로다. 다크는 <html class="dark">로 화면 코드의 dark: 변형을 켠다.
 * - 팔레트 테마(세이지·코랄 민트·미드나잇·린넨)는 ../themes.css가 Tailwind 기본 팔레트 변수를
 *   팔레트 색으로 바꿔 끼운다: 회색 계열(--color-gray-*, --color-slate-* → 바탕·테두리·글자)과
 *   주 강조색(--color-blue-* → 저장 버튼·선택된 탭·사이드바 선택 등). 화면 코드는 바꾸지 않는다.
 *   미드나잇은 다크 테마(dark 클래스 + 어두운 단계를 팔레트 색으로)다.
 * - 커스텀은 사용자가 고른 4색(ThemePalette)으로 ../themePalette.ts가 같은 변수를 계산해 <html>에 단다.
 * - <html data-theme="…">는 utils/theme.ts의 applyTheme이 붙인다.
 */

import type { SummaryCard } from './colors'

export const THEME_IDS = ['light', 'dark', 'sage', 'coral', 'midnight', 'linen', 'custom'] as const

export type ThemeId = (typeof THEME_IDS)[number]

/** 미리 만든 테마 (커스텀 제외) */
export type PresetThemeId = Exclude<ThemeId, 'custom'>

export const DEFAULT_THEME: ThemeId = 'dark'

export type ThemeScheme = 'light' | 'dark'

/**
 * 테마를 만드는 4색. 밝은 테마는 바탕 → 앱 바탕(canvas)·카드 안 옅은 바탕(gray-50)을 themePalette.ts lightSurfaces로
 * 서로 떼어 놓아 정하고, 보조 바탕 → gray-100(hover·탭·칩), 테두리 → gray-200,
 * 다크 테마(바탕이 어두우면)는 바탕 → gray-900, 보조 바탕 → gray-800(카드·사이드바), 테두리 → gray-700.
 * 강조 → blue (저장 버튼·선택된 탭·사이드바 선택). 모두 #rrggbb
 */
export interface ThemePalette {
  background: string
  panel: string
  border: string
  accent: string
}

export const THEME_PALETTE_ROLES = ['background', 'panel', 'border', 'accent'] as const

/** 대시보드 요약 카드 4종의 시작 색 (#rrggbb) — 테마 기본값, 또는 설정 > 테마 > 세부 설정에서 직접 고른 색 */
export type SummaryCardColors = Record<SummaryCard, string>

/** 설정 화면 테마 미리보기에 그리는 색 (팔레트 테마는 themes.css 값과 같아야 한다 — 테스트로 고정) */
export interface ThemePreviewColors {
  /** 앱 바탕 (bg-canvas — 밝은 팔레트 테마는 카드 안 옅은 바탕 gray-50과 다르다 / 다크 gray-900) */
  canvas: string
  /** 카드·사이드바 (bg-white / 다크 gray-800) */
  surface: string
  /** 테두리 (border-gray-200 / 다크 gray-700) */
  border: string
  /** 본문 글자 (text-gray-900 / 다크 gray-100) */
  text: string
  /** 주 강조색 — 저장 버튼·사이드바 선택 (bg-blue-600) */
  accent: string
}

export interface ThemeDefinition {
  label: string
  description: string
  /** dark면 dark: 변형을 켠다 */
  scheme: ThemeScheme
  preview: ThemePreviewColors
  /** 대표 색 — 팔레트 테마는 원본 Color Hunt 팔레트 4색 */
  swatches: readonly string[]
  /** 이 테마의 4색 — 커스텀 편집기의 "불러오기"가 쓴다 (미리보기 바탕·테두리와 같은 값) */
  roles: ThemePalette
  /**
   * 대시보드 요약 카드 4종의 기본 시작 색 — 카드 색 직접 고르기의 처음 값.
   * theme.css(화이트·다크는 신규 방식)·themes.css의 --color-card-*-start와 같아야 한다 (테스트로 고정)
   */
  cards: SummaryCardColors
}

export const THEMES: Record<PresetThemeId, ThemeDefinition> = {
  light: {
    label: '화이트',
    description: '밝은 화면',
    scheme: 'light',
    preview: {
      canvas: '#F9FAFB',
      surface: '#FFFFFF',
      border: '#E5E7EB',
      text: '#101828',
      accent: '#155DFC'
    },
    swatches: ['#FFFFFF', '#F9FAFB', '#E5E7EB', '#155DFC'],
    roles: { background: '#F9FAFB', panel: '#F3F4F6', border: '#E5E7EB', accent: '#155DFC' },
    cards: { forecast: '#155DFC', goal: '#6262FA', realized: '#0F84C5', point: '#45556C' }
  },
  dark: {
    label: '다크',
    description: '어두운 화면 · 기본값',
    scheme: 'dark',
    preview: {
      canvas: '#101828',
      surface: '#1E2939',
      border: '#364153',
      text: '#F3F4F6',
      accent: '#155DFC'
    },
    swatches: ['#101828', '#1E2939', '#364153', '#155DFC'],
    roles: { background: '#101828', panel: '#1E2939', border: '#364153', accent: '#155DFC' },
    cards: { forecast: '#155DFC', goal: '#6262FA', realized: '#0F84C5', point: '#45556C' }
  },
  sage: {
    label: '세이지',
    description: '세이지 그린 · 크림 베이지',
    scheme: 'light',
    preview: {
      canvas: '#F7F2EB',
      surface: '#FFFFFF',
      border: '#EAE2D6',
      text: '#1C1812',
      accent: '#6C7E46'
    },
    swatches: ['#8B9A6E', '#F7F2EB', '#EAE2D6', '#EEEEEE'],
    roles: { background: '#F7F2EB', panel: '#EEEEEE', border: '#EAE2D6', accent: '#8B9A6E' },
    cards: { forecast: '#687E3D', goal: '#967E31', realized: '#33724C', point: '#337F7D' }
  },
  coral: {
    label: '코랄 민트',
    description: '코랄 핑크 · 아쿠아 민트',
    scheme: 'light',
    preview: {
      canvas: '#E0FFFF',
      surface: '#FFFFFF',
      border: '#B1E5E6',
      text: '#0F1B1B',
      accent: '#CE5057'
    },
    swatches: ['#F29191', '#F7ADAD', '#B1E5E6', '#CCFBFA'],
    roles: { background: '#EBFFFF', panel: '#CCFBFA', border: '#B1E5E6', accent: '#F29191' },
    cards: { forecast: '#CA5553', goal: '#BA4E84', realized: '#0A8393', point: '#207E5D' }
  },
  midnight: {
    label: '미드나잇',
    description: '미드나잇 네이비 · 크림',
    scheme: 'dark',
    preview: {
      canvas: '#010736',
      surface: '#0D1C42',
      border: '#22396F',
      text: '#FCF1D0',
      accent: '#466ECC'
    },
    swatches: ['#010736', '#0D1C42', '#22396F', '#FCF1D0'],
    roles: { background: '#010736', panel: '#0D1C42', border: '#22396F', accent: '#466ECC' },
    cards: { forecast: '#466CC8', goal: '#795DBA', realized: '#2589BF', point: '#00717A' }
  },
  linen: {
    label: '린넨',
    description: '린넨 화이트 · 웜 그레이지',
    scheme: 'light',
    preview: {
      canvas: '#F3F1EE',
      surface: '#FFFFFF',
      border: '#E5DDD5',
      text: '#1B1815',
      accent: '#8E7657'
    },
    swatches: ['#F9F8F6', '#EFE9E3', '#D9CFC7', '#C9B59C'],
    roles: { background: '#F9F8F6', panel: '#EFE9E3', border: '#E5DDD5', accent: '#C9B59C' },
    cards: { forecast: '#82623A', goal: '#A86751', realized: '#787C3E', point: '#87515D' }
  }
}

/** 화이트·다크 테마에서 카드 색 방식을 '기존'으로 고른 경우의 시작 색 (theme.css :root[data-card-style='legacy']) */
export const LEGACY_CARD_COLORS: SummaryCardColors = {
  forecast: '#155DFC',
  goal: '#9810FA',
  realized: '#1DB882',
  point: '#1691B1'
}

/** 커스텀 테마 칸의 이름 (색은 사용자가 고른 팔레트로 그린다) */
export const CUSTOM_THEME = {
  label: '커스텀',
  description: '네 가지 색으로 직접 만드는 팔레트'
} as const

/** 커스텀 테마를 처음 고를 때의 팔레트 (세이지의 4색에서 시작) */
export const DEFAULT_CUSTOM_PALETTE: ThemePalette = { ...THEMES.sage.roles }

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === 'string' && (THEME_IDS as readonly string[]).includes(value)
}

/**
 * 화이트·다크 테마의 대시보드 요약 카드 색 방식 (기본값: 'legacy' — 처음 설치하면 다크 + 기존 카드 색).
 * - new: 블루 계열 넷 (로열 블루·인디고 바이올렛·애저·스틸 네이비)
 * - legacy: 이전 화면 카드 색 (블루→인디고, 보라→핑크, 에메랄드→틸, 시안→스카이)
 */
export const CARD_STYLES = ['new', 'legacy'] as const
export type CardStyle = (typeof CARD_STYLES)[number]
export const DEFAULT_CARD_STYLE: CardStyle = 'legacy'

export function isCardStyle(value: unknown): value is CardStyle {
  return typeof value === 'string' && (CARD_STYLES as readonly string[]).includes(value)
}
