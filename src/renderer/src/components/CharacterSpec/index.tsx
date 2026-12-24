import React, { Component, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Character } from '@shared/types'
import { reportQuestAction } from '../../stores/progressStore'
import { AlertCircle, BadgeInfo, Gem, Layers3, Shield, Sparkles, Swords } from 'lucide-react'
import vIcon from '../../assets/v-matrix.webp'
import hexaIcon from '../../assets/hexa-matrix.webp'
import { useCharacterStore } from '../../stores/characterStore'
import { Button } from '../../design-system'
import RefreshSpinIcon from '../Common/RefreshSpinIcon'
import { useRefreshSpin } from '../../hooks/useRefreshSpin'
import AbilityInfo from './AbilityInfo'
import HexaMatrixPanel from './HexaMatrix'
import LinkSkill from './LinkSkill'
import RemainingCostCard from './RemainingCostCard'
import SetEffect from './SetEffect'
import SpectrumCalculator from './SpectrumCalculator'
import StatOverview from './StatOverview'
import SymbolEquipment from './SymbolEquipment'
import UnionInfo from './UnionInfo'
import VMatrix from './VMatrix'
import {
  EMPTY_SPEC_DATA,
  fetchCharacterSpecData,
  loadCachedSpecData,
  mergeWithCachedSpec,
  saveCharacterSpecSnapshot,
  saveSpecDataCache,
  type SpecData
} from '../../services/characterSpecService'
import PageHeader from '../Common/PageHeader'
import CharacterSelect from '../Common/CharacterSelect'
import { isLookupCharacter, lookupCharacterByName } from '../../utils/characterLookup'
import { attachZeroLook } from '../../services/zeroLookService'
import NexonAttribution from '../Common/NexonAttribution'
import ErrorBanner from '../Common/ErrorBanner'
import { userErrorMessage } from '../../utils/ipcErrorMessage'
import ApiKeyNotice from '../Common/ApiKeyNotice'
import { useApiKeyMissing } from '../../hooks/useApiKeyMissing'
import { parseCombatPowerFromStat } from '../../utils/characterHistory'
import { todayKST } from '../../utils/kstDate'
import { formatSavedAt } from '../../utils/savedAtText'

interface TabErrorBoundaryState {
  hasError: boolean
}

/** 탭 화면이 그리다 깨지면 그 탭만 대신 보여 준다 (오류 원문은 로그에만 남긴다) */
class TabErrorBoundary extends Component<{ children: React.ReactNode }, TabErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError(): TabErrorBoundaryState {
    return { hasError: true }
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo): void {
    console.error('[CharacterSpec] Tab render error:', error, info.componentStack)
  }

  override render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-red-200 bg-red-50 px-6 py-12 text-center dark:border-red-800/50 dark:bg-red-950/20">
          <AlertCircle size={32} className="mb-3 text-red-400" />
          <p className="text-sm font-semibold text-red-600 dark:text-red-300">
            이 탭을 표시하지 못했습니다.
          </p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false })}
            className="mt-4 rounded-lg bg-red-100 px-4 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-200 dark:bg-red-900/40 dark:text-red-300 dark:hover:bg-red-900/60"
          >
            다시 시도
          </button>
        </div>
      )
    }
    return this.props.children
  }
}

type TabId =
  | 'stat'
  | 'vmatrix'
  | 'hexa'
  | 'symbol'
  | 'union'
  | 'ability'
  | 'set-effect'
  | 'link-skill'

type TabItem = {
  id: TabId
  label: string
  icon?: string
  iconClassName?: string
  lucideIcon?: React.ComponentType<{ className?: string }>
}

