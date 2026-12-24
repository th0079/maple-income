import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { reportQuestAction } from '../../stores/progressStore'
import { BookOpen, Box, Package, Sparkles, Star, Users } from 'lucide-react'
import type { CubeHistoryItem, PotentialHistoryItem, StarforceHistoryItem } from '@shared/types'
import { useCharacterStore } from '../../stores/characterStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { formatMeso as formatKoreanMeso, formatMesoFull } from '../../utils/incomeCalculator'
import type {
  DateRange,
  PotentialLikeHistoryItem,
  PotentialView,
  RangePreset,
  StarforceView,
  TabKey
} from './types'
import { formatKstDate, getHistoryAllStartDate, getPresetRange, todayKST } from './lib/dates'
import DateRangeFilter from '../Common/DateRangeFilter'
import { buildFilterDescription, getHistoryCharacterNames, sortByLatest } from './lib/format'
import {
  buildGradeCountMap,
  countValues,
  getCubeHistoryCost,
  getPotentialCategory,
  getPotentialHistoryResetCost,
  POTENTIAL_CATEGORY_LABEL,
  type PotentialCategory,
  toSoulPotentialListItem
} from './lib/potential'
import { buildStarforceSummary } from './lib/starforce'
import {
  buildPotentialComparison,
  buildStarforceComparison,
  summarizePotentialComparison,
  summarizeStarforceComparison,
  type ExpectationSummary
} from './lib/probability'
import { buildPotentialStats, buildStarforceStats, type PotentialStats } from './lib/stats'
import { useEnhanceHistoryRange } from './hooks/useEnhanceHistoryRange'
import { useItemMetadata } from './hooks/useItemMetadata'
import { EmptyState, ItemIconImage, LoadProgress, StatCard } from './components/common'
import HistoryCharacterFace from './components/HistoryCharacterFace'
import HistoryFilterSelect from './components/HistoryFilterSelect'
import WorldIcon from '../Common/WorldIcon'
import type { HistoryFilterOption } from './lib/filterSelect'
import { getCubeImageUrl, getLocalItemImageUrl } from './lib/itemImages'
import { Button, FilterTabs, PAGE_TONE, type FilterTabOption } from '../../design-system'
import RefreshSpinIcon from '../Common/RefreshSpinIcon'
import { useRefreshSpin } from '../../hooks/useRefreshSpin'
import StarforceHistoryCard from './components/StarforceHistoryCard'
import StarforceSummaryCard from './components/StarforceSummaryCard'
import PotentialCard from './components/PotentialCard'
import PotentialSummaryPanel from './components/PotentialSummaryPanel'
import PotentialSummaryCard from './components/PotentialSummaryCard'
import { buildPotentialSummary } from './lib/potentialSummary'
import StarforceProbabilityPanel from './components/StarforceProbabilityPanel'
import StarforceCalculator from './components/StarforceCalculator'
import PotentialCalculator from './components/PotentialCalculator'
import PotentialProbabilityPanel from './components/PotentialProbabilityPanel'
import QuickLedgerModal from './components/QuickLedgerModal'
import CubePriceModal from './components/CubePriceModal'
import PageHeader from '../Common/PageHeader'
import { HeaderToolbar, HeaderToolButton } from '../Common/HeaderToolbar'
import { nexonApi } from '../../services/bridge'
import NexonAttribution from '../Common/NexonAttribution'
import ApiKeyNotice from '../Common/ApiKeyNotice'
import { useApiKeyMissing } from '../../hooks/useApiKeyMissing'
import { userErrorMessage } from '../../utils/ipcErrorMessage'
import ErrorBanner from '../Common/ErrorBanner'
import ResetInputsButton from '../Common/ResetInputsButton'
import { formatCharacterLabel } from '../../utils/characterMeta'

const HISTORY_DISPLAY_PAGE_SIZE = 100
const DEFAULT_RANGE_PRESET: Exclude<RangePreset, 'custom'> = '30d'

const TAB_OPTIONS: Array<FilterTabOption<TabKey>> = [
  { value: 'starforce', label: '스타포스' },
  { value: 'potential', label: '잠재능력' },
  { value: 'cube', label: '큐브' },
  { value: 'soul', label: '소울 잠재능력' }
]
const STARFORCE_VIEW_OPTIONS: Array<FilterTabOption<StarforceView>> = [
  { value: 'history', label: '목록' },
  { value: 'summary', label: '아이템별' },
  { value: 'probability', label: '확률 비교' },
  { value: 'calculator', label: '기댓값 계산' }
]
const POTENTIAL_VIEW_OPTIONS: Array<FilterTabOption<PotentialView>> = [
  { value: 'history', label: '목록' },
  { value: 'summary', label: '아이템별' },
  { value: 'probability', label: '확률 비교' },
  { value: 'calculator', label: '기댓값 계산' }
]
// 소울 잠재능력은 따로 탭이라 잠재능력 탭 종류에는 장비 잠재능력만
const POTENTIAL_CATEGORIES: PotentialCategory[] = ['main', 'additional']

