import { useEffect, useMemo, useRef, useState } from 'react'
import type { Character } from '@shared/types'
import { reportQuestAction } from '../../stores/progressStore'
import { Shirt, Star } from 'lucide-react'
import CharacterImage from '../Common/CharacterImage'
import ErrorBanner from '../Common/ErrorBanner'
import { userErrorMessage } from '../../utils/ipcErrorMessage'
import { Button, FilterTabs } from '../../design-system'
import RefreshSpinIcon from '../Common/RefreshSpinIcon'
import { useRefreshSpin } from '../../hooks/useRefreshSpin'
import { useCharacterStore } from '../../stores/characterStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { responseCachedAt } from '@shared/responseCache'
import { formatSavedAt } from '../../utils/savedAtText'
import type { EquipItem, EquipTitle, EquipmentResponse } from './types'
import {
  POTENTIAL_GRADE_COLOR,
  EQUIPMENT_PRESET_NOS,
  activeEquipmentPreset,
  equipmentPresetItems,
  equippedTitle,
  findReserveRing,
  toNumber,
  hasEquipmentPresets,
  type EquipmentPresetNo
} from './lib/equipment'
import ItemTooltip from './ItemTooltip'
import TitleTooltip from './TitleTooltip'
import SlotFrame from './SlotFrame'
import ExpireSlotBadge from './ExpireSlotBadge'
import { AndroidPanel, CashBeautyPanel, PetPanel } from './CosmeticPanels'
import type {
  AndroidEquipmentResponse,
  BeautyEquipmentResponse,
  CashItemEquipmentResponse,
  PetEquipmentResponse
} from './cosmeticTypes'
import CharacterSelect from '../Common/CharacterSelect'
import { isLookupCharacter, lookupCharacterByName } from '../../utils/characterLookup'
import { attachZeroLook } from '../../services/zeroLookService'
import PageHeader from '../Common/PageHeader'
import { nexonApi } from '../../services/bridge'
import NexonAttribution from '../Common/NexonAttribution'
import ApiKeyNotice from '../Common/ApiKeyNotice'
import { useApiKeyMissing } from '../../hooks/useApiKeyMissing'
import {
  EQUIPMENT_SLOT_LABELS,
  EQUIPMENT_SLOT_LAYOUT,
  EQUIPMENT_TITLE_SLOT
} from '../../utils/equipmentNotes'

// ────────────────────────────────────────────────────────────
// 장비 슬롯 셀
// ────────────────────────────────────────────────────────────
export function SlotCell({
  slotName,
  item,
  selected,
  loading,
  onClick,
  extraBadge
}: {
  slotName: string
  item: EquipItem | undefined
  selected: boolean
  loading: boolean
  onClick: (item: EquipItem) => void
  extraBadge?: React.ReactNode
}): React.JSX.Element {
  const gradeColor = item?.potential_option_grade
    ? POTENTIAL_GRADE_COLOR[item.potential_option_grade]
    : undefined
  const starforce = item ? toNumber(item.starforce) : 0
  // 놀라운 장비 강화 주문서로 단 별은 툴팁처럼 파란 별
  const scrollStar = item?.starforce_scroll_flag === '1'

  return (
    <SlotFrame
      label={EQUIPMENT_SLOT_LABELS[slotName] ?? slotName}
      icon={item ? { src: item.item_icon, alt: item.item_name } : null}
      hoverTitle={
        item ? (starforce > 0 ? `${item.item_name} · ${starforce}성` : item.item_name) : undefined
      }
      borderColor={gradeColor ? `${gradeColor}aa` : undefined}
      badge={
        <>
          {extraBadge}
          {/* 기간제 장비(이벤트 반지 등)는 오른쪽 위에 남은 기간 — 오른쪽 아래는 별 뱃지 자리 */}
          <ExpireSlotBadge value={item?.date_expire} position="top-right" />
          {starforce > 0 && (
            // 별 뱃지 (강화 기댓값 장비창과 같은 모양)
            <span
              data-starforce-badge
              className="absolute -right-1.5 -bottom-1.5 z-10 flex items-center gap-px rounded-full bg-gray-900 py-0.5 pr-1.5 pl-1 text-[11px] leading-none font-bold text-white tabular-nums shadow ring-2 ring-white dark:bg-black dark:ring-gray-800"
            >
              <Star
                size={9}
                className={
                  scrollStar ? 'fill-sky-400 text-sky-400' : 'fill-amber-400 text-amber-400'
                }
              />
              {starforce}
            </span>
          )}
        </>
      }
      selected={selected}
      loading={loading}
      onClick={() => item && onClick(item)}
    />
  )
}

