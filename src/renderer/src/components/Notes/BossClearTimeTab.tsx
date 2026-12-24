import React, { useEffect, useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, Clock, Plus, Swords, Trophy, User, Users } from 'lucide-react'
import ResetInputsButton from '../Common/ResetInputsButton'
import type { BossClearTimeRecord, BossPartyMemo, Character, Difficulty } from '@shared/types'
import {
  Button,
  DATE_INPUT_CLASS,
  DIFFICULTY_FILL,
  DIFFICULTY_FILL_BORDER,
  DIFFICULTY_TEXT_SHADOW,
  DifficultyBadge,
  FilterTabs,
  cx
} from '../../design-system'
import { NOTE_INPUT_CLASS } from './noteStyles'
import BossIconSelect, { ALL_BOSSES_ID } from './BossIconSelect'
import { CHARACTER_FACE_CLASS } from '../../utils/characterFace'
import CharacterImage from '../Common/CharacterImage'
import { getBossImageUrl } from '../../registries/boss'
import { useCharacterStore } from '../../stores/characterStore'
import { useNotesStore } from '../../stores/notesStore'
import { notifySuccess, notifyUndoable, useNoticeStore } from '../../stores/noticeStore'
import { reportPersistError } from '../../utils/errorReporting'
import { getMaxPartySize } from '../../utils/bossData'
import { getPartyBosses, sortBossParties } from '../../utils/bossParty'
import {
  formatClearTime,
  formatClearTimeDelta,
  formatDamageDealt,
  getBossSelectGroups,
  parseClearTimeInputs,
  parseDamageDealtInputs,
  splitClearTimeSeconds,
  splitDamageDealt,
  summarizeBossClearTimes,
  type DamageDealtParts
} from '../../utils/bossClearTime'
import { todayKST } from '../../utils/kstDate'
import CharacterSelect, { ALL_CHARACTERS_ID } from '../Common/CharacterSelect'
import RowActions from '../Common/RowActions'
import WorldIcon from '../Common/WorldIcon'
import { OcrCaptureModal, OcrOpenButton, type OcrBannerField } from '../Common/OcrCaptureTrigger'
import { runOcrOnBlob } from '../../utils/ocr/recognizeWithPreprocess'
import { useLatestRequest } from '../../hooks/useLatestRequest'
import { parseBattleAnalysisOcr } from '../../utils/ocr/parseBattleAnalysis'
import { userErrorMessage } from '../../utils/ipcErrorMessage'

type ClearTimeView = 'summary' | 'all'

const VIEW_OPTIONS: Array<{ value: ClearTimeView; label: string }> = [
  { value: 'summary', label: '보스별 요약' },
  { value: 'all', label: '전체 기록' }
]

const EMPTY_DAMAGE_PARTS: DamageDealtParts = { gyeong: '', jo: '', eok: '', man: '' }

const DAMAGE_FIELDS: ReadonlyArray<{
  key: keyof DamageDealtParts
  unit: string
  label: string
}> = [
  { key: 'gyeong', unit: '경', label: '넣은 데미지 경' },
  { key: 'jo', unit: '조', label: '넣은 데미지 조' },
  { key: 'eok', unit: '억', label: '넣은 데미지 억' },
  { key: 'man', unit: '만', label: '넣은 데미지 만' }
]

function DamageBadge({ damageDealt }: { damageDealt?: string }): React.JSX.Element | null {
  const formatted = formatDamageDealt(damageDealt)
  if (!formatted) return null
  return (
    <span
      title="넣은 데미지"
      className="rounded bg-violet-500/12 px-1.5 py-0.5 text-[11px] font-semibold text-violet-600 tabular-nums dark:bg-violet-500/15 dark:text-violet-300"
    >
      {formatted}
    </span>
  )
}

function formatPartySize(size: number | undefined): string {
  return !size || size === 1 ? '솔격' : `${size}인`
}

/** 기록·묶음에 붙는 인원 뱃지, 파티를 연결했으면 파티 이름도 함께 */
function PartyBadges({
  partySize,
  partyTitle
}: {
  partySize: number | undefined
  partyTitle?: string
}): React.JSX.Element {
  return (
    <>
      {partyTitle && (
        <span
          data-clear-time-party
          title={`보스 파티 ${partyTitle}`}
          className="inline-flex max-w-40 items-center gap-1 rounded bg-blue-500/12 px-1.5 py-0.5 text-[11px] font-semibold text-blue-700 dark:bg-blue-500/15 dark:text-blue-300"
        >
          <Users size={11} className="shrink-0" />
          <span className="truncate">{partyTitle}</span>
        </span>
      )}
      <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[11px] text-gray-600 dark:bg-gray-700 dark:text-gray-300">
        {formatPartySize(partySize)}
      </span>
    </>
  )
}

