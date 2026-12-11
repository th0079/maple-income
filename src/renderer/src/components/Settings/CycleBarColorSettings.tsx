import React, { useState } from 'react'
import { Check, ChevronDown, RotateCcw, SlidersHorizontal } from 'lucide-react'
import { Button, DESKTOP_CONTROL, FONT_SIZE, RADIUS, TRANSITION, cx } from '../../design-system'
import {
  CUSTOM_CYCLE_AMOUNT_CLASS,
  CYCLE_BAR_KEYS,
  DEFAULT_CYCLE_BAR_COLORS,
  cycleBarColorsToSave,
  isSameCycleBarColors,
  resolveCycleBarColors,
  type CycleBarColors,
  type CycleBarKey
} from '../../utils/cycleBarColors'
import ColorField from './ColorField'

const BAR_LABEL: Record<CycleBarKey, { label: string; hint: string }> = {
  weekly: { label: '주간', hint: '진행 중' },
  daily: { label: '일간', hint: '진행 중' },
  monthly: { label: '월간', hint: '진행 중' },
  complete: { label: '완료', hint: '모두 처치' }
}

/** 미리보기 줄 (대시보드 캐릭터 카드와 같은 모양) — 진행 중 칸과 완료 칸에 같은 줄을 그린다 */
const PREVIEW_ROWS: {
  key: Exclude<CycleBarKey, 'complete'>
  current: number
  total: number
  amount: string
}[] = [
  { key: 'weekly', current: 8, total: 12, amount: '18.4억' },
  { key: 'daily', current: 1, total: 2, amount: '1,400만' },
  { key: 'monthly', current: 1, total: 2, amount: '12.5억' }
]

function BarPreview({ colors }: { colors: Record<CycleBarKey, string> }): React.JSX.Element {
  return (
    <div aria-hidden className="flex select-none gap-6">
      {([false, true] as const).map((complete) => (
        <div key={String(complete)} className="w-56">
          <p className={cx(FONT_SIZE['10px'], 'mb-1 text-gray-400 dark:text-gray-500')}>
            {complete ? '완료' : '진행 중'}
          </p>
          <BarPreviewRows colors={colors} complete={complete} />
        </div>
      ))}
    </div>
  )
}

function BarPreviewRows({
  colors,
  complete
}: {
  colors: Record<CycleBarKey, string>
  complete: boolean
}): React.JSX.Element {
  return (
    <div className="space-y-1.5 tabular-nums">
      {PREVIEW_ROWS.map(({ key, total, amount, ...row }) => {
        const current = complete ? total : row.current
        const barColor = complete ? colors.complete : colors[key]
        return (
          <div key={key} className="flex items-center gap-1">
            <span
              className={cx(FONT_SIZE['10px'], 'w-6 shrink-0 text-gray-400 dark:text-gray-500')}
            >
              {BAR_LABEL[key].label}
            </span>
            <div className="flex h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-gray-200/90 dark:bg-gray-600/80">
              <div
                className="h-full rounded-full"
                style={{ width: `${(current / total) * 100}%`, backgroundColor: barColor }}
              />
            </div>
            <span
              className={cx(
                FONT_SIZE['10px'],
                'w-7 shrink-0 text-right text-gray-500 dark:text-gray-400'
              )}
            >
              {current}/{total}
            </span>
            <span
              className={cx(
                FONT_SIZE['11px'],
                'w-14 shrink-0 text-right font-semibold',
                CUSTOM_CYCLE_AMOUNT_CLASS
              )}
              style={{ '--cycle-color': colors[key] } as React.CSSProperties}
            >
              {amount}
            </span>
          </div>
        )
      })}
    </div>
  )
}

interface CycleBarColorSettingsProps {
  /** 직접 고른 막대 색 (없는 항목은 기본 색) */
  value: CycleBarColors
  onApply: (colors: CycleBarColors) => void
}