/** 예비 특수 반지를 연 반지 칸 왼쪽 위의 예비 반지 아이콘 (오른쪽 위는 기간, 오른쪽 아래는 별 자리). 노트 착용 장비 메모도 쓴다 */
export function ReserveRingBadge({ ring }: { ring: EquipItem }): React.JSX.Element {
  const level = toNumber(ring.special_ring_level)
  return (
    <span
      data-reserve-ring-badge
      title={`예비 특수 반지 · ${ring.item_name}${level > 0 ? ` ${level}레벨` : ''}`}
      className="absolute -top-1.5 -left-1.5 z-10 flex h-5 w-5 items-center justify-center rounded-full bg-white shadow ring-2 ring-white dark:bg-gray-100 dark:ring-gray-800"
    >
      <img src={ring.item_icon} alt={ring.item_name} className="h-4 w-4 object-contain" />
    </span>
  )
}

/** 칭호 칸 (장비 응답의 title) */
export function TitleCell({
  title,
  selected,
  loading,
  onClick,
  extraBadge
}: {
  title: EquipTitle | null
  selected: boolean
  loading: boolean
  onClick: () => void
  extraBadge?: React.ReactNode
}): React.JSX.Element {
  const expired = title?.date_expire === 'expired' || title?.date_option_expire === 'expired'
  return (
    <SlotFrame
      label={EQUIPMENT_SLOT_LABELS[EQUIPMENT_TITLE_SLOT]}
      icon={title ? { src: title.title_icon ?? '', alt: title.title_name ?? '칭호' } : null}
      hoverTitle={title?.title_name ?? undefined}
      borderColor={expired ? '#ff5c5caa' : undefined}
      badge={
        (title || extraBadge) && (
          <>
            {extraBadge}
            {title && (
              <>
                {/* 칭호는 별 뱃지가 없어 캐시 장비처럼 기간은 오른쪽 아래, 옵션 기간은 왼쪽 위 */}
                <ExpireSlotBadge value={title.date_expire} position="bottom-right" />
                <ExpireSlotBadge
                  value={title.date_option_expire}
                  position="top-left"
                  kind="option"
                />
              </>
            )}
          </>
        )
      }
      selected={selected}
      loading={loading}
      onClick={onClick}
    />
  )
}

/** 페이지 탭: 장비(기본) · 캐시·뷰티 · 안드로이드 · 펫 — 장비 말고는 탭을 열 때 받는다 */
type ExtraTab = 'cash' | 'android' | 'pet'
type PageTab = 'equipment' | ExtraTab

const PAGE_TABS: Array<{ value: PageTab; label: string }> = [
  { value: 'equipment', label: '장비' },
  { value: 'cash', label: '캐시·뷰티' },
  { value: 'android', label: '안드로이드' },
  { value: 'pet', label: '펫' }
]

/** 탭별로 받은 값 (캐릭터를 바꾸면 비운다) */
interface ExtraData {
  cash?: { cash: CashItemEquipmentResponse; beauty: BeautyEquipmentResponse }
  android?: AndroidEquipmentResponse
  pet?: PetEquipmentResponse
}

const MISSING_OCID_MESSAGE =
  '넥슨 정보가 연결되지 않은 캐릭터입니다. 대시보드에서 다시 등록해 주세요.'

