import React, { useState, useEffect, useMemo, useCallback } from 'react'
import NexonAttribution from '../Common/NexonAttribution'
import { useCharacterStore } from '../../stores/characterStore'
import { notifySuccess } from '../../stores/noticeStore'
import { useSettingsStore } from '../../stores/settingsStore'
import {
  AlertCircle,
  Check,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  User,
  UserPlus,
  X
} from 'lucide-react'
import type { AccountCharacterItem, Character } from '@shared/types'
import { nexonApi } from '../../services/bridge'
import { Button, IconButton } from '../../design-system'
import WorldIcon from '../Common/WorldIcon'
import { loadAccountCharacterBasics, type AccountCharacterBasic } from './accountCharacterBasics'
import { findOwnMapleIdGroup } from '../../utils/characterLookup'
import { userErrorMessage } from '../../utils/ipcErrorMessage'

interface Preview {
  ocid: string
  character_name: string
  world_name: string
  character_class: string
  character_level: number
  character_image: string
  character_guild_name?: string
}

type TabType = 'quick' | 'direct'

/** 계정 캐릭터와 같은 등록 캐릭터인지 (ocid 또는 이름으로 판정) */
function isSameCharacter(saved: Character, char: AccountCharacterItem): boolean {
  return (
    (Boolean(saved.ocid) && saved.ocid === char.ocid) ||
    saved.name.trim().toLowerCase() === char.character_name.trim().toLowerCase()
  )
}

interface AddCharacterModalProps {
  onClose: () => void
  initialTab?: TabType
  /** 테스트용: API 키 저장 여부 (없으면 설정 스토어 값) */
  hasApiKey?: boolean
}

