import { useMemo, useState } from 'react'
import { Box, Search, Sparkles } from 'lucide-react'
import { useSettingsStore } from '../../../stores/settingsStore'
import { notifySuccess, notifyUndoable } from '../../../stores/noticeStore'
import { reportPersistError } from '../../../utils/errorReporting'
import { formatMesoInput, parseMesoInput } from '../../../utils/koreanNumber'
import { matchItemSearch } from '../../../utils/koreanSearch'
import {
  CUBE_CATALOG,
  CUBE_PRICE_GROUPS,
  areCubePricesEqual,
  revertCubePrices,
  collectExtraCubeNames,
  normalizeCubePrices,
  resolveCubeCatalogKey,
  type CubePriceGroup
} from '../../../utils/cubePrices'
import { FilterTabs, cx, type FilterTabOption } from '../../../design-system'
import FormDialog from '../../Common/FormDialog'
import KoreanAmountHint from '../../Common/KoreanAmountHint'
import ResetInputsButton from '../../Common/ResetInputsButton'
import { getCubeImageUrl } from '../lib/itemImages'

type GroupFilter = 'all' | CubePriceGroup | 'other'

interface CubeSection {
  id: CubePriceGroup | 'other'
  label: string
  names: string[]
}

function buildInitialInputs(prices: Record<string, number>): Record<string, string> {
  const inputs: Record<string, string> = {}
  for (const [name, price] of Object.entries(prices)) {
    if (price > 0) inputs[name] = formatMesoInput(String(price))
  }
  return inputs
}

/**
 * 큐브 가격 등록 팝업: 메이플스토리 큐브 전체(일반·카르마·메멘토·대적자·이벤트 및 기록에서 발견된 기타 큐브)의
 * 개당 가격을 입력해 저장한다. 저장된 가격은 강화 기록 큐브 감정 비용에 더해 반영된다.
 */