const EMPTY_LABEL: Record<TabKey, string> = {
  starforce: '스타포스 강화 기록이 없습니다.',
  potential: '잠재능력 재설정 기록이 없습니다.',
  soul: '소울 잠재능력 재설정 기록이 없습니다.',
  cube: '큐브 사용 기록이 없습니다.'
}
/** 종류(잠재능력 종류·큐브 이름)를 골랐을 때 — 종류 이름이 앞에 붙으므로 잠재능력·큐브를 다시 쓰지 않는다 */
const EMPTY_LABEL_AFTER_TYPE: Record<TabKey, string> = {
  starforce: EMPTY_LABEL.starforce,
  potential: '재설정 기록이 없습니다.',
  soul: EMPTY_LABEL.soul,
  cube: '사용 기록이 없습니다.'
}

/** 기대 대비 차이 (회). 소수 첫째 자리 */
function formatCountDiff(diff: number): string {
  const rounded = Math.round(diff * 10) / 10
  return `${rounded > 0 ? '+' : ''}${rounded.toFixed(1)}회`
}

/** 기대보다 나에게 유리하면 초록, 불리하면 빨강 */
function luckTone(diff: number, higherIsBetter: boolean): 'emerald' | 'rose' | 'default' {
  if (Math.abs(diff) < 0.05) return 'default'
  return diff > 0 === higherIsBetter ? 'emerald' : 'rose'
}

function PotentialStatCards({
  stats,
  gradeUp,
  costLabel,
  countLabel
}: {
  stats: PotentialStats
  /** 공식 확률로 비교할 수 있는 등급 상승 시도의 실제·기대 상승 횟수 */
  gradeUp: { attemptCount: number; successCount: number; expectedSuccessCount: number }
  costLabel: string
  countLabel: string
}): React.JSX.Element {
  const diff = gradeUp.successCount - gradeUp.expectedSuccessCount
  return (
    <>
      <StatCard
        label={costLabel}
        value={formatKoreanMeso(stats.totalCost)}
        sub={formatMesoFull(stats.totalCost)}
      />
      <StatCard label={countLabel} value={`${stats.count.toLocaleString()}회`} />
      <StatCard
        label="등급 상승 (기대 대비)"
        value={gradeUp.attemptCount > 0 ? formatCountDiff(diff) : '-'}
        sub={
          gradeUp.attemptCount > 0
            ? `상승 ${gradeUp.successCount.toLocaleString()}회 / 기대 ${gradeUp.expectedSuccessCount.toFixed(1)}회`
            : '공식 확률과 비교할 기록 없음'
        }
        tone={gradeUp.attemptCount > 0 ? luckTone(diff, true) : 'default'}
      />
      <StatCard
        label="천장 도달"
        value={`${stats.guaranteeCount.toLocaleString()}회`}
        sub="등급 상승 보장으로 확정된 상승"
      />
    </>
  )
}

function StarforceDestroyCard({
  summary
}: {
  summary: ExpectationSummary | null
}): React.JSX.Element {
  if (!summary || summary.attemptCount === 0) {
    return <StatCard label="파괴 (기대 대비)" value="-" sub="15성 이상 강화 기록 없음" />
  }
  const destroyDiff = summary.destroyCount - summary.expectedDestroyCount
  return (
    <StatCard
      label="파괴 (기대 대비)"
      value={`${summary.destroyCount.toLocaleString()}회`}
      sub={`기대 ${summary.expectedDestroyCount.toFixed(1)}회 · ${formatCountDiff(destroyDiff)}`}
      tone={luckTone(destroyDiff, false)}
    />
  )
}

/** 새로고침 결과를 버튼 옆에 보여 주는 시간 */
const REFRESH_RESULT_MS = 3000

