import { useEffect, useMemo, useRef, useState } from 'react'
import type { Character } from '@shared/types'
import { FilterTabs } from '../../../design-system'
import CharacterSelect from '../../Common/CharacterSelect'
import { useCharacterStore } from '../../../stores/characterStore'
import { useApiKeyMissing } from '../../../hooks/useApiKeyMissing'
import {
  LOOKUP_CHARACTER_ID_PREFIX,
  isLookupCharacter,
  lookupCharacterByName
} from '../../../utils/characterLookup'
import { attachZeroLook } from '../../../services/zeroLookService'
import { nexonApi } from '../../../services/bridge'
import type { EquipItem, EquipmentResponse } from '../../CharacterEquipment/types'
import {
  EQUIPMENT_PRESET_NOS,
  activeEquipmentPreset,
  equipmentPresetItems,
  hasEquipmentPresets,
  type EquipmentPresetNo
} from '../../CharacterEquipment/lib/equipment'
import { loadPresetMemory, savePresetMemory, type PresetMemory } from '../lib/starforcePresetMemory'
import { userErrorMessage } from '../../../utils/ipcErrorMessage'

/** 게임 장비창 배치 (5열, null = 빈칸 · 안드로이드 칸은 API에 없어 비워 둔다) */
const EQUIPMENT_WINDOW_LAYOUT: (string | null)[][] = [
  ['반지4', null, '모자', null, '엠블렘'],
  ['반지3', '펜던트2', '얼굴장식', null, '뱃지'],
  ['반지2', '펜던트', '눈장식', '귀고리', '훈장'],
  ['반지1', '무기', '상의', '어깨장식', '보조무기'],
  ['포켓 아이템', '벨트', '하의', '장갑', '망토'],
  [null, null, '신발', null, '기계 심장']
]

/** 장비가 없는 칸에 보이는 이름 */
const SLOT_LABELS: Record<string, string> = {
  얼굴장식: '얼굴',
  눈장식: '눈',
  어깨장식: '어깨',
  보조무기: '보조',
  '포켓 아이템': '포켓',
  '기계 심장': '하트'
}

/** 장비 칸 하나를 고를 수 있을 때 보여 줄 것 (고를 수 없으면 describe가 null을 돌려 흐리게 막는다) */
export interface EquipmentWindowEntry {
  title: string
  badge?: React.ReactNode
}

/**
 * 고른 캐릭터의 착용 장비를 게임 장비창 모양으로 보여 준다 (스타포스·잠재능력 기댓값 계산에서 같이 쓴다).
 * 프리셋 탭(캐릭터마다 마지막 프리셋 기억), describe가 null인 장비는 흐리게 막고, 누르면 onPick에 장비와
 * 캐릭터·프리셋·칸을 합친 key를 넘긴다 (key로 다른 캐릭터·프리셋의 같은 칸과 구분해 고른 표시를 한다)
 */