export default function CubePriceModal({
  historyCubeTypes,
  onClose
}: {
  historyCubeTypes: readonly string[]
  onClose: () => void
}): React.JSX.Element {
  const savedPrices = useSettingsStore((state) => state.cubePrices)
  const setCubePrices = useSettingsStore((state) => state.setCubePrices)

  const [inputs, setInputs] = useState<Record<string, string>>(() =>
    buildInitialInputs(savedPrices)
  )
  const [groupFilter, setGroupFilter] = useState<GroupFilter>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [saving, setSaving] = useState(false)

  const extraCubeNames = useMemo(
    () => collectExtraCubeNames(historyCubeTypes, savedPrices),
    [historyCubeTypes, savedPrices]
  )

  const usedCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const raw of historyCubeTypes) {
      const key = resolveCubeCatalogKey(raw)
      if (!key) continue
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    return counts
  }, [historyCubeTypes])

  const groupOptions = useMemo<Array<FilterTabOption<GroupFilter>>>(() => {
    const options: Array<FilterTabOption<GroupFilter>> = [
      { value: 'all', label: '전체' },
      ...CUBE_PRICE_GROUPS.map((group) => ({ value: group.id, label: group.label }))
    ]
    if (extraCubeNames.length > 0) options.push({ value: 'other', label: '기타' })
    return options
  }, [extraCubeNames.length])

  const activeGroup: GroupFilter =
    groupFilter === 'other' && extraCubeNames.length === 0 ? 'all' : groupFilter

  const sections = useMemo<CubeSection[]>(() => {
    const allSections: CubeSection[] = CUBE_PRICE_GROUPS.map((group) => ({
      id: group.id,
      label: group.label,
      names: CUBE_CATALOG.filter((cube) => cube.group === group.id).map((cube) => cube.name)
    }))
    if (extraCubeNames.length > 0) {
      allSections.push({ id: 'other', label: '기타', names: extraCubeNames })
    }
    return allSections
      .filter((section) => activeGroup === 'all' || section.id === activeGroup)
      .map((section) => ({
        ...section,
        names: section.names.filter((name) => matchItemSearch(name, searchQuery))
      }))
      .filter((section) => section.names.length > 0)
  }, [activeGroup, extraCubeNames, searchQuery])

  const draftPrices = useMemo(() => {
    const next: Record<string, number> = {}
    for (const [name, raw] of Object.entries(inputs)) {
      const parsed = parseMesoInput(raw)
      if (parsed > 0) next[name] = parsed
    }
    return normalizeCubePrices(next)
  }, [inputs])

  const registeredCount = Object.keys(draftPrices).length
  const hasChanges = !areCubePricesEqual(savedPrices, draftPrices)

  function handleChange(name: string, raw: string): void {
    const formatted = formatMesoInput(raw)
    setInputs((prev) => {
      if (!formatted) {
        if (!Object.hasOwn(prev, name)) return prev
        const next = { ...prev }
        delete next[name]
        return next
      }
      return { ...prev, [name]: formatted }
    })
  }

  async function handleSave(): Promise<void> {
    setSaving(true)
    try {
      const before = { ...useSettingsStore.getState().cubePrices }
      const after = draftPrices
      await setCubePrices(after)
      const removedCount = Object.keys(before).filter((key) => !Object.hasOwn(after, key)).length
      const afterCount = Object.keys(after).length
      if (removedCount > 0) {
        const message =
          afterCount === 0
            ? '큐브 가격 초기화'
            : `큐브 가격 저장 · ${afterCount.toLocaleString()}종`
        const saved = useSettingsStore.getState().cubePrices
        notifyUndoable(message, async () => {
          const store = useSettingsStore.getState()
          const prices = revertCubePrices(before, saved, store.cubePrices)
          if (!prices) return false
          await store.setCubePrices(prices)
          return true
        })
      } else {
        notifySuccess(`큐브 가격 저장 · ${afterCount.toLocaleString()}종`)
      }
      onClose()
    } catch (err) {
      reportPersistError(err)
    } finally {
      setSaving(false)
    }
  }

  return (
    <FormDialog
      title="큐브 가격 등록"
      icon={Box}
      iconClassName="bg-violet-500/15 text-violet-600 dark:text-violet-400"
      widthClassName="max-w-2xl"
      saveLabel="저장"
      canSave={hasChanges}
      saving={saving}
      onSave={() => void handleSave()}
      onClose={onClose}
    >
      <div className="space-y-2.5" data-cube-price-modal>
        <FilterTabs
          options={groupOptions}
          value={activeGroup}
          onChange={setGroupFilter}
          size="sm"
          aria-label="큐브 분류"
        />

        <div className="flex min-h-8 flex-wrap items-center gap-2">
          <div className="relative min-w-44 flex-1">
            <Search
              size={14}
              className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-gray-400"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="큐브 검색"
              aria-label="큐브 검색"
              data-cube-price-search
              className="w-full rounded-lg border border-gray-300 bg-white py-1.5 pr-3 pl-8 text-xs text-gray-900 focus:ring-2 focus:ring-blue-400 focus:outline-none dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100"
            />
          </div>
          <span
            className="text-xs font-medium text-gray-500 tabular-nums dark:text-gray-400"
            data-cube-price-count
          >
            등록 {registeredCount.toLocaleString()}종
          </span>
          {registeredCount > 0 && (
            <ResetInputsButton label="전체 비우기" size="xs" onClick={() => setInputs({})} />
          )}
        </div>
      </div>

      {/* 탭·검색을 바꿔도 팝업 크기가 흔들리지 않도록 목록 높이를 고정한다 */}
      <div className="h-[min(55vh,520px)] space-y-4 overflow-y-auto pr-1 [scrollbar-gutter:stable]">
        {sections.length === 0 ? (
          <p className="py-10 text-center text-sm text-gray-500 dark:text-gray-400">
            검색 결과가 없습니다.
          </p>
        ) : (
          sections.map((section) => (
            <section key={section.id} className="space-y-1.5">
              <h3 className="flex items-center justify-between text-xs font-bold text-gray-700 dark:text-gray-200">
                <span>{section.label}</span>
                <span className="font-semibold text-gray-400 tabular-nums dark:text-gray-500">
                  {section.names.length.toLocaleString()}
                </span>
              </h3>
              <div className="space-y-1.5">
                {section.names.map((name) => {
                  const value = Object.hasOwn(inputs, name) ? inputs[name] : ''
                  const hasPrice = parseMesoInput(value) > 0
                  const imageUrl = getCubeImageUrl(name)
                  const usedCount = usedCounts.get(name) ?? 0
                  return (
                    <div
                      key={name}
                      data-cube-price-row={name}
                      className={cx(
                        'flex items-center gap-3 rounded-xl border px-3 pt-2.5 pb-5 transition',
                        hasPrice
                          ? 'border-violet-300 bg-violet-50/40 dark:border-violet-700/60 dark:bg-violet-900/15'
                          : 'border-gray-200 dark:border-gray-700'
                      )}
                    >
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900">
                        {imageUrl ? (
                          <img src={imageUrl} alt="" className="h-7 w-7 object-contain" />
                        ) : (
                          <Sparkles size={16} className="text-gray-400 dark:text-gray-500" />
                        )}
                      </div>
                      <div className="flex min-w-0 flex-1 items-center gap-1.5">
                        <p
                          className="truncate text-sm font-semibold text-gray-900 dark:text-white"
                          title={name}
                        >
                          {name}
                        </p>
                        {usedCount > 0 && (
                          <span className="shrink-0 rounded-full bg-violet-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700 tabular-nums dark:text-violet-300">
                            {usedCount.toLocaleString()}회
                          </span>
                        )}
                      </div>
                      <div className="relative w-44 shrink-0">
                        <input
                          value={value}
                          onChange={(event) => handleChange(name, event.target.value)}
                          aria-label={`${name} 가격`}
                          inputMode="numeric"
                          placeholder="0"
                          data-cube-price-input={name}
                          className="w-full rounded-lg border border-gray-300 bg-white py-1.5 pr-10 pl-2.5 text-right text-sm font-semibold text-gray-900 tabular-nums focus:ring-2 focus:ring-blue-400 focus:outline-none dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100"
                        />
                        <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[11px] text-gray-400">
                          메소
                        </span>
                        <KoreanAmountHint value={value} />
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          ))
        )}
      </div>
    </FormDialog>
  )
}
