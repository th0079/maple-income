import React, { useEffect, useState } from 'react'
import { Check, ChevronDown, Plus, RotateCcw, UserCog, Users, X } from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import {
  PROFILE_LABEL_MAX_LENGTH,
  type Character,
  type DeletedProfileSummary,
  type ProfileSummary
} from '@shared/types'
import { useCharacterStore } from '../../stores/characterStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { MapleIdList } from './MapleIdNames'
import { nextProfileLabel, useProfileStore } from '../../stores/profileStore'
import { Badge, Button, IconButton } from '../../design-system'
import AccountAvatar from '../Common/AccountAvatar'
import InlineDeleteConfirm from '../Common/InlineDeleteConfirm'
import NewAccountForm from '../Common/NewAccountForm'
import RowActions from '../Common/RowActions'

/** 계정 이름 바꾸기 (목록 행 안에서) */
function RenameField({
  profile,
  onDone
}: {
  profile: ProfileSummary
  onDone: () => void
}): React.JSX.Element {
  const [label, setLabel] = useState(profile.label)
  const [error, setError] = useState<string | null>(null)
  const submit = async (): Promise<void> => {
    const result = await useProfileStore.getState().renameProfile(profile.id, label)
    if (result.success) onDone()
    else setError(result.error ?? '이름을 바꾸지 못했습니다.')
  }
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
      className="min-w-0 flex-1"
    >
      <div className="flex items-center gap-1">
        <input
          autoFocus
          aria-label={`${profile.label} 새 이름`}
          value={label}
          maxLength={PROFILE_LABEL_MAX_LENGTH}
          onChange={(event) => setLabel(event.target.value)}
          onKeyDown={(event) => event.key === 'Escape' && onDone()}
          className="min-w-0 flex-1 rounded-lg border border-gray-300 bg-white px-2 py-1 text-xs text-gray-900 focus:border-blue-500 focus:outline-none dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100"
        />
        <IconButton type="submit" icon={Check} aria-label="이름 저장" title="저장" />
        <IconButton icon={X} aria-label="취소" title="취소" onClick={onDone} />
      </div>
      {error && <p className="mt-1 text-[11px] text-rose-500 dark:text-rose-400">{error}</p>}
    </form>
  )
}

interface AccountSettingsViewProps {
  profiles: ProfileSummary[]
  activeProfileId: string
  maxProfiles: number
  /** 바꾸는 중인 계정 id (바꾸기·만들기를 막는다) */
  switchingTo: string | null
  /** 지운 계정 (있을 때만 아래에 접힌 목록으로) */
  deletedProfiles?: DeletedProfileSummary[]
  /**
   * 사용 중인 계정의 지금 캐릭터·메이플 ID 이름 (펼친 목록이 바로 바뀌고 이름을 고칠 수 있게).
   * 없으면 계정 요약(다른 계정과 같은 값)을 쓴다
   */
  activeMapleIds?: {
    characters: readonly Character[]
    mapleIdNames: Readonly<Record<string, string>>
  }
}

/** 지운 날 (KST YYYY-MM-DD) */
function formatDeletedDate(iso: string): string {
  return new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })
}

