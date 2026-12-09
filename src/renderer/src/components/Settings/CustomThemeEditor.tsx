import React, { useState } from 'react'
import { Check, RotateCcw } from 'lucide-react'
import {
  Button,
  DESKTOP_CONTROL,
  FONT_SIZE,
  RADIUS,
  THEMES,
  THEME_PALETTE_ROLES,
  TRANSITION,
  buildThemeVariables,
  contrastRatio,
  cx,
  type PresetThemeId,
  type SummaryCardColors,
  type ThemePalette,
  type ThemeScheme
} from '../../design-system'
import ColorField from './ColorField'
import ThemeExample from './ThemeExample'

type Role = (typeof THEME_PALETTE_ROLES)[number]

/** 역할 이름과 화면에서 쓰이는 곳 (밝은/다크 화면에서 쓰이는 곳이 다르다) */
const ROLE_INFO: Record<Role, { label: string; usage: Record<ThemeScheme, string> }> = {
  background: { label: '바탕', usage: { light: '앱 배경', dark: '앱 배경' } },
  panel: { label: '보조 바탕', usage: { light: 'hover·탭·칩 배경', dark: '카드·사이드바' } },
  border: { label: '테두리', usage: { light: '카드·구분선', dark: '테두리·hover' } },
  accent: { label: '강조', usage: { light: '버튼·선택 표시', dark: '버튼·선택 표시' } }
}

/** 테두리와 바탕의 대비가 이보다 낮으면 구분선이 거의 보이지 않는다 */
const MIN_BORDER_CONTRAST = 1.08

const PRESET_IDS = Object.keys(THEMES) as PresetThemeId[]

const isSamePalette = (a: ThemePalette, b: ThemePalette): boolean =>
  THEME_PALETTE_ROLES.every((role) => a[role].toLowerCase() === b[role].toLowerCase())

function lowerPalette(palette: ThemePalette): ThemePalette {
  return {
    background: palette.background.toLowerCase(),
    panel: palette.panel.toLowerCase(),
    border: palette.border.toLowerCase(),
    accent: palette.accent.toLowerCase()
  }
}

interface CustomThemeEditorProps {
  /** 저장된 커스텀 팔레트. 바뀌면(적용 후) 부모가 key로 편집기를 새로 그려 초안을 맞춘다 */
  value: ThemePalette
  onApply: (palette: ThemePalette) => void
  /** 커스텀 테마의 대시보드 카드 색을 직접 골랐으면 예시 화면 카드도 그 색으로 */
  cardColors?: SummaryCardColors | null
}

/** 설정 > 테마 > 커스텀: 4색을 고르면 예시 화면이 바로 바뀌고, [적용]을 눌러야 앱 전체에 반영된다 */
export default function CustomThemeEditor({
  value,
  onApply,
  cardColors
}: CustomThemeEditorProps): React.JSX.Element {
  const [draft, setDraft] = useState<ThemePalette>(() => lowerPalette(value))
  const { scheme, variables } = buildThemeVariables(draft)
  const dirty = !isSamePalette(draft, value)
  const setRole = (role: Role, hex: string): void => setDraft((prev) => ({ ...prev, [role]: hex }))

  const notes: string[] = [
    scheme === 'dark'
      ? '바탕이 어두워 다크 화면으로 만들어집니다.'
      : '바탕이 밝아 밝은 화면으로 만들어집니다.'
  ]
  if (variables['--color-blue-600'] !== draft.accent) {
    notes.push('강조색이 밝아 버튼은 흰 글자가 보이도록 같은 계열의 진한 색으로 칠해집니다.')
  }
  if (contrastRatio(draft.border, draft.background) < MIN_BORDER_CONTRAST) {
    notes.push('테두리가 바탕과 거의 같아 구분선이 잘 보이지 않습니다.')
  }

  return (
    <div className="mt-4 border-t border-gray-200 pt-4 dark:border-gray-700">
      <div className="grid grid-cols-2 gap-x-4 gap-y-3">
        {THEME_PALETTE_ROLES.map((role) => (
          <ColorField
            key={role}
            id={`custom-theme-${role}`}
            label={ROLE_INFO[role].label}
            hint={ROLE_INFO[role].usage[scheme]}
            value={draft[role]}
            onChange={(hex) => setRole(role, hex)}
          />
        ))}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <span className={cx(FONT_SIZE['11px'], 'mr-0.5 text-gray-500 dark:text-gray-400')}>
          불러오기
        </span>
        {PRESET_IDS.map((id) => {
          const { label, roles } = THEMES[id]
          return (
            <button
              key={id}
              type="button"
              onClick={() => setDraft(lowerPalette(roles))}
              className={cx(
                'inline-flex items-center gap-1 border border-gray-200 px-2 py-1 text-gray-600 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800',
                FONT_SIZE['11px'],
                RADIUS.pill,
                DESKTOP_CONTROL,
                TRANSITION
              )}
            >
              <span aria-hidden className="flex -space-x-1">
                {THEME_PALETTE_ROLES.map((role) => (
                  <span
                    key={role}
                    className="h-2.5 w-2.5 rounded-full border border-black/10 dark:border-white/15"
                    style={{ backgroundColor: roles[role] }}
                  />
                ))}
              </span>
              {label}
            </button>
          )
        })}
      </div>

      <p
        className={cx(
          FONT_SIZE['11px'],
          'mb-1.5 mt-4 font-semibold text-gray-500 dark:text-gray-400'
        )}
      >
        예시 화면
      </p>
      <ThemeExample palette={draft} cardColors={cardColors} />

      <ul className={cx(FONT_SIZE['11px'], 'mt-2 space-y-0.5 text-gray-500 dark:text-gray-400')}>
        {notes.map((note) => (
          <li key={note}>· {note}</li>
        ))}
      </ul>

      <div className="mt-3 flex items-center justify-end gap-2">
        {dirty && (
          <span className={cx(FONT_SIZE['11px'], 'mr-auto text-amber-600 dark:text-amber-400')}>
            적용하지 않은 변경이 있습니다
          </span>
        )}
        <Button
          variant="ghost"
          size="md"
          weight="normal"
          icon={RotateCcw}
          iconSize={13}
          disabled={!dirty}
          onClick={() => setDraft(lowerPalette(value))}
        >
          되돌리기
        </Button>
        <Button
          size="md"
          icon={Check}
          iconSize={13}
          disabled={!dirty}
          onClick={() => onApply(draft)}
        >
          적용
        </Button>
      </div>
    </div>
  )
}
