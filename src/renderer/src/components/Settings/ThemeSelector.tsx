import React from 'react'
import { Check, ChevronRight } from 'lucide-react'
import {
  CUSTOM_THEME,
  DESKTOP_CONTROL,
  FONT_SIZE,
  RADIUS,
  THEME_IDS,
  THEMES,
  TRANSITION,
  buildThemeVariables,
  cx,
  type CardStyle,
  type ThemeId,
  type ThemePalette,
  type ThemePreviewColors
} from '../../design-system'

interface ThemeSelectorProps {
  value: ThemeId
  /** 커스텀 칸 미리보기에 쓰는 저장된 커스텀 팔레트 */
  customPalette: ThemePalette
  onChange: (theme: ThemeId) => void
  /** 대시보드 카드 색 방식 (신규 / 기존) */
  cardStyle?: CardStyle
  /** 대시보드 카드 색 변경 핸들러 (서브메뉴를 연 테마도 함께 알린다) */
  onCardStyleChange?: (cardStyle: CardStyle, theme: ThemeId) => void
  /** 세부 설정에서 대시보드 카드 색을 직접 고른 테마 — 신규/기존 대신 "직접"으로 표시한다 */
  cardColorThemes?: readonly ThemeId[]
}

interface ThemeCard {
  label: string
  description: string
  preview: ThemePreviewColors
  swatches: readonly string[]
}

/** 미리 만든 테마는 목록 값, 커스텀은 저장된 4색으로 계산한 미리보기 */
function themeCard(id: ThemeId, customPalette: ThemePalette): ThemeCard {
  if (id !== 'custom') return THEMES[id]
  const { background, panel, border, accent } = customPalette
  return {
    ...CUSTOM_THEME,
    preview: buildThemeVariables(customPalette).preview,
    swatches: [background, panel, border, accent]
  }
}

/** 테마 축소 화면 — 지금 테마와 관계없이 그 테마의 바탕·사이드바·카드·강조 버튼 색으로 그린다 */
function ThemePreview({ colors }: { colors: ThemePreviewColors }): React.JSX.Element {
  return (
    <div
      aria-hidden
      className={cx('flex h-14 gap-1.5 border p-1.5', RADIUS.control)}
      style={{ backgroundColor: colors.canvas, borderColor: colors.border }}
    >
      <div
        className="w-2.5 rounded-sm border"
        style={{ backgroundColor: colors.surface, borderColor: colors.border }}
      />
      <div
        className="flex flex-1 flex-col justify-between rounded border p-1.5"
        style={{ backgroundColor: colors.surface, borderColor: colors.border }}
      >
        <div
          className="h-1 w-3/4 rounded-full opacity-80"
          style={{ backgroundColor: colors.text }}
        />
        <div
          className="h-1 w-1/2 rounded-full opacity-35"
          style={{ backgroundColor: colors.text }}
        />
        <div className="h-2.5 w-7 self-end rounded-sm" style={{ backgroundColor: colors.accent }} />
      </div>
    </div>
  )
}