export default function EquipmentWindowPicker({
  selectedKey,
  describe,
  onPick
}: {
  selectedKey: string | null
  describe: (item: EquipItem) => EquipmentWindowEntry | null
  onPick: (item: EquipItem, key: string) => void
}): React.JSX.Element {
  const registered = useCharacterStore((state) => state.characters)
  const apiKeyMissing = useApiKeyMissing()
  // 이름으로 검색해 본 등록하지 않은 캐릭터 (다른 넥슨 계정 포함) — 저장하지 않고 이 화면에서만 쓴다
  const [lookupCharacter, setLookupCharacter] = useState<Character | null>(null)
  const characters = useMemo(
    () => (lookupCharacter ? [lookupCharacter, ...registered] : registered),
    [lookupCharacter, registered]
  )
  const [pickedId, setCharacterId] = useState(
    () => registered.find((character) => character.ocid)?.id ?? registered[0]?.id ?? ''
  )
  // 고른 캐릭터가 지워졌으면 첫 캐릭터를 보여 준다
  const characterId = characters.some((character) => character.id === pickedId)
    ? pickedId
    : (characters[0]?.id ?? '')
  const [equipmentByCharacter, setEquipmentByCharacter] = useState<
    Record<string, EquipmentResponse>
  >({})
  // 캐릭터마다 마지막으로 고른 프리셋 (없으면 게임에서 적용 중인 프리셋)
  const [presetMemory, setPresetMemory] = useState<PresetMemory>(loadPresetMemory)
  const [loadingId, setLoadingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const requestedRef = useRef(new Set<string>())
  // 받는 중에 다른 캐릭터로 바꾸면 늦게 온 오류는 띄우지 않는다
  const currentIdRef = useRef(characterId)
  useEffect(() => {
    currentIdRef.current = characterId
  }, [characterId])

  const character = characters.find((candidate) => candidate.id === characterId)
  const ocid = character?.ocid ?? null

  // 캐릭터마다 한 번만 받아 온다 (다시 고르면 받아 둔 장비를 그대로 보여 준다, 실패하면 다시 고를 때 다시 받는다)
  useEffect(() => {
    if (!characterId || !ocid || requestedRef.current.has(characterId)) return
    requestedRef.current.add(characterId)
    setLoadingId(characterId)
    setError(null)
    nexonApi
      .getCharacterEquipment(ocid)
      .then((data) => {
        const equipment = data as unknown as EquipmentResponse
        setEquipmentByCharacter((prev) => ({ ...prev, [characterId]: equipment }))
      })
      .catch((reason: unknown) => {
        requestedRef.current.delete(characterId)
        if (currentIdRef.current === characterId) {
          setError(userErrorMessage(reason, '장비 정보를 불러오지 못했습니다.'))
        }
      })
      .finally(() => setLoadingId((current) => (current === characterId ? null : current)))
  }, [characterId, ocid])

  const equipment = equipmentByCharacter[characterId] ?? null
  const activePreset = equipment ? activeEquipmentPreset(equipment) : null
  const presetNo: EquipmentPresetNo = presetMemory[characterId] ?? activePreset ?? 1
  const showPresets = !!equipment && hasEquipmentPresets(equipment)
  const items = equipment ? equipmentPresetItems(equipment, presetNo) : []
  const keyPrefix = `${characterId}:${showPresets ? presetNo : 0}`
  const loading = loadingId === characterId

  function handlePresetChange(next: EquipmentPresetNo): void {
    const memory = { ...presetMemory, [characterId]: next }
    setPresetMemory(memory)
    // 검색한 캐릭터의 프리셋은 이 화면에서만 기억한다 (저장하지 않는다)
    if (!isLookupCharacter(character)) {
      savePresetMemory(
        Object.fromEntries(
          Object.entries(memory).filter(([id]) => !id.startsWith(LOOKUP_CHARACTER_ID_PREFIX))
        )
      )
    }
  }

  /** 이름으로 찾은 캐릭터를 고른다 (장비는 고르면 받아 온다). 찾았으면 null, 못 찾았으면 검색 목록에 보여 줄 문구 */
  async function handleLookup(name: string): Promise<string | null> {
    try {
      const found = await lookupCharacterByName(name, registered)
      if (isLookupCharacter(found)) {
        setLookupCharacter(found)
        attachZeroLook(found, setLookupCharacter)
      }
      setCharacterId(found.id)
      setError(null)
      return null
    } catch (reason) {
      return userErrorMessage(reason, '캐릭터를 찾을 수 없습니다.')
    }
  }

  const itemBySlot = new Map(items.map((item) => [item.item_equipment_slot, item]))
  const status = error
    ? error
    : characters.length === 0
      ? '등록된 캐릭터 없음'
      : !ocid
        ? '넥슨 정보가 연결되지 않은 캐릭터'
        : null

  return (
    <div className="flex w-fit flex-col gap-2">
      <CharacterSelect
        characters={registered}
        selectedId={characterId}
        onChange={(id) => {
          setCharacterId(id)
          setError(null)
        }}
        lookup={{
          characters: lookupCharacter ? [lookupCharacter] : [],
          onLookup: handleLookup,
          disabled: apiKeyMissing
        }}
        size="sm"
        align="left"
        widthClassName="w-full"
      />
      {showPresets && (
        <FilterTabs
          options={EQUIPMENT_PRESET_NOS.map((no) => ({
            value: String(no) as `${EquipmentPresetNo}`,
            label: (
              <>
                프리셋 {no}
                {no === activePreset ? (
                  <span className="ml-1 text-[10px] text-emerald-500">ON</span>
                ) : null}
              </>
            )
          }))}
          value={String(presetNo) as `${EquipmentPresetNo}`}
          onChange={(next) => handlePresetChange(Number(next) as EquipmentPresetNo)}
          size="sm"
          aria-label="장비 프리셋"
          className="w-full"
        />
      )}
      <div className="grid grid-cols-5 gap-x-2.5 gap-y-1.5 pr-1" data-equipment-window>
        {EQUIPMENT_WINDOW_LAYOUT.flat().map((slot, index) => {
          if (!slot) return <div key={`blank-${index}`} className="h-12 w-12" />
          const item = itemBySlot.get(slot)
          const entry = item ? describe(item) : null
          const key = `${keyPrefix}:${slot}`
          if (!item) {
            return (
              <div
                key={slot}
                className={`flex h-12 w-12 items-center justify-center rounded-xl ${
                  loading
                    ? 'animate-pulse bg-gray-200 dark:bg-gray-700/60'
                    : 'border border-dashed border-gray-200 bg-gray-50 dark:border-gray-700 dark:bg-gray-800/50'
                }`}
              >
                {!loading && (
                  <span className="text-[10px] leading-tight text-gray-300 dark:text-gray-600">
                    {SLOT_LABELS[slot] ?? slot}
                  </span>
                )}
              </div>
            )
          }
          const selected = !!entry && selectedKey === key
          return (
            <button
              key={slot}
              type="button"
              disabled={!entry}
              title={entry ? entry.title : item.item_name}
              aria-pressed={entry ? selected : undefined}
              onClick={() => entry && onPick(item, key)}
              className={`relative flex h-12 w-12 items-center justify-center rounded-xl border-2 bg-gray-50 transition dark:bg-gray-700/50 ${
                entry ? 'cursor-pointer hover:scale-105' : 'cursor-default opacity-35 grayscale'
              } ${selected ? 'border-amber-500' : 'border-gray-200 dark:border-gray-600'}`}
            >
              <img src={item.item_icon} alt={item.item_name} className="h-9 w-9 object-contain" />
              {entry?.badge}
            </button>
          )
        })}
      </div>
      {status && (
        <p
          className={`text-xs ${error ? 'text-red-500 dark:text-red-400' : 'text-gray-500 dark:text-gray-400'}`}
        >
          {status}
        </p>
      )}
    </div>
  )
}
