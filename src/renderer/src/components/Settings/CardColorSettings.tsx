import React, { useState } from 'react'
import { Check, ChevronDown, RotateCcw, SlidersHorizontal, Undo2 } from 'lucide-react'
import {
  Button,
  CUSTOM_THEME,
  DESKTOP_CONTROL,
  FONT_SIZE,
  RADIUS,
  SUMMARY_CARDS,
  SUMMARY_CARD_GRADIENT,
  THEMES,
  TRANSITION,
  cardColorIssues,
  cardColorVariables,
  cardColorsToSave,
  cx,
  isSameCardColors,
  type SummaryCard,
  type SummaryCardColors,
  type ThemeId
} from '../../design-system'
import ColorField from './ColorField'

/** 카드 이름과 미리보기 금액 (대시보드 카드 순서) */
const CARD_INFO: Record<SummaryCard, { label: string; hint: string; sample: string }> = {
  forecast: { label: '예상 수익', hint: '이번 주 보스 수익', sample: '65.5억' },
  goal: { label: '목표 자산', hint: '목표·현재 자산', sample: '500억' },
  realized: { label: '실현 수익', hint: '이번 주 실제 수익', sample: '32.1억' },
  point: { label: '메이플포인트 환산', hint: '메소 → 포인트', sample: '8,025P' }
}

const themeLabel = (theme: ThemeId): string =>
  theme === 'custom' ? CUSTOM_THEME.label : THEMES[theme].label

const lowerColors = (colors: SummaryCardColors): SummaryCardColors =>
  Object.fromEntries(
    SUMMARY_CARDS.map((card) => [card, colors[card].toLowerCase()])
  ) as SummaryCardColors

interface CardColorSettingsProps {
  /** 지금 고른 테마 — 카드 색은 테마마다 따로 저장한다 */
  theme: ThemeId
  /** 그 테마의 기본 카드 색 (직접 고른 색이 없을 때 대시보드에 쓰이는 색) */
  defaults: SummaryCardColors
  /** 그 테마에서 직접 골라 저장된 카드 색 (없으면 null) */
  value: SummaryCardColors | null
  onApply: (colors: SummaryCardColors) => void
  /** 직접 고른 색을 지우고 테마 기본 카드 색으로 돌아간다 */
  onReset: () => void
}

/** 미리보기 카드 4종 — 실제 대시보드와 같은 레시피(SUMMARY_CARD_GRADIENT)에 고르는 중인 색 변수를 단다 */
function CardPreview({ colors }: { colors: SummaryCardColors }): React.JSX.Element {
  return (
    <div
      aria-hidden
      style={cardColorVariables(colors) as React.CSSProperties}
      className="grid grid-cols-4 gap-2 select-none"
    >
      {SUMMARY_CARDS.map((card) => (
        <div
          key={card}
          className={cx(SUMMARY_CARD_GRADIENT[card], 'rounded-xl px-3 py-2.5 text-white shadow-sm')}
        >
          <p className={cx(FONT_SIZE['10px'], 'truncate opacity-80')}>{CARD_INFO[card].label}</p>
          <p className="text-base font-extrabold leading-tight tracking-tight">
            {CARD_INFO[card].sample}
          </p>
        </div>
      ))}
    </div>
  )
}

/**
 * 펼친 편집기 — 4색을 고르면 미리보기가 바로 바뀌고, [적용]을 눌러야 저장·반영된다.
 * 저장값(직접 고른 색 또는 테마 기본 색)이 바뀌면 부모가 key로 새로 그려 초안을 맞춘다
 */