// ────────────────────────────────────────────────────────────
// 메인 컴포넌트
// ────────────────────────────────────────────────────────────
export default function CharacterEquipment({
  initialCharacterId
}: {
  /** 처음 고를 캐릭터 (통합 검색) — 없으면 첫 캐릭터 */
  initialCharacterId?: string
} = {}): React.JSX.Element {
  useEffect(() => reportQuestAction('equipment'), [])
  const characters = useCharacterStore((state) => state.characters)
  const apiKeyMissing = useApiKeyMissing()

  const [selectedCharId, setSelectedCharId] = useState<string>(
    initialCharacterId ?? characters[0]?.id ?? ''
  )
  // 이름으로 검색해 보는 등록하지 않은 캐릭터 (다른 넥슨 계정 포함) — 저장하지 않고 이 화면에서만 쓴다
  const [lookupCharacter, setLookupCharacter] = useState<Character | null>(null)
  const selectableCharacters = useMemo(
    () => (lookupCharacter ? [lookupCharacter, ...characters] : characters),
    [lookupCharacter, characters]
  )
  const [equipment, setEquipment] = useState<EquipmentResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [tab, setTab] = useState<PageTab>('equipment')
  const [extra, setExtra] = useState<ExtraData>({})
  const [extraLoading, setExtraLoading] = useState<ExtraTab | null>(null)
  // 늦게 끝난 앞 요청이 새 요청의 불러오는 중 표시를 끄지 않도록 마지막 요청 번호만 끈다
  const extraRequestRef = useRef(0)
  const refreshSpin = useRefreshSpin(loading || extraLoading !== null)
  const [error, setError] = useState<string | null>(null)
  // 아이템 대신 칸을 기억해 프리셋을 바꿔도 같은 칸의 아이템을 이어서 보여 준다
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null)
  const [presetNo, setPresetNo] = useState<EquipmentPresetNo>(1)
  // 조회 중 캐릭터를 바꾸면 늦게 도착한 응답을 버리기 위해 최신 선택을 추적한다
  const selectedCharIdRef = useRef(selectedCharId)
  useEffect(() => {
    selectedCharIdRef.current = selectedCharId
  }, [selectedCharId])

  // 캐릭터가 삭제되는 등 선택이 사라지면 첫 캐릭터로 되돌린다
  useEffect(() => {
    if (!selectableCharacters.some((c) => c.id === selectedCharId)) {
      setSelectedCharId(selectableCharacters[0]?.id ?? '')
      setEquipment(null)
      setExtra({})
      setSelectedSlot(null)
    }
  }, [selectableCharacters, selectedCharId])

  const selectedChar = selectableCharacters.find((c) => c.id === selectedCharId)

  function handleCharacterChange(id: string): void {
    if (id === selectedCharId) return
    selectedCharIdRef.current = id
    setSelectedCharId(id)
    setEquipment(null)
    setExtra({})
    setSelectedSlot(null)
    setError(null)
  }

  /** 지금 탭의 정보를 받는다 (장비 탭은 장비, 나머지 탭은 그 탭 정보) */
  function loadCurrentTab(target: Character | undefined = selectedChar): void {
    if (tab === 'equipment') void loadEquipment(target)
    else void loadExtra(tab, target)
  }

  /** 탭을 처음 열면 그 탭 정보를 받는다 (한 캐릭터에 탭마다 한 번, 다시 받으려면 조회 단추) */
  function handleTabChange(next: PageTab): void {
    setTab(next)
    if (next === 'equipment' || extra[next] || extraLoading === next) return
    if (!apiKeyMissing && selectedChar?.ocid) void loadExtra(next)
  }

  /** 목록에서 캐릭터를 고르면 바로 장비를 받는다 (같은 캐릭터를 다시 고르면 그대로 둔다) */
  function handleSelectCharacter(id: string): void {
    if (id === selectedCharId) return
    handleCharacterChange(id)
    if (!apiKeyMissing) loadCurrentTab(selectableCharacters.find((c) => c.id === id))
  }

  /** 이름으로 찾은 캐릭터를 고르고 바로 장비를 받는다. 찾았으면 null, 못 찾았으면 검색 목록에 보여 줄 문구 */
  async function handleLookup(name: string): Promise<string | null> {
    let character: Character
    try {
      character = await lookupCharacterByName(name, characters)
    } catch (errorValue) {
      return userErrorMessage(errorValue, '캐릭터를 찾을 수 없습니다.', {
        notFound: '캐릭터를 찾을 수 없습니다.'
      })
    }
    if (isLookupCharacter(character)) {
      setLookupCharacter(character)
      attachZeroLook(character, setLookupCharacter)
    }
    handleCharacterChange(character.id)
    loadCurrentTab(character)
    return null
  }

  async function loadEquipment(target: Character | undefined = selectedChar): Promise<void> {
    if (!target?.ocid) {
      setError(MISSING_OCID_MESSAGE)
      return
    }
    const requestedId = target.id
    setLoading(true)
    setError(null)
    try {
      const data = (await nexonApi.getCharacterEquipment(
        target.ocid
      )) as unknown as EquipmentResponse
      if (requestedId !== selectedCharIdRef.current) return
      setEquipment(data)
      setPresetNo(activeEquipmentPreset(data) ?? 1)
      setSelectedSlot(null)
    } catch (e) {
      if (requestedId !== selectedCharIdRef.current) return
      console.error('[CharacterEquipment] 장비 조회 실패:', e)
      setError(userErrorMessage(e, '장비 정보를 불러오지 못했습니다.'))
    } finally {
      setLoading(false)
    }
  }

  // 페이지를 열면 지금 캐릭터의 장비를 [새로고침] 없이 바로 받는다 (설정을 불러와 API 키가 있을 때 한 번)
  const hasApiKey = useSettingsStore((state) => state.loaded && state.hasApiKey)
  const autoLoadedRef = useRef(false)
  useEffect(() => {
    if (autoLoadedRef.current || !hasApiKey || !selectedChar?.ocid) return
    autoLoadedRef.current = true
    void loadEquipment(selectedChar)
    // 처음 한 번만 — loadEquipment는 매번 새로 만들어지므로 의존성에 넣지 않는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasApiKey, selectedChar])

  async function loadExtra(
    which: ExtraTab,
    target: Character | undefined = selectedChar
  ): Promise<void> {
    if (!target?.ocid) {
      setError(MISSING_OCID_MESSAGE)
      return
    }
    const { id: requestedId, ocid } = target
    const requestNo = ++extraRequestRef.current
    setExtraLoading(which)
    setError(null)
    try {
      let next: ExtraData
      if (which === 'cash') {
        const [cash, beauty] = await Promise.all([
          nexonApi.getCharacterCashItemEquipment(ocid),
          nexonApi.getCharacterBeautyEquipment(ocid)
        ])
        next = {
          cash: {
            cash: cash as CashItemEquipmentResponse,
            beauty: beauty as BeautyEquipmentResponse
          }
        }
      } else if (which === 'android') {
        next = {
          android: (await nexonApi.getCharacterAndroidEquipment(ocid)) as AndroidEquipmentResponse
        }
      } else {
        next = { pet: (await nexonApi.getCharacterPetEquipment(ocid)) as PetEquipmentResponse }
      }
      if (requestedId !== selectedCharIdRef.current) return
      setExtra((prev) => ({ ...prev, ...next }))
    } catch (e) {
      if (requestedId !== selectedCharIdRef.current) return
      console.error('[CharacterEquipment] 조회 실패:', e)
      setError(userErrorMessage(e, '정보를 불러오지 못했습니다.'))
    } finally {
      if (requestNo === extraRequestRef.current) setExtraLoading(null)
    }
  }

  function handleItemClick(item: EquipItem): void {
    const slot = item.item_equipment_slot
    setSelectedSlot((prev) => (prev === slot ? null : slot))
  }

  // 슬롯 이름 → 아이템 맵 (고른 프리셋 기준)
  const itemMap = new Map<string, EquipItem>()
  if (equipment) {
    equipmentPresetItems(equipment, presetNo).forEach((item) => {
      itemMap.set(item.item_equipment_slot, item)
    })
  }
  const selectedItem = selectedSlot ? (itemMap.get(selectedSlot) ?? null) : null
  // 리스트레인트·컨티뉴어스 링 4레벨 이상이 연 예비 특수 반지 (그 반지 칸에 함께 보여 준다)
  const reserveRing = equipment ? findReserveRing(equipmentPresetItems(equipment, presetNo)) : null
  // 칭호는 프리셋과 상관없이 지금 착용 중인 것 (프리셋별 칭호는 장비 프리셋 번호와 맞지 않는다)
  const title = equippedTitle(equipment)
  const selectedTitle = selectedSlot === EQUIPMENT_TITLE_SLOT ? title : null
  const activePreset = equipment ? activeEquipmentPreset(equipment) : null
  const presetOptions = EQUIPMENT_PRESET_NOS.map((no) => ({
    value: String(no) as `${EquipmentPresetNo}`,
    label: (
      <>
        프리셋 {no}
        {no === activePreset ? <span className="ml-1 text-[10px] text-emerald-500">ON</span> : null}
      </>
    )
  }))

  // 지금 탭의 응답이 저장본(넥슨 API 점검 등으로 실패)이면 그 저장 시각
  const shownCachedAt =
    tab === 'equipment'
      ? responseCachedAt(equipment)
      : tab === 'cash'
        ? (responseCachedAt(extra.cash?.cash) ?? responseCachedAt(extra.cash?.beauty))
        : tab === 'android'
          ? responseCachedAt(extra.android)
          : responseCachedAt(extra.pet)

  // 캐릭터가 없어도 머리·장비 칸·상세 칸은 그대로 그리고 상태 줄에만 안내한다 (다른 API 페이지와 같은 뼈대)
  const statusText = equipment
    ? `기준: ${equipment.date?.slice(0, 10) ?? '최신'} · ${equipment.character_class}`
    : loading
      ? '장비 정보를 불러오는 중입니다.'
      : selectableCharacters.length === 0
        ? '먼저 대시보드에서 캐릭터를 추가하세요.'
        : '조회 전 · [새로고침]을 누르면 착용 장비가 표시됩니다.'

  return (
    <div className="p-6">
      {/* 헤더: 제목 · 캐릭터 선택 · 조회 */}
      <PageHeader
        className="mb-5"
        icon={Shirt}
        tone="blue"
        title="착용 장비 확인"
        keepActionsInline
        description="Nexon Open API로 캐릭터가 착용한 장비를 확인합니다."
        actions={
          <>
            <CharacterSelect
              characters={characters}
              selectedId={selectedCharId}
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
              onClick={() => loadCurrentTab()}
              disabled={refreshSpin.spinning || !selectedChar || apiKeyMissing}
            >
              <RefreshSpinIcon spin={refreshSpin} />
              새로고침
            </Button>
          </>
        }
      />

      {apiKeyMissing && <ApiKeyNotice className="mb-4" />}

      {/* 에러 */}
      {error && <ErrorBanner message={error} className="mb-4" />}

      {/* 툴바: 장비 종류 (강화 기록 페이지와 같은 툴바 카드), 넥슨 API가 실패해 저장본을 보이면 그 시각 */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-gray-200 bg-white p-3 dark:border-gray-700 dark:bg-gray-800">
        <FilterTabs
          options={PAGE_TABS}
          value={tab}
          onChange={handleTabChange}
          aria-label="장비 종류"
        />
        {shownCachedAt && (
          <p data-equipment-cached-at className="text-xs text-gray-400 dark:text-gray-500">
            저장된 정보 · {formatSavedAt(shownCachedAt)}
          </p>
        )}
      </div>

      {tab !== 'equipment' ? (
        // 펫 목록은 툴바처럼 왼쪽에 붙이고, 칸 창(캐시·안드로이드)은 장비 창처럼 가운데
        <div className={tab === 'pet' ? 'flex' : 'flex justify-center'}>
          {extra[tab] ? (
            tab === 'cash' ? (
              <CashBeautyPanel
                cash={extra.cash?.cash ?? null}
                beauty={extra.cash?.beauty ?? null}
                avatarUrl={selectedChar?.avatarUrl ?? null}
                look={selectedChar?.zeroLook}
                characterName={selectedChar?.name ?? '캐릭터'}
              />
            ) : tab === 'android' ? (
              <AndroidPanel android={extra.android ?? null} />
            ) : (
              <PetPanel pet={extra.pet ?? null} />
            )
          ) : (
            <p className="py-16 text-sm text-gray-400 dark:text-gray-500">
              {extraLoading === tab
                ? '불러오는 중입니다.'
                : selectableCharacters.length === 0
                  ? '먼저 대시보드에서 캐릭터를 추가하세요.'
                  : '조회 전 · [새로고침]을 누르면 표시됩니다.'}
            </p>
          )}
        </div>
      ) : (
        /* 장비 그리드 + 아이템 상세 (조회 전에도 칸을 미리 보여준다) */
        <div className="flex flex-wrap items-start justify-center gap-6">
          <div className="flex-shrink-0 rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
            <div className="mb-4 flex min-h-8 items-center justify-between gap-3">
              <p className="text-xs text-gray-400 dark:text-gray-500">{statusText}</p>
              {equipment && hasEquipmentPresets(equipment) && (
                <FilterTabs
                  size="sm"
                  options={presetOptions}
                  value={`${presetNo}`}
                  onChange={(next) => setPresetNo(Number(next) as EquipmentPresetNo)}
                  aria-label="장비 프리셋"
                />
              )}
            </div>

            {/* 슬롯 레이아웃 — 7열 CSS Grid, 중앙 3열×4행은 캐릭터 이미지 */}
            <div
              style={{
                display: 'inline-grid',
                gridTemplateColumns: 'repeat(7, 56px)',
                gridTemplateRows: 'repeat(6, 76px)',
                gap: '10px'
              }}
            >
              {/* 캐릭터 이미지: col 3~5, row 1~4 span */}
              <div
                className={`relative flex items-center justify-center overflow-hidden rounded-xl border ${
                  equipment
                    ? 'border-gray-200 bg-gray-100 dark:border-gray-600 dark:bg-gray-700/50'
                    : 'border-dashed border-gray-300 bg-gray-50 dark:border-gray-600 dark:bg-gray-800/50'
                }`}
                style={{ gridColumn: '3 / 6', gridRow: '1 / 5' }}
              >
                {selectedChar?.avatarUrl ? (
                  <CharacterImage
                    src={selectedChar.avatarUrl}
                    look={selectedChar.zeroLook}
                    alt={selectedChar.name}
                    className={`h-full w-full object-contain ${equipment ? '' : 'opacity-40 grayscale'}`}
                    style={{ transform: 'scale(2.5)', transformOrigin: 'center center' }}
                  />
                ) : (
                  <Shirt size={32} className="text-gray-300 dark:text-gray-600" />
                )}
                <span className="absolute bottom-2 left-1/2 max-w-[90%] -translate-x-1/2 truncate rounded-full bg-black/55 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                  {selectedChar?.name ?? '캐릭터'}
                </span>
              </div>

              {/* 장비 슬롯들 */}
              {EQUIPMENT_SLOT_LAYOUT.map((row, rowIdx) =>
                row.map((slot, colIdx) => {
                  // 캐릭터 이미지가 차지하는 셀(행 0~3, 열 2~4)은 건너뜀
                  if (rowIdx < 4 && colIdx >= 2 && colIdx <= 4) return null
                  if (slot === null) return null
                  if (slot === EQUIPMENT_TITLE_SLOT) {
                    return (
                      <div
                        key={`${rowIdx}-${colIdx}`}
                        style={{ gridColumn: colIdx + 1, gridRow: rowIdx + 1 }}
                      >
                        <TitleCell
                          title={title}
                          selected={Boolean(selectedTitle)}
                          loading={loading && !equipment}
                          onClick={() =>
                            setSelectedSlot((prev) =>
                              prev === EQUIPMENT_TITLE_SLOT ? null : EQUIPMENT_TITLE_SLOT
                            )
                          }
                        />
                      </div>
                    )
                  }
                  const item = itemMap.get(slot)
                  return (
                    <div
                      key={`${rowIdx}-${colIdx}`}
                      style={{ gridColumn: colIdx + 1, gridRow: rowIdx + 1 }}
                    >
                      <SlotCell
                        slotName={slot}
                        item={item}
                        selected={Boolean(item) && item === selectedItem}
                        loading={loading && !equipment}
                        onClick={handleItemClick}
                        extraBadge={
                          reserveRing?.hostSlot === slot ? (
                            <ReserveRingBadge ring={reserveRing.ring} />
                          ) : undefined
                        }
                      />
                    </div>
                  )
                })
              )}
            </div>
          </div>

          {/* 오른쪽: 아이템 상세 고정 영역 */}
          <div className="sticky top-6 flex-shrink-0">
            {selectedItem ? (
              <ItemTooltip
                item={selectedItem}
                reserveRing={
                  reserveRing?.hostSlot === selectedItem.item_equipment_slot
                    ? reserveRing.ring
                    : null
                }
              />
            ) : selectedTitle ? (
              <TitleTooltip title={selectedTitle} />
            ) : (
              <div className="flex h-[420px] w-[320px] flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-gray-200 text-center text-sm text-gray-400 dark:border-gray-700 dark:text-gray-500">
                <Shirt size={28} className="opacity-40" />
                {equipment ? (
                  <p>장비 칸을 클릭하면 아이템 정보가 표시됩니다.</p>
                ) : (
                  <p>
                    장비를 조회한 뒤 칸을 클릭하면
                    <br />
                    아이템 정보가 여기에 표시됩니다.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
      <NexonAttribution />
    </div>
  )
}