export default function EnhanceHistory(): React.JSX.Element {
  useEffect(() => reportQuestAction('enhance'), [])
  const characters = useCharacterStore((state) => state.characters)
  const cubePrices = useSettingsStore((state) => state.cubePrices)
  const apiKeyMissing = useApiKeyMissing()

  const [tab, setTab] = useState<TabKey>('starforce')
  const [starforceView, setStarforceView] = useState<StarforceView>('history')
  const [potentialView, setPotentialView] = useState<PotentialView>('history')
  const [ouid, setOuid] = useState<string | null>(null)
  const [ouidLoading, setOuidLoading] = useState(true)
  const [ouidError, setOuidError] = useState<string | null>(null)

  const [rangePreset, setRangePreset] = useState<RangePreset>(DEFAULT_RANGE_PRESET)
  const [appliedRange, setAppliedRange] = useState<DateRange>(() =>
    getPresetRange(DEFAULT_RANGE_PRESET)
  )
  const [selectedCharacter, setSelectedCharacter] = useState('all')
  const [selectedItem, setSelectedItem] = useState('all')
  /** 잠재능력 탭은 잠재능력 종류(PotentialCategory), 큐브 탭은 큐브 이름. 탭을 바꾸면 'all'로 돌아간다 */
  const [selectedType, setSelectedType] = useState('all')
  const [visibleCount, setVisibleCount] = useState(HISTORY_DISPLAY_PAGE_SIZE)
  const [quickLedgerOpen, setQuickLedgerOpen] = useState(false)
  const [cubePriceOpen, setCubePriceOpen] = useState(false)
  /** 누른 새로고침의 결과 — 끝나면 버튼 옆에 잠깐 보인다 (API로 새로 받은 날 · 저장된 기록에서 읽은 날) */
  const [refreshResult, setRefreshResult] = useState<{
    apiDays: number
    cachedDays: number
  } | null>(null)
  const refreshRequestedRef = useRef(false)
  const wasLoadingRef = useRef(false)

  // API 키가 없으면 계정 식별자를 받을 수 없어 조회하지 않고 안내를 띄운다
  useEffect(() => {
    if (apiKeyMissing) return
    nexonApi
      .getOuid()
      .then((response) => {
        setOuid(response.ouid)
        setOuidError(null)
      })
      .catch((error: unknown) =>
        setOuidError(userErrorMessage(error, '계정 정보를 불러오지 못했습니다.'))
      )
      .finally(() => setOuidLoading(false))
  }, [apiKeyMissing])

  // 탭별 기록은 각자 유지되며, 보고 있는 탭만 조회한다
  const starforce = useEnhanceHistoryRange('starforce', ouid, appliedRange, tab === 'starforce')
  const potential = useEnhanceHistoryRange('potential', ouid, appliedRange, tab === 'potential')
  const cube = useEnhanceHistoryRange('cube', ouid, appliedRange, tab === 'cube')
  // 소울 잠재능력 재설정 기록은 따로 탭 (잠재능력 기록과 같은 모양으로 바꿔 같은 카드·통계를 쓴다)
  const soulPotential = useEnhanceHistoryRange('soul-potential', ouid, appliedRange, tab === 'soul')
  const potentialItems = potential.items
  const soulItems = useMemo<PotentialHistoryItem[]>(
    () => sortByLatest(soulPotential.items.map(toSoulPotentialListItem)),
    [soulPotential.items]
  )
  const soulTab = { ...soulPotential, items: soulItems }
  const active =
    tab === 'starforce'
      ? starforce
      : tab === 'potential'
        ? potential
        : tab === 'soul'
          ? soulTab
          : cube
  const refreshSpin = useRefreshSpin(active.loading)

  // 누른 새로고침이 끝나면 결과를 남긴다 (실패한 날짜가 있으면 실패 안내가 대신 보인다)
  const { loading: activeLoading, doneDays, cachedDays, failedDays } = active
  useEffect(() => {
    const finished = wasLoadingRef.current && !activeLoading
    wasLoadingRef.current = activeLoading
    if (!finished || !refreshRequestedRef.current) return
    refreshRequestedRef.current = false
    if (failedDays === 0) setRefreshResult({ apiDays: doneDays - cachedDays, cachedDays })
  }, [activeLoading, doneDays, cachedDays, failedDays])

  useEffect(() => {
    if (!refreshResult) return
    const timer = setTimeout(() => setRefreshResult(null), REFRESH_RESULT_MS)
    return () => clearTimeout(timer)
  }, [refreshResult])

  // ── 필터 옵션 ─────────────────────────────────────────
  const characterOptions = useMemo(() => {
    const storedNames = characters.map((character) => character.name)
    const historyNames = getHistoryCharacterNames(
      starforce.items,
      [...potentialItems, ...soulItems],
      cube.items
    )
    return [...storedNames, ...historyNames.filter((name) => !storedNames.includes(name))]
  }, [characters, cube.items, potentialItems, soulItems, starforce.items])

  const activeItemOptions = useMemo(
    () =>
      Array.from(
        new Set((active.items as Array<{ target_item: string }>).map((item) => item.target_item))
      ).sort((a, b) => a.localeCompare(b, 'ko')),
    [active.items]
  )

  useEffect(() => {
    if (selectedCharacter !== 'all' && !characterOptions.includes(selectedCharacter)) {
      setSelectedCharacter('all')
    }
  }, [characterOptions, selectedCharacter])

  useEffect(() => {
    // 불러오는 중에는 아직 도착하지 않은 날짜에 아이템이 있을 수 있으므로 선택을 유지한다
    if (!active.loading && selectedItem !== 'all' && !activeItemOptions.includes(selectedItem)) {
      setSelectedItem('all')
    }
  }, [active.loading, activeItemOptions, selectedItem])

  const typeOptions = useMemo<Array<{ value: string; label: string }>>(
    () =>
      tab === 'potential'
        ? POTENTIAL_CATEGORIES.map((category) => ({
            value: category,
            label: POTENTIAL_CATEGORY_LABEL[category]
          }))
        : tab === 'cube'
          ? Array.from(new Set(cube.items.map((item) => item.cube_type)))
              .sort((a, b) => a.localeCompare(b, 'ko'))
              .map((name) => ({ value: name, label: name }))
          : [],
    [cube.items, tab]
  )
  const selectedTypeLabel = typeOptions.find((option) => option.value === selectedType)?.label

  useEffect(() => {
    // 큐브 이름은 불러온 기록에서 만들므로, 불러오는 중에는 선택을 유지한다
    if (
      !active.loading &&
      selectedType !== 'all' &&
      !typeOptions.some((option) => option.value === selectedType)
    ) {
      setSelectedType('all')
    }
  }, [active.loading, selectedType, typeOptions])

  useEffect(() => {
    setVisibleCount(HISTORY_DISPLAY_PAGE_SIZE)
  }, [
    appliedRange,
    selectedCharacter,
    selectedItem,
    selectedType,
    tab,
    starforceView,
    potentialView
  ])

  // ── 필터 적용 ─────────────────────────────────────────
  const matchesFilter = useCallback(
    (item: { character_name: string; target_item: string }) =>
      (selectedCharacter === 'all' || item.character_name === selectedCharacter) &&
      (selectedItem === 'all' || item.target_item === selectedItem),
    [selectedCharacter, selectedItem]
  )
  const filteredStarforce = useMemo<StarforceHistoryItem[]>(
    () => starforce.items.filter(matchesFilter),
    [matchesFilter, starforce.items]
  )
  const filteredPotential = useMemo<PotentialHistoryItem[]>(
    () =>
      potentialItems.filter(
        (item) =>
          matchesFilter(item) &&
          (tab !== 'potential' ||
            selectedType === 'all' ||
            getPotentialCategory(item) === selectedType)
      ),
    [matchesFilter, potentialItems, selectedType, tab]
  )
  const filteredSoul = useMemo<PotentialHistoryItem[]>(
    () => soulItems.filter(matchesFilter),
    [matchesFilter, soulItems]
  )
  const filteredCube = useMemo<CubeHistoryItem[]>(
    () =>
      cube.items.filter(
        (item) =>
          matchesFilter(item) &&
          (tab !== 'cube' || selectedType === 'all' || item.cube_type === selectedType)
      ),
    [cube.items, matchesFilter, selectedType, tab]
  )

  const targetItemNames = useMemo(
    () =>
      Array.from(
        new Set(
          [...starforce.items, ...potentialItems, ...soulItems, ...cube.items].map(
            (item) => item.target_item
          )
        )
      ),
    [cube.items, potentialItems, soulItems, starforce.items]
  )
  const itemMetadataMap = useItemMetadata(targetItemNames)

  /** 캐릭터 이름 → 월드 (등록하지 않은 캐릭터의 월드는 스타포스 기록에만 있다) */
  const worldByName = useMemo(() => {
    const worlds = new Map<string, string>()
    for (const { name, worldName } of characters) {
      if (worldName && !worlds.has(name)) worlds.set(name, worldName)
    }
    for (const item of starforce.items) {
      if (item.world_name && !worlds.has(item.character_name)) {
        worlds.set(item.character_name, item.world_name)
      }
    }
    return worlds
  }, [characters, starforce.items])

  // 거르기 목록의 이미지. 직업마다 아이콘이 다른 엠블렘은 그 아이템을 강화한 캐릭터로 구분한다
  const characterFilterOptions = useMemo<HistoryFilterOption[]>(() => {
    return [
      { value: 'all', label: '모든 캐릭터', image: <Users size={14} /> },
      ...characterOptions.map((name) => {
        const worldName = worldByName.get(name)
        return {
          value: name,
          label: name,
          image: <HistoryCharacterFace characterName={name} />,
          mark: worldName && (
            <WorldIcon worldName={worldName} size={13} className="mr-1 inline-block align-[-2px]" />
          ),
          detail: worldName
        }
      })
    ]
  }, [characterOptions, worldByName])
  const itemFilterOptions = useMemo<HistoryFilterOption[]>(() => {
    const ownerByItem = new Map<string, string>()
    for (const item of active.items as Array<{ target_item: string; character_name: string }>) {
      if (selectedCharacter !== 'all' && item.character_name !== selectedCharacter) continue
      if (!ownerByItem.has(item.target_item)) ownerByItem.set(item.target_item, item.character_name)
    }
    return [
      { value: 'all', label: '모든 아이템', image: <Package size={14} /> },
      ...activeItemOptions.map((name) => ({
        value: name,
        label: name,
        image: (
          <ItemIconImage
            src={
              getLocalItemImageUrl(name, ownerByItem.get(name)) ?? itemMetadataMap[name]?.iconUrl
            }
            alt=""
            className="h-6 w-6 object-contain"
            fallback={<Star size={14} />}
          />
        )
      }))
    ]
    // 엠블렘 이미지는 캐릭터 직업으로 고르므로 캐릭터가 바뀌면 다시 만든다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active.items, activeItemOptions, characters, itemMetadataMap, selectedCharacter])
  const typeFilterOptions = useMemo<HistoryFilterOption[]>(
    () => [
      {
        value: 'all',
        label: tab === 'cube' ? '모든 큐브' : '모든 종류',
        image: tab === 'cube' ? <Box size={14} /> : <Sparkles size={14} />
      },
      ...typeOptions.map((option) => {
        const imageUrl = getCubeImageUrl(option.label)
        return {
          ...option,
          image: imageUrl ? (
            <img src={imageUrl} alt="" className="h-5 w-5 object-contain" />
          ) : (
            <Box size={14} />
          )
        }
      })
    ],
    [tab, typeOptions]
  )

  // 가계부 빠른 등록은 불러온 기록 중 가장 최근 날짜로 연다 (기록이 없으면 오늘)
  const latestRecordDate = useMemo(() => {
    let latest = 0
    for (const item of [...starforce.items, ...potentialItems, ...soulItems, ...cube.items]) {
      const time = new Date(item.date_create).getTime()
      if (time > latest) latest = time
    }
    return latest > 0 ? formatKstDate(new Date(latest)) : todayKST()
  }, [cube.items, potentialItems, soulItems, starforce.items])

  // ── 요약 통계 ─────────────────────────────────────────
  const starforceStats = useMemo(
    () => buildStarforceStats(filteredStarforce, itemMetadataMap),
    [filteredStarforce, itemMetadataMap]
  )
  const starforceSummary = useMemo(
    () =>
      starforceView === 'summary' ? buildStarforceSummary(filteredStarforce, itemMetadataMap) : [],
    [filteredStarforce, itemMetadataMap, starforceView]
  )
  // 15성 이상 강화의 실제·기대 성공·파괴 (강화마다 단계·조건별 확률을 더해 아이템·단계가 섞여도 비교 가능)
  const starforceExpectation = useMemo(
    () =>
      tab === 'starforce'
        ? summarizeStarforceComparison(buildStarforceComparison(filteredStarforce))
        : null,
    [filteredStarforce, tab]
  )
  const potentialStats = useMemo(
    () =>
      buildPotentialStats(filteredPotential, (item) =>
        getPotentialHistoryResetCost(item, item.potential_type)
      ),
    [filteredPotential]
  )
  const soulStats = useMemo(
    () =>
      buildPotentialStats(filteredSoul, (item) =>
        getPotentialHistoryResetCost(item, item.potential_type)
      ),
    [filteredSoul]
  )
  const cubeStats = useMemo(
    () => buildPotentialStats(filteredCube, (item) => getCubeHistoryCost(item, cubePrices)),
    [cubePrices, filteredCube]
  )
  const historyCubeTypes = useMemo(() => cube.items.map((item) => item.cube_type), [cube.items])
  // 잠재능력·큐브 탭이 공통으로 쓰는 현재 탭 목록
  const potentialListItems = useMemo<PotentialLikeHistoryItem[]>(
    () =>
      tab === 'potential'
        ? filteredPotential
        : tab === 'soul'
          ? filteredSoul
          : tab === 'cube'
            ? filteredCube
            : [],
    [filteredCube, filteredPotential, filteredSoul, tab]
  )
  const potentialSummary = useMemo(
    () =>
      tab !== 'starforce' && potentialView === 'summary'
        ? buildPotentialSummary(potentialListItems, cubePrices)
        : [],
    [cubePrices, potentialListItems, potentialView, tab]
  )
  const potentialPanel = useMemo(() => {
    if (tab === 'starforce') return null
    // 소울 잠재능력 탭은 소울 등급 분포만 (에디셔널이 없다)
    return {
      typeLabel: tab === 'cube' ? '큐브별 사용 횟수' : '재설정 종류별 횟수',
      typeCounts: countValues(
        tab === 'cube'
          ? filteredCube.map((item) => item.cube_type)
          : (tab === 'soul' ? filteredSoul : filteredPotential).map((item) => item.potential_type)
      ),
      mainCounts: buildGradeCountMap(potentialListItems, 'main'),
      additionalCounts:
        tab === 'soul' ? null : buildGradeCountMap(potentialListItems, 'additional'),
      mainLabel: tab === 'soul' ? '소울 잠재' : '잠재'
    }
  }, [filteredCube, filteredPotential, filteredSoul, potentialListItems, tab])
  // 재설정 방식·큐브 종류별 등급 상승을 공식 확률과 비교 (요약 지표와 확률 비교 화면이 함께 쓴다)
  const potentialComparison = useMemo(
    () =>
      tab !== 'starforce'
        ? buildPotentialComparison(potentialListItems, (item) =>
            'cube_type' in item ? item.cube_type : item.potential_type
          )
        : null,
    [potentialListItems, tab]
  )
  const potentialGradeUp = useMemo(
    () =>
      potentialComparison
        ? summarizePotentialComparison(potentialComparison)
        : { attemptCount: 0, successCount: 0, expectedSuccessCount: 0 },
    [potentialComparison]
  )

  /** 아이템별 카드를 누르면 그 캐릭터·아이템만 거른 목록으로 */
  function showItemHistory(characterName: string, itemName: string): void {
    setSelectedCharacter(characterName)
    setSelectedItem(itemName)
    if (tab === 'starforce') setStarforceView('history')
    else setPotentialView('history')
  }

  // ── 기간 선택 ─────────────────────────────────────────
  function handleRangeChange(preset: RangePreset, range: DateRange): void {
    setRangePreset(preset)
    setAppliedRange(range)
  }

  if (apiKeyMissing) {
    return (
      <div className="p-6">
        <PageHeader
          className="mb-4"
          icon={Star}
          tone="amber"
          title="강화 기록"
          description="스타포스·잠재능력·큐브 사용 기록"
        />
        <ApiKeyNotice />
      </div>
    )
  }

  if (ouidLoading) {
    return (
      <div className="flex h-full items-center justify-center text-gray-500 dark:text-gray-400">
        계정 정보를 불러오는 중입니다.
      </div>
    )
  }

  if (ouidError) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 text-red-500 dark:text-red-400">
        <p>{ouidError}</p>
      </div>
    )
  }

  const filteredCount =
    tab === 'starforce'
      ? starforceView === 'summary'
        ? starforceSummary.length
        : filteredStarforce.length
      : potentialView === 'summary'
        ? potentialSummary.length
        : potentialListItems.length
  const showsList = tab === 'starforce' ? starforceView === 'history' : potentialView === 'history'
  const hasMoreToShow = showsList && visibleCount < filteredCount
  const isFiltered = selectedCharacter !== 'all' || selectedItem !== 'all' || !!selectedTypeLabel
  const isCalculator =
    tab === 'starforce' ? starforceView === 'calculator' : potentialView === 'calculator'
  // 잠재능력·소울·큐브 확률 비교는 기록이 없어도 공식 확률표를 보여 준다 (나의 확률표 칸이 기록 없음을 알린다)
  const isPotentialProbability = tab !== 'starforce' && potentialView === 'probability'
  const showEmpty =
    !isCalculator &&
    !isPotentialProbability &&
    !active.loading &&
    !active.error &&
    filteredCount === 0

  return (
    <div className="p-6">
      {/* 헤더 */}
      <PageHeader
        className="mb-4"
        icon={Star}
        tone={PAGE_TONE.enhance}
        title="강화 기록"
        // 새로고침 결과 표시가 붙어도 버튼이 다음 줄로 내려가지 않게, 좁으면 설명이 말줄임으로 줄어든다
        keepActionsInline
        description={
          <span
            className="block truncate"
            title={`스타포스·잠재능력·큐브 사용 기록 · ${appliedRange.startDate} ~ ${appliedRange.endDate}`}
          >
            스타포스·잠재능력·큐브 사용 기록 · {appliedRange.startDate} ~ {appliedRange.endDate}
          </span>
        }
        actions={
          <div className="flex flex-nowrap items-center gap-3">
            <LoadProgress
              doneDays={active.doneDays}
              totalDays={active.totalDays}
              cachedDays={active.cachedDays}
              failedDays={active.failedDays}
              loading={active.loading}
              onRetry={active.reload}
            />
            {refreshResult && !active.loading && (
              <span
                data-refresh-result
                className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-700 tabular-nums transition-opacity duration-300 starting:opacity-0 dark:text-emerald-300"
              >
                새로 받음 {refreshResult.apiDays.toLocaleString()}일 · 저장된 기록{' '}
                {refreshResult.cachedDays.toLocaleString()}일
              </span>
            )}
            <HeaderToolbar size="xl">
              <HeaderToolButton
                icon={Box}
                iconClassName="text-violet-500 dark:text-violet-400"
                onClick={() => setCubePriceOpen(true)}
                data-cube-price-open
              >
                큐브 가격 등록
              </HeaderToolButton>
              <HeaderToolButton
                icon={BookOpen}
                iconClassName="text-blue-500 dark:text-blue-400"
                onClick={() => setQuickLedgerOpen(true)}
                data-quick-ledger-open
              >
                가계부 등록
              </HeaderToolButton>
            </HeaderToolbar>
            <Button
              size="xl"
              weight="medium"
              onClick={() => {
                refreshRequestedRef.current = true
                setRefreshResult(null)
                active.reload()
              }}
              disabled={refreshSpin.spinning}
              title="오늘 기록과 불러오지 못한 날짜를 다시 조회합니다"
            >
              <RefreshSpinIcon spin={refreshSpin} />
              새로고침
            </Button>
          </div>
        }
      />

      {/* 툴바: 종류 · 기간 · 필터 */}
      <div className="mb-4 space-y-3 rounded-2xl border border-gray-200 bg-white p-3 dark:border-gray-700 dark:bg-gray-800">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <FilterTabs
            options={TAB_OPTIONS}
            value={tab}
            onChange={(next) => {
              setTab(next)
              setSelectedType('all')
            }}
          />
          {tab === 'starforce' ? (
            <FilterTabs
              options={STARFORCE_VIEW_OPTIONS}
              value={starforceView}
              onChange={setStarforceView}
              size="sm"
            />
          ) : (
            <FilterTabs
              options={POTENTIAL_VIEW_OPTIONS}
              value={potentialView}
              onChange={setPotentialView}
              size="sm"
            />
          )}
        </div>

        {!isCalculator && (
          <>
            <DateRangeFilter
              preset={rangePreset}
              range={appliedRange}
              allStartDate={getHistoryAllStartDate()}
              onChange={handleRangeChange}
            />

            <div className="flex items-center gap-2">
              <HistoryFilterSelect
                label="캐릭터"
                options={characterFilterOptions}
                value={selectedCharacter}
                onChange={setSelectedCharacter}
                widthClassName="w-44"
              />
              <HistoryFilterSelect
                label="아이템"
                options={itemFilterOptions}
                value={selectedItem}
                onChange={setSelectedItem}
                widthClassName="w-76"
              />
              {typeOptions.length > 0 && (
                <HistoryFilterSelect
                  label={tab === 'cube' ? '큐브' : '잠재능력 종류'}
                  options={typeFilterOptions}
                  value={selectedType}
                  onChange={setSelectedType}
                  widthClassName="w-52"
                />
              )}
              {isFiltered && (
                <div className="shrink-0">
                  <ResetInputsButton
                    label="필터 초기화"
                    size="xs"
                    onClick={() => {
                      setSelectedCharacter('all')
                      setSelectedItem('all')
                      setSelectedType('all')
                    }}
                  />
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {isCalculator &&
        (tab === 'starforce' ? (
          <StarforceCalculator />
        ) : tab === 'soul' ? (
          <PotentialCalculator key="soul" mode="soul" />
        ) : (
          <PotentialCalculator />
        ))}

      {/* 요약 지표 */}
      {!isCalculator && (
        <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          {tab === 'starforce' && (
            <>
              <StatCard
                label="사용 메소"
                value={formatKoreanMeso(starforceStats.totalCost)}
                sub={formatMesoFull(starforceStats.totalCost)}
              />
              <StatCard
                label="강화 시도"
                value={`${starforceStats.attemptCount.toLocaleString()}회`}
                sub={`15성 이상 ${(starforceExpectation?.attemptCount ?? 0).toLocaleString()}회${
                  starforceStats.scrollUseCount > 0
                    ? ` · 강화권 ${starforceStats.scrollUseCount.toLocaleString()}`
                    : ''
                }${
                  starforceStats.pulseEnhancerUseCount > 0
                    ? ` · 펄스 인핸서 ${starforceStats.pulseEnhancerUseCount.toLocaleString()}`
                    : ''
                }`}
              />
              <StatCard
                label="최다 메소 소모 장비"
                value={starforceStats.topCostItem?.itemName ?? '-'}
                wrapValue
                image={
                  starforceStats.topCostItem && (
                    <ItemIconImage
                      src={
                        getLocalItemImageUrl(
                          starforceStats.topCostItem.itemName,
                          starforceStats.topCostItem.characterName
                        ) ?? itemMetadataMap[starforceStats.topCostItem.itemName]?.iconUrl
                      }
                      alt=""
                      className="h-8 w-8 shrink-0 object-contain"
                      fallback={<Star size={20} className="shrink-0 text-gray-400" />}
                    />
                  )
                }
                sub={
                  starforceStats.topCostItem
                    ? `${formatKoreanMeso(starforceStats.topCostItem.cost)} · ${formatCharacterLabel(starforceStats.topCostItem.characterName, worldByName.get(starforceStats.topCostItem.characterName))}`
                    : undefined
                }
              />
              <StarforceDestroyCard summary={starforceExpectation} />
            </>
          )}
          {tab === 'potential' && (
            <PotentialStatCards
              stats={potentialStats}
              gradeUp={potentialGradeUp}
              costLabel="재설정 비용"
              countLabel="재설정 횟수"
            />
          )}
          {tab === 'soul' && (
            <PotentialStatCards
              stats={soulStats}
              gradeUp={potentialGradeUp}
              costLabel="재설정 비용"
              countLabel="재설정 횟수"
            />
          )}
          {tab === 'cube' && (
            <PotentialStatCards
              stats={cubeStats}
              gradeUp={potentialGradeUp}
              costLabel="감정 비용"
              countLabel="큐브 사용"
            />
          )}
        </div>
      )}

      {active.error && !isCalculator && <ErrorBanner message={active.error} className="mb-4" />}

      {showEmpty && (
        <EmptyState
          label={
            isFiltered
              ? `${buildFilterDescription(selectedCharacter, selectedItem, selectedTypeLabel)} ${
                  selectedTypeLabel ? EMPTY_LABEL_AFTER_TYPE[tab] : EMPTY_LABEL[tab]
                }`
              : EMPTY_LABEL[tab]
          }
        />
      )}

      {/* 목록 */}
      {tab === 'starforce' && starforceView === 'history' && (
        <div className="space-y-3">
          {filteredStarforce.slice(0, visibleCount).map((item) => (
            <StarforceHistoryCard
              key={item.id}
              item={item}
              metadata={itemMetadataMap[item.target_item]}
            />
          ))}
        </div>
      )}

      {tab === 'starforce' && starforceView === 'summary' && starforceSummary.length > 0 && (
        <div className="grid gap-4 md:grid-cols-3">
          {starforceSummary.map((item) => (
            <StarforceSummaryCard
              key={item.id}
              item={item}
              onSelect={() => showItemHistory(item.characterName, item.itemName)}
            />
          ))}
        </div>
      )}

      {tab === 'starforce' && starforceView === 'probability' && filteredCount > 0 && (
        <StarforceProbabilityPanel items={filteredStarforce} />
      )}

      {tab !== 'starforce' &&
        isPotentialProbability &&
        potentialComparison &&
        !active.error &&
        (!active.loading || filteredCount > 0) && (
          <PotentialProbabilityPanel tab={tab} comparison={potentialComparison} />
        )}

      {tab !== 'starforce' &&
        potentialView === 'history' &&
        potentialPanel &&
        filteredCount > 0 && (
          <div className="space-y-4">
            <PotentialSummaryPanel {...potentialPanel} />
            {potentialListItems.slice(0, visibleCount).map((item) => {
              const title =
                tab === 'cube'
                  ? (item as CubeHistoryItem).cube_type
                  : (item as PotentialHistoryItem).potential_type
              return (
                <PotentialCard
                  key={item.id}
                  item={item}
                  title={title}
                  metadata={itemMetadataMap[item.target_item]}
                  cost={
                    tab === 'cube'
                      ? getCubeHistoryCost(item as CubeHistoryItem, cubePrices)
                      : getPotentialHistoryResetCost(item, title)
                  }
                  costLabel={tab === 'cube' ? '감정 비용' : '재설정 비용'}
                />
              )
            })}
          </div>
        )}

      {tab !== 'starforce' && potentialView === 'summary' && potentialSummary.length > 0 && (
        <div className="grid gap-4 md:grid-cols-3">
          {potentialSummary.map((item) => (
            <PotentialSummaryCard
              key={item.id}
              item={item}
              worldName={worldByName.get(item.characterName)}
              metadata={itemMetadataMap[item.itemName]}
              countLabel={tab === 'cube' ? '사용' : '재설정'}
              mainLabel={tab === 'soul' ? '소울' : '잠재'}
              showTypeCounts={tab !== 'soul'}
              onSelect={() => showItemHistory(item.characterName, item.itemName)}
            />
          ))}
        </div>
      )}

      {hasMoreToShow && (
        <div className="mt-6 flex flex-col items-center gap-2">
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {Math.min(visibleCount, filteredCount).toLocaleString()} /{' '}
            {filteredCount.toLocaleString()}개 표시 중
          </p>
          <button
            type="button"
            onClick={() => setVisibleCount((prev) => prev + HISTORY_DISPLAY_PAGE_SIZE)}
            className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-700 transition hover:bg-blue-100 cursor-pointer dark:border-blue-700/50 dark:bg-blue-900/20 dark:text-blue-200 dark:hover:bg-blue-900/30"
          >
            더 보기
          </button>
        </div>
      )}
      <NexonAttribution />
      {quickLedgerOpen && ouid && (
        <QuickLedgerModal
          ouid={ouid}
          characters={characters}
          defaultDate={latestRecordDate}
          onClose={() => setQuickLedgerOpen(false)}
        />
      )}
      {cubePriceOpen && (
        <CubePriceModal
          historyCubeTypes={historyCubeTypes}
          onClose={() => setCubePriceOpen(false)}
        />
      )}
    </div>
  )
}