export function CardColorEditor({
  theme,
  defaults,
  value,
  onApply,
  onReset
}: CardColorSettingsProps): React.JSX.Element {
  const saved = value ?? defaults
  const [draft, setDraft] = useState<SummaryCardColors>(() => lowerColors(saved))
  const dirty = !isSameCardColors(draft, saved)
  const { lowContrast, similar } = cardColorIssues(draft)

  const notes: string[] = [
    `${themeLabel(theme)} 테마에서만 쓰입니다. 고른 색에서 조금 진한 색으로 이어지는 그라데이션이 됩니다.`
  ]
  if (theme === 'light' || theme === 'dark') {
    notes.push('테마 칸의 대시보드 카드 색(신규·기존)을 다시 고르면 직접 고른 색은 지워집니다.')
  }
  for (const card of lowContrast) {
    notes.push(`${CARD_INFO[card].label} 카드가 밝아 흰 글자가 잘 보이지 않습니다.`)
  }
  for (const [a, b] of similar) {
    notes.push(`${CARD_INFO[a].label} 카드와 ${CARD_INFO[b].label} 카드 색이 거의 같습니다.`)
  }

  return (
    <div className="mt-3">
      <div className="grid grid-cols-2 gap-x-4 gap-y-3">
        {SUMMARY_CARDS.map((card) => (
          <ColorField
            key={card}
            id={`card-color-${card}`}
            label={CARD_INFO[card].label}
            hint={CARD_INFO[card].hint}
            value={draft[card]}
            onChange={(hex) => setDraft((prev) => ({ ...prev, [card]: hex }))}
          />
        ))}
      </div>

      <div className="mt-3 flex items-center gap-1.5">
        <span className={cx(FONT_SIZE['11px'], 'mr-0.5 text-gray-500 dark:text-gray-400')}>
          불러오기
        </span>
        <button
          type="button"
          onClick={() => setDraft(lowerColors(defaults))}
          className={cx(
            'inline-flex items-center gap-1 border border-gray-200 px-2 py-1 text-gray-600 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800',
            FONT_SIZE['11px'],
            RADIUS.pill,
            DESKTOP_CONTROL,
            TRANSITION
          )}
        >
          <span aria-hidden className="flex -space-x-1">
            {SUMMARY_CARDS.map((card) => (
              <span
                key={card}
                className="h-2.5 w-2.5 rounded-full border border-black/10 dark:border-white/15"
                style={{ backgroundColor: defaults[card] }}
              />
            ))}
          </span>
          테마 기본 색
        </button>
      </div>

      <p
        className={cx(
          FONT_SIZE['11px'],
          'mb-1.5 mt-4 font-semibold text-gray-500 dark:text-gray-400'
        )}
      >
        미리보기
      </p>
      <CardPreview colors={draft} />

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
          onClick={() => setDraft(lowerColors(saved))}
        >
          되돌리기
        </Button>
        <Button
          size="md"
          icon={Check}
          iconSize={13}
          disabled={!dirty}
          onClick={() => {
            // 테마 기본 색과 같으면 따로 저장하지 않고 직접 고른 색을 지운다
            const colors = cardColorsToSave(draft, defaults)
            if (colors) onApply(colors)
            else onReset()
          }}
        >
          적용
        </Button>
      </div>
    </div>
  )
}

/**
 * 설정 > 테마 > 세부 설정: 대시보드 요약 카드 4종(예상 수익·목표 자산·실현 수익·메이플포인트 환산)의 색을
 * 지금 테마에 한해 직접 고른다. 접어 두고, 펼치면 편집기가 열린다.
 * 직접 고른 색이 있으면 머리 줄의 [원래 색으로]로 바로 테마 기본 색으로 돌아가고, 설정 화면을 떠나기 전까지는
 * 그 테마에서 [되돌리기 취소]로 방금 지운 색을 다시 적용할 수 있다
 */
export default function CardColorSettings(props: CardColorSettingsProps): React.JSX.Element {
  const { theme, defaults, value, onApply, onReset } = props
  const [open, setOpen] = useState(false)
  /** 방금 [원래 색으로]로 지운 색 (그 테마에서만 되살린다) */
  const [cleared, setCleared] = useState<{ theme: ThemeId; colors: SummaryCardColors } | null>(null)
  const current = value ?? defaults
  const undo = !value && cleared?.theme === theme ? cleared.colors : null
  return (
    <div className="mt-4 border-t border-gray-200 pt-3 dark:border-gray-700">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((prev) => !prev)}
          className={cx(
            'flex min-w-0 flex-1 items-center gap-2 px-1 py-1 text-left',
            RADIUS.control,
            DESKTOP_CONTROL
          )}
        >
          <SlidersHorizontal size={14} className="shrink-0 text-gray-400 dark:text-gray-500" />
          <span className={cx(FONT_SIZE['12px'], 'font-semibold text-gray-700 dark:text-gray-200')}>
            세부 설정 · 대시보드 카드 색
          </span>
          <span
            className={cx(
              FONT_SIZE['10px'],
              'rounded-full px-1.5 py-0.5 font-semibold',
              value
                ? 'bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300'
                : 'bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400'
            )}
          >
            {value ? '직접 고른 색' : '테마 기본 색'}
          </span>
          <span aria-hidden className="ml-auto flex gap-1">
            {SUMMARY_CARDS.map((card) => (
              <span
                key={card}
                className="h-3 w-3 rounded-full border border-black/10 dark:border-white/15"
                style={{ backgroundColor: current[card] }}
              />
            ))}
          </span>
          <ChevronDown
            size={14}
            className={cx(
              'shrink-0 text-gray-400 transition-transform duration-200',
              open && 'rotate-180'
            )}
          />
        </button>
        {value && (
          <Button
            variant="ghost"
            size="xs"
            weight="normal"
            icon={RotateCcw}
            iconSize={12}
            title="직접 고른 카드 색을 지우고 테마 기본 색으로 돌아갑니다"
            onClick={() => {
              setCleared({ theme, colors: value })
              onReset()
            }}
          >
            원래 색으로
          </Button>
        )}
        {undo && (
          <Button
            variant="ghost"
            size="xs"
            weight="normal"
            icon={Undo2}
            iconSize={12}
            title="방금 지운 카드 색을 다시 적용합니다"
            onClick={() => {
              setCleared(null)
              onApply(undo)
            }}
          >
            되돌리기 취소
          </Button>
        )}
      </div>
      {open && (
        <CardColorEditor
          // 테마를 바꾸거나 적용·초기화로 저장값이 바뀌면 초안을 새 저장값으로 맞춘다
          key={`${theme}:${SUMMARY_CARDS.map((card) => current[card]).join()}:${value ? 'own' : 'default'}`}
          {...props}
        />
      )}
    </div>
  )
}