function CharacterBossIdentity({
  characterName,
  worldName,
  avatarUrl,
  bossName
}: {
  characterName: string
  worldName?: string
  avatarUrl: string | null
  bossName: string
}): React.JSX.Element {
  const bossImage = getBossImageUrl(bossName)
  return (
    <div className="flex shrink-0 items-center gap-3">
      <div className="flex w-[72px] shrink-0 flex-col items-center gap-1">
        <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-lg bg-gray-100 text-gray-400 dark:bg-gray-700/60">
          {avatarUrl ? (
            <CharacterImage
              face
              src={avatarUrl}
              alt={characterName}
              className={CHARACTER_FACE_CLASS}
            />
          ) : (
            <User size={16} />
          )}
        </div>
        <span
          title={characterName}
          className="flex w-full items-center justify-center gap-0.5 text-[11px] leading-tight font-semibold text-gray-700 dark:text-gray-200"
        >
          {worldName && <WorldIcon worldName={worldName} size={11} className="shrink-0" />}
          <span className="truncate">{characterName}</span>
        </span>
      </div>
      <div className="h-12 w-px shrink-0 bg-gray-200 dark:bg-gray-700" aria-hidden="true" />
      <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gray-100 text-gray-400 dark:bg-gray-700/60">
        {bossImage ? (
          <img src={bossImage} alt={bossName} className="h-full w-full object-cover" />
        ) : (
          <Swords size={16} />
        )}
      </div>
    </div>
  )
}