/** 펼친 편집기 — 4색을 고르면 미리보기가 바로 바뀌고, [적용]을 눌러야 저장·반영된다 */
function CycleBarColorEditor({ value, onApply }: CycleBarColorSettingsProps): React.JSX.Element {
  const [draft, setDraft] = useState<Record<CycleBarKey, string>>(() =>
    resolveCycleBarColors(value)
  )
  const dirty = !isSameCycleBarColors(cycleBarColorsToSave(draft), value)

  return (
    <div className="mt-3">
      <div className="grid grid-cols-2 gap-x-4 gap-y-3">
        {CYCLE_BAR_KEYS.map((key) => (
          <ColorField
            key={key}
            id={`cycle-bar-color-${key}`}
            label={BAR_LABEL[key].label}
            hint={BAR_LABEL[key].hint}
            value={draft[key]}
            onChange={(hex) => setDraft((prev) => ({ ...prev, [key]: hex }))}
          />
        ))}
      </div>

      <div className="mt-3 flex items-center gap-1.5">
        <span className={cx(FONT_SIZE['11px'], 'mr-0.5 text-gray-500 dark:text-gray-400')}>
          불러오기
        </span>
        <button
          type="button"
          onClick={() => setDraft({ ...DEFAULT_CYCLE_BAR_COLORS })}
          className={cx(
            'inline-flex items-center gap-1 border border-gray-200 px-2 py-1 text-gray-600 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800',
            FONT_SIZE['11px'],
            RADIUS.pill,
            DESKTOP_CONTROL,
            TRANSITION
          )}
        >
          <span aria-hidden className="flex -space-x-1">
            {CYCLE_BAR_KEYS.map((key) => (
              <span
                key={key}
                className="h-2.5 w-2.5 rounded-full border border-black/10 dark:border-white/15"
                style={{ backgroundColor: DEFAULT_CYCLE_BAR_COLORS[key] }}
              />
            ))}
          </span>
          기본 색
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
      <BarPreview colors={draft} />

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
          onClick={() => setDraft(resolveCycleBarColors(value))}
        >
          되돌리기
        </Button>
        <Button
          size="md"
          icon={Check}
          iconSize={13}
          disabled={!dirty}
          onClick={() => onApply(cycleBarColorsToSave(draft))}
        >
          적용
        </Button>
      </div>
    </div>
  )
}

/**
 * 설정 > 테마 > 세부 설정: 대시보드 캐릭터 카드의 주간·일간·월간 진행 막대와 완료 막대 색을 고른다.
 * 모든 테마에 함께 쓰이고, 직접 고르지 않은 색은 테마 톤이 걸린 기본 색을 쓴다
 */
export default function CycleBarColorSettings({
  value,
  onApply
}: CycleBarColorSettingsProps): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const custom = Object.keys(value).length > 0
  const current = resolveCycleBarColors(value)
  return (
    <div className="mt-3 border-t border-gray-200 pt-3 dark:border-gray-700">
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
            세부 설정 · 캐릭터 카드 진행 막대 색
          </span>
          <span
            className={cx(
              FONT_SIZE['10px'],
              'rounded-full px-1.5 py-0.5 font-semibold',
              custom
                ? 'bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300'
                : 'bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400'
            )}
          >
            {custom ? '직접 고른 색' : '기본 색'}
          </span>
          <span aria-hidden className="ml-auto flex gap-1">
            {CYCLE_BAR_KEYS.map((key) => (
              <span
                key={key}
                className="h-3 w-3 rounded-full border border-black/10 dark:border-white/15"
                style={{ backgroundColor: current[key] }}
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
        {custom && (
          <Button
            variant="ghost"
            size="xs"
            weight="normal"
            icon={RotateCcw}
            iconSize={12}
            onClick={() => onApply({})}
          >
            원래 색으로
          </Button>
        )}
      </div>
      {open && (
        <CycleBarColorEditor
          // 적용·초기화로 저장값이 바뀌면 초안을 새 저장값으로 맞춘다
          key={CYCLE_BAR_KEYS.map((key) => value[key] ?? '').join()}
          value={value}
          onApply={onApply}
        />
      )}
    </div>
  )
}
