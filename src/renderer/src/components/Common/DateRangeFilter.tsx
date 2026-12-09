import { useEffect, useState } from 'react'
import { CalendarDays } from 'lucide-react'
import { Button, DATE_INPUT_CLASS, FilterTabs, type FilterTabOption } from '../../design-system'
import { getPresetDateRange, todayKST, type DateRange, type RangePreset } from '../../utils/kstDate'

export type { DateRange, RangePreset }

const RANGE_OPTIONS: Array<FilterTabOption<RangePreset>> = [
  { value: '7d', label: '7일' },
  { value: '30d', label: '30일' },
  { value: '1y', label: '1년' },
  { value: 'all', label: '전체' },
  { value: 'custom', label: '기간 설정' }
]

/** 강화 기록·캐릭터 히스토리 공통 기간 선택 (프리셋 + 직접 기간 설정) */
export default function DateRangeFilter({
  preset,
  range,
  allStartDate,
  minDate,
  onChange
}: {
  preset: RangePreset
  range: DateRange
  allStartDate: string
  /** 직접 설정 시 선택할 수 있는 가장 이른 날짜 */
  minDate?: string
  onChange: (preset: RangePreset, range: DateRange) => void
}): React.JSX.Element {
  const [draftStart, setDraftStart] = useState(range.startDate)
  const [draftEnd, setDraftEnd] = useState(range.endDate)

  // 프리셋으로 기간이 바뀌면 입력칸도 맞춘다
  useEffect(() => {
    setDraftStart(range.startDate)
    setDraftEnd(range.endDate)
  }, [range.startDate, range.endDate])

  function handlePresetChange(next: RangePreset): void {
    if (next === 'custom') {
      onChange('custom', range)
      return
    }
    onChange(next, getPresetDateRange(next, allStartDate))
  }

  const isDraftValid = Boolean(draftStart && draftEnd && draftStart <= draftEnd)

  return (
    <div className="flex flex-wrap items-center gap-2">
      <FilterTabs options={RANGE_OPTIONS} value={preset} onChange={handlePresetChange} size="sm" />
      {preset === 'custom' && (
        <div className="flex flex-wrap items-center gap-1.5">
          <CalendarDays size={14} className="text-gray-400" />
          <input
            type="date"
            value={draftStart}
            min={minDate}
            max={todayKST()}
            onChange={(event) => setDraftStart(event.target.value)}
            className={DATE_INPUT_CLASS}
          />
          <span className="text-xs text-gray-400">~</span>
          <input
            type="date"
            value={draftEnd}
            min={minDate}
            max={todayKST()}
            onChange={(event) => setDraftEnd(event.target.value)}
            className={DATE_INPUT_CLASS}
          />
          <Button
            onClick={() =>
              isDraftValid && onChange('custom', { startDate: draftStart, endDate: draftEnd })
            }
            disabled={!isDraftValid}
            size="xs"
          >
            적용
          </Button>
          {!isDraftValid && draftStart && draftEnd && (
            <span className="text-xs text-red-500">시작일이 종료일보다 늦습니다.</span>
          )}
        </div>
      )}
    </div>
  )
}