/** 계정 목록과 조작 (요청은 useProfileStore로 보낸다) */
export function AccountSettingsView({
  profiles,
  activeProfileId,
  maxProfiles,
  switchingTo,
  deletedProfiles = [],
  activeMapleIds
}: AccountSettingsViewProps): React.JSX.Element {
  // 계정 줄을 누르면 그 계정의 메이플 ID가 펼쳐진다 (사용 중인 계정은 처음부터 펼쳐 둔다)
  const [expandedIds, setExpandedIds] = useState<ReadonlySet<string>>(
    () => new Set([activeProfileId])
  )
  const toggleExpanded = (id: string): void =>
    setExpandedIds((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [showDeleted, setShowDeleted] = useState(false)
  const [restoringId, setRestoringId] = useState<string | null>(null)
  /** 완전 삭제를 확인 중인 지운 계정 (확인 중에는 되살리기 단추를 숨긴다) */
  const [purgingId, setPurgingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const isFull = profiles.length >= maxProfiles

  const run = async (
    action: () => Promise<{ success: boolean; error?: string }>
  ): Promise<void> => {
    setError(null)
    const result = await action()
    if (!result.success) setError(result.error ?? '요청을 처리하지 못했습니다.')
  }

  return (
    // 설정 > 계정 탭의 통합 프로필 카드 아래쪽 (프로필 요약과 선으로 나눈다)
    <div className="border-t border-gray-200 p-5 dark:border-gray-700">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
          <Users size={16} className="text-blue-500" />
          계정
        </h3>
        <span className="text-xs text-gray-400 dark:text-gray-500">
          {profiles.length} / {maxProfiles}
        </span>
      </div>

      <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 dark:divide-gray-700/70 dark:border-gray-700">
        {profiles.map((profile, index) => {
          const isActive = profile.id === activeProfileId
          const canDelete = !profile.isDefault && !isActive
          const isRenaming = renamingId === profile.id
          const mapleIds =
            isActive && activeMapleIds
              ? activeMapleIds
              : { characters: profile.mapleIdCharacters, mapleIdNames: profile.mapleIdNames }
          // 메이플 ID를 아는 캐릭터가 있는 계정만 펼친다 (없으면 화살표 없이 같은 자리를 비워 둔다)
          const expandable = mapleIds.characters.some((character) => !!character.mapleIdGroup)
          const expanded = expandable && expandedIds.has(profile.id) && !isRenaming
          // 계정 이름·뱃지·요약 (펼칠 수 있으면 단추 안, 없으면 그냥 줄)
          const summary = (
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 truncate text-xs font-bold text-gray-800 dark:text-gray-100">
                <span className="truncate">{profile.label}</span>
                {/* 첫 번째 계정(기존 데이터)은 지울 수 없다 */}
                {profile.isDefault && (
                  <Badge variant="tint" tone="slate">
                    기본
                  </Badge>
                )}
                {isActive && (
                  <Badge variant="tint" tone="blue">
                    사용 중
                  </Badge>
                )}
              </p>
              <p className="mt-0.5 text-[11px] text-gray-500 dark:text-gray-400">
                캐릭터 {profile.characterCount}
                {/* 그 계정에 든 메이플 ID 수 (줄을 누르면 펼쳐 본다) */}
                {profile.mapleIdCount > 0 && ` · 메이플 ID ${profile.mapleIdCount}`} ·{' '}
                {profile.hasApiKey ? 'API 키 저장됨' : 'API 키 없음'}
              </p>
            </div>
          )
          return (
            <li key={profile.id} data-account-row={profile.id} className="px-3 py-2.5">
              <div className="flex items-center gap-3">
                {isRenaming ? (
                  <>
                    <span aria-hidden className="w-3.5 shrink-0" />
                    <AccountAvatar label={profile.label} index={index} size="md" />
                    <RenameField profile={profile} onDone={() => setRenamingId(null)} />
                  </>
                ) : expandable ? (
                  // 화살표는 줄 맨 왼쪽 고정 자리 (폴더 나무처럼) — 오른쪽 단추 수와 상관없이 같은 곳
                  <button
                    type="button"
                    aria-expanded={expanded}
                    aria-label={`${profile.label} 메이플 ID ${expanded ? '접기' : '펼치기'}`}
                    onClick={() => toggleExpanded(profile.id)}
                    data-account-toggle
                    className="-m-1 flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-lg p-1 text-left transition hover:bg-gray-50 dark:hover:bg-gray-700/40"
                  >
                    <ChevronDown
                      size={14}
                      className={`shrink-0 text-gray-400 transition-transform ${expanded ? '' : '-rotate-90'}`}
                    />
                    <AccountAvatar label={profile.label} index={index} size="md" />
                    {summary}
                  </button>
                ) : (
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span aria-hidden className="w-3.5 shrink-0" />
                    <AccountAvatar label={profile.label} index={index} size="md" />
                    {summary}
                  </div>
                )}
                {!isRenaming && (
                  <div className="flex shrink-0 items-center gap-1.5">
                    {!isActive && (
                      <Button
                        variant="outline"
                        tone="blue"
                        size="xs"
                        weight="normal"
                        disabled={!!switchingTo}
                        onClick={() =>
                          void run(() => useProfileStore.getState().switchProfile(profile.id))
                        }
                      >
                        바꾸기
                      </Button>
                    )}
                    {/* 이름 바꾸기·삭제 (지울 수 없는 계정은 이름 바꾸기만) */}
                    <RowActions
                      editLabel={`${profile.label} 이름 바꾸기`}
                      editTitle="이름 바꾸기"
                      onEdit={() => setRenamingId(profile.id)}
                      confirmingDelete={deletingId === profile.id}
                      onRequestDelete={canDelete ? () => setDeletingId(profile.id) : undefined}
                      onCancelDelete={() => setDeletingId(null)}
                      onConfirmDelete={() => {
                        setDeletingId(null)
                        void run(() => useProfileStore.getState().deleteProfile(profile.id))
                      }}
                    />
                  </div>
                )}
              </div>
              {/* 펼친 계정의 메이플 ID (이름은 사용 중인 계정에서만 고친다) */}
              {expanded && (
                // 계정 아이콘 아래로 내린 세로 줄에 매단다 (화살표 14px + 간격 12px + 아이콘 반 16px)
                <div
                  data-account-maple-ids={profile.id}
                  className="mt-1.5 ml-[41px] border-l-2 border-gray-200 pl-4 dark:border-gray-700"
                >
                  <MapleIdList
                    characters={mapleIds.characters}
                    mapleIdNames={mapleIds.mapleIdNames}
                    editable={isActive}
                  />
                </div>
              )}
            </li>
          )
        })}
      </ul>

      <div className="mt-3">
        {creating ? (
          <NewAccountForm
            defaultLabel={nextProfileLabel(profiles)}
            submitLabel="만들고 바꾸기"
            onCancel={() => setCreating(false)}
            onSubmit={async (label) => {
              const result = await useProfileStore.getState().createProfile(label)
              if (result.success && result.profile) {
                const switched = await useProfileStore.getState().switchProfile(result.profile.id)
                if (!switched.success) setError(switched.error ?? '계정을 바꾸지 못했습니다.')
              }
              return result
            }}
          />
        ) : (
          <Button
            variant="outline"
            size="sm"
            weight="normal"
            icon={Plus}
            iconSize={13}
            disabled={isFull || !!switchingTo}
            onClick={() => setCreating(true)}
          >
            새 계정
          </Button>
        )}
        {error && <p className="mt-2 text-[11px] text-rose-500 dark:text-rose-400">{error}</p>}
      </div>

      {deletedProfiles.length > 0 && (
        <div data-deleted-profiles className="mt-4">
          <button
            type="button"
            aria-expanded={showDeleted}
            onClick={() => setShowDeleted((open) => !open)}
            className="flex items-center gap-1 text-xs font-semibold text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
          >
            <ChevronDown
              size={14}
              className={showDeleted ? 'transition-transform' : '-rotate-90 transition-transform'}
            />
            지운 계정 {deletedProfiles.length}
          </button>
          {showDeleted && (
            <ul className="mt-2 divide-y divide-gray-100 rounded-xl border border-dashed border-gray-200 dark:divide-gray-700/70 dark:border-gray-700">
              {deletedProfiles.map((deleted) => (
                <li
                  key={deleted.backupId}
                  data-deleted-profile={deleted.backupId}
                  className="flex items-center gap-3 px-3 py-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-gray-500 dark:text-gray-400">
                      {deleted.label ?? '이름 없음'}
                    </p>
                    <p className="mt-0.5 text-[11px] text-gray-400 dark:text-gray-500">
                      캐릭터 {deleted.characterCount} ·{' '}
                      {deleted.hasApiKey ? 'API 키 저장됨' : 'API 키 없음'} · 지운 날{' '}
                      {formatDeletedDate(deleted.deletedAt)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {purgingId !== deleted.backupId && (
                      <Button
                        variant="outline"
                        tone="blue"
                        size="xs"
                        weight="normal"
                        icon={RotateCcw}
                        iconSize={12}
                        disabled={isFull || restoringId !== null}
                        title={isFull ? `계정 ${profiles.length} / ${maxProfiles}` : undefined}
                        onClick={() => {
                          setRestoringId(deleted.backupId)
                          void run(() =>
                            useProfileStore.getState().restoreDeletedProfile(deleted.backupId)
                          ).finally(() => setRestoringId(null))
                        }}
                      >
                        되살리기
                      </Button>
                    )}
                    <InlineDeleteConfirm
                      label="완전 삭제"
                      confirming={purgingId === deleted.backupId}
                      onRequestConfirm={() => setPurgingId(deleted.backupId)}
                      onCancel={() => setPurgingId(null)}
                      onConfirm={() => {
                        setPurgingId(null)
                        void run(() =>
                          useProfileStore.getState().purgeDeletedProfile(deleted.backupId)
                        )
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}

/**
 * 계정별 설정(API 키·데이터 백업) 카드의 제목 — 아래 설정이 어느 계정 것인지 알린다
 */
export function CurrentAccountHeading(): React.JSX.Element {
  const { profiles, activeProfileId } = useProfileStore(
    useShallow((state) => ({ profiles: state.profiles, activeProfileId: state.activeProfileId }))
  )
  const index = profiles.findIndex((profile) => profile.id === activeProfileId)
  const active = profiles[index]
  return (
    <div className="px-5 py-4">
      <h3 className="flex min-w-0 items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
        {active ? (
          <AccountAvatar label={active.label} index={index} size="sm" />
        ) : (
          <UserCog size={16} className="shrink-0 text-blue-500" />
        )}
        <span className="truncate">{active ? `${active.label} 계정 설정` : '계정 설정'}</span>
      </h3>
    </div>
  )
}

/**
 * 설정 > 계정: 계정마다 캐릭터·보스·가계부·드롭·수익 기록·목표 자산·API 키를 따로 저장한다(최대 5개).
 * 바꾸기·만들기·이름 바꾸기·지우기. 첫 번째 계정(기존 데이터)과 지금 쓰는 계정은 지울 수 없다.
 */
export default function AccountSettings(): React.JSX.Element | null {
  const { profiles, activeProfileId, maxProfiles, loaded, switchingTo, deletedProfiles } =
    useProfileStore(
      useShallow((state) => ({
        profiles: state.profiles,
        activeProfileId: state.activeProfileId,
        maxProfiles: state.maxProfiles,
        loaded: state.loaded,
        switchingTo: state.switchingTo,
        deletedProfiles: state.deletedProfiles
      }))
    )

  // 캐릭터 수·API 키 여부가 바뀌었을 수 있어 설정 화면을 열 때 다시 읽는다 (지운 계정 목록도)
  useEffect(() => {
    void useProfileStore.getState().load()
    useProfileStore
      .getState()
      .loadDeleted()
      .catch((error) => console.error('[AccountSettings] 지운 계정 목록을 읽지 못했습니다:', error))
  }, [])

  // 사용 중인 계정의 메이플 ID는 지금 캐릭터·설정으로 (이름을 고치면 바로 바뀐다)
  const characters = useCharacterStore((state) => state.characters)
  const mapleIdNames = useSettingsStore((state) => state.mapleIdNames)

  if (!loaded) return null
  return (
    <AccountSettingsView
      profiles={profiles}
      activeProfileId={activeProfileId}
      maxProfiles={maxProfiles}
      switchingTo={switchingTo}
      deletedProfiles={deletedProfiles}
      activeMapleIds={{ characters, mapleIdNames }}
    />
  )
}
