import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Loader2,
  Package,
  Plus,
  RefreshCw,
  Search,
  Swords,
  User,
  Users,
  X
} from 'lucide-react'
import CharacterImage from '../Common/CharacterImage'
import ResetInputsButton from '../Common/ResetInputsButton'
import { storageAmountLabel } from '@shared/dropStorage'
import type {
  BossPartyBoss,
  BossPartyDay,
  BossPartyMember,
  BossPartyMemo,
  Character,
  Difficulty
} from '@shared/types'
import { useShallow } from 'zustand/react/shallow'
import {
  Badge,
  Button,
  DATE_INPUT_CLASS,
  DIFFICULTY_FILL,
  DIFFICULTY_FILL_BORDER,
  DIFFICULTY_TEXT_SHADOW,
  DifficultyBadge,
  cx
} from '../../design-system'
import { useApiKeyMissing } from '../../hooks/useApiKeyMissing'
import { getBossImageUrl } from '../../registries/boss'
import { useCharacterStore } from '../../stores/characterStore'
import { useDropStore, type SettledDropUnitSource } from '../../stores/dropStore'
import { useNotesStore } from '../../stores/notesStore'
import { notifySuccess, notifyUndoable } from '../../stores/noticeStore'
import { getBossSelectGroups } from '../../utils/bossClearTime'
import { getMaxPartySize } from '../../utils/bossData'
import {
  attachMemberZeroLook,
  getPartyDays,
  buildDefaultPartyTitle,
  characterToBossPartyMember,
  formatPartySchedule,
  getMemberShareWeight,
  getPartyBosses,
  hasCustomShareWeights,
  hasSavedPartyMember,
  isOwnCharacterName,
  resolveMemberGuildName,
  isPartyMemberRefreshDue,
  normalizeMemberShareWeight,
  sortBossParties
} from '../../utils/bossParty'
import { isLookupCharacter, lookupCharacterByName } from '../../utils/characterLookup'
import { fetchZeroLook } from '../../services/zeroLookService'
import { getDropImage } from '../../utils/dropItemImage'
import { reportPersistError } from '../../utils/errorReporting'
import { formatMeso } from '../../utils/incomeCalculator'
import { recordedAtLabel } from '../../utils/incomePage'
import { paginateItems } from '../../utils/pagination'
import {
  computePartyDropTradeSendAmount,
  formatSharePercent,
  distributionStatusLabel,
  getPendingDistributionCount,
  summarizePartyDrops,
  supportsDropDistributions,
  type PartyDropEntry
} from '../../utils/partyDrops'
import PartyDistributionChecklist from '../DropItemSettings/PartyDistributionChecklist'
import CharacterSelect, {
  ALL_CHARACTERS_ID,
  UNASSIGNED_CHARACTER_ID
} from '../Common/CharacterSelect'
import InlineDeleteConfirm from '../Common/InlineDeleteConfirm'
import NexonAttribution from '../Common/NexonAttribution'
import RowActions from '../Common/RowActions'
import WorldIcon from '../Common/WorldIcon'
import GuildBannerIcon from '../Common/GuildBannerIcon'
import BossIconSelect, { ALL_BOSSES_ID } from './BossIconSelect'
import PartyDayPicker from './PartyDayPicker'
import PaginationBar from './PaginationBar'
import { NOTE_INPUT_CLASS } from './noteStyles'
import { userErrorMessage } from '../../utils/ipcErrorMessage'

const PAGE_SIZE = 10
const UNASSIGNED_CHAR_OPTIONS = [{ id: UNASSIGNED_CHARACTER_ID, label: '캐릭터 미지정' }]

async function refreshMembersFromLookup(
  memberList: readonly BossPartyMember[],
  localCharacters: Character[]
): Promise<{ members: BossPartyMember[]; found: Character[]; updatedCount: number }> {
  const updatedMembers: BossPartyMember[] = []
  const foundCharacters: Character[] = []
  for (const member of memberList) {
    try {
      const lookup = await lookupCharacterByName(member.name, localCharacters)
      // 새 이미지를 받기 전까지는 가지고 있던 제로 이미지를 그대로 둔다
      const found = { ...lookup, zeroLook: lookup.zeroLook ?? member.zeroLook }
      const refreshed = characterToBossPartyMember(found, new Date().toISOString())
      const shareWeight = normalizeMemberShareWeight(member.shareWeight)
      updatedMembers.push({
        ...refreshed,
        ...(member.role ? { role: member.role } : {}),
        ...(shareWeight !== undefined ? { shareWeight } : {})
      })
      foundCharacters.push(found)
    } catch {
      updatedMembers.push(member)
    }
  }
  return {
    members: updatedMembers,
    found: foundCharacters,
    updatedCount: foundCharacters.length
  }
}

function formatMemberWeightDraft(shareWeight?: number): string {
  return shareWeight === undefined ? '1' : String(Number(shareWeight.toFixed(2)))
}