export default function BossClearTimeTab(): React.JSX.Element {
  const characters = useCharacterStore((state) => state.characters)
  const records = useNotesStore((state) => state.data.bossClearTimes)
  const addBossClearTime = useNotesStore((state) => state.addBossClearTime)
  const updateBossClearTime = useNotesStore((state) => state.updateBossClearTime)
  const removeBossClearTime = useNotesStore((state) => state.removeBossClearTime)
  const restoreNotesData = useNotesStore((state) => state.restoreNotesData)
  const bossParties = useNotesStore((state) => state.data.bossParties)
  const sortedParties = useMemo(() => sortBossParties(bossParties), [bossParties])
  const partyById = useMemo(
    () => new Map<string, BossPartyMemo>(bossParties.map((party) => [party.id, party])),
    [bossParties]
  )
  /** 기록에 보여 줄 파티 이름: 지금 파티 이름, 파티를 지웠으면 기록에 남은 이름 */
  const partyTitleOf = (partyId?: string, savedTitle?: string): string | undefined =>
    partyId ? (partyById.get(partyId)?.title ?? savedTitle ?? '삭제된 파티') : undefined

  const bossGroups = useMemo(() => getBossSelectGroups(), [])

  // 과거 기록에 남았지만 현재 대시보드에서 삭제된 캐릭터도 선택·필터에 표시한다
  const allCharactersForOptions = useMemo<Character[]>(() => {
    const known = new Set(characters.map((c) => c.id))
    const historical: Character[] = []
    for (const r of records) {
      if (known.has(r.characterId)) continue
      known.add(r.characterId)
      historical.push({
        id: r.characterId,
        name: r.characterName,
        ocid: null,
        worldName: r.worldName ?? null,
        className: null,
        level: null,
        avatarUrl: null,
        guildName: null,
        bosses: []
      })
    }
    return [...characters, ...historical]
  }, [characters, records])

  const characterById = useMemo(
    () => new Map(allCharactersForOptions.map((c) => [c.id, c])),
    [allCharactersForOptions]
  )

  const defaultBoss = bossGroups[0]
  const defaultDifficulty = defaultBoss?.difficulties[0]?.difficulty ?? '노멀'

  const [formCharId, setFormCharId] = useState(characters[0]?.id ?? '')
  const [formBossName, setFormBossName] = useState(defaultBoss?.bossName ?? '스우')
  const [formDifficulty, setFormDifficulty] = useState<Difficulty>(defaultDifficulty)
  const [minutesText, setMinutesText] = useState('')
  const [secondsText, setSecondsText] = useState('')
  const [damageParts, setDamageParts] = useState<DamageDealtParts>(EMPTY_DAMAGE_PARTS)
  const [partySize, setPartySize] = useState(1)
  /** 연결한 보스 파티 ('' 이면 연결 안 함) */
  const [formPartyId, setFormPartyId] = useState('')
  /** 수정 중인 기록에 남은 파티 이름 (파티를 지웠을 때 선택 상자에 보여 준다) */
  const [editingPartyTitle, setEditingPartyTitle] = useState<string | undefined>(undefined)
  const [clearedDate, setClearedDate] = useState(() => todayKST())
  const [memo, setMemo] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [ocrOpen, setOcrOpen] = useState(false)
  const [ocrBusy, setOcrBusy] = useState(false)
  const [ocrDraft, setOcrDraft] = useState<{
    previewBlob: Blob | null
    statusTone: 'info' | 'warning' | 'error'
    statusMessage?: string
    fields?: OcrBannerField[]
    rawText?: string
    elapsedSeconds?: number
    totalDamage?: string
  } | null>(null)
  const ocrRequest = useLatestRequest()

  const [filterCharId, setFilterCharId] = useState<string>(ALL_CHARACTERS_ID)
  const [filterBossName, setFilterBossName] = useState<string>(ALL_BOSSES_ID)
  const [bossQuery, setBossQuery] = useState('')
  const [view, setView] = useState<ClearTimeView>('summary')
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(() => new Set())
  const [deletingId, setDeletingId] = useState<string | null>(null)

  useEffect(() => {
    if (formCharId && allCharactersForOptions.some((c) => c.id === formCharId)) return
    setFormCharId(characters[0]?.id ?? '')
  }, [characters, allCharactersForOptions, formCharId])

  const activeBossGroup = useMemo(
    () => bossGroups.find((g) => g.bossName === formBossName) ?? bossGroups[0],
    [bossGroups, formBossName]
  )
  const activeDifficultyOption = useMemo(
    () =>
      activeBossGroup?.difficulties.find((d) => d.difficulty === formDifficulty) ??
      activeBossGroup?.difficulties[0],
    [activeBossGroup, formDifficulty]
  )
  const maxPartySize = activeBossGroup
    ? getMaxPartySize(
        activeBossGroup.bossName,
        activeDifficultyOption?.difficulty ?? formDifficulty
      )
    : 6

  useEffect(() => {
    if (partySize > maxPartySize) setPartySize(maxPartySize)
  }, [maxPartySize, partySize])

  const handleBossChange = (nextBossName: string): void => {
    setFormBossName(nextBossName)
    const group = bossGroups.find((g) => g.bossName === nextBossName)
    if (!group) return
    if (!group.difficulties.some((d) => d.difficulty === formDifficulty)) {
      const preferred =
        group.difficulties.find((d) => d.difficulty === '하드') ??
        group.difficulties.find((d) => d.difficulty === '노멀') ??
        group.difficulties[0]
      if (preferred) setFormDifficulty(preferred.difficulty)
    }
  }

  /** 보스 파티를 고르면 캐릭터·보스·난이도·인원을 그 파티로 채운다 (고른 뒤에 바꿀 수 있다) */
  const handlePartyChange = (partyId: string): void => {
    setFormPartyId(partyId)
    const party = partyById.get(partyId)
    if (!party) return
    if (party.characterId && allCharactersForOptions.some((c) => c.id === party.characterId)) {
      setFormCharId(party.characterId)
    }
    const partyBosses = getPartyBosses(party)
    const boss = partyBosses.find((b) => b.bossName === formBossName) ?? partyBosses[0]
    if (boss && bossGroups.some((g) => g.bossName === boss.bossName)) {
      setFormBossName(boss.bossName)
      setFormDifficulty(boss.difficulty)
    }
    if (party.members.length > 0) setPartySize(party.members.length)
  }

  const handleDamagePartChange = (key: keyof DamageDealtParts, raw: string): void => {
    const digits = raw.replace(/[^\d]/g, '')
    setDamageParts((prev) => ({ ...prev, [key]: digits }))
  }

  // 창을 닫거나 초기화하면 진행 중인 인식 결과는 버린다
  const resetBattleOcr = (): void => {
    ocrRequest.cancel()
    setOcrBusy(false)
    setOcrDraft(null)
  }

  const handleBattleOcrBlob = async (blob: Blob): Promise<void> => {
    if (ocrBusy) return
    const requestId = ocrRequest.begin()
    setOcrBusy(true)
    try {
      const ocrRes = await runOcrOnBlob(blob)
      if (!ocrRequest.isLatest(requestId)) return
      if (!ocrRes.ok) {
        setOcrDraft({
          previewBlob: blob,
          statusTone: 'error',
          statusMessage: ocrRes.message
        })
        return
      }
      const parsed = parseBattleAnalysisOcr(ocrRes.lines, ocrRes.text)
      const fields: OcrBannerField[] = []
      let warn = false
      let validSeconds: number | undefined

      if (parsed.elapsedSeconds !== undefined && parsed.elapsedSeconds > 0) {
        if (parsed.elapsedSeconds > 1200) {
          warn = true
          fields.push({
            label: '전투 시간',
            value: `${formatClearTime(parsed.elapsedSeconds)} (20분 초과)`,
            tone: 'amber'
          })
        } else {
          validSeconds = parsed.elapsedSeconds
          fields.push({ label: '클리어타임', value: formatClearTime(parsed.elapsedSeconds) })
        }
      }

      if (parsed.totalDamage !== undefined) {
        const dmgVal = BigInt(parsed.totalDamage)
        fields.push({
          label: '총합 데미지',
          value: dmgVal > 0n ? (formatDamageDealt(parsed.totalDamage) ?? parsed.totalDamage) : '0'
        })
      }

      setOcrDraft(
        fields.length > 0
          ? {
              previewBlob: blob,
              statusTone: warn ? 'warning' : 'info',
              statusMessage: '전투 분석 인식',
              fields,
              rawText: ocrRes.text,
              elapsedSeconds: validSeconds,
              totalDamage: parsed.totalDamage
            }
          : {
              previewBlob: blob,
              statusTone: 'warning',
              statusMessage: '전투 시간·총합 데미지를 찾지 못했습니다.',
              rawText: ocrRes.text
            }
      )
    } catch (err) {
      if (!ocrRequest.isLatest(requestId)) return
      setOcrDraft({
        previewBlob: blob,
        statusTone: 'error',
        statusMessage: userErrorMessage(err, '이미지를 인식하지 못했습니다.')
      })
    } finally {
      if (ocrRequest.isLatest(requestId)) setOcrBusy(false)
    }
  }

  const canApplyBattleOcr = Boolean(
    ocrDraft && (ocrDraft.elapsedSeconds !== undefined || ocrDraft.totalDamage !== undefined)
  )

  const applyBattleOcrDraft = (): void => {
    if (!ocrDraft || !canApplyBattleOcr) return
    const snap = { minutesText, secondsText, damageParts }

    if (ocrDraft.elapsedSeconds !== undefined) {
      const { minutes, seconds } = splitClearTimeSeconds(ocrDraft.elapsedSeconds)
      setMinutesText(minutes > 0 ? String(minutes) : '')
      setSecondsText(String(seconds))
    }
    if (ocrDraft.totalDamage !== undefined) {
      setDamageParts(
        BigInt(ocrDraft.totalDamage) > 0n
          ? splitDamageDealt(ocrDraft.totalDamage)
          : EMPTY_DAMAGE_PARTS
      )
    }

    setOcrOpen(false)
    setOcrDraft(null)
    useNoticeStore.getState().pushNotice('전투 분석 수치를 입력란에 채웠습니다', 'success', {
      label: '되돌리기',
      run: () => {
        setMinutesText(snap.minutesText)
        setSecondsText(snap.secondsText)
        setDamageParts(snap.damageParts)
      }
    })
  }

  const resetForm = (): void => {
    setEditingId(null)
    setEditingPartyTitle(undefined)
    setMinutesText('')
    setSecondsText('')
    setDamageParts(EMPTY_DAMAGE_PARTS)
    setMemo('')
    setClearedDate(todayKST())
    setFormError(null)
  }

  /** 입력란을 처음 값으로 (캐릭터·보스·파티 선택까지) */
  const resetInputs = (): void => {
    resetForm()
    setFormCharId(characters[0]?.id ?? '')
    setFormBossName(defaultBoss?.bossName ?? '스우')
    setFormDifficulty(defaultDifficulty)
    setPartySize(1)
    setFormPartyId('')
  }

  const startEdit = (record: BossClearTimeRecord): void => {
    setEditingId(record.id)
    setFormCharId(record.characterId)
    setFormBossName(record.bossName)
    setFormDifficulty(record.difficulty)
    const { minutes, seconds } = splitClearTimeSeconds(record.clearTimeSeconds)
    setMinutesText(minutes > 0 ? String(minutes) : '')
    setSecondsText(String(seconds))
    setDamageParts(splitDamageDealt(record.damageDealt))
    setPartySize(record.partySize ?? 1)
    setFormPartyId(record.partyId ?? '')
    setEditingPartyTitle(record.partyTitle)
    setClearedDate(record.clearedDate)
    setMemo(record.memo ?? '')
    setFormError(null)
  }

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    const targetChar = allCharactersForOptions.find((c) => c.id === formCharId)
    if (!targetChar) {
      setFormError('캐릭터를 선택하세요.')
      return
    }
    if (!activeBossGroup || !activeDifficultyOption) {
      setFormError('보스를 선택하세요.')
      return
    }
    const totalSeconds = parseClearTimeInputs(minutesText, secondsText)
    if (totalSeconds === null) {
      setFormError('1초~20분 이내로 입력하세요 (초 0~59)')
      return
    }
    const parsedDamage = parseDamageDealtInputs(damageParts)
    if (!parsedDamage.ok) {
      setFormError('넣은 데미지는 9999경 이하 숫자로 입력하세요.')
      return
    }

    setFormError(null)
    setSaving(true)
    try {
      const payload = {
        characterId: targetChar.id,
        characterName: targetChar.name,
        ...(targetChar.worldName ? { worldName: targetChar.worldName } : {}),
        bossKey: activeDifficultyOption.bossKey,
        bossName: activeBossGroup.bossName,
        difficulty: activeDifficultyOption.difficulty,
        clearTimeSeconds: totalSeconds,
        damageDealt: parsedDamage.value ?? '',
        partySize,
        // 빈 id면 수정 때 파티 연결을 끊는다 (저장소가 파티 이름도 지운다)
        partyId: formPartyId,
        ...(formPartyId
          ? { partyTitle: partyById.get(formPartyId)?.title ?? editingPartyTitle }
          : {}),
        clearedDate: clearedDate || todayKST(),
        memo
      }
      if (editingId) {
        await updateBossClearTime(editingId, payload)
        notifySuccess(`클리어 타임 수정 · ${activeBossGroup.bossName}`)
      } else {
        await addBossClearTime(payload)
        notifySuccess(`클리어 타임 기록 · ${activeBossGroup.bossName}`)
      }
      resetForm()
    } catch (err) {
      reportPersistError(err)
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteRecord = async (id: string): Promise<void> => {
    const target = records.find((record) => record.id === id)
    setDeletingId(null)
    if (editingId === id) resetForm()
    try {
      const before = useNotesStore.getState().data
      const removing = removeBossClearTime(id)
      const after = useNotesStore.getState().data
      await removing
      if (target && after !== before) {
        notifyUndoable(`${target.bossName} ${target.difficulty} 기록 삭제`, () =>
          restoreNotesData(before, after)
        )
      }
    } catch (err) {
      reportPersistError(err)
    }
  }

  const bossRecordCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const r of records) {
      if (filterCharId !== ALL_CHARACTERS_ID && r.characterId !== filterCharId) continue
      counts.set(r.bossName, (counts.get(r.bossName) ?? 0) + 1)
    }
    return counts
  }, [records, filterCharId])

  const filteredRecords = useMemo(() => {
    const q = bossQuery.trim().toLowerCase()
    return records.filter((r) => {
      if (filterCharId !== ALL_CHARACTERS_ID && r.characterId !== filterCharId) return false
      if (filterBossName !== ALL_BOSSES_ID && r.bossName !== filterBossName) return false
      if (
        q &&
        !`${r.bossName} ${r.difficulty} ${formatDamageDealt(r.damageDealt) ?? ''} ${r.memo ?? ''}`
          .toLowerCase()
          .includes(q)
      ) {
        return false
      }
      return true
    })
  }, [records, filterCharId, filterBossName, bossQuery])

  const summaries = useMemo(() => summarizeBossClearTimes(filteredRecords), [filteredRecords])
  const hasAnyDelta = useMemo(
    () => summaries.some((group) => group.deltaFromPrevious !== null),
    [summaries]
  )

  const sortedFlatRecords = useMemo(
    () =>
      [...filteredRecords].sort((a, b) => {
        if (a.clearedDate !== b.clearedDate) return b.clearedDate.localeCompare(a.clearedDate)
        return b.createdAt.localeCompare(a.createdAt)
      }),
    [filteredRecords]
  )

  const toggleGroup = (key: string): void => {
    setExpandedGroups((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  return (
    <div className="space-y-4">
      {/* 입력 폼: 캐릭터 -> 보스 -> 클리어타임/넣은 데미지 -> 별도 메모 */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800"
      >
        {/* 한 줄 고정: 좁으면 보스 파티 선택 상자가 줄어든다 */}
        <div className="mb-3 flex items-center justify-between gap-2">
          <span className="shrink-0 text-xs font-semibold whitespace-nowrap text-gray-600 dark:text-gray-300">
            클리어 기록 입력
          </span>
          {!editingId && <ResetInputsButton size="xs" onClick={resetInputs} />}
          <div className="ml-auto flex min-w-0 items-center gap-2">
            {(sortedParties.length > 0 || formPartyId) && (
              <select
                value={formPartyId}
                onChange={(e) => handlePartyChange(e.target.value)}
                aria-label="보스 파티"
                data-clear-time-party-select
                className={cx(NOTE_INPUT_CLASS, 'h-8 w-56 min-w-0 shrink py-0 text-xs')}
              >
                <option value="">보스 파티 선택 안 함</option>
                {formPartyId && !partyById.has(formPartyId) && (
                  <option value={formPartyId}>{editingPartyTitle ?? '삭제된 파티'}</option>
                )}
                {sortedParties.map((party) => (
                  <option key={party.id} value={party.id}>
                    {party.title}
                    {party.characterName ? ` (${party.characterName})` : ''}
                    {party.members.length > 0 ? ` · ${party.members.length}인` : ''}
                  </option>
                ))}
              </select>
            )}
            <OcrOpenButton
              label="스샷 입력"
              size="xs"
              onClick={() => {
                resetBattleOcr()
                setOcrOpen(true)
              }}
            />
          </div>
        </div>
        <div className="grid gap-3 md:grid-cols-12">
          {/* 캐릭터 */}
          <div className="flex flex-col gap-1.5 md:col-span-4">
            <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
              캐릭터
            </span>
            <CharacterSelect
              characters={allCharactersForOptions}
              selectedId={formCharId}
              onChange={setFormCharId}
              size="md"
              align="left"
              widthClassName="w-full"
            />
          </div>

          {/* 보스 · 난이도 */}
          <div className="flex flex-wrap items-start gap-3 sm:flex-nowrap md:col-span-8">
            <div className="flex w-full shrink-0 flex-col gap-1.5 sm:w-48 lg:w-52">
              <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
                보스
              </span>
              <BossIconSelect
                groups={bossGroups}
                selectedBossName={activeBossGroup?.bossName ?? ''}
                onChange={handleBossChange}
                size="md"
                align="left"
                widthClassName="w-full"
              />
            </div>

            {activeBossGroup && (
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
                  난이도
                </span>
                <div className="flex min-h-[54px] flex-wrap items-center gap-1.5 px-[3px]">
                  {activeBossGroup.difficulties.map((opt) => {
                    const active = opt.difficulty === activeDifficultyOption?.difficulty
                    return (
                      <button
                        key={opt.bossKey}
                        type="button"
                        onClick={() => setFormDifficulty(opt.difficulty)}
                        style={{ textShadow: DIFFICULTY_TEXT_SHADOW[opt.difficulty] }}
                        className={cx(
                          'inline-flex cursor-pointer items-center justify-center rounded-lg border-2 px-2.5 py-1.5 text-xs leading-none font-bold transition',
                          DIFFICULTY_FILL[opt.difficulty],
                          DIFFICULTY_FILL_BORDER[opt.difficulty],
                          active
                            ? 'ring-2 ring-blue-500 ring-offset-1 dark:ring-offset-gray-800'
                            : 'opacity-45 hover:opacity-85'
                        )}
                      >
                        {opt.difficulty}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>

          {/* 클리어타임 */}
          <div className="flex flex-col gap-1.5 md:col-span-4">
            <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
              클리어타임
            </span>
            <div className="grid grid-cols-2 gap-2">
              <div className="relative h-11">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={2}
                  value={minutesText}
                  onChange={(e) => setMinutesText(e.target.value.replace(/[^\d]/g, ''))}
                  placeholder="0"
                  aria-label="분"
                  className={cx(
                    NOTE_INPUT_CLASS,
                    'h-full rounded-xl pr-7 text-right text-base font-semibold tabular-nums'
                  )}
                />
                <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-gray-400">
                  분
                </span>
              </div>
              <div className="relative h-11">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={2}
                  value={secondsText}
                  onChange={(e) => setSecondsText(e.target.value.replace(/[^\d]/g, ''))}
                  placeholder="0"
                  aria-label="초"
                  className={cx(
                    NOTE_INPUT_CLASS,
                    'h-full rounded-xl pr-7 text-right text-base font-semibold tabular-nums'
                  )}
                />
                <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-gray-400">
                  초
                </span>
              </div>
            </div>
          </div>

          {/* 넣은 데미지 */}
          <div className="flex flex-col gap-1.5 md:col-span-8">
            <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
              넣은 데미지{' '}
              <span className="font-normal text-gray-400 dark:text-gray-500">(선택)</span>
            </span>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {DAMAGE_FIELDS.map((field) => (
                <div key={field.key} className="relative h-11">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    value={damageParts[field.key]}
                    onChange={(e) => handleDamagePartChange(field.key, e.target.value)}
                    placeholder="0"
                    aria-label={field.label}
                    className={cx(
                      NOTE_INPUT_CLASS,
                      'h-full rounded-xl pr-7 text-right text-base font-semibold tabular-nums'
                    )}
                  />
                  <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-gray-400">
                    {field.unit}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* 보조 정보 & 별도 메모 */}
        <div className="mt-3 flex flex-wrap items-end gap-2.5 border-t border-gray-100 pt-3 dark:border-gray-700/70">
          <div className="flex w-24 flex-col gap-1">
            <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">인원</span>
            <select
              value={partySize}
              onChange={(e) => setPartySize(Number(e.target.value))}
              aria-label="파티 인원"
              className={cx(NOTE_INPUT_CLASS, 'h-9 py-0 text-xs')}
            >
              {Array.from({ length: maxPartySize }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n === 1 ? '솔격' : `${n}인`}
                </option>
              ))}
            </select>
          </div>

          <div className="flex w-36 flex-col gap-1">
            <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">날짜</span>
            <input
              type="date"
              value={clearedDate}
              onChange={(e) => setClearedDate(e.target.value)}
              aria-label="클리어 날짜"
              className={cx(DATE_INPUT_CLASS, 'h-9 w-full')}
            />
          </div>

          <div className="flex min-w-[200px] flex-1 flex-col gap-1">
            <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
              별도 메모
            </span>
            <input
              type="text"
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              placeholder="환산: 10만, 120%, 2초, 극딜 주기 등"
              aria-label="별도 메모"
              className={cx(NOTE_INPUT_CLASS, 'h-9')}
            />
          </div>

          <div className="flex items-center gap-1.5">
            {editingId && (
              <Button type="button" size="lg" variant="ghost" tone="neutral" onClick={resetForm}>
                취소
              </Button>
            )}
            <Button
              type="submit"
              size="lg"
              tone="blue"
              weight="bold"
              disabled={saving || (characters.length === 0 && allCharactersForOptions.length === 0)}
            >
              <Plus size={15} />
              {editingId ? '수정 저장' : '기록 추가'}
            </Button>
          </div>
        </div>

        {formError && (
          <p className="mt-2 text-xs font-medium text-red-500 dark:text-red-400">{formError}</p>
        )}
      </form>

      {/* 필터 & 보기 전환 */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-gray-200 bg-white p-3 dark:border-gray-700 dark:bg-gray-800">
        <div className="flex flex-wrap items-center gap-2">
          <CharacterSelect
            characters={allCharactersForOptions}
            selectedId={filterCharId}
            onChange={setFilterCharId}
            allOption={{ label: '전체 캐릭터' }}
            size="sm"
            align="left"
          />
          <BossIconSelect
            groups={bossGroups}
            selectedBossName={filterBossName}
            onChange={setFilterBossName}
            allOption={{ label: '전체 보스' }}
            countsByBossName={bossRecordCounts}
            size="sm"
            align="left"
          />
          <input
            type="text"
            value={bossQuery}
            onChange={(e) => setBossQuery(e.target.value)}
            placeholder="메모·키워드 검색"
            aria-label="보스 및 메모 검색"
            className={cx(NOTE_INPUT_CLASS, 'h-10 w-44 text-xs')}
          />
          {(filterCharId !== ALL_CHARACTERS_ID ||
            filterBossName !== ALL_BOSSES_ID ||
            bossQuery !== '') && (
            <ResetInputsButton
              label="필터 초기화"
              onClick={() => {
                setFilterCharId(ALL_CHARACTERS_ID)
                setFilterBossName(ALL_BOSSES_ID)
                setBossQuery('')
              }}
            />
          )}
        </div>

        <FilterTabs
          size="sm"
          options={VIEW_OPTIONS}
          value={view}
          onChange={setView}
          aria-label="클리어 타임 보기 방식"
        />
      </div>

      {/* 목록 */}
      {filteredRecords.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-gray-200 bg-white py-16 text-gray-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-500">
          <Clock size={34} className="mb-3 opacity-30" />
          <p className="text-sm">
            {records.length === 0
              ? '저장된 클리어 타임 기록이 없습니다.'
              : '조건에 맞는 기록이 없습니다.'}
          </p>
        </div>
      ) : view === 'summary' ? (
        <div className="space-y-3">
          {summaries.map((group) => {
            const expanded = expandedGroups.has(group.key)
            const delta =
              group.deltaFromPrevious !== null
                ? formatClearTimeDelta(group.deltaFromPrevious)
                : null
            const latestDamage = formatDamageDealt(group.latestRecord.damageDealt)

            return (
              <div
                key={group.key}
                className="rounded-2xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800"
              >
                <button
                  type="button"
                  onClick={() => toggleGroup(group.key)}
                  className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-gray-50/70 dark:hover:bg-gray-700/30"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <CharacterBossIdentity
                      characterName={group.characterName}
                      worldName={group.worldName}
                      avatarUrl={characterById.get(group.characterId)?.avatarUrl ?? null}
                      bossName={group.bossName}
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-bold text-gray-900 dark:text-white">
                          {group.bossName}
                        </span>
                        <DifficultyBadge difficulty={group.difficulty} />
                        <PartyBadges
                          partySize={group.partySize}
                          partyTitle={partyTitleOf(group.partyId, group.partyTitle)}
                        />
                      </div>
                      <p className="mt-0.5 text-[11px] text-gray-400 dark:text-gray-500">
                        총 {group.records.length}회 · 최근 {group.latestRecord.clearedDate}
                        {latestDamage ? ` · ${latestDamage}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs">
                    <div className="flex min-w-[78px] flex-col items-end gap-1">
                      <span className="text-[10px] leading-none text-gray-400 dark:text-gray-500">
                        최단 기록
                      </span>
                      <span className="flex items-center justify-end gap-1 leading-tight font-bold text-amber-600 tabular-nums dark:text-amber-400">
                        <Trophy size={12} className="shrink-0" />
                        {formatClearTime(group.bestRecord.clearTimeSeconds)}
                      </span>
                    </div>
                    <div className="flex min-w-[62px] flex-col items-end gap-1">
                      <span className="text-[10px] leading-none text-gray-400 dark:text-gray-500">
                        최근 기록
                      </span>
                      <span className="flex items-center justify-end leading-tight font-semibold text-gray-900 tabular-nums dark:text-white">
                        {formatClearTime(group.latestRecord.clearTimeSeconds)}
                      </span>
                    </div>
                    {hasAnyDelta && (
                      <div className="flex min-w-[76px] items-center justify-end">
                        {delta && (
                          <span
                            className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] leading-tight font-semibold tabular-nums ${
                              delta.direction === 'faster'
                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                : delta.direction === 'slower'
                                  ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                                  : 'bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400'
                            }`}
                          >
                            {delta.label}
                          </span>
                        )}
                      </div>
                    )}
                    {expanded ? (
                      <ChevronDown size={16} className="shrink-0 text-gray-400" />
                    ) : (
                      <ChevronRight size={16} className="shrink-0 text-gray-400" />
                    )}
                  </div>
                </button>

                {expanded && (
                  <div className="divide-y divide-gray-100 border-t border-gray-100 dark:divide-gray-700/70 dark:border-gray-700">
                    {group.records.map((record) => {
                      const isBest = record.id === group.bestRecord.id
                      return (
                        <div
                          key={record.id}
                          className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-sm"
                        >
                          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5">
                            <span className="w-24 shrink-0 text-xs text-gray-500 tabular-nums dark:text-gray-400">
                              {record.clearedDate}
                            </span>
                            <span className="font-bold text-gray-900 tabular-nums dark:text-white">
                              {formatClearTime(record.clearTimeSeconds)}
                            </span>
                            {isBest && (
                              <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-400">
                                BEST
                              </span>
                            )}
                            <DamageBadge damageDealt={record.damageDealt} />
                            {/* 묶음 머리에 인원이 있어, 파티 묶음에서 인원이 바뀐 기록만 따로 표시 */}
                            {group.partyId && (record.partySize ?? 1) !== group.partySize && (
                              <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[11px] text-gray-600 dark:bg-gray-700 dark:text-gray-300">
                                {formatPartySize(record.partySize)}
                              </span>
                            )}
                            {record.memo && (
                              <span className="min-w-0 truncate text-xs text-gray-500 dark:text-gray-400">
                                {record.memo}
                              </span>
                            )}
                          </div>

                          <RowActions
                            editLabel="기록 수정"
                            onEdit={() => startEdit(record)}
                            deleteLabel="기록 삭제"
                            confirmingDelete={deletingId === record.id}
                            onRequestDelete={() => setDeletingId(record.id)}
                            onConfirmDelete={() => void handleDeleteRecord(record.id)}
                            onCancelDelete={() => setDeletingId(null)}
                          />
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      ) : (
        <div className="divide-y divide-gray-100 rounded-2xl border border-gray-200 bg-white dark:divide-gray-700/70 dark:border-gray-700 dark:bg-gray-800">
          {sortedFlatRecords.map((record) => {
            return (
              <div
                key={record.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <CharacterBossIdentity
                    characterName={record.characterName}
                    worldName={record.worldName}
                    avatarUrl={characterById.get(record.characterId)?.avatarUrl ?? null}
                    bossName={record.bossName}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-gray-900 dark:text-white">
                        {record.bossName}
                      </span>
                      <DifficultyBadge difficulty={record.difficulty} />
                      <span className="font-bold text-blue-600 tabular-nums dark:text-blue-400">
                        {formatClearTime(record.clearTimeSeconds)}
                      </span>
                      <DamageBadge damageDealt={record.damageDealt} />
                      <PartyBadges
                        partySize={record.partySize}
                        partyTitle={partyTitleOf(record.partyId, record.partyTitle)}
                      />
                      <span className="text-xs text-gray-400 tabular-nums dark:text-gray-500">
                        {record.clearedDate}
                      </span>
                    </div>
                    {record.memo && (
                      <p className="mt-1 truncate text-xs text-gray-500 dark:text-gray-400">
                        {record.memo}
                      </p>
                    )}
                  </div>
                </div>

                <RowActions
                  editLabel="기록 수정"
                  onEdit={() => startEdit(record)}
                  deleteLabel="기록 삭제"
                  confirmingDelete={deletingId === record.id}
                  onRequestDelete={() => setDeletingId(record.id)}
                  onConfirmDelete={() => void handleDeleteRecord(record.id)}
                  onCancelDelete={() => setDeletingId(null)}
                />
              </div>
            )
          })}
        </div>
      )}

      <OcrCaptureModal
        open={ocrOpen}
        title="전투 분석 스샷 입력"
        examplePreset="battle"
        busy={ocrBusy}
        previewBlob={ocrDraft?.previewBlob ?? null}
        statusTone={ocrDraft?.statusTone}
        statusMessage={ocrDraft?.statusMessage}
        fields={ocrDraft?.fields}
        rawText={ocrDraft?.rawText}
        canApply={canApplyBattleOcr}
        onImageBlob={handleBattleOcrBlob}
        onReset={resetBattleOcr}
        onApply={applyBattleOcrDraft}
        onClose={() => {
          resetBattleOcr()
          setOcrOpen(false)
        }}
      />
    </div>
  )
}