const TABS: TabItem[] = [
  { id: 'stat', label: '스탯 개요', lucideIcon: BadgeInfo, iconClassName: 'text-sky-400' },
  {
    id: 'vmatrix',
    label: 'V매트릭스',
    icon: vIcon,
    iconClassName: 'drop-shadow-[0_0_6px_rgba(96,165,250,0.35)]'
  },
  {
    id: 'hexa',
    label: '헥사',
    icon: hexaIcon,
    iconClassName: 'drop-shadow-[0_0_6px_rgba(251,146,60,0.35)]'
  },
  { id: 'symbol', label: '심볼', lucideIcon: Gem, iconClassName: 'text-violet-400' },
  { id: 'union', label: '유니온', lucideIcon: Shield, iconClassName: 'text-amber-400' },
  { id: 'ability', label: '어빌리티', lucideIcon: Sparkles, iconClassName: 'text-emerald-400' },
  { id: 'set-effect', label: '세트 효과', lucideIcon: Layers3, iconClassName: 'text-rose-400' },
  { id: 'link-skill', label: '링크 스킬', lucideIcon: Swords, iconClassName: 'text-cyan-400' }
]

export default function CharacterSpec({
  initialCharacterId
}: {
  /** 처음 고를 캐릭터 (통합 검색) — 없으면 첫 캐릭터 */
  initialCharacterId?: string
} = {}): React.JSX.Element {
  useEffect(() => reportQuestAction('spec'), [])
  const characters = useCharacterStore((state) => state.characters)
  const apiKeyMissing = useApiKeyMissing()
  const [selectedId, setSelectedId] = useState(initialCharacterId ?? '')
  // 이름으로 검색해 보는 등록하지 않은 캐릭터 (다른 넥슨 계정 포함) — 저장하지 않고 이 화면에서만 쓴다
  const [lookupCharacter, setLookupCharacter] = useState<Character | null>(null)
  // 고른 캐릭터(검색 포함)는 고르자마자 한 번 조회한다
  const [autoFetchId, setAutoFetchId] = useState<string | null>(null)
  const [tab, setTab] = useState<TabId>('stat')
  const [loading, setLoading] = useState(false)
  const refreshSpin = useRefreshSpin(loading)
  /** 화면 배너 (일부만 받지 못했으면 주황) */
  const [error, setError] = useState<{ message: string; tone: 'error' | 'warning' } | null>(null)
  const [specData, setSpecData] = useState<SpecData>(EMPTY_SPEC_DATA)
  const [loadedOcid, setLoadedOcid] = useState<string | null>(null)
  /** 화면에 저장된 정보(캐시)가 섞여 있으면 그 저장 시각 */
  const [cachedAt, setCachedAt] = useState<string | null>(null)
  // 조회 결과가 들어온 캐릭터 — 늦게 읽힌 캐시가 새 결과를 덮지 않게 한다
  const freshLoadedIdRef = useRef<string | null>(null)
  const [iconRefreshKey, setIconRefreshKey] = useState(0)
  // 캐릭터 전환·재조회 시 앞선 요청의 응답이 현재 화면을 덮어쓰지 않도록 요청 순번을 둔다
  const requestIdRef = useRef(0)

  useEffect(() => {
    if (characters.length > 0 && !selectedId) {
      setSelectedId(characters[0].id)
    }
  }, [characters, selectedId])

  const selectableCharacters = useMemo(
    () => (lookupCharacter ? [lookupCharacter, ...characters] : characters),
    [lookupCharacter, characters]
  )
  const selectedChar = selectableCharacters.find((character) => character.id === selectedId) ?? null

  const fetchSpec = useCallback(
    async (forceSkillIconRefresh = false) => {
      if (!selectedChar?.ocid) return

      const requestId = ++requestIdRef.current
      setLoading(true)
      setError(null)

      try {
        const {
          specData: nextSpecData,
          errorMessage,
          partial
        } = await fetchCharacterSpecData(selectedChar, {
          forceSkillIconRefresh
        })
        // 일부라도 받지 못했으면(API 점검 등) 그 칸은 마지막 조회 결과로 채운다
        const lookup = isLookupCharacter(selectedChar)
        const cached = errorMessage && !lookup ? await loadCachedSpecData(selectedChar) : null
        const shown = mergeWithCachedSpec(nextSpecData, cached?.specData ?? null, !!errorMessage)
        // 빠짐없이 받았을 때만 캐시를 새로 쓴다 (섞인 값으로 저장 시각을 늘리지 않는다)
        if (!errorMessage && !lookup) void saveSpecDataCache(selectedChar, nextSpecData)
        // 다른 캐릭터로 넘어갔어도 받아 온 스냅샷은 그 캐릭터 기록으로 저장하고, 화면 반영만 건너뛴다
        if (requestId === requestIdRef.current) {
          freshLoadedIdRef.current = selectedChar.id
          setSpecData(shown.specData)
          setCachedAt(shown.usedCache ? (cached?.savedAt ?? null) : null)
          setLoadedOcid(selectedChar.ocid)
          if (forceSkillIconRefresh) {
            setIconRefreshKey((prev) => prev + 1)
          }
        }
        // 검색해 본 캐릭터는 등록하지 않은 캐릭터라 최고 전투력·성장 기록을 남기지 않는다
        if (!isLookupCharacter(selectedChar)) {
          useCharacterStore
            .getState()
            .recordPeakCombatPower(selectedChar.id, [
              { value: parseCombatPowerFromStat(nextSpecData.stat), dateKey: todayKST() }
            ])
          await saveCharacterSpecSnapshot(selectedChar, {
            stat: nextSpecData.stat,
            basic: nextSpecData.basic,
            union: nextSpecData.union
          })
        }

        if (errorMessage && requestId === requestIdRef.current) {
          setError({ message: errorMessage, tone: partial ? 'warning' : 'error' })
        }
      } catch (errorValue: unknown) {
        if (requestId !== requestIdRef.current) return
        console.error('[CharacterSpec] 조회 실패:', errorValue)
        setError({
          message: userErrorMessage(errorValue, '캐릭터 정보를 불러오지 못했습니다.'),
          tone: 'error'
        })
      } finally {
        if (requestId === requestIdRef.current) setLoading(false)
      }
    },
    [selectedChar]
  )

  // 캐릭터를 고르면 마지막 조회 결과(캐시)부터 바로 보여 준다 — API 점검 중이거나 키가 없어도 보인다.
  // 그사이 조회 결과가 먼저 들어왔으면 덮지 않는다
  useEffect(() => {
    if (!selectedChar?.ocid || isLookupCharacter(selectedChar)) return
    let cancelled = false
    const { id, ocid } = selectedChar
    void loadCachedSpecData(selectedChar).then((cached) => {
      if (cancelled || !cached || freshLoadedIdRef.current === id) return
      setSpecData(cached.specData)
      setLoadedOcid(ocid)
      setCachedAt(cached.savedAt)
    })
    return () => {
      cancelled = true
    }
  }, [selectedChar])

  // 페이지에 들어오면 처음 고른 캐릭터(대표 캐릭터)를 바로 한 번 조회한다
  const autoFetchedRef = useRef(false)
  useEffect(() => {
    if (autoFetchedRef.current || !selectedChar?.ocid || apiKeyMissing) return
    autoFetchedRef.current = true
    void fetchSpec(false)
  }, [selectedChar, fetchSpec, apiKeyMissing])

  // 캐릭터를 고르면 이전 캐릭터의 결과를 비우고 바로 조회한다 (같은 캐릭터를 다시 고르면 그대로 둔다)
  const handleSelectCharacter = useCallback(
    (nextId: string) => {
      if (nextId === selectedId) return
      requestIdRef.current += 1
      setSelectedId(nextId)
      freshLoadedIdRef.current = null
      setSpecData(EMPTY_SPEC_DATA)
      setLoadedOcid(null)
      setCachedAt(null)
      setError(null)
      setLoading(false)
      setAutoFetchId(nextId)
    },
    [selectedId]
  )

  const handleLookupFound = useCallback(
    (character: Character) => {
      if (isLookupCharacter(character)) {
        setLookupCharacter(character)
        attachZeroLook(character, setLookupCharacter)
      }
      handleSelectCharacter(character.id)
      // 이미 고른 캐릭터를 다시 검색해도 한 번 조회한다
      setAutoFetchId(character.id)
    },
    [handleSelectCharacter]
  )

  // 검색 실패는 검색 목록 안에 보여 준다 (입력 문제라 화면 배너를 띄우지 않는다)
  const handleLookup = useCallback(
    async (name: string): Promise<string | null> => {
      try {
        handleLookupFound(await lookupCharacterByName(name, characters))
        return null
      } catch (errorValue) {
        return userErrorMessage(errorValue, '캐릭터를 찾을 수 없습니다.', {
          notFound: '캐릭터를 찾을 수 없습니다.'
        })
      }
    },
    [characters, handleLookupFound]
  )

  useEffect(() => {
    if (!autoFetchId || selectedChar?.id !== autoFetchId || apiKeyMissing) return
    setAutoFetchId(null)
    void fetchSpec(false)
  }, [autoFetchId, selectedChar, fetchSpec, apiKeyMissing])

  const hasData =
    loadedOcid !== null &&
    loadedOcid === selectedChar?.ocid &&
    Object.values(specData).some((value) => value !== null)
  const characterClass = specData.basic?.character_class ?? selectedChar?.className ?? null
  const spectrum =
    specData.symbol?.symbol?.find((symbol) => (symbol.symbol_authentic_spectrum?.length ?? 0) > 0)
      ?.symbol_authentic_spectrum ?? []
  const remainingCostCard = (
    <RemainingCostCard
      character={selectedChar}
      symbol={specData.symbol}
      hexaMatrix={specData.hexaMatrix}
    />
  )
  // 조회가 진행 중일 때는 캐시 문구를 잠시 띄웠다 지우지 않는다(조회 실패·API 키 없음 등 캐시 유지 상태에서만 표시)
  const visibleCachedAt = hasData && !loading && !(autoFetchId && !apiKeyMissing) ? cachedAt : null

  return (
    <div className="p-6">
      <PageHeader
        className="mb-6"
        icon={Swords}
        tone="indigo"
        title="캐릭터 스펙"
        description="스탯·헥사·심볼·유니온 등 캐릭터 정보를 한눈에 확인하세요."
        keepActionsInline
        actions={
          <>
            <CharacterSelect
              characters={characters}
              selectedId={selectedId}
              onChange={handleSelectCharacter}
              lookup={{
                characters: lookupCharacter ? [lookupCharacter] : [],
                onLookup: handleLookup,
                disabled: apiKeyMissing
              }}
            />

            <Button
              size="xl"
              weight="medium"
              onClick={() => void fetchSpec(hasData)}
              disabled={refreshSpin.spinning || !selectedChar?.ocid || apiKeyMissing}
              className="shrink-0 whitespace-nowrap"
            >
              <RefreshSpinIcon spin={refreshSpin} />
              새로고침
            </Button>
          </>
        }
      />

      {apiKeyMissing && <ApiKeyNotice className="mb-6" />}

      {selectedChar && !selectedChar.ocid ? (
        <ErrorBanner
          tone="warning"
          message="넥슨 정보가 연결되지 않은 캐릭터입니다. 대시보드에서 다시 등록해 주세요."
        />
      ) : null}

      {error ? <ErrorBanner tone={error.tone} message={error.message} /> : null}

      <div className="relative mb-6">
        <div className="flex gap-1 overflow-x-auto rounded-2xl border border-gray-200 bg-white p-1.5 shadow-xs dark:border-gray-700 dark:bg-gray-800">
          {TABS.map((tabItem) => {
            const LucideIcon = tabItem.lucideIcon

            return (
              <button
                key={tabItem.id}
                onClick={() => setTab(tabItem.id)}
                className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition ${
                  tab === tabItem.id
                    ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-200/80 dark:bg-gray-700 dark:text-gray-100 dark:ring-0'
                    : 'text-gray-500 hover:bg-gray-100/80 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-gray-700/50 dark:hover:text-gray-300'
                }`}
              >
                {tabItem.icon ? (
                  <img
                    src={tabItem.icon}
                    alt={tabItem.label}
                    className={`h-5 w-5 object-contain ${tabItem.iconClassName ?? ''}`}
                  />
                ) : null}
                {!tabItem.icon && LucideIcon ? (
                  <LucideIcon className={`h-[18px] w-[18px] ${tabItem.iconClassName ?? ''}`} />
                ) : null}
                {tabItem.label}
              </button>
            )
          })}
        </div>
        {visibleCachedAt ? (
          <p
            data-spec-cached-at
            className="absolute top-full left-1 mt-1 whitespace-nowrap text-xs leading-4 text-gray-400 dark:text-gray-500"
          >
            저장된 정보 · {formatSavedAt(visibleCachedAt)}
          </p>
        ) : null}
      </div>

      {loading && !hasData ? (
        <div className="space-y-4">
          {[1, 2, 3].map((index) => (
            <div key={index} className="animate-pulse rounded-2xl bg-white p-5 dark:bg-gray-800">
              <div className="mb-3 h-4 w-1/3 rounded bg-gray-200 dark:bg-gray-700" />
              <div className="grid grid-cols-3 gap-3">
                {[1, 2, 3, 4, 5, 6].map((item) => (
                  <div key={item} className="h-12 rounded-xl bg-gray-100 dark:bg-gray-700" />
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {!loading && !hasData && selectedChar?.ocid ? (
        <div className="flex flex-col items-center justify-center py-20 text-gray-400">
          <Swords size={40} className="mb-4 opacity-30" />
          <p className="text-sm">조회 버튼을 눌러 스펙 정보를 불러오세요.</p>
        </div>
      ) : null}

      {/* 다시 조회하는 동안에도 보이던 정보(캐시 포함)는 그대로 둔다 */}
      {hasData ? (
        <TabErrorBoundary key={tab}>
          {tab === 'stat' ? (
            <StatOverview
              data={specData.stat}
              basic={specData.basic}
              popularity={specData.popularity}
              overallRanking={specData.overallRanking}
              worldRanking={specData.worldRanking}
              classRanking={specData.classRanking}
              worldClassRanking={specData.worldClassRanking}
              character={selectedChar}
              union={specData.union}
              unionArtifact={specData.unionArtifact}
              otherStat={specData.otherStat}
            />
          ) : null}
          {tab === 'vmatrix' ? (
            <VMatrix
              characterClass={characterClass}
              data={specData.vMatrix}
              skillData={specData.skill}
              iconRefreshKey={iconRefreshKey}
            />
          ) : null}
          {tab === 'hexa' ? (
            <div className="space-y-4">
              {remainingCostCard}
              <HexaMatrixPanel
                characterClass={characterClass}
                hexaMatrix={specData.hexaMatrix}
                hexaStat={specData.hexaStat}
                skillData={specData.skill}
                iconRefreshKey={iconRefreshKey}
              />
            </div>
          ) : null}
          {tab === 'symbol' ? (
            <div className="space-y-4">
              {remainingCostCard}
              <SymbolEquipment data={specData.symbol} />
              {spectrum.length > 0 ? (
                <SpectrumCalculator
                  // 캐릭터를 바꾸거나 다시 조회해 레벨이 달라지면 입력을 새로 채운다
                  key={`${selectedId}:${spectrum.map((stat) => stat.stat_level).join()}`}
                  character={selectedChar}
                  spectrum={spectrum}
                />
              ) : null}
            </div>
          ) : null}
          {tab === 'union' ? (
            <UnionInfo
              union={specData.union}
              artifact={specData.unionArtifact}
              champion={specData.unionChampion}
              raider={specData.unionRaider}
              ranking={specData.unionRanking}
              worldName={selectedChar?.worldName}
            />
          ) : null}
          {tab === 'ability' ? <AbilityInfo data={specData.ability} /> : null}
          {tab === 'set-effect' ? <SetEffect data={specData.setEffect} /> : null}
          {tab === 'link-skill' ? (
            <LinkSkill data={specData.linkSkill} iconRefreshKey={iconRefreshKey} />
          ) : null}
        </TabErrorBoundary>
      ) : null}
      <NexonAttribution />
    </div>
  )
}