function PartyMemberCard({
  member,
  onRemove,
  isSaved = false,
  onSave,
  sharePercent,
  showWeightBadge = false,
  onChangeWeight,
  isOwn = false,
  guildName
}: {
  member: BossPartyMember
  onRemove?: () => void
  isSaved?: boolean
  /** 등록한 내 캐릭터 (왼쪽 위 `내 캐릭터` 표시·파란 테두리, 파티원 저장 단추 없음) */
  isOwn?: boolean
  /** 보여 줄 길드 (`resolveMemberGuildName`) */
  guildName?: string
  onSave?: () => void
  sharePercent?: number
  showWeightBadge?: boolean
  onChangeWeight?: (shareWeight: number | undefined) => void
}): React.JSX.Element {
  const subInfo = [member.className, member.level ? `Lv.${member.level}` : undefined]
    .filter(Boolean)
    .join(' · ')
  const [weightFocused, setWeightFocused] = useState(false)
  const [weightDraft, setWeightDraft] = useState(() => formatMemberWeightDraft(member.shareWeight))

  useEffect(() => {
    if (weightFocused) return
    setWeightDraft(formatMemberWeightDraft(member.shareWeight))
  }, [member.shareWeight, weightFocused])

  const resolvedWeight = getMemberShareWeight(member)
  // 내 캐릭터는 파티에 넣은 뒤 새로 받은 이미지를 쓴다
  const ownLook = useCharacterStore((state) =>
    isOwn ? state.characters.find((character) => character.name === member.name)?.zeroLook : null
  )

  const handleWeightInputChange = (raw: string): void => {
    const cleaned = raw.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1')
    setWeightDraft(cleaned)
    if (!onChangeWeight) return
    if (cleaned === '') {
      onChangeWeight(undefined)
      return
    }
    if (cleaned.endsWith('.')) return
    onChangeWeight(normalizeMemberShareWeight(Number(cleaned)))
  }

  const handleWeightBlur = (): void => {
    setWeightFocused(false)
    if (weightDraft === '' || !onChangeWeight) {
      onChangeWeight?.(undefined)
      setWeightDraft('1')
      return
    }
    const parsed = Number(weightDraft)
    const normalized = Number.isFinite(parsed) ? normalizeMemberShareWeight(parsed) : undefined
    onChangeWeight(normalized)
    setWeightDraft(formatMemberWeightDraft(normalized))
  }

  return (
    <div
      data-own-character={isOwn || undefined}
      className={cx(
        'relative flex flex-col items-center rounded-xl border px-2 py-2.5 text-center',
        isOwn
          ? 'border-blue-300 bg-blue-50/70 dark:border-blue-700/70 dark:bg-blue-950/30'
          : 'border-gray-200 bg-gray-50/80 dark:border-gray-700 dark:bg-gray-900/40'
      )}
    >
      {isOwn ? (
        <span className="absolute top-1.5 left-1.5 rounded bg-blue-500/15 px-1.5 py-0.5 text-[10px] leading-none font-semibold text-blue-700 dark:text-blue-300">
          내 캐릭터
        </span>
      ) : isSaved ? (
        <span
          title="저장됨"
          aria-label={`${member.name} 저장됨`}
          className="absolute top-1.5 left-1.5 flex h-6 w-6 items-center justify-center rounded-md text-amber-500"
        >
          <Bookmark size={16} className="fill-current" />
        </span>
      ) : (
        onSave && (
          <button
            type="button"
            onClick={onSave}
            title="파티원 저장"
            aria-label={`${member.name} 파티원 저장`}
            className="absolute top-1.5 left-1.5 flex h-6 w-6 items-center justify-center rounded-md text-gray-400 transition hover:bg-amber-50 hover:text-amber-500 dark:hover:bg-amber-950/50 dark:hover:text-amber-400"
          >
            <Bookmark size={16} />
          </button>
        )
      )}
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`${member.name} 제거`}
          className="absolute top-1 right-1 flex h-5 w-5 items-center justify-center rounded-md text-gray-400 transition hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-950/50 dark:hover:text-red-400"
        >
          <X size={12} />
        </button>
      )}
      <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-2xl bg-gray-100 text-gray-400 dark:bg-gray-700/60">
        {member.avatarUrl ? (
          <CharacterImage
            src={member.avatarUrl}
            look={ownLook ?? member.zeroLook}
            alt={member.name}
            className="h-full w-full origin-center -translate-y-1.5 scale-[3.5] object-contain"
          />
        ) : (
          <User size={28} />
        )}
      </div>
      <p
        title={member.name}
        className="mt-1.5 w-full truncate text-xs font-bold text-gray-900 dark:text-white"
      >
        {member.name}
      </p>
      {subInfo && (
        <p
          title={subInfo}
          className="w-full truncate text-[11px] text-gray-500 tabular-nums dark:text-gray-400"
        >
          {subInfo}
        </p>
      )}
      {/* 월드 · 길드 한 줄 (길드가 길면 길드 이름부터 말줄임) */}
      {(member.worldName || guildName) && (
        <span className="mt-0.5 inline-flex max-w-full min-w-0 items-center justify-center gap-0.5 text-[10px] text-gray-500 dark:text-gray-400">
          {member.worldName && (
            <>
              <WorldIcon worldName={member.worldName} size={11} className="shrink-0" />
              <span className="shrink-0">{member.worldName}</span>
            </>
          )}
          {member.worldName && guildName && (
            <span aria-hidden className="mx-0.5 shrink-0">
              ·
            </span>
          )}
          {guildName && (
            <span
              data-member-guild
              title={`길드 ${guildName}`}
              className="inline-flex min-w-0 items-center gap-0.5"
            >
              <GuildBannerIcon size={11} className="shrink-0" />
              <span className="truncate">{guildName}</span>
            </span>
          )}
        </span>
      )}
      {onChangeWeight ? (
        <div className="mt-1.5 flex w-full flex-col items-center gap-0.5 border-t border-gray-200/80 pt-1.5 dark:border-gray-700/70">
          <div className="flex items-center justify-center gap-1 text-[11px] text-gray-500 dark:text-gray-400">
            <span>비율</span>
            <input
              type="text"
              inputMode="decimal"
              value={weightDraft}
              onFocus={(e) => {
                setWeightFocused(true)
                e.currentTarget.select()
              }}
              onChange={(e) => handleWeightInputChange(e.target.value)}
              onBlur={handleWeightBlur}
              aria-label={`${member.name} 분배 비율`}
              className="h-5 w-12 rounded border border-gray-300 bg-white px-1 text-center text-[11px] font-semibold text-gray-800 tabular-nums focus:ring-1 focus:ring-blue-400 focus:outline-none dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
            />
          </div>
          {sharePercent !== undefined && (
            <span className="text-[10px] font-medium text-amber-600 tabular-nums dark:text-amber-400">
              {formatSharePercent(sharePercent / 100)}
            </span>
          )}
        </div>
      ) : (
        showWeightBadge && (
          <div className="mt-1.5 flex w-full justify-center border-t border-gray-200/80 pt-1.5 dark:border-gray-700/70">
            <span
              className={cx(
                'rounded px-1.5 py-0.5 text-[10px] font-semibold tabular-nums',
                resolvedWeight > 1
                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  : resolvedWeight === 0
                    ? 'bg-gray-200/80 text-gray-500 dark:bg-gray-700/70 dark:text-gray-400'
                    : resolvedWeight < 1
                      ? 'bg-blue-500/15 text-blue-700 dark:text-blue-300'
                      : 'bg-gray-100 text-gray-600 dark:bg-gray-700/60 dark:text-gray-300'
              )}
            >
              {sharePercent !== undefined ? formatSharePercent(sharePercent / 100) : '0%'}
            </span>
          </div>
        )
      )}
    </div>
  )
}

