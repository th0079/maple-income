import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, BookOpen, Box, Check, Sparkles, Star } from 'lucide-react'
import type { Character, EnhanceHistoryItemMap, EnhanceHistoryType } from '@shared/types'
import { useLedgerStore } from '../../../stores/ledgerStore'
import { useSettingsStore } from '../../../stores/settingsStore'
import { notifySuccess } from '../../../stores/noticeStore'
import { reportPersistError } from '../../../utils/errorReporting'
import { formatMeso } from '../../../utils/incomeCalculator'
import { nexonApi } from '../../../services/bridge'
import { Button, cx } from '../../../design-system'
import FormDialog, { FORM_FIELD_CLASS, FormField } from '../../Common/FormDialog'
import NexonAttribution from '../../Common/NexonAttribution'
import WorldIcon from '../../Common/WorldIcon'
import { getHistoryAllStartDate, getHistoryMinDate, todayKST } from '../lib/dates'
import {
  buildPotentialDrafts,
  buildStarforceDrafts,
  buildCoveredUntil,
  hasLegacyEntryForDraft,
  isDraftRegistered,
  type QuickLedgerDayRecords,
  type QuickLedgerDraft
} from '../lib/quickLedger'
import { useItemMetadata } from '../hooks/useItemMetadata'
import { ItemIconImage } from './common'
import HistoryCharacterFace from './HistoryCharacterFace'
import { getLocalItemImageUrl } from '../lib/itemImages'
import CubePriceModal from './CubePriceModal'
import { userErrorMessage } from '../../../utils/ipcErrorMessage'

const EMPTY_RECORDS: QuickLedgerDayRecords = {
  starforce: [],
  potential: [],
  cube: [],
  soulPotential: []
}

const SECTIONS: Array<QuickLedgerDraft['category']> = ['스타포스 강화', '잠재능력 재설정']

/** 그날 기록 (조회 가능 기간 전인 종류는 부르지 않고 빈 목록) */
async function fetchDay<K extends EnhanceHistoryType>(
  type: K,
  ouid: string,
  date: string
): Promise<EnhanceHistoryItemMap[K][]> {
  if (date < getHistoryMinDate(type)) return []
  const result = await nexonApi.getEnhanceHistoryDay({ type, ouid, date })
  return result.items as EnhanceHistoryItemMap[K][]
}

/**
 * 가계부 빠른 등록: 날짜를 고르면 그날 스타포스·잠재능력(큐브·소울 포함) 기록을 아이템마다 지출 한 건으로 묶어
 * 한 번에 가계부에 넣는다. 이미 넣은 묶음(같은 날·분류·메모·금액)은 다시 넣지 않는다.
 * 강화 기록 화면과 가계부 화면에서 같이 쓴다 — ouid를 주지 않으면(가계부) 여기서 조회한다
 */
