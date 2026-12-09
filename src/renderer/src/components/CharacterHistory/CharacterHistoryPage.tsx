// [SOLID 리팩터링] S, D 원칙 적용: CharacterHistoryPage는 화면 상태와 상호작용만 담당하고 날짜/파싱 계산은 utils로 분리
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { reportQuestAction } from '../../stores/progressStore'
import { History } from 'lucide-react'
import { Button } from '../../design-system'
import RefreshSpinIcon from '../Common/RefreshSpinIcon'
import { useRefreshSpin } from '../../hooks/useRefreshSpin'
import type { CharacterProgressSnapshot } from '@shared/types'
import { useCharacterStore } from '../../stores/characterStore'
import CharacterHistoryCharts from './CharacterHistoryCharts'
import {
  fillExpRateFromKnownLevels,
  mergeHistoryRecords,
  pickHistoryQueryDates,
  selectLocalHistoryRecords,
  toKstDateKey,
  type CharacterHistoryRecord
} from '../../utils/characterHistory'
import {
  addDays,
  getPresetDateRange,
  todayKST,
  type DateRange,
  type RangePreset
} from '../../utils/kstDate'
import { storeApi } from '../../services/bridge'
import {
  fetchCharacterHistoryRecord,
  resolvePreviousOcids
} from '../../services/characterHistoryService'
import PageHeader from '../Common/PageHeader'
import CharacterSelect from '../Common/CharacterSelect'
import DateRangeFilter from '../Common/DateRangeFilter'
import NexonAttribution from '../Common/NexonAttribution'
import ApiKeyNotice from '../Common/ApiKeyNotice'
import { useApiKeyMissing } from '../../hooks/useApiKeyMissing'
import { userErrorMessage } from '../../utils/ipcErrorMessage'
import ErrorBanner from '../Common/ErrorBanner'

/** 캐릭터 정보 조회 API가 과거 데이터를 제공하는 첫 날짜 */
const HISTORY_FIRST_DATE = '2023-12-21'
/** 한 번에 조회할 최대 날짜 수 (날짜당 API 3회 호출). 기간이 길면 고르게 뽑아 추이만 보여준다 */
const MAX_HISTORY_POINTS = 90
/** 동시에 조회할 날짜 수 */
const CONCURRENT_DATES = 6
const DEFAULT_RANGE_PRESET: Exclude<RangePreset, 'custom'> = '30d'

/** 기간 내 날짜 목록 (오래된 순, 조회 가능 시작일 이전은 제외) */
function buildRangeDates(range: DateRange): string[] {
  const start = range.startDate < HISTORY_FIRST_DATE ? HISTORY_FIRST_DATE : range.startDate
  const dates: string[] = []
  for (let cursor = start; cursor <= range.endDate; cursor = addDays(cursor, 1)) {
    dates.push(cursor)
  }
  return dates
}