export default function BossPartyTab(): React.JSX.Element {
  const apiKeyMissing = useApiKeyMissing()
  const characters = useCharacterStore((state) => state.characters)
  const parties = useNotesStore((state) => state.data.bossParties)
  const savedPartyMembers = useNotesStore((state) => state.data.savedPartyMembers)
  const addBossParty = useNotesStore((state) => state.addBossParty)
  const updateBossParty = useNotesStore((state) => state.updateBossParty)
  const removeBossParty = useNotesStore((state) => state.removeBossParty)
  const savePartyMember = useNotesStore((state) => state.savePartyMember)
  const updateSavedPartyMembers = useNotesStore((state) => state.updateSavedPartyMembers)
  const setPartyMemberZeroLook = useNotesStore((state) => state.setPartyMemberZeroLook)
  const removeSavedPartyMember = useNotesStore((state) => state.removeSavedPartyMember)
  const restoreNotesData = useNotesStore((state) => state.restoreNotesData)
  const {
    records: dropRecords,
    history: dropHistory,
    storage: dropStorage,
    items: dropItems,
    toggleRecordDistribution,
    setAllRecordDistributions,
    toggleStorageDistribution,
    setAllStorageDistributions,
    toggleSettledDropDistribution,
    setAllSettledDropDistributions
  } = useDropStore(
    useShallow((state) => ({
      records: state.records,
      history: state.history,
      storage: state.storage,
      items: state.items,
      toggleRecordDistribution: state.toggleRecordDistribution,
      setAllRecordDistributions: state.setAllRecordDistributions,
      toggleStorageDistribution: state.toggleStorageDistribution,
      setAllStorageDistributions: state.setAllStorageDistributions,
      toggleSettledDropDistribution: state.toggleSettledDropDistribution,
      setAllSettledDropDistributions: state.setAllSettledDropDistributions
    }))
  )

  const bossGroups = useMemo(() => getBossSelectGroups(), [])

  const allCharactersForOptions = useMemo<Character[]>(() => {
    const known = new Set(characters.map((c) => c.id))
    const historical: Character[] = []
    for (const p of parties) {
      if (!p.characterId || !p.characterName || known.has(p.characterId)) continue
      known.add(p.characterId)
      historical.push({
        id: p.characterId,
        name: p.characterName,
        ocid: null,
        worldName: p.worldName ?? null,
        className: null,
        level: null,
        avatarUrl: null,
        guildName: null,
        bosses: []
      })
    }
    return [...characters, ...historical]
  }, [characters, parties])

  const characterById = useMemo(
    () => new Map(allCharactersForOptions.map((c) => [c.id, c])),
    [allCharactersForOptions]
  )

  const defaultBoss = bossGroups[0]
  const defaultDifficulty = defaultBoss?.difficulties[0]?.difficulty ?? '노멀'

  const [formCharId, setFormCharId] = useState(characters[0]?.id ?? UNASSIGNED_CHARACTER_ID)
  const [formBossName, setFormBossName] = useState(defaultBoss?.bossName ?? '스우')
  const [formDifficulty, setFormDifficulty] = useState<Difficulty>(defaultDifficulty)
  const [selectedBosses, setSelectedBosses] = useState<BossPartyBoss[]>([])
  const [title, setTitle] = useState('')
  const [partyDays, setPartyDays] = useState<BossPartyDay[]>([])
  const [time, setTime] = useState('')
  const [lootRule, setLootRule] = useState('')
  const [members, setMembers] = useState<BossPartyMember[]>([])
  const [memberSearchName, setMemberSearchName] = useState('')
  const [memberSearching, setMemberSearching] = useState(false)
  const [memberSearchError, setMemberSearchError] = useState<string | null>(null)
  const [memo, setMemo] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const [saving, setSaving] = useState(false)

  const [filterCharId, setFilterCharId] = useState<string>(ALL_CHARACTERS_ID)
  const [filterBossName, setFilterBossName] = useState<string>(ALL_BOSSES_ID)
  const [partyQuery, setPartyQuery] = useState('')
  const [page, setPage] = useState(1)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [refreshingPartyId, setRefreshingPartyId] = useState<string | null>(null)
  const [savedPanelOpen, setSavedPanelOpen] = useState(false)
  const [savedSearchName, setSavedSearchName] = useState('')
  const [savedSearching, setSavedSearching] = useState(false)
  const [savedSearchError, setSavedSearchError] = useState<string | null>(null)
  const [deletingSavedName, setDeletingSavedName] = useState<string | null>(null)
  const [refreshingSavedMembers, setRefreshingSavedMembers] = useState(false)
  const [expandedDropsPartyId, setExpandedDropsPartyId] = useState<string | null>(null)
  const [expandedDropDistIds, setExpandedDropDistIds] = useState<Record<string, boolean>>({})

  const savedMembersRefreshDue = useMemo(
    () => isPartyMemberRefreshDue(savedPartyMembers),
    [savedPartyMembers]
  )

  useEffect(() => {
    if (
      formCharId === UNASSIGNED_CHARACTER_ID ||
      (formCharId && allCharactersForOptions.some((c) => c.id === formCharId))
    ) {
      return
    }
    setFormCharId(characters[0]?.id ?? UNASSIGNED_CHARACTER_ID)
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
  const currentDropdownBoss = useMemo<BossPartyBoss | null>(
    () =>
      activeBossGroup && activeDifficultyOption
        ? {
            bossKey: activeDifficultyOption.bossKey,
            bossName: activeBossGroup.bossName,
            difficulty: activeDifficultyOption.difficulty
          }
        : null,
    [activeBossGroup, activeDifficultyOption]
  )
  const effectiveBosses = useMemo<BossPartyBoss[]>(
    () =>
      selectedBosses.length > 0 ? selectedBosses : currentDropdownBoss ? [currentDropdownBoss] : [],
    [selectedBosses, currentDropdownBoss]
  )
  const maxPartySize = useMemo(() => {
    if (effectiveBosses.length === 0) return 6
    return Math.max(...effectiveBosses.map((b) => getMaxPartySize(b.bossName, b.difficulty)))
  }, [effectiveBosses])

  const selectedFormChar =
    formCharId !== UNASSIGNED_CHARACTER_ID ? characterById.get(formCharId) : undefined

  const handleAddBoss = (): void => {
    if (!currentDropdownBoss) return
    setSelectedBosses((prev) =>
      prev.some((b) => b.bossName === currentDropdownBoss.bossName)
        ? prev
        : [...prev, currentDropdownBoss]
    )
  }

  const handleRemoveBoss = (bossKeyToRemove: string): void => {
    setSelectedBosses((prev) => prev.filter((b) => b.bossKey !== bossKeyToRemove))
  }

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

  const handleSearchMember = async (): Promise<void> => {
    const trimmed = memberSearchName.trim()
    if (!trimmed || memberSearching) return
    if (members.length >= maxPartySize) {
      setMemberSearchError('최대 인원을 초과할 수 없습니다.')
      return
    }
    if (members.some((m) => m.name.trim().toLowerCase() === trimmed.toLowerCase())) {
      setMemberSearchError('이미 추가된 파티원입니다.')
      return
    }

    if (apiKeyMissing) {
      const localMatch = characters.find(
        (c) => c.name.trim().toLowerCase() === trimmed.toLowerCase()
      )
      if (!localMatch) {
        setMemberSearchError('API 키를 먼저 설정하세요.')
        return
      }
      setMembers((prev) => [...prev, characterToBossPartyMember(localMatch)])
      setMemberSearchName('')
      setMemberSearchError(null)
      return
    }

    setMemberSearching(true)
    setMemberSearchError(null)
    try {
      const found = await lookupCharacterByName(trimmed, characters)
      if (members.some((m) => m.name.trim().toLowerCase() === found.name.trim().toLowerCase())) {
        setMemberSearchError('이미 추가된 파티원입니다.')
        return
      }
      setMembers((prev) => [...prev, characterToBossPartyMember(found, new Date().toISOString())])
      setMemberSearchName('')
      void loadMemberZeroLooks([found])
    } catch (err) {
      setMemberSearchError(userErrorMessage(err, '캐릭터를 찾을 수 없습니다.'))
    } finally {
      setMemberSearching(false)
    }
  }

  /** 등록하지 않은 제로의 알파·베타 이미지를 뒤편에서 받아 입력 중인 파티원과 저장된 파티원에 붙인다 */
  const loadMemberZeroLooks = async (found: readonly Character[]): Promise<void> => {
    for (const character of found) {
      const { avatarUrl } = character
      if (!avatarUrl || !isLookupCharacter(character)) continue
      const zeroLook = await fetchZeroLook(character)
      if (!zeroLook) continue
      setMembers((prev) => attachMemberZeroLook(prev, avatarUrl, zeroLook))
      await setPartyMemberZeroLook(avatarUrl, zeroLook).catch(reportPersistError)
    }
  }

  const handleAddSelfMember = (): void => {
    if (!selectedFormChar || members.length >= maxPartySize) return
    if (
      members.some(
        (m) => m.name.trim().toLowerCase() === selectedFormChar.name.trim().toLowerCase()
      )
    ) {
      return
    }
    setMembers((prev) => [...prev, characterToBossPartyMember(selectedFormChar)])
    setMemberSearchError(null)
  }

  const handleRemoveMember = (index: number): void => {
    setMembers((prev) => prev.filter((_, idx) => idx !== index))
    setMemberSearchError(null)
  }

  const handleChangeMemberWeight = (index: number, shareWeight: number | undefined): void => {
    setMembers((prev) =>
      prev.map((member, idx) => (idx === index ? { ...member, shareWeight } : member))
    )
  }

  const handleSaveMember = async (member: BossPartyMember): Promise<void> => {
    if (isOwnCharacterName(characters, member.name)) return
    try {
      await savePartyMember(member)
      notifySuccess(`${member.name} 파티원 저장`)
    } catch (err) {
      reportPersistError(err)
    }
  }

  const handleAddSavedMember = (member: BossPartyMember): void => {
    if (members.length >= maxPartySize) {
      setMemberSearchError('최대 인원을 초과할 수 없습니다.')
      return
    }
    if (members.some((m) => m.name.trim().toLowerCase() === member.name.trim().toLowerCase())) {
      return
    }
    setMembers((prev) => [...prev, { ...member }])
    setMemberSearchError(null)
  }

  const handleSearchAndSaveMember = async (): Promise<void> => {
    const trimmed = savedSearchName.trim()
    if (!trimmed || savedSearching) return
    if (isOwnCharacterName(characters, trimmed)) {
      setSavedSearchError('본인 캐릭터는 저장할 수 없습니다.')
      return
    }
    if (hasSavedPartyMember(savedPartyMembers, trimmed)) {
      setSavedSearchError('이미 저장된 파티원입니다.')
      return
    }
    if (apiKeyMissing) {
      setSavedSearchError('API 키를 먼저 설정하세요.')
      return
    }

    let memberToSave: BossPartyMember
    let foundCharacter: Character
    setSavedSearching(true)
    setSavedSearchError(null)
    try {
      const found = await lookupCharacterByName(trimmed, characters)
      if (isOwnCharacterName(characters, found.name)) {
        setSavedSearchError('본인 캐릭터는 저장할 수 없습니다.')
        return
      }
      if (hasSavedPartyMember(useNotesStore.getState().data.savedPartyMembers, found.name)) {
        setSavedSearchError('이미 저장된 파티원입니다.')
        return
      }
      memberToSave = characterToBossPartyMember(found, new Date().toISOString())
      foundCharacter = found
    } catch (err) {
      setSavedSearchError(userErrorMessage(err, '캐릭터를 찾을 수 없습니다.'))
      return
    } finally {
      setSavedSearching(false)
    }

    try {
      await savePartyMember(memberToSave)
      setSavedSearchName('')
      setSavedSearchError(null)
      notifySuccess(`${memberToSave.name} 파티원 저장`)
      void loadMemberZeroLooks([foundCharacter])
    } catch (err) {
      reportPersistError(err)
    }
  }

  const handleRemoveSavedMember = async (name: string): Promise<void> => {
    setDeletingSavedName(null)
    try {
      const before = useNotesStore.getState().data
      const removing = removeSavedPartyMember(name)
      const after = useNotesStore.getState().data
      await removing
      if (after !== before) {
        notifyUndoable(`${name} 삭제`, () => restoreNotesData(before, after))
      }
    } catch (err) {
      reportPersistError(err)
    }
  }

  const handleRefreshSavedMembers = async (): Promise<void> => {
    if (apiKeyMissing || refreshingSavedMembers || savedPartyMembers.length === 0) return
    setRefreshingSavedMembers(true)
    try {
      const {
        members: updatedMembers,
        found,
        updatedCount
      } = await refreshMembersFromLookup(savedPartyMembers, characters)
      if (updatedCount > 0) {
        await updateSavedPartyMembers(updatedMembers)
        notifySuccess('저장된 파티원 갱신')
        void loadMemberZeroLooks(found)
      }
    } catch (err) {
      reportPersistError(err)
    } finally {
      setRefreshingSavedMembers(false)
    }
  }

  const handleRefreshPartyMembers = async (party: BossPartyMemo): Promise<void> => {
    if (apiKeyMissing || refreshingPartyId || party.members.length === 0) return
    setRefreshingPartyId(party.id)
    try {
      const {
        members: updatedMembers,
        found,
        updatedCount
      } = await refreshMembersFromLookup(party.members, characters)
      if (updatedCount > 0) {
        await updateBossParty(party.id, { members: updatedMembers })
        if (editingId === party.id) {
          setMembers(updatedMembers)
        }
        notifySuccess(`파티원 갱신 · ${party.title}`)
        void loadMemberZeroLooks(found)
      }
    } catch (err) {
      reportPersistError(err)
    } finally {
      setRefreshingPartyId(null)
    }
  }

  const handleToggleDropDistribution = (entry: PartyDropEntry, memberName: string): void => {
    if (entry.storageId) {
      void toggleStorageDistribution(entry.storageId, memberName).catch(reportPersistError)
      return
    }
    if (entry.source === 'live') {
      void toggleRecordDistribution(entry.id, memberName).catch(reportPersistError)
      return
    }
    if (entry.settledSource) {
      void toggleSettledDropDistribution(
        entry.weekKey,
        entry.settledSource as SettledDropUnitSource,
        memberName
      ).catch(reportPersistError)
    }
  }

  const handleSetAllDropDistributions = (entry: PartyDropEntry, settled: boolean): void => {
    if (entry.storageId) {
      void setAllStorageDistributions(entry.storageId, settled).catch(reportPersistError)
      return
    }
    if (entry.source === 'live') {
      void setAllRecordDistributions(entry.id, settled).catch(reportPersistError)
      return
    }
    if (entry.settledSource) {
      void setAllSettledDropDistributions(
        entry.weekKey,
        entry.settledSource as SettledDropUnitSource,
        settled
      ).catch(reportPersistError)
    }
  }

  const resetForm = (): void => {
    setEditingId(null)
    setSelectedBosses([])
    setTitle('')
    setPartyDays([])
    setTime('')
    setLootRule('')
    setMembers([])
    setMemberSearchName('')
    setMemberSearchError(null)
    setMemo('')
  }

  /** 입력란을 처음 값으로 (캐릭터·보스 선택까지) */
  const resetInputs = (): void => {
    resetForm()
    setFormCharId(characters[0]?.id ?? UNASSIGNED_CHARACTER_ID)
    setFormBossName(defaultBoss?.bossName ?? '스우')
    setFormDifficulty(defaultDifficulty)
  }

  const startEdit = (party: BossPartyMemo): void => {
    setEditingId(party.id)
    setFormCharId(party.characterId ?? UNASSIGNED_CHARACTER_ID)
    const partyBosses = getPartyBosses(party)
    const primary = partyBosses[0]
    if (primary) {
      setFormBossName(primary.bossName)
      setFormDifficulty(primary.difficulty)
    }
    setSelectedBosses(partyBosses.length > 1 ? partyBosses : [])
    setTitle(party.title)
    setPartyDays(getPartyDays(party))
    setTime(party.time ?? '')
    setLootRule(party.lootRule ?? '')
    setMembers(party.members.map((m) => ({ ...m })))
    setMemberSearchName('')
    setMemberSearchError(null)
    setMemo(party.memo ?? '')
    // 고칠 내용이 위쪽 입력 폼에 들어가므로 페이지 맨 위로 올린다
    formRef.current?.closest('main')?.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    const targetBosses = effectiveBosses
    const primary = targetBosses[0]
    if (!primary) return

    setSaving(true)
    try {
      const partyTitle = title.trim() || buildDefaultPartyTitle(targetBosses)
      if (editingId) {
        await updateBossParty(editingId, {
          title: partyTitle,
          characterId: selectedFormChar?.id ?? '',
          characterName: selectedFormChar?.name ?? '',
          worldName: selectedFormChar?.worldName ?? '',
          bossKey: primary.bossKey,
          bossName: primary.bossName,
          difficulty: primary.difficulty,
          bosses: targetBosses,
          daysOfWeek: partyDays,
          time,
          lootRule,
          members,
          memo
        })
        notifySuccess(`파티 메모 수정 · ${partyTitle}`)
      } else {
        await addBossParty({
          title: partyTitle,
          ...(selectedFormChar
            ? {
                characterId: selectedFormChar.id,
                characterName: selectedFormChar.name,
                ...(selectedFormChar.worldName ? { worldName: selectedFormChar.worldName } : {})
              }
            : {}),
          bossKey: primary.bossKey,
          bossName: primary.bossName,
          difficulty: primary.difficulty,
          bosses: targetBosses,
          ...(partyDays.length > 0 ? { daysOfWeek: partyDays } : {}),
          ...(time ? { time } : {}),
          lootRule,
          members,
          memo
        })
        notifySuccess(`파티 메모 추가 · ${partyTitle}`)
      }
      resetForm()
    } catch (err) {
      reportPersistError(err)
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: string): Promise<void> => {
    const target = parties.find((party) => party.id === id)
    setDeletingId(null)
    if (editingId === id) resetForm()
    try {
      const before = useNotesStore.getState().data
      const removing = removeBossParty(id)
      const after = useNotesStore.getState().data
      await removing
      if (target && after !== before) {
        notifyUndoable(`${target.title} 삭제`, () => restoreNotesData(before, after))
      }
    } catch (err) {
      reportPersistError(err)
    }
  }

  const bossPartyCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const p of parties) {
      if (filterCharId === UNASSIGNED_CHARACTER_ID && p.characterId) continue
      if (
        filterCharId !== ALL_CHARACTERS_ID &&
        filterCharId !== UNASSIGNED_CHARACTER_ID &&
        p.characterId !== filterCharId
      ) {
        continue
      }
      const seenNames = new Set<string>()
      for (const boss of getPartyBosses(p)) {
        if (seenNames.has(boss.bossName)) continue
        seenNames.add(boss.bossName)
        counts.set(boss.bossName, (counts.get(boss.bossName) ?? 0) + 1)
      }
    }
    return counts
  }, [parties, filterCharId])

  const filteredSorted = useMemo(() => {
    const q = partyQuery.trim().toLowerCase()
    const filtered = parties.filter((party) => {
      if (filterCharId === UNASSIGNED_CHARACTER_ID && party.characterId) return false
      if (
        filterCharId !== ALL_CHARACTERS_ID &&
        filterCharId !== UNASSIGNED_CHARACTER_ID &&
        party.characterId !== filterCharId
      ) {
        return false
      }
      const partyBosses = getPartyBosses(party)
      if (
        filterBossName !== ALL_BOSSES_ID &&
        !partyBosses.some((b) => b.bossName === filterBossName)
      ) {
        return false
      }
      if (q) {
        const bossText = partyBosses.map((b) => `${b.bossName} ${b.difficulty}`).join(' ')
        const memberText = party.members
          .map((m) => `${m.name} ${m.className ?? ''} ${m.worldName ?? ''} ${m.role ?? ''}`)
          .join(' ')
        const haystack =
          `${party.title} ${bossText} ${party.lootRule ?? ''} ${party.memo ?? ''} ${memberText}`.toLowerCase()
        if (!haystack.includes(q)) return false
      }
      return true
    })
    return sortBossParties(filtered)
  }, [parties, filterCharId, filterBossName, partyQuery])

  const pagination = useMemo(
    () => paginateItems(filteredSorted, page, PAGE_SIZE),
    [filteredSorted, page]
  )

  const canAddSelf = Boolean(
    selectedFormChar &&
    members.length < maxPartySize &&
    members.every((m) => m.name.trim().toLowerCase() !== selectedFormChar.name.trim().toLowerCase())
  )

  return (
    <div className="space-y-4">
      {/* 입력 폼 */}
      <form
        ref={formRef}
        onSubmit={(e) => void handleSubmit(e)}
        className="relative rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800"
      >
        {/* 저장 버튼과 떨어진 오른쪽 위 모서리에 띄운다 (줄을 따로 만들지 않아 폼 높이는 그대로) */}
        {!editingId && (
          <div className="absolute top-2.5 right-3">
            <ResetInputsButton size="xs" onClick={resetInputs} />
          </div>
        )}
        <div className="grid gap-3 md:grid-cols-12">
          <div className="flex flex-col gap-1.5 md:col-span-4">
            <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
              내 캐릭터 <span className="font-normal text-gray-400 dark:text-gray-500">(선택)</span>
            </span>
            <CharacterSelect
              characters={allCharactersForOptions}
              selectedId={formCharId}
              onChange={setFormCharId}
              extraOptions={UNASSIGNED_CHAR_OPTIONS}
              size="md"
              align="left"
              widthClassName="w-full"
            />
          </div>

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
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    tone="blue"
                    onClick={handleAddBoss}
                    disabled={
                      !currentDropdownBoss ||
                      selectedBosses.some((b) => b.bossName === currentDropdownBoss.bossName)
                    }
                  >
                    <Plus size={13} />
                    추가
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>

        {selectedBosses.length > 0 && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {selectedBosses.map((boss) => {
              const bossImg = getBossImageUrl(boss.bossName)
              return (
                <span
                  key={boss.bossKey}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-gray-50 px-2 py-1 text-xs font-medium text-gray-700 dark:border-gray-700 dark:bg-gray-900/50 dark:text-gray-200"
                >
                  {bossImg ? (
                    <img
                      src={bossImg}
                      alt={boss.bossName}
                      className="h-4 w-4 rounded object-cover"
                    />
                  ) : (
                    <Swords size={12} className="text-gray-400" />
                  )}
                  <span>{boss.bossName}</span>
                  <DifficultyBadge difficulty={boss.difficulty} />
                  <button
                    type="button"
                    onClick={() => handleRemoveBoss(boss.bossKey)}
                    aria-label={`${boss.bossName} ${boss.difficulty} 제거`}
                    className="ml-0.5 rounded p-0.5 text-gray-400 transition hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                  >
                    <X size={12} />
                  </button>
                </span>
              )
            })}
          </div>
        )}

        <div className="mt-3 grid gap-3 md:grid-cols-12">
          <div className="flex flex-col gap-1 md:col-span-5">
            <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
              파티 이름
            </span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="익스 세렌 3인 고정파티 등"
              aria-label="파티 이름"
              className={cx(NOTE_INPUT_CLASS, 'h-10')}
            />
          </div>

          <div className="flex flex-col gap-1 md:col-span-2">
            <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
              요일 <span className="font-normal text-gray-400 dark:text-gray-500">(선택)</span>
            </span>
            <PartyDayPicker value={partyDays} onChange={setPartyDays} />
          </div>

          <div className="flex flex-col gap-1 md:col-span-2">
            <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
              시각 <span className="font-normal text-gray-400 dark:text-gray-500">(선택)</span>
            </span>
            <input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              aria-label="정기 시각"
              className={cx(DATE_INPUT_CLASS, 'h-10 w-full')}
            />
          </div>

          <div className="flex flex-col gap-1 md:col-span-3">
            <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
              분배 규칙 <span className="font-normal text-gray-400 dark:text-gray-500">(선택)</span>
            </span>
            <input
              type="text"
              value={lootRule}
              onChange={(e) => setLootRule(e.target.value)}
              placeholder="칠흑 분배, 연마석 블빵 등"
              aria-label="분배 규칙"
              className={cx(NOTE_INPUT_CLASS, 'h-10')}
            />
          </div>
        </div>

        {/* 파티원 */}
        <div className="mt-3 border-t border-gray-100 pt-3 dark:border-gray-700/70">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-gray-500 tabular-nums dark:text-gray-400">
              파티원 ({members.length}/{maxPartySize})
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                {...(savedPanelOpen
                  ? { variant: 'soft' as const, tone: 'amber' as const }
                  : { variant: 'outline' as const, tone: 'neutral' as const })}
                onClick={() => setSavedPanelOpen((prev) => !prev)}
              >
                <Bookmark size={13} />
                저장된 파티원{savedPartyMembers.length > 0 ? ` (${savedPartyMembers.length})` : ''}
              </Button>
              {canAddSelf && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  tone="blue"
                  onClick={handleAddSelfMember}
                >
                  <Plus size={13} />내 캐릭터 넣기
                </Button>
              )}
              <div className="relative w-44 sm:w-52">
                <Search
                  size={13}
                  className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-gray-400"
                />
                <input
                  type="text"
                  value={memberSearchName}
                  onChange={(e) => {
                    setMemberSearchName(e.target.value)
                    if (memberSearchError) setMemberSearchError(null)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      void handleSearchMember()
                    }
                  }}
                  placeholder="파티원 닉네임 검색"
                  aria-label="파티원 닉네임 검색"
                  disabled={memberSearching || members.length >= maxPartySize}
                  className={cx(NOTE_INPUT_CLASS, 'h-7 py-0 pl-7 text-xs')}
                />
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void handleSearchMember()}
                disabled={
                  memberSearching || !memberSearchName.trim() || members.length >= maxPartySize
                }
              >
                {memberSearching ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <Search size={13} />
                )}
                검색
              </Button>
            </div>
          </div>

          {savedPanelOpen && (
            <div className="mt-2.5 rounded-xl border border-gray-200 bg-gray-50/70 p-2.5 dark:border-gray-700 dark:bg-gray-900/40">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-gray-500 tabular-nums dark:text-gray-400">
                  저장된 파티원 ({savedPartyMembers.length})
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="relative w-36 sm:w-44">
                    <Search
                      size={12}
                      className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-gray-400"
                    />
                    <input
                      type="text"
                      value={savedSearchName}
                      onChange={(e) => {
                        setSavedSearchName(e.target.value)
                        if (savedSearchError) setSavedSearchError(null)
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          void handleSearchAndSaveMember()
                        }
                      }}
                      placeholder="저장할 닉네임"
                      aria-label="저장할 파티원 닉네임"
                      disabled={savedSearching}
                      className={cx(NOTE_INPUT_CLASS, 'h-7 py-0 pl-7 text-xs')}
                    />
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    tone="amber"
                    onClick={() => void handleSearchAndSaveMember()}
                    disabled={savedSearching || !savedSearchName.trim()}
                  >
                    {savedSearching ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <Bookmark size={13} />
                    )}
                    저장
                  </Button>
                  {savedPartyMembers.length > 0 && !apiKeyMissing && (
                    <button
                      type="button"
                      onClick={() => void handleRefreshSavedMembers()}
                      disabled={refreshingSavedMembers}
                      title={
                        savedMembersRefreshDue ? '저장된 파티원 갱신 필요' : '저장된 파티원 갱신'
                      }
                      aria-label="저장된 파티원 갱신"
                      className={cx(
                        'flex h-[27px] w-[27px] items-center justify-center rounded-lg border border-gray-200 bg-white/70 transition hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800/60 dark:hover:bg-gray-700',
                        savedMembersRefreshDue
                          ? 'text-amber-500'
                          : 'text-gray-400 hover:text-blue-600 dark:hover:text-blue-400'
                      )}
                    >
                      {refreshingSavedMembers ? (
                        <Loader2 size={13} className="animate-spin" />
                      ) : (
                        <RefreshCw size={13} />
                      )}
                    </button>
                  )}
                </div>
              </div>

              {savedSearchError && (
                <p className="mt-1.5 text-xs font-medium text-red-500 dark:text-red-400">
                  {savedSearchError}
                </p>
              )}

              {savedPartyMembers.length === 0 ? (
                <p className="mt-2 text-xs text-gray-400 dark:text-gray-500">
                  저장된 파티원이 없습니다.
                </p>
              ) : (
                <div className="mt-2 flex flex-wrap gap-2">
                  {savedPartyMembers.map((saved) => {
                    const alreadyInParty = members.some(
                      (m) => m.name.trim().toLowerCase() === saved.name.trim().toLowerCase()
                    )
                    const addDisabled = alreadyInParty || members.length >= maxPartySize
                    const savedMeta = [
                      saved.className,
                      saved.level ? `Lv.${saved.level}` : undefined
                    ]
                      .filter(Boolean)
                      .join(' · ')
                    return (
                      <div
                        key={saved.name}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white py-1 pr-2 pl-1.5 dark:border-gray-700 dark:bg-gray-800"
                      >
                        <button
                          type="button"
                          onClick={() => handleAddSavedMember(saved)}
                          disabled={addDisabled}
                          title={alreadyInParty ? '이미 추가됨' : `${saved.name} 파티에 추가`}
                          className="flex items-center gap-2 text-left transition hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gray-100 text-gray-400 dark:bg-gray-700/60">
                            {saved.avatarUrl ? (
                              <CharacterImage
                                src={saved.avatarUrl}
                                look={saved.zeroLook}
                                alt={saved.name}
                                className="h-full w-full origin-center -translate-y-0.5 scale-[3.5] object-contain"
                              />
                            ) : (
                              <User size={15} />
                            )}
                          </div>
                          <div className="min-w-0 leading-tight">
                            <div className="flex items-center gap-1">
                              <span className="max-w-[110px] truncate text-xs font-bold text-gray-900 dark:text-white">
                                {saved.name}
                              </span>
                              {alreadyInParty && (
                                <Check size={12} className="shrink-0 text-emerald-500" />
                              )}
                            </div>
                            {(saved.worldName || savedMeta) && (
                              <div className="mt-0.5 flex items-center gap-1 text-[10px] text-gray-500 tabular-nums dark:text-gray-400">
                                {saved.worldName && (
                                  <WorldIcon
                                    worldName={saved.worldName}
                                    size={10}
                                    className="shrink-0"
                                  />
                                )}
                                {savedMeta && (
                                  <span className="max-w-[130px] truncate">{savedMeta}</span>
                                )}
                              </div>
                            )}
                          </div>
                        </button>
                        <div className="ml-0.5 border-l border-gray-200 pl-1.5 dark:border-gray-700">
                          <InlineDeleteConfirm
                            confirming={deletingSavedName === saved.name}
                            onRequestConfirm={() => setDeletingSavedName(saved.name)}
                            onConfirm={() => void handleRemoveSavedMember(saved.name)}
                            onCancel={() => setDeletingSavedName(null)}
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          {memberSearchError && (
            <p className="mt-1.5 text-xs font-medium text-red-500 dark:text-red-400">
              {memberSearchError}
            </p>
          )}

          {members.length > 0 &&
            (() => {
              const formHasCustomWeights = hasCustomShareWeights(members)
              const formTotalWeight = members.reduce(
                (sum, item) => sum + getMemberShareWeight(item),
                0
              )
              return (
                <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
                  {members.map((member, index) => {
                    const isOwn = isOwnCharacterName(characters, member.name)
                    const sharePercent =
                      formHasCustomWeights && formTotalWeight > 0
                        ? (getMemberShareWeight(member) / formTotalWeight) * 100
                        : undefined
                    return (
                      <PartyMemberCard
                        key={`${member.name}-${index}`}
                        member={member}
                        onRemove={() => handleRemoveMember(index)}
                        isSaved={!isOwn && hasSavedPartyMember(savedPartyMembers, member.name)}
                        onSave={isOwn ? undefined : () => void handleSaveMember(member)}
                        isOwn={isOwn}
                        guildName={resolveMemberGuildName(member, characters)}
                        sharePercent={sharePercent}
                        onChangeWeight={(nextWeight) => handleChangeMemberWeight(index, nextWeight)}
                      />
                    )
                  })}
                </div>
              )
            })()}
        </div>

        {/* 메모 & 저장 */}
        <div className="mt-3 flex flex-wrap items-end gap-2.5 border-t border-gray-100 pt-3 dark:border-gray-700/70">
          <div className="flex min-w-[200px] flex-1 flex-col gap-1">
            <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
              메모 <span className="font-normal text-gray-400 dark:text-gray-500">(선택)</span>
            </span>
            <input
              type="text"
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              placeholder="디스코드, 채널, 리트·도핑 규칙 등"
              aria-label="파티 메모"
              className={cx(NOTE_INPUT_CLASS, 'h-9')}
            />
          </div>

          <div className="flex items-center gap-1.5">
            {editingId && (
              <Button type="button" size="lg" variant="ghost" tone="neutral" onClick={resetForm}>
                취소
              </Button>
            )}
            <Button type="submit" size="lg" tone="blue" weight="bold" disabled={saving}>
              <Plus size={15} />
              {editingId ? '수정 저장' : '파티 추가'}
            </Button>
          </div>
        </div>
      </form>

      {/* 필터 바 */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-gray-200 bg-white p-3 dark:border-gray-700 dark:bg-gray-800">
        <CharacterSelect
          characters={allCharactersForOptions}
          selectedId={filterCharId}
          onChange={(id) => {
            setFilterCharId(id)
            setPage(1)
          }}
          allOption={{ label: '전체 캐릭터' }}
          extraOptions={UNASSIGNED_CHAR_OPTIONS}
          size="sm"
          align="left"
        />
        <BossIconSelect
          groups={bossGroups}
          selectedBossName={filterBossName}
          onChange={(boss) => {
            setFilterBossName(boss)
            setPage(1)
          }}
          allOption={{ label: '전체 보스' }}
          countsByBossName={bossPartyCounts}
          size="sm"
          align="left"
        />
        <input
          type="text"
          value={partyQuery}
          onChange={(e) => {
            setPartyQuery(e.target.value)
            setPage(1)
          }}
          placeholder="파티명·파티원·규칙 검색"
          aria-label="보스 파티 검색"
          className={cx(NOTE_INPUT_CLASS, 'h-10 w-52 text-xs')}
        />
        {(filterCharId !== ALL_CHARACTERS_ID ||
          filterBossName !== ALL_BOSSES_ID ||
          partyQuery !== '') && (
          <ResetInputsButton
            label="필터 초기화"
            onClick={() => {
              setFilterCharId(ALL_CHARACTERS_ID)
              setFilterBossName(ALL_BOSSES_ID)
              setPartyQuery('')
              setPage(1)
            }}
          />
        )}
      </div>

      {/* 파티 카드 목록 */}
      {filteredSorted.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-gray-200 bg-white py-16 text-gray-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-500">
          <Users size={34} className="mb-3 opacity-30" />
          <p className="text-sm">
            {parties.length === 0
              ? '저장된 보스 파티 메모가 없습니다.'
              : '조건에 맞는 파티가 없습니다.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {pagination.items.map((party) => {
            const partyBosses = getPartyBosses(party)
            const primaryBoss = partyBosses[0]
            const bossImage = primaryBoss ? getBossImageUrl(primaryBoss.bossName) : ''
            const scheduleText = formatPartySchedule(getPartyDays(party), party.time)
            const liveChar = party.characterId ? characterById.get(party.characterId) : undefined
            const worldName = party.worldName ?? liveChar?.worldName ?? undefined
            const refreshDue = isPartyMemberRefreshDue(party.members)
            const isRefreshing = refreshingPartyId === party.id
            const dropSummary = summarizePartyDrops(
              party.id,
              dropRecords,
              dropHistory,
              dropStorage,
              dropItems
            )
            const hasDropActivity = dropSummary.entries.length > 0 || dropSummary.storageCount > 0
            const hasDistributions = dropSummary.entries.some(
              (entry) =>
                supportsDropDistributions(entry.storage) && (entry.distributions?.length ?? 0) > 0
            )
            const dropsExpanded = expandedDropsPartyId === party.id
            return (
              <div
                key={party.id}
                className="rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <div className="relative shrink-0">
                      <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-lg bg-gray-100 text-gray-400 dark:bg-gray-700/60">
                        {bossImage ? (
                          <img
                            src={bossImage}
                            alt={primaryBoss?.bossName ?? party.bossName}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Swords size={16} />
                        )}
                      </div>
                      {partyBosses.length > 1 && (
                        <span className="absolute -right-1 -bottom-1 rounded-full bg-gray-900 px-1 py-0.5 text-[9px] leading-none font-bold text-white tabular-nums ring-2 ring-white dark:bg-black dark:ring-gray-800">
                          +{partyBosses.length - 1}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-bold text-gray-900 dark:text-white">
                          {party.title}
                        </span>
                        {partyBosses.length === 1 && primaryBoss && (
                          <DifficultyBadge difficulty={primaryBoss.difficulty} />
                        )}
                        {scheduleText && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-2 py-0.5 text-[11px] font-semibold text-sky-600 tabular-nums dark:text-sky-300">
                            <Clock size={11} className="shrink-0" />
                            {scheduleText}
                          </span>
                        )}
                        {party.characterName && (
                          <span className="inline-flex items-center gap-1 rounded border border-gray-200 bg-gray-50 px-1.5 py-0.5 text-[11px] font-medium text-gray-700 dark:border-gray-600 dark:bg-gray-700/60 dark:text-gray-200">
                            {worldName && (
                              <WorldIcon worldName={worldName} size={11} className="shrink-0" />
                            )}
                            {party.characterName}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] text-gray-400 dark:text-gray-500">
                        {partyBosses.length > 1
                          ? `보스 ${partyBosses.length}종`
                          : (primaryBoss?.bossName ?? party.bossName)}{' '}
                        · 파티원 {party.members.length}명
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {party.members.length > 0 && !apiKeyMissing && (
                      <button
                        type="button"
                        onClick={() => void handleRefreshPartyMembers(party)}
                        disabled={refreshingPartyId !== null}
                        title={refreshDue ? '파티원 정보 갱신 필요' : '파티원 정보 갱신'}
                        aria-label="파티원 정보 갱신"
                        className={cx(
                          'flex h-[27px] w-[27px] items-center justify-center rounded-lg border border-gray-200 bg-white/70 transition hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800/60 dark:hover:bg-gray-700',
                          refreshDue
                            ? 'text-amber-500'
                            : 'text-gray-400 hover:text-blue-600 dark:hover:text-blue-400'
                        )}
                      >
                        {isRefreshing ? (
                          <Loader2 size={13} className="animate-spin" />
                        ) : (
                          <RefreshCw size={13} />
                        )}
                      </button>
                    )}
                    <RowActions
                      editLabel="파티 수정"
                      onEdit={() => startEdit(party)}
                      deleteLabel="파티 삭제"
                      confirmingDelete={deletingId === party.id}
                      onRequestDelete={() => setDeletingId(party.id)}
                      onConfirmDelete={() => void handleDelete(party.id)}
                      onCancelDelete={() => setDeletingId(null)}
                    />
                  </div>
                </div>

                {(partyBosses.length > 1 ||
                  party.lootRule ||
                  party.members.length > 0 ||
                  party.memo ||
                  hasDropActivity) && (
                  <div className="mt-3 space-y-2.5 border-t border-gray-100 pt-2.5 dark:border-gray-700/70">
                    {partyBosses.length > 1 && (
                      <div className="flex flex-wrap gap-1.5">
                        {partyBosses.map((boss) => {
                          const img = getBossImageUrl(boss.bossName)
                          return (
                            <span
                              key={boss.bossKey}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-gray-50 px-2 py-1 text-xs font-medium text-gray-700 dark:border-gray-700 dark:bg-gray-900/50 dark:text-gray-200"
                            >
                              {img ? (
                                <img
                                  src={img}
                                  alt={boss.bossName}
                                  className="h-4 w-4 rounded object-cover"
                                />
                              ) : (
                                <Swords size={12} className="text-gray-400" />
                              )}
                              <span>{boss.bossName}</span>
                              <DifficultyBadge difficulty={boss.difficulty} />
                            </span>
                          )
                        })}
                      </div>
                    )}

                    {party.lootRule && (
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-400">
                          분배
                        </span>
                        <span className="text-gray-700 dark:text-gray-200">{party.lootRule}</span>
                      </div>
                    )}

                    {party.members.length > 0 &&
                      (() => {
                        const cardHasCustomWeights = hasCustomShareWeights(party.members)
                        const cardTotalWeight = party.members.reduce(
                          (sum, item) => sum + getMemberShareWeight(item),
                          0
                        )
                        return (
                          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
                            {party.members.map((member, index) => {
                              const isOwn = isOwnCharacterName(characters, member.name)
                              const sharePercent =
                                cardHasCustomWeights && cardTotalWeight > 0
                                  ? (getMemberShareWeight(member) / cardTotalWeight) * 100
                                  : undefined
                              return (
                                <PartyMemberCard
                                  key={`${member.name}-${index}`}
                                  member={member}
                                  isSaved={
                                    !isOwn && hasSavedPartyMember(savedPartyMembers, member.name)
                                  }
                                  onSave={isOwn ? undefined : () => void handleSaveMember(member)}
                                  isOwn={isOwn}
                                  guildName={resolveMemberGuildName(member, characters)}
                                  sharePercent={sharePercent}
                                  showWeightBadge={cardHasCustomWeights}
                                />
                              )
                            })}
                          </div>
                        )
                      })()}

                    {party.memo && (
                      <p className="text-xs text-gray-500 dark:text-gray-400">{party.memo}</p>
                    )}

                    {hasDropActivity && (
                      <div className="rounded-xl border border-gray-200/80 bg-gray-50/70 dark:border-gray-700 dark:bg-gray-900/40">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedDropsPartyId((current) =>
                              current === party.id ? null : party.id
                            )
                          }
                          aria-expanded={dropsExpanded}
                          className="flex w-full flex-wrap items-center justify-between gap-2 px-3 py-2 text-left text-xs transition hover:bg-gray-100/70 dark:hover:bg-gray-800/60"
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            {dropsExpanded ? (
                              <ChevronDown size={13} className="shrink-0 text-gray-400" />
                            ) : (
                              <ChevronRight size={13} className="shrink-0 text-gray-400" />
                            )}
                            <span className="font-semibold text-gray-700 dark:text-gray-200">
                              누적 드롭
                            </span>
                            <span className="text-gray-500 tabular-nums dark:text-gray-400">
                              {dropSummary.entries.length}건
                            </span>
                            {dropSummary.storageCount > 0 && (
                              <Badge variant="soft" tone="amber" size="sm">
                                보관함 {dropSummary.storageCount}건
                              </Badge>
                            )}
                            {dropSummary.pendingReceiveCount > 0 && (
                              <Badge variant="soft" tone="amber" size="sm">
                                미수령 {dropSummary.pendingReceiveCount}건
                              </Badge>
                            )}
                            {dropSummary.pendingDistributionCount > 0 ? (
                              <Badge variant="soft" tone="amber" size="sm">
                                미정산 {dropSummary.pendingDistributionCount}명
                              </Badge>
                            ) : (
                              dropSummary.pendingReceiveCount === 0 &&
                              hasDistributions && (
                                <Badge variant="soft" tone="emerald" size="sm">
                                  정산 완료
                                </Badge>
                              )
                            )}
                          </div>
                          {dropSummary.soldCount > 0 && (
                            <span className="text-[11px] font-semibold text-gray-600 tabular-nums dark:text-gray-300">
                              총 판매 {formatMeso(dropSummary.totalSaleAmount)} · 내 몫{' '}
                              <span className="text-emerald-600 dark:text-emerald-400">
                                {formatMeso(dropSummary.totalMyShare)}
                              </span>
                            </span>
                          )}
                        </button>

                        {dropsExpanded && dropSummary.entries.length > 0 && (
                          <div className="divide-y divide-gray-100 border-t border-gray-200/80 bg-white/80 dark:divide-gray-700/70 dark:border-gray-700 dark:bg-gray-800/40">
                            {dropSummary.entries.map((entry) => {
                              const catalogItem = dropItems.find((i) => i.id === entry.itemId)
                              const imgSrc = getDropImage(entry.itemName) ?? catalogItem?.iconUrl
                              const storageLabel = storageAmountLabel(entry.storage)
                              const distList = supportsDropDistributions(entry.storage)
                                ? entry.distributions
                                : undefined
                              const hasDist = Boolean(distList && distList.length > 0)
                              const distKey = `${party.id}::${entry.id}`
                              const distOpen = Boolean(hasDist && expandedDropDistIds[distKey])
                              const toggleDropDist = (): void => {
                                setExpandedDropDistIds((current) => ({
                                  ...current,
                                  [distKey]: !current[distKey]
                                }))
                              }
                              const pendingCount = getPendingDistributionCount(distList)
                              const tradeSendAmount = computePartyDropTradeSendAmount(
                                entry.salePrice,
                                entry.feeRate,
                                entry.partySize
                              )
                              const rowContent = (
                                <>
                                  <div className="flex min-w-0 flex-1 items-center gap-2">
                                    <span className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900">
                                      {imgSrc ? (
                                        <img
                                          src={imgSrc}
                                          alt={entry.itemName}
                                          className="h-full w-full object-contain p-0.5"
                                        />
                                      ) : (
                                        <Package size={13} className="text-gray-400" />
                                      )}
                                    </span>
                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-center gap-1.5">
                                        <span className="truncate font-semibold text-gray-900 dark:text-white">
                                          {entry.itemName}
                                        </span>
                                        {entry.partySize > 1 && (
                                          <span className="shrink-0 rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-600 tabular-nums dark:bg-blue-950/40 dark:text-blue-300">
                                            {entry.partySize}인
                                          </span>
                                        )}
                                        {entry.splitExcluded && (
                                          <Badge
                                            variant="soft"
                                            tone="slate"
                                            size="sm"
                                            className="shrink-0"
                                          >
                                            분배 제외(독식)
                                          </Badge>
                                        )}
                                        {hasDist && distList && (
                                          <span
                                            className={cx(
                                              'inline-flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums',
                                              pendingCount > 0
                                                ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
                                                : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                                            )}
                                          >
                                            {distributionStatusLabel(distList)}
                                            {distOpen ? (
                                              <ChevronDown size={11} />
                                            ) : (
                                              <ChevronRight size={11} />
                                            )}
                                          </span>
                                        )}
                                      </div>
                                      <p className="truncate text-[10px] text-gray-400 tabular-nums dark:text-gray-500">
                                        {entry.recordedAt
                                          ? recordedAtLabel(entry.recordedAt)
                                          : entry.weekKey}
                                        {entry.memo ? ` · ${entry.memo}` : ''}
                                      </p>
                                    </div>
                                  </div>
                                  <span className="shrink-0 text-right font-bold tabular-nums">
                                    {storageLabel ? (
                                      <span className="text-[11px] font-semibold text-gray-400 dark:text-gray-500">
                                        {entry.storage === 'used' &&
                                        entry.salePrice &&
                                        entry.salePrice > 0
                                          ? `사용 · ${formatMeso(entry.salePrice)}`
                                          : storageLabel}
                                      </span>
                                    ) : (
                                      <span className="text-emerald-600 dark:text-emerald-300">
                                        +{formatMeso(entry.myShare)}
                                      </span>
                                    )}
                                  </span>
                                </>
                              )
                              return (
                                <div key={entry.id}>
                                  {hasDist ? (
                                    <button
                                      type="button"
                                      onClick={toggleDropDist}
                                      aria-expanded={distOpen}
                                      className="flex w-full items-center justify-between gap-2.5 px-3 py-2 text-left text-xs transition hover:bg-gray-50 dark:hover:bg-gray-800/70"
                                    >
                                      {rowContent}
                                    </button>
                                  ) : (
                                    <div className="flex items-center justify-between gap-2.5 px-3 py-2 text-xs">
                                      {rowContent}
                                    </div>
                                  )}
                                  {distOpen && distList && (
                                    <PartyDistributionChecklist
                                      distributions={distList}
                                      tradeSendAmount={tradeSendAmount}
                                      partySize={entry.partySize}
                                      salePrice={entry.salePrice}
                                      feeRate={entry.feeRate}
                                      myShare={entry.myShare}
                                      onToggleMember={(memberName) =>
                                        handleToggleDropDistribution(entry, memberName)
                                      }
                                      onToggleAll={(settled) =>
                                        handleSetAllDropDistributions(entry, settled)
                                      }
                                    />
                                  )}
                                </div>
                              )
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })}

          <PaginationBar
            page={pagination.page}
            totalPages={pagination.totalPages}
            onPageChange={setPage}
            ariaLabel="보스 파티 페이지"
          />
        </div>
      )}

      <NexonAttribution />
    </div>
  )
}