export default function QuickLedgerModal({
  ouid: givenOuid,
  characters,
  defaultDate = todayKST(),
  onClose
}: {
  ouid?: string
  characters: Character[]
  defaultDate?: string
  onClose: () => void
}): React.JSX.Element {
  const ledgerEntries = useLedgerStore((state) => state.entries)
  const addEntries = useLedgerStore((state) => state.addEntries)
  const ledgerLoaded = useLedgerStore((state) => state.loaded)
  const loadLedger = useLedgerStore((state) => state.load)
  const cubePrices = useSettingsStore((state) => state.cubePrices)
  const [date, setDate] = useState(defaultDate)
  const [records, setRecords] = useState<QuickLedgerDayRecords>(EMPTY_RECORDS)
  const [loadedDate, setLoadedDate] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  /** 등록하지 않을 묶음 (기본은 모두 등록) */
  const [excluded, setExcluded] = useState<Set<string>>(() => new Set())
  const [saving, setSaving] = useState(false)
  const [cubePriceOpen, setCubePriceOpen] = useState(false)
  const [fetchedOuid, setFetchedOuid] = useState<string | null>(null)
  const ouid = givenOuid ?? fetchedOuid

  useEffect(() => {
    if (givenOuid) return
    let cancelled = false
    nexonApi
      .getOuid()
      .then((response) => {
        if (!cancelled) setFetchedOuid(response.ouid)
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(userErrorMessage(err, '계정 정보를 불러오지 못했습니다.'))
      })
    return () => {
      cancelled = true
    }
  }, [givenOuid])

  // 가계부를 아직 불러오지 않았으면(앱 시작 직후 등) 여기서 불러온다 — 등록 여부 판정과 저장에 필요
  useEffect(() => {
    if (ledgerLoaded) return
    loadLedger().catch((err: unknown) =>
      setError(userErrorMessage(err, '가계부를 불러오지 못했습니다.'))
    )
  }, [ledgerLoaded, loadLedger])

  useEffect(() => {
    if (!date || !ouid) return
    let cancelled = false
    setError(null)
    setExcluded(new Set())
    Promise.all([
      fetchDay('starforce', ouid, date),
      fetchDay('potential', ouid, date),
      fetchDay('cube', ouid, date),
      fetchDay('soul-potential', ouid, date)
    ])
      .then(([starforce, potential, cube, soulPotential]) => {
        if (cancelled) return
        setRecords({ starforce, potential, cube, soulPotential })
        setLoadedDate(date)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setRecords(EMPTY_RECORDS)
        setLoadedDate(date)
        setError(userErrorMessage(err, '강화 기록을 불러오지 못했습니다.'))
      })
    return () => {
      cancelled = true
    }
  }, [date, ouid])

  const starforceItemNames = useMemo(
    () => Array.from(new Set(records.starforce.map((item) => item.target_item))),
    [records.starforce]
  )
  const itemMetadataMap = useItemMetadata(starforceItemNames)
  // 잠재능력 쪽 아이템은 이미지만 쓴다 — 따로 받아 스타포스 비용 계산(레벨)을 기다리게 하지 않는다
  const potentialOnlyItemNames = useMemo(() => {
    const starforceNames = new Set(starforceItemNames)
    return Array.from(
      new Set(
        [...records.potential, ...records.cube, ...records.soulPotential]
          .map((item) => item.target_item)
          .filter((name) => !starforceNames.has(name))
      )
    )
  }, [records.cube, records.potential, records.soulPotential, starforceItemNames])
  const potentialItemMetadataMap = useItemMetadata(potentialOnlyItemNames)
  // 스타포스 비용은 아이템 레벨이 있어야 계산되므로 레벨 정보를 다 받을 때까지 기다린다
  const metadataReady = starforceItemNames.every((name) => name in itemMetadataMap)
  const ready = !!date && loadedDate === date && metadataReady && ledgerLoaded
  const loading = !!date && !ready

  // 같은 날 앞서 빠른 등록으로 넣은 기록은 빼고 그 뒤의 기록만 초안으로 만든다
  const coveredUntil = useMemo(() => buildCoveredUntil(ledgerEntries, date), [ledgerEntries, date])
  const drafts = useMemo(
    () =>
      !ready
        ? []
        : [
            ...buildStarforceDrafts(records.starforce, itemMetadataMap, coveredUntil),
            ...buildPotentialDrafts(records, coveredUntil, cubePrices)
          ],
    [coveredUntil, cubePrices, itemMetadataMap, ready, records]
  )
  const characterIdByName = useMemo(
    () => new Map(characters.map((character) => [character.name, character.id])),
    [characters]
  )
  // 기록의 캐릭터 이름 → 등록한 캐릭터의 월드 (등록하지 않은 캐릭터는 이름만)
  const worldByName = useMemo(
    () => new Map(characters.map((character) => [character.name, character.worldName ?? null])),
    [characters]
  )
  const registeredKeys = useMemo(
    () =>
      new Set(
        drafts
          .filter((draft) =>
            isDraftRegistered(draft, characterIdByName.get(draft.characterName), ledgerEntries)
          )
          .map((draft) => draft.key)
      ),
    [characterIdByName, drafts, ledgerEntries]
  )
  // 어느 기록까지 넣었는지 모르는 예전 등록이 같은 날·아이템에 있으면 기본으로 체크하지 않는다
  const uncheckedByDefault = useMemo(
    () =>
      new Set(
        drafts
          .filter((draft) =>
            hasLegacyEntryForDraft(draft, characterIdByName.get(draft.characterName), ledgerEntries)
          )
          .map((draft) => draft.key)
      ),
    [characterIdByName, drafts, ledgerEntries]
  )
  /** excluded는 사용자가 기본 체크 상태에서 뒤집은 묶음 */
  const isChecked = (key: string): boolean =>
    !registeredKeys.has(key) && uncheckedByDefault.has(key) === excluded.has(key)
  const selected = drafts.filter((draft) => isChecked(draft.key))
  const selectedTotal = selected.reduce((sum, draft) => sum + draft.amount, 0)
  const cubeHistoryTypes = useMemo(() => records.cube.map((item) => item.cube_type), [records.cube])

  function toggle(key: string): void {
    setExcluded((current) => {
      const next = new Set(current)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  async function handleSave(): Promise<void> {
    setSaving(true)
    try {
      await addEntries(
        selected.map((draft) => ({
          type: 'expense' as const,
          category: draft.category,
          amount: draft.amount,
          description: draft.description,
          characterId: characterIdByName.get(draft.characterName),
          date: draft.date,
          // 넣은 마지막 기록 시각 — 같은 날 다시 열면 이 뒤의 기록만 초안이 된다
          enhanceDraft: { key: draft.key, coveredUntil: draft.date }
        }))
      )
      notifySuccess(
        `강화 지출 ${selected.length.toLocaleString()}건 등록 · ${formatMeso(selectedTotal)}`
      )
      onClose()
    } catch (err) {
      reportPersistError(err)
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <FormDialog
        title="가계부 빠른 등록"
        icon={BookOpen}
        iconClassName="bg-blue-500/15 text-blue-600 dark:text-blue-400"
        widthClassName="max-w-xl"
        saveLabel={selected.length > 0 ? `${selected.length.toLocaleString()}건 등록` : '등록'}
        footerLeft={
          <Button
            variant="outline"
            tone="neutral"
            size="lg"
            onClick={() => setCubePriceOpen(true)}
            data-quick-ledger-cube-price
          >
            <Box size={15} className="shrink-0 text-violet-500 dark:text-violet-400" />
            큐브 가격 등록하기
          </Button>
        }
        closeOnEscape={!cubePriceOpen}
        canSave={!loading && selected.length > 0}
        saving={saving}
        onSave={() => void handleSave()}
        onClose={onClose}
      >
        <div className="flex items-end justify-between gap-3">
          <FormField label="날짜" className="w-44">
            <input
              type="date"
              value={date}
              min={getHistoryAllStartDate()}
              max={todayKST()}
              onChange={(event) => setDate(event.target.value)}
              className={FORM_FIELD_CLASS}
              data-quick-ledger-date
            />
          </FormField>
          <div className="pb-2 text-right">
            <p className="text-[11px] text-gray-500 dark:text-gray-400">
              선택 {selected.length.toLocaleString()}건
            </p>
            <p
              className="text-base font-bold text-rose-600 tabular-nums dark:text-rose-400"
              data-quick-ledger-total
            >
              {formatMeso(selectedTotal)}
            </p>
          </div>
        </div>

        <div className="max-h-[55vh] min-h-40 overflow-y-auto">
          {error ? (
            <p className="py-10 text-center text-sm text-red-600 dark:text-red-400">{error}</p>
          ) : loading ? (
            <p className="py-10 text-center text-sm text-gray-500 dark:text-gray-400">
              기록을 불러오는 중입니다.
            </p>
          ) : drafts.length === 0 ? (
            <p className="py-10 text-center text-sm text-gray-500 dark:text-gray-400">
              이 날짜에 등록할 강화 기록이 없습니다.
            </p>
          ) : (
            <div className="space-y-4">
              {SECTIONS.map((category) => {
                const list = drafts.filter((draft) => draft.category === category)
                if (list.length === 0) return null
                return (
                  <section key={category} className="space-y-1.5">
                    <h3 className="flex items-center justify-between text-xs font-bold text-gray-700 dark:text-gray-200">
                      <span>{category}</span>
                      <span className="font-semibold text-gray-500 tabular-nums dark:text-gray-400">
                        {formatMeso(list.reduce((sum, draft) => sum + draft.amount, 0))}
                      </span>
                    </h3>
                    {list.map((draft) => {
                      const registered = registeredKeys.has(draft.key)
                      const checked = isChecked(draft.key)
                      return (
                        <label
                          key={draft.key}
                          data-quick-ledger-row={draft.key}
                          className={cx(
                            'flex items-center gap-3 rounded-xl border px-3 py-2 transition',
                            registered
                              ? 'border-gray-200 bg-gray-50 opacity-60 dark:border-gray-700 dark:bg-gray-900/40'
                              : checked
                                ? 'cursor-pointer border-blue-300 bg-blue-50/60 dark:border-blue-700/60 dark:bg-blue-900/20'
                                : 'cursor-pointer border-gray-200 hover:bg-gray-50 dark:border-gray-700 dark:hover:bg-gray-700/40'
                          )}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={registered}
                            onChange={() => toggle(draft.key)}
                            className="h-4 w-4 shrink-0 accent-blue-600"
                          />
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900">
                            <ItemIconImage
                              src={
                                getLocalItemImageUrl(draft.itemName, draft.characterName) ??
                                (
                                  itemMetadataMap[draft.itemName] ??
                                  potentialItemMetadataMap[draft.itemName]
                                )?.iconUrl
                              }
                              alt={draft.itemName}
                              className="h-8 w-8 object-contain"
                              fallback={
                                draft.category === '스타포스 강화' ? (
                                  <Star size={16} className="text-gray-400 dark:text-gray-500" />
                                ) : (
                                  <Sparkles
                                    size={16}
                                    className="text-gray-400 dark:text-gray-500"
                                  />
                                )
                              }
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-gray-900 dark:text-white">
                              {draft.description}
                            </p>
                            <p
                              data-quick-ledger-character
                              className="flex min-w-0 items-center gap-1 text-[11px] text-gray-500 dark:text-gray-400"
                            >
                              <HistoryCharacterFace characterName={draft.characterName} />
                              {worldByName.get(draft.characterName) && (
                                <>
                                  <WorldIcon
                                    worldName={worldByName.get(draft.characterName)}
                                    size={12}
                                  />
                                  <span className="shrink-0">
                                    {worldByName.get(draft.characterName)}
                                  </span>
                                  <span aria-hidden>·</span>
                                </>
                              )}
                              <span className="truncate">{draft.characterName}</span>
                            </p>
                            {(draft.destroyCount ?? 0) > 0 && (
                              <p
                                data-quick-ledger-destroy-note
                                className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300"
                              >
                                <AlertTriangle size={11} className="shrink-0" />
                                파괴 복구 비용(복구 아이템·복구 메소)은 별도 등록
                              </p>
                            )}
                          </div>
                          {registered ? (
                            <span className="flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                              <Check size={12} />
                              등록됨
                            </span>
                          ) : (
                            <span className="shrink-0 text-sm font-bold text-gray-900 tabular-nums dark:text-white">
                              {formatMeso(draft.amount)}
                            </span>
                          )}
                        </label>
                      )
                    })}
                  </section>
                )
              })}
            </div>
          )}
        </div>
        {/* 넥슨 강화 기록으로 만든 초안이다 (가계부에서 열어도 출처를 표기한다) */}
        <NexonAttribution />
      </FormDialog>
      {cubePriceOpen && (
        <CubePriceModal
          historyCubeTypes={cubeHistoryTypes}
          onClose={() => setCubePriceOpen(false)}
        />
      )}
    </>
  )
}