export default function CharacterHistoryPage({
  initialCharacterId
}: {
  /** 처음 고를 캐릭터 (통합 검색) — 없으면 첫 캐릭터 */
  initialCharacterId?: string
} = {}): React.JSX.Element {
  useEffect(() => reportQuestAction('history'), [])
  const characters = useCharacterStore((state) => state.characters)
  const linkPreviousOcids = useCharacterStore((state) => state.linkPreviousOcids)
  const apiKeyMissing = useApiKeyMissing()
  const [selectedId, setSelectedId] = useState(initialCharacterId ?? '')
  const [loading, setLoading] = useState(false)
  const refreshSpin = useRefreshSpin(loading)
  const [rangePreset, setRangePreset] = useState<RangePreset>(DEFAULT_RANGE_PRESET)
  const [range, setRange] = useState<DateRange>(() =>
    getPresetDateRange(DEFAULT_RANGE_PRESET, HISTORY_FIRST_DATE)
  )
  const [history, setHistory] = useState<CharacterHistoryRecord[]>([])
  const [sampling, setSampling] = useState<{ total: number; shown: number } | null>(null)
  const [error, setError] = useState<string | null>(null)
  // 캐릭터·기간을 빠르게 바꿀 때 늦게 끝난 이전 조회 결과를 버리기 위한 요청 번호
  const requestIdRef = useRef(0)

  useEffect(() => {
    if (characters.length > 0 && !characters.some((character) => character.id === selectedId)) {
      setSelectedId(characters[0].id)
    }
  }, [characters, selectedId])

  const selectedChar = useMemo(
    () => characters.find((character) => character.id === selectedId) ?? null,
    [characters, selectedId]
  )

  // 캐릭터 저장소의 다른 변경(보스 체크 등)으로 재조회하지 않도록 ID·OCID가 바뀔 때만 조회한다
  const targetId = selectedChar?.id ?? null
  const targetOcid = selectedChar?.ocid ?? null
  const selectedCharRef = useRef(selectedChar)
  useEffect(() => {
    selectedCharRef.current = selectedChar
  }, [selectedChar])

  const loadHistory = useCallback(async (): Promise<void> => {
    const requestId = ++requestIdRef.current
    const target = selectedCharRef.current
    if (!targetId || !targetOcid || !target?.ocid) {
      setHistory([])
      setSampling(null)
      // 조회 중에 OCID 없는 캐릭터로 바꾸면 앞선 조회는 결과를 버리므로 여기서 로딩을 끝낸다
      setLoading(false)
      return
    }

    setLoading(true)
    setError(null)
    // 새 조회가 시작되면 이전 캐릭터 그래프를 지운다 (결과가 오기 전에 남아 보이지 않게)
    setHistory([])
    setSampling(null)

    try {
      const allDates = buildRangeDates(range)
      const dates = pickHistoryQueryDates(allDates, todayKST(), MAX_HISTORY_POINTS)

      // 챌린저스 월드에서 리프한 캐릭터는 ocid가 바뀌므로 리프 전 ocid를 찾아 이어 붙인다
      const snapshots: CharacterProgressSnapshot[] = await storeApi
        .getCharacterProgressHistory()
        .catch(() => [])
      const { previousOcids, newlyLinked } = await resolvePreviousOcids(target, snapshots)
      if (requestId !== requestIdRef.current) return
      if (newlyLinked.length > 0) linkPreviousOcids(target.id, newlyLinked)

      const results: Array<CharacterHistoryRecord | null> = new Array(dates.length).fill(null)
      let nextIndex = 0
      const worker = async (): Promise<void> => {
        while (nextIndex < dates.length && requestId === requestIdRef.current) {
          const index = nextIndex
          nextIndex += 1
          results[index] = await fetchCharacterHistoryRecord(target, dates[index], previousOcids)
        }
      }
      await Promise.all(
        Array.from({ length: Math.min(CONCURRENT_DATES, dates.length) }, () => worker())
      )
      if (requestId !== requestIdRef.current) return

      const fetched = results.filter((item): item is CharacterHistoryRecord => Boolean(item))
      const local = selectLocalHistoryRecords(target, previousOcids, snapshots, dates)
      const filtered = fillExpRateFromKnownLevels(mergeHistoryRecords(fetched, local))
      setHistory(filtered)
      // 기간 안의 기록과 앱에 저장된 이 캐릭터의 모든 스냅샷으로 역대 최고 전투력을 올린다
      useCharacterStore.getState().recordPeakCombatPower(
        target.id,
        [...filtered, ...snapshots.filter((snapshot) => snapshot.characterId === target.id)].map(
          (item) => ({ value: item.combatPower, dateKey: toKstDateKey(item.recordedAt) })
        )
      )
      setSampling(
        dates.length < allDates.length ? { total: allDates.length, shown: dates.length } : null
      )

      if (filtered.length === 0) {
        setError('선택한 기간에 API 히스토리 데이터가 없습니다.')
      }
    } catch (errorValue: unknown) {
      if (requestId !== requestIdRef.current) return
      setError(userErrorMessage(errorValue, '히스토리 데이터를 불러오지 못했습니다.'))
    } finally {
      if (requestId === requestIdRef.current) setLoading(false)
    }
  }, [range, targetId, targetOcid, linkPreviousOcids])

  // API 키가 없으면 날짜마다 오류만 나므로 조회하지 않고 안내를 띄운다
  useEffect(() => {
    if (apiKeyMissing) return
    void loadHistory()
  }, [loadHistory, apiKeyMissing])

  function handleRangeChange(preset: RangePreset, nextRange: DateRange): void {
    setRangePreset(preset)
    setRange(nextRange)
  }

  return (
    <div className="p-6">
      <PageHeader
        className="mb-4"
        icon={History}
        tone="cyan"
        title="캐릭터 히스토리"
        description="기간별로 캐릭터의 성장 변화를 확인하세요."
        keepActionsInline
        actions={
          <>
            <CharacterSelect
              characters={characters}
              selectedId={selectedId}
              onChange={setSelectedId}
            />
            <Button
              tone="cyan"
              size="xl"
              weight="medium"
              onClick={() => void loadHistory()}
              disabled={refreshSpin.spinning || apiKeyMissing}
            >
              <RefreshSpinIcon spin={refreshSpin} />
              새로고침
            </Button>
          </>
        }
      />

      {apiKeyMissing && <ApiKeyNotice className="mb-4" />}

      {/* 기간 선택 (강화 기록과 동일) */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-gray-200 bg-white p-3 dark:border-gray-700 dark:bg-gray-800">
        <DateRangeFilter
          preset={rangePreset}
          range={range}
          allStartDate={HISTORY_FIRST_DATE}
          minDate={HISTORY_FIRST_DATE}
          onChange={handleRangeChange}
        />
        <p className="text-xs text-gray-500 dark:text-gray-400">
          {range.startDate} ~ {range.endDate}
          {sampling &&
            ` · 기간이 길어 ${sampling.total.toLocaleString()}일 중 ${sampling.shown}개 날짜를 고르게 조회`}
        </p>
      </div>

      {error ? <ErrorBanner message={error} className="mb-4" /> : null}

      <CharacterHistoryCharts
        history={history}
        peakCombatPower={selectedChar?.peakCombatPower ?? null}
      />
      <NexonAttribution />
    </div>
  )
}
