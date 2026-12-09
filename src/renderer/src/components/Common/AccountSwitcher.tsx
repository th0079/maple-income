import React, { useEffect, useRef, useState } from 'react'
import { Check, Plus, Settings2 } from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import type { ProfileSummary } from '@shared/types'
import { nextProfileLabel, useProfileStore } from '../../stores/profileStore'
import { cx } from '../../design-system'
import AccountAvatar from './AccountAvatar'
import NewAccountForm from './NewAccountForm'

interface AccountSwitcherViewProps {
  profiles: ProfileSummary[]
  activeProfileId: string
  maxProfiles: number
  switchingTo: string | null
  /** "계정 관리"를 누르면 (설정 화면으로) */
  onManage: () => void
}

/** 계정 단추와 펼친 계정 메뉴 (요청은 useProfileStore로 보낸다) */
export function AccountSwitcherView({
  profiles,
  activeProfileId,
  maxProfiles,
  switchingTo,
  onManage
}: AccountSwitcherViewProps): React.JSX.Element | null {
  const [open, setOpen] = useState(false)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  // 사이드바는 세로로 스크롤되는 영역(overflow)이라 그 안에 absolute로 두면 사이드바 폭에서 잘린다.
  // 메뉴는 창 기준(fixed)으로 단추 오른쪽에 띄운다
  const [menuPosition, setMenuPosition] = useState<{ top: string; left: number } | null>(null)

  const toggleMenu = (): void => {
    const rect = buttonRef.current?.getBoundingClientRect()
    // 사이드바가 스크롤돼 단추가 제목 표시줄 밑으로 올라가도 메뉴는 제목 표시줄(창 끌기 영역) 아래에 둔다
    if (rect)
      setMenuPosition({ top: `max(${rect.top}px, var(--title-bar-height))`, left: rect.right + 8 })
    setOpen((prev) => !prev)
  }

  useEffect(() => {
    if (!open) return
    const close = (): void => {
      setOpen(false)
      setCreating(false)
      setError(null)
    }
    const onPointerDown = (event: MouseEvent): void => {
      if (!rootRef.current?.contains(event.target as Node)) close()
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') close()
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const activeIndex = Math.max(
    0,
    profiles.findIndex((profile) => profile.id === activeProfileId)
  )
  const active = profiles[activeIndex]
  if (!active) return null

  const switchTo = async (id: string): Promise<void> => {
    setError(null)
    const result = await useProfileStore.getState().switchProfile(id)
    if (!result.success) setError(result.error ?? '계정을 바꾸지 못했습니다.')
  }

  return (
    <div ref={rootRef} className="relative mb-3">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`계정: ${active.label} (계정 바꾸기)`}
        title={`${active.label} · 계정 바꾸기`}
        onClick={toggleMenu}
        className={cx(
          'flex flex-col items-center gap-0.5 rounded-xl p-1 transition',
          open ? 'bg-gray-100 dark:bg-gray-700' : 'hover:bg-gray-100 dark:hover:bg-gray-700'
        )}
      >
        <AccountAvatar label={active.label} index={activeIndex} size="lg" />
        {/* 계정 이름은 자르지 않고 2줄까지 (글자 수는 PROFILE_LABEL_MAX_LENGTH로 2줄 안에 들게 제한) */}
        <span
          data-account-label
          className="line-clamp-2 max-w-[44px] text-center text-[9px] font-semibold leading-tight break-all text-gray-500 dark:text-gray-400"
        >
          {active.label}
        </span>
      </button>

      {open && (
        <div
          role="menu"
          aria-label="계정"
          style={menuPosition ?? undefined}
          className="fixed z-50 w-64 rounded-xl border border-gray-200 bg-white p-2 shadow-xl dark:border-gray-700 dark:bg-gray-800"
        >
          <div className="mb-1 flex items-center justify-between px-1.5 text-[11px] font-semibold text-gray-400 dark:text-gray-500">
            <span>계정</span>
            <span>
              {profiles.length} / {maxProfiles}
            </span>
          </div>
          <div className="space-y-0.5">
            {profiles.map((profile, index) => {
              const isActive = profile.id === activeProfileId
              return (
                <button
                  key={profile.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={isActive}
                  disabled={!!switchingTo}
                  onClick={() => (isActive ? setOpen(false) : void switchTo(profile.id))}
                  className={cx(
                    'flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition disabled:opacity-60',
                    isActive
                      ? 'bg-blue-50 dark:bg-blue-500/10'
                      : 'hover:bg-gray-100 dark:hover:bg-gray-700'
                  )}
                >
                  <AccountAvatar label={profile.label} index={index} size="md" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-bold text-gray-800 dark:text-gray-100">
                      {profile.label}
                    </span>
                    <span className="block truncate text-[10px] text-gray-500 dark:text-gray-400">
                      캐릭터 {profile.characterCount}
                      {profile.mapleIdCount > 0 && ` · 메이플 ID ${profile.mapleIdCount}`}
                      {!profile.hasApiKey && ' · API 키 없음'}
                    </span>
                  </span>
                  {isActive && (
                    <Check size={14} className="shrink-0 text-blue-600 dark:text-blue-400" />
                  )}
                </button>
              )
            })}
          </div>

          <div className="mt-1.5 border-t border-gray-100 pt-1.5 dark:border-gray-700">
            {creating ? (
              <NewAccountForm
                defaultLabel={nextProfileLabel(profiles)}
                submitLabel="만들기"
                onCancel={() => setCreating(false)}
                onSubmit={async (label) => {
                  const result = await useProfileStore.getState().createProfile(label)
                  if (result.success && result.profile) await switchTo(result.profile.id)
                  return result
                }}
              />
            ) : (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={profiles.length >= maxProfiles || !!switchingTo}
                  title={
                    profiles.length >= maxProfiles
                      ? `계정은 최대 ${maxProfiles}개까지 만들 수 있습니다`
                      : undefined
                  }
                  onClick={() => setCreating(true)}
                  className="flex flex-1 items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold text-gray-600 transition hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50 dark:text-gray-300 dark:hover:bg-gray-700"
                >
                  <Plus size={14} />새 계정
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false)
                    onManage()
                  }}
                  className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold text-gray-600 transition hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700"
                >
                  <Settings2 size={14} />
                  계정 관리
                </button>
              </div>
            )}
            {error && <p className="mt-1 px-1.5 text-[11px] text-rose-500">{error}</p>}
          </div>
        </div>
      )}
    </div>
  )
}

/**
 * 사이드바 맨 위 계정 단추 — 누르면 계정 목록이 옆으로 열리고, 고르면 그 계정으로 바꾼다.
 * 새 계정은 이름만 정하면 만들고 바로 그 계정으로 바꾼다(빈 데이터로 시작해 설정에서 API 키를 넣는다).
 */
export default function AccountSwitcher({
  onManage
}: {
  onManage: () => void
}): React.JSX.Element | null {
  const { profiles, activeProfileId, maxProfiles, loaded, switchingTo } = useProfileStore(
    useShallow((state) => ({
      profiles: state.profiles,
      activeProfileId: state.activeProfileId,
      maxProfiles: state.maxProfiles,
      loaded: state.loaded,
      switchingTo: state.switchingTo
    }))
  )
  if (!loaded) return null
  return (
    <AccountSwitcherView
      profiles={profiles}
      activeProfileId={activeProfileId}
      maxProfiles={maxProfiles}
      switchingTo={switchingTo}
      onManage={onManage}
    />
  )
}