/** 설정 > 테마: 하나를 고른다 (화이트·다크는 호버 시 옆으로 대시보드 카드 색상 서브메뉴 슬라이딩, 선택 시 닫힘) */
export default function ThemeSelector({
  value,
  customPalette,
  onChange,
  cardStyle = 'new',
  onCardStyleChange,
  cardColorThemes = []
}: ThemeSelectorProps): React.JSX.Element {
  const [activeMenu, setActiveMenu] = React.useState<ThemeId | null>(null)

  return (
    <div
      role="group"
      aria-label="테마"
      className="grid grid-cols-2 gap-2 sm:grid-cols-4 2xl:grid-cols-7"
    >
      {THEME_IDS.map((id) => {
        const theme = themeCard(id, customPalette)
        const selected = id === value
        const hasCardStyleMenu = id === 'light' || id === 'dark'
        const isOpen = hasCardStyleMenu && activeMenu === id
        // 직접 고른 카드 색이 있으면 신규/기존 어느 쪽도 쓰이지 않는다
        const ownCardColors = cardColorThemes.includes(id)
        const activeCardStyle = ownCardColors ? null : cardStyle
        return (
          <div
            key={id}
            onMouseEnter={() => {
              if (hasCardStyleMenu) setActiveMenu(id)
            }}
            onMouseLeave={() => {
              if (hasCardStyleMenu) setActiveMenu(null)
            }}
            onFocus={() => {
              if (hasCardStyleMenu) setActiveMenu(id)
            }}
            onBlur={(e) => {
              if (hasCardStyleMenu && !e.currentTarget.contains(e.relatedTarget as Node)) {
                setActiveMenu(null)
              }
            }}
            className={cx('relative', isOpen ? 'z-30' : 'z-0')}
          >
            <button
              type="button"
              aria-pressed={selected}
              title={theme.description}
              onClick={() => {
                onChange(id)
                setActiveMenu(null)
              }}
              className={cx(
                'w-full flex flex-col gap-2 border p-2 text-left',
                RADIUS.panel,
                DESKTOP_CONTROL,
                TRANSITION,
                selected
                  ? 'border-blue-500 bg-blue-50 ring-1 ring-blue-500 dark:bg-blue-500/10'
                  : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50 dark:border-gray-700 dark:hover:border-gray-600 dark:hover:bg-gray-800'
              )}
            >
              <ThemePreview colors={theme.preview} />
              <span className="flex items-center justify-between gap-1">
                <span className="flex items-center gap-1 min-w-0">
                  <span
                    className={cx(
                      FONT_SIZE['12px'],
                      'font-semibold truncate',
                      selected
                        ? 'text-blue-700 dark:text-blue-300'
                        : 'text-gray-700 dark:text-gray-200'
                    )}
                  >
                    {theme.label}
                  </span>
                  {hasCardStyleMenu && selected && (
                    <span className="text-[10px] text-gray-400 dark:text-gray-500 font-normal shrink-0">
                      · {ownCardColors ? '직접' : cardStyle === 'legacy' ? '기존' : '신규'}
                    </span>
                  )}
                </span>
                <span className="flex items-center gap-0.5 shrink-0">
                  {hasCardStyleMenu && (
                    <ChevronRight
                      size={12}
                      className={cx(
                        'text-gray-400/70 transition-transform duration-200',
                        isOpen && 'text-blue-500 translate-x-0.5'
                      )}
                    />
                  )}
                  {selected && (
                    <Check size={13} className="shrink-0 text-blue-600 dark:text-blue-400" />
                  )}
                </span>
              </span>
              <span aria-hidden className="flex gap-1">
                {theme.swatches.map((color, index) => (
                  <span
                    // 커스텀은 같은 색을 두 번 고를 수 있어 자리로 구분한다 (항상 4칸)
                    key={index}
                    className="h-2.5 w-2.5 rounded-full border border-black/10 dark:border-white/15"
                    style={{ backgroundColor: color }}
                  />
                ))}
              </span>
            </button>

            {hasCardStyleMenu && (
              <div
                className={cx(
                  'absolute left-full top-0 pl-2 h-full z-30 flex items-center',
                  isOpen ? 'pointer-events-auto' : 'pointer-events-none'
                )}
              >
                <div
                  className={cx(
                    'flex flex-col gap-1.5 p-2 rounded-xl border shadow-xl backdrop-blur-md min-w-[144px] whitespace-nowrap',
                    'bg-white/95 border-gray-200 text-gray-900',
                    'dark:bg-gray-800/95 dark:border-gray-700 dark:text-gray-100',
                    'transition-all duration-200 ease-out',
                    isOpen
                      ? 'opacity-100 translate-x-0 visible'
                      : 'opacity-0 -translate-x-2 invisible'
                  )}
                >
                  <div className="px-1 text-[10px] font-semibold text-gray-400 dark:text-gray-500 tracking-wider">
                    대시보드 카드 색
                  </div>
                  <button
                    type="button"
                    title="신규 대시보드 카드 색상 (블루 톤)"
                    onClick={(e) => {
                      e.stopPropagation()
                      onCardStyleChange?.('new', id)
                      if (value !== id) onChange(id)
                      setActiveMenu(null)
                    }}
                    className={cx(
                      'flex items-center justify-between gap-2.5 px-2 py-1.5 rounded-lg text-xs transition-colors text-left w-full',
                      activeCardStyle === 'new' && selected
                        ? 'bg-blue-50 text-blue-700 font-semibold ring-1 ring-blue-500/30 dark:bg-blue-900/40 dark:text-blue-300'
                        : activeCardStyle === 'new'
                          ? 'bg-gray-100 text-gray-800 font-medium dark:bg-gray-700/60 dark:text-gray-200'
                          : 'text-gray-600 hover:bg-gray-100/70 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-gray-700/40 dark:hover:text-gray-200'
                    )}
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="flex gap-0.5" aria-hidden>
                        {['#2563eb', '#3b82f6', '#60a5fa', '#0284c7'].map((c, i) => (
                          <span
                            key={i}
                            className="h-2 w-2 rounded-full shrink-0"
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </span>
                      <span>신규</span>
                    </div>
                    {activeCardStyle === 'new' && (
                      <Check size={12} className="shrink-0 text-blue-600 dark:text-blue-400" />
                    )}
                  </button>

                  <button
                    type="button"
                    title="기존 대시보드 카드 색상 (4색 그라디언트)"
                    onClick={(e) => {
                      e.stopPropagation()
                      onCardStyleChange?.('legacy', id)
                      if (value !== id) onChange(id)
                      setActiveMenu(null)
                    }}
                    className={cx(
                      'flex items-center justify-between gap-2.5 px-2 py-1.5 rounded-lg text-xs transition-colors text-left w-full',
                      activeCardStyle === 'legacy' && selected
                        ? 'bg-blue-50 text-blue-700 font-semibold ring-1 ring-blue-500/30 dark:bg-blue-900/40 dark:text-blue-300'
                        : activeCardStyle === 'legacy'
                          ? 'bg-gray-100 text-gray-800 font-medium dark:bg-gray-700/60 dark:text-gray-200'
                          : 'text-gray-600 hover:bg-gray-100/70 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-gray-700/40 dark:hover:text-gray-200'
                    )}
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="flex gap-0.5" aria-hidden>
                        {['#2563eb', '#9333ea', '#059669', '#0891b2'].map((c, i) => (
                          <span
                            key={i}
                            className="h-2 w-2 rounded-full shrink-0"
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </span>
                      <span>기존</span>
                    </div>
                    {activeCardStyle === 'legacy' && (
                      <Check size={12} className="shrink-0 text-blue-600 dark:text-blue-400" />
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