export default function AddCharacterModal({
  onClose,
  initialTab,
  hasApiKey: propHasApiKey
}: AddCharacterModalProps): React.JSX.Element {
  const characters = useCharacterStore((state) => state.characters)
  const addCharacter = useCharacterStore((state) => state.addCharacter)
  const storeHasApiKey = useSettingsStore((state) => state.hasApiKey)
  const hasApiKey = propHasApiKey ?? storeHasApiKey

  const [activeTab, setActiveTab] = useState<TabType>(
    initialTab ?? (hasApiKey ? 'quick' : 'direct')
  )

  // ── 1. 계정 내 260Lv+ 캐릭터 목록 상태 ────────────────────────

  const [accountCharacters, setAccountCharacters] = useState<AccountCharacterItem[]>([])
  const [isAccountLoading, setIsAccountLoading] = useState<boolean>(false)
  const [accountError, setAccountError] = useState<string>('')
  const [registeringMap, setRegisteringMap] = useState<Record<string, boolean>>({})
  const [isBatchRegistering, setIsBatchRegistering] = useState<boolean>(false)
  // ocid별 이미지·길드 (키가 없으면 아직 받는 중, null이면 받지 못함)
  const [basicMap, setBasicMap] = useState<Record<string, AccountCharacterBasic | null>>({})

  // ── 2. 직접 검색 상태 ───────────────────────────────────────
  const [name, setName] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [preview, setPreview] = useState<Preview | null>(null)
  // 검색한 캐릭터의 메이플 ID 묶음 — null이면 API 키 계정 캐릭터가 아니라 등록하지 않는다
  const [previewMapleIdGroup, setPreviewMapleIdGroup] = useState<string | null>(null)
  const [mergedNotice, setMergedNotice] = useState('')

  // 계정 캐릭터 목록 로드 함수
  const loadAccountCharacters = useCallback(async (): Promise<void> => {
    if (!hasApiKey) return
    setIsAccountLoading(true)
    setAccountError('')
    try {
      const list = await nexonApi.getAccountCharacters()
      setAccountCharacters(list ?? [])
    } catch (err: unknown) {
      console.error('[AddCharacterModal] Failed to fetch account characters:', err)
      setAccountError(userErrorMessage(err, '계정 내 캐릭터 목록을 불러오지 못했습니다.'))
    } finally {
      setIsAccountLoading(false)
    }
  }, [hasApiKey])

  // 모달 오픈 시 API 키가 있으면 계정 캐릭터 자동 조회
  useEffect(() => {
    if (hasApiKey) {
      loadAccountCharacters()
    }
  }, [hasApiKey, loadAccountCharacters])

  // 그리드 카드 이미지: 이미 등록해 이미지가 있는 캐릭터는 그 이미지를 쓰고, 나머지만 기본 정보를 받는다
  useEffect(() => {
    if (accountCharacters.length === 0) return
    let cancelled = false
    const saved = useCharacterStore.getState().characters
    const pending = accountCharacters
      .filter((char) => !saved.some((c) => c.avatarUrl && isSameCharacter(c, char)))
      .map((char) => char.ocid)
    void loadAccountCharacterBasics(
      pending,
      (ocid) => nexonApi.getCharacterBasic(ocid),
      (ocid, basic) => setBasicMap((prev) => ({ ...prev, [ocid]: basic })),
      { isCancelled: () => cancelled }
    )
    return () => {
      cancelled = true
    }
  }, [accountCharacters])

  // 특정 캐릭터가 이미 등록되었는지 판정
  const isRegistered = useCallback(
    (char: AccountCharacterItem): boolean => characters.some((c) => isSameCharacter(c, char)),
    [characters]
  )

  // 미등록 캐릭터 개수 계산
  const unregisteredCount = useMemo(() => {
    return accountCharacters.filter((c) => !isRegistered(c)).length
  }, [accountCharacters, isRegistered])

  // 단일 캐릭터 빠른 등록
  const handleQuickAdd = async (
    char: AccountCharacterItem,
    { notify = true }: { notify?: boolean } = {}
  ): Promise<boolean> => {
    setRegisteringMap((prev) => ({ ...prev, [char.ocid]: true }))
    try {
      // 그리드에서 이미 받은 이미지·길드가 있으면 다시 조회하지 않는다
      const known = basicMap[char.ocid]
      let avatarUrl: string | null = known?.image ?? null
      let guildName: string | null = known?.guildName ?? null

      if (!avatarUrl) {
        try {
          const lookup = await nexonApi.lookupCharacter(char.character_name)
          avatarUrl = lookup.character_image || null
          guildName = lookup.character_guild_name || null
        } catch {
          // lookup 실패 시 기본값으로 저장
        }
      }

      // 계정 목록의 캐릭터라 메이플 ID를 바로 붙인다 (못 받으면 다음 새로고침 때 붙는다)
      const mapleIdGroup = await findOwnMapleIdGroup(char.ocid).catch(() => null)
      const newChar: Omit<Character, 'id' | 'bosses'> = {
        name: char.character_name,
        ocid: char.ocid,
        worldName: char.world_name,
        className: char.character_class,
        level: char.character_level,
        avatarUrl,
        guildName,
        ...(mapleIdGroup && { mapleIdGroup })
      }

      addCharacter(newChar)
      if (notify) notifySuccess(`${newChar.name} 캐릭터 추가`)
      return true
    } catch (err) {
      console.error('[AddCharacterModal] Quick add error:', err)
      return false
    } finally {
      setRegisteringMap((prev) => ({ ...prev, [char.ocid]: false }))
    }
  }

  // 미등록 캐릭터 전체 일괄 등록
  const handleBatchAdd = async (): Promise<void> => {
    const unregistered = accountCharacters.filter((c) => !isRegistered(c))
    if (unregistered.length === 0) return

    setIsBatchRegistering(true)
    let added = 0
    try {
      // 한 명씩 알리지 않고 끝나면 한 번만 알린다
      for (const char of unregistered) {
        if (await handleQuickAdd(char, { notify: false })) added += 1
      }
    } finally {
      setIsBatchRegistering(false)
      if (added > 0) notifySuccess(`캐릭터 ${added}명 추가`)
    }
  }

  // 직접 검색 실행
  async function handleSearch(): Promise<void> {
    if (!name.trim()) return
    setLoading(true)
    setError('')
    setMergedNotice('')
    setPreview(null)
    setPreviewMapleIdGroup(null)
    try {
      const result = (await nexonApi.lookupCharacter(name.trim())) as unknown as Preview
      // 다른 넥슨 계정 캐릭터는 스케줄러·메이플 ID를 받을 수 없어 등록하지 않는다
      const mapleIdGroup = await findOwnMapleIdGroup(result.ocid)
      setPreview(result)
      setPreviewMapleIdGroup(mapleIdGroup)
    } catch (e: unknown) {
      setError(
        userErrorMessage(e, '캐릭터 정보를 불러오지 못했습니다.', {
          notFound: '캐릭터를 찾을 수 없습니다.'
        })
      )
    } finally {
      setLoading(false)
    }
  }

  const isUnderLevel = preview ? preview.character_level < 260 : false
  const isOtherAccount = preview !== null && previewMapleIdGroup === null

  function handleAdd(): void {
    if (!preview || preview.character_level < 260 || !previewMapleIdGroup) return
    const char: Omit<Character, 'id' | 'bosses'> = {
      name: preview.character_name,
      ocid: preview.ocid,
      worldName: preview.world_name,
      className: preview.character_class,
      level: preview.character_level,
      avatarUrl: preview.character_image,
      guildName: preview.character_guild_name ?? null,
      mapleIdGroup: previewMapleIdGroup
    }
    const result = addCharacter(char)
    if (result.status === 'merged') {
      setMergedNotice(
        result.previousName && result.previousName !== char.name
          ? `이미 등록된 캐릭터입니다. ${result.previousName} → ${char.name}으로 갱신했고 기존 기록은 그대로 유지됩니다.`
          : '이미 등록된 캐릭터입니다. 최신 정보로 갱신했고 기존 기록은 그대로 유지됩니다.'
      )
      return
    }
    notifySuccess(`${char.name} 캐릭터 추가`)
    onClose()
  }

  return (
    <div
      className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full max-w-3xl 2xl:max-w-5xl flex flex-col overflow-hidden border border-gray-200 dark:border-gray-700 max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 모달 헤더 */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-gray-700/80 bg-gray-50/50 dark:bg-gray-800/50">
          <h3 className="text-base font-bold flex items-center gap-2 text-gray-900 dark:text-gray-100">
            <UserPlus size={18} className="text-blue-500" />
            캐릭터 추가
          </h3>
          <IconButton
            icon={X}
            tone="neutral"
            size="xs"
            iconSize={16}
            aria-label="닫기"
            onClick={onClose}
          />
        </div>

        {/* 탭 네비게이션 */}
        <div className="flex border-b border-gray-200 dark:border-gray-700 px-6 bg-gray-50/30 dark:bg-gray-800/20">
          <button
            type="button"
            onClick={() => setActiveTab('quick')}
            className={`flex items-center gap-2 py-3 px-3 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'quick'
                ? 'border-blue-500 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
            }`}
          >
            <Sparkles size={14} className={activeTab === 'quick' ? 'text-blue-500' : ''} />
            계정 내 캐릭터 빠른 등록
            {accountCharacters.length > 0 && (
              <span className="rounded-full bg-blue-100 dark:bg-blue-900/50 text-blue-600 dark:text-blue-300 px-2 py-0.2 text-[10.5px] font-bold">
                {accountCharacters.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('direct')}
            className={`flex items-center gap-2 py-3 px-3 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'direct'
                ? 'border-blue-500 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
            }`}
          >
            <Search size={14} />
            직접 검색
          </button>
        </div>

        {/* 탭 컨텐츠 영역 */}
        <div className="p-6 flex-1 overflow-y-auto">
          {activeTab === 'quick' && (
            <div>
              {!hasApiKey ? (
                <div className="text-center py-10 px-4">
                  <AlertCircle size={36} className="mx-auto text-amber-500/80 mb-3" />
                  <p className="text-sm font-semibold text-gray-800 dark:text-gray-200">
                    넥슨 API 키가 설정되지 않았습니다
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-sm mx-auto leading-relaxed">
                    설정 메뉴에서 넥슨 Open API Key를 등록하시면 계정 내 260레벨 이상 캐릭터들을
                    자동으로 불러와 한 번에 등록하실 수 있습니다.
                  </p>
                  <Button
                    variant="outline"
                    tone="blue"
                    size="sm"
                    className="mt-4"
                    onClick={() => setActiveTab('direct')}
                  >
                    캐릭터 이름으로 직접 검색하기
                  </Button>
                </div>
              ) : isAccountLoading ? (
                <div className="text-center py-12">
                  <Loader2 size={28} className="animate-spin mx-auto text-blue-500 mb-3" />
                  <p className="text-xs text-gray-600 dark:text-gray-400 font-medium">
                    계정 내 260레벨 이상 캐릭터를 불러오는 중입니다...
                  </p>
                </div>
              ) : accountError ? (
                <div className="text-center py-10 px-4">
                  <AlertCircle size={32} className="mx-auto text-red-500 mb-2" />
                  <p className="text-xs text-red-600 dark:text-red-400 font-medium mb-3">
                    {accountError}
                  </p>
                  <Button
                    variant="outline"
                    size="xs"
                    icon={RefreshCw}
                    onClick={loadAccountCharacters}
                  >
                    다시 시도
                  </Button>
                </div>
              ) : accountCharacters.length === 0 ? (
                <div className="text-center py-12 text-gray-500 dark:text-gray-400">
                  <p className="text-sm font-medium">계정 내에 260레벨 이상 캐릭터가 없습니다.</p>
                  <p className="text-xs mt-1 text-gray-400">
                    직접 검색 탭에서 원하는 캐릭터를 찾아 추가하실 수 있습니다.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {/* 상단 현황 및 일괄 등록 바 */}
                  <div className="flex items-center justify-between bg-blue-50/60 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/40 rounded-xl px-4 py-2.5">
                    <div className="text-xs text-gray-700 dark:text-gray-300">
                      <span>계정 내 260Lv+ 캐릭터 </span>
                      <strong className="text-blue-600 dark:text-blue-400 font-bold">
                        {accountCharacters.length}명
                      </strong>
                      <span className="text-gray-400 dark:text-gray-500 ml-1.5">
                        (미등록 {unregisteredCount}명)
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <IconButton
                        icon={RefreshCw}
                        tone="neutral"
                        size="xs"
                        iconSize={13}
                        aria-label="새로고침"
                        onClick={loadAccountCharacters}
                        disabled={isAccountLoading || isBatchRegistering}
                      />
                      {unregisteredCount > 1 && (
                        <Button
                          variant="glow"
                          tone="blue"
                          size="xs"
                          weight="bold"
                          onClick={handleBatchAdd}
                          disabled={isBatchRegistering}
                        >
                          {isBatchRegistering ? (
                            <Loader2 size={12} className="animate-spin" />
                          ) : (
                            <UserPlus size={12} />
                          )}
                          미등록 전체 등록 ({unregisteredCount})
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* 260Lv+ 캐릭터 그리드 */}
                  <div className="max-h-[26rem] overflow-y-auto pr-1">
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 2xl:grid-cols-6 gap-3">
                      {accountCharacters.map((char) => {
                        const savedCharacter = characters.find((c) => isSameCharacter(c, char))
                        const registered = Boolean(savedCharacter)
                        const isRegistering = registeringMap[char.ocid] || false
                        const fetched = basicMap[char.ocid]
                        const image = savedCharacter?.avatarUrl || fetched?.image || null
                        const isImageLoading = !image && fetched === undefined

                        return (
                          <div
                            key={char.ocid}
                            className={`flex flex-col overflow-hidden rounded-xl border transition-colors ${
                              registered
                                ? 'border-gray-200 dark:border-gray-700/60 bg-gray-50/60 dark:bg-gray-800/40 opacity-80'
                                : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:border-blue-300 dark:hover:border-blue-700/60 shadow-xs'
                            }`}
                          >
                            {/* 캐릭터 이미지 */}
                            <div className="relative h-28 overflow-hidden bg-gray-50 dark:bg-gray-700/50 flex items-center justify-center">
                              {image ? (
                                <img
                                  src={image}
                                  alt={char.character_name}
                                  draggable={false}
                                  className="h-full w-full object-contain scale-[2.2] origin-center translate-y-1"
                                  onError={(e) => (e.currentTarget.style.display = 'none')}
                                />
                              ) : isImageLoading ? (
                                <Loader2
                                  size={18}
                                  className="animate-spin text-gray-300 dark:text-gray-600"
                                />
                              ) : (
                                <User size={32} className="text-gray-300 dark:text-gray-600" />
                              )}
                            </div>

                            {/* 이름·레벨·월드·직업 */}
                            <div className="flex flex-1 flex-col gap-2 p-2.5">
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className="font-bold text-sm text-gray-900 dark:text-gray-100 truncate">
                                    {char.character_name}
                                  </span>
                                  <span className="shrink-0 rounded bg-blue-100/70 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 font-mono text-[10.5px] font-bold px-1 py-0.2">
                                    Lv.{char.character_level}
                                  </span>
                                </div>
                                <p className="flex items-center gap-1 text-[11px] text-gray-500 dark:text-gray-400 mt-0.5 min-w-0">
                                  <WorldIcon worldName={char.world_name} size={12} />
                                  <span className="truncate">
                                    {char.world_name} · {char.character_class}
                                  </span>
                                </p>
                              </div>

                              {registered ? (
                                <span className="mt-auto flex items-center justify-center gap-1 rounded-lg border border-emerald-200 dark:border-emerald-800/50 bg-emerald-50 dark:bg-emerald-950/40 py-1 text-[11.5px] font-semibold text-emerald-600 dark:text-emerald-400">
                                  <Check size={12} />
                                  등록됨
                                </span>
                              ) : (
                                <Button
                                  size="xs"
                                  tone="blue"
                                  variant="outline"
                                  fullWidth
                                  className="mt-auto"
                                  onClick={() => handleQuickAdd(char)}
                                  disabled={isRegistering || isBatchRegistering}
                                >
                                  {isRegistering ? (
                                    <Loader2 size={12} className="animate-spin" />
                                  ) : (
                                    <UserPlus size={12} />
                                  )}
                                  등록
                                </Button>
                              )}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'direct' && (
            <div>
              <div className="flex gap-2 mb-4">
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                  placeholder="캐릭터명 입력"
                  className="flex-1 border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500"
                  autoFocus
                />
                <Button
                  size="lg"
                  weight="normal"
                  onClick={handleSearch}
                  disabled={loading || !name.trim()}
                >
                  {loading ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
                  검색
                </Button>
              </div>

              {mergedNotice && (
                <p className="text-sm text-blue-600 dark:text-blue-300 mb-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-100 dark:border-blue-800/50 px-3 py-2 rounded-lg">
                  {mergedNotice}
                </p>
              )}

              {error && (
                <p className="text-sm text-red-500 dark:text-red-400 mb-3 bg-red-50 dark:bg-red-900/20 border border-red-100 dark:border-red-800/50 px-3 py-2 rounded-lg">
                  {error}
                </p>
              )}

              {preview && (
                <div
                  className={`flex items-center gap-4 border rounded-xl p-4 mb-4 ${
                    isUnderLevel
                      ? 'border-red-200 dark:border-red-900/60 bg-red-50/50 dark:bg-red-950/20'
                      : 'border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-700/50'
                  }`}
                >
                  {preview.character_image && (
                    <div className="w-24 h-24 flex-shrink-0 overflow-hidden flex items-center justify-center">
                      <img
                        src={preview.character_image}
                        alt={preview.character_name}
                        className="w-full h-full object-contain scale-[2.5] origin-center"
                      />
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-bold text-xl dark:text-gray-100 truncate">
                        {preview.character_name}
                      </p>
                      {isUnderLevel && (
                        <span className="shrink-0 rounded-full bg-red-100 dark:bg-red-900/50 px-2 py-0.5 text-xs font-semibold text-red-600 dark:text-red-300">
                          Lv.260 미만
                        </span>
                      )}
                    </div>
                    <p className="flex items-center gap-1.5 text-sm text-gray-500 dark:text-gray-400 min-w-0">
                      <WorldIcon worldName={preview.world_name} size={14} />
                      <span className="truncate">
                        {preview.world_name} · {preview.character_class}
                      </span>
                    </p>
                    <p
                      className={`text-sm font-semibold mt-0.5 ${
                        isUnderLevel
                          ? 'text-red-500 dark:text-red-400'
                          : 'text-gray-500 dark:text-gray-400'
                      }`}
                    >
                      Lv. {preview.character_level}
                    </p>
                    {preview.character_guild_name && (
                      <p className="text-sm text-gray-600 dark:text-gray-300 mt-1 truncate">
                        {preview.character_guild_name}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {preview && isUnderLevel && (
                <p className="text-sm text-red-500 dark:text-red-400 mb-4 bg-red-50 dark:bg-red-900/20 border border-red-100 dark:border-red-800/50 px-3 py-2 rounded-lg">
                  260레벨 미만 캐릭터는 등록할 수 없습니다. (현재: Lv.{preview.character_level})
                </p>
              )}

              {preview && isOtherAccount && (
                <p
                  data-add-character-other-account
                  className="text-sm text-red-500 dark:text-red-400 mb-4 bg-red-50 dark:bg-red-900/20 border border-red-100 dark:border-red-800/50 px-3 py-2 rounded-lg"
                >
                  API 키 계정의 캐릭터만 등록할 수 있습니다.
                </p>
              )}
            </div>
          )}
          {/* 조회한 넥슨 캐릭터 이미지·레벨을 보여 줄 때 출처를 표기한다 */}
          {((activeTab === 'quick' && accountCharacters.length > 0) ||
            (activeTab === 'direct' && preview)) && <NexonAttribution />}
        </div>

        {/* 푸터 버튼 */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-gray-100 dark:border-gray-700/80 bg-gray-50/50 dark:bg-gray-800/50">
          <Button variant="ghost" size="md" weight="normal" onClick={onClose}>
            닫기
          </Button>

          {activeTab === 'direct' && preview && (
            <Button
              tone="green"
              size="md"
              weight="normal"
              icon={UserPlus}
              iconSize={14}
              onClick={handleAdd}
              disabled={isUnderLevel || isOtherAccount}
            >
              추가
            </Button>
          )}

          {activeTab === 'quick' && unregisteredCount === 0 && accountCharacters.length > 0 && (
            <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1">
              <Check size={14} /> 계정 내 모든 260Lv+ 캐릭터가 등록되었습니다.
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
