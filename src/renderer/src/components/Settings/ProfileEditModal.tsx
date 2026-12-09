import React, { useEffect, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { Camera, ImagePlus, Loader2, Trash2, User, UserPen, X } from 'lucide-react'
import { useSettingsStore, type UserProfilePatch } from '../../stores/settingsStore'
import { useAuthStore } from '../../stores/authStore'
import { useAvatarPicker } from '../../hooks/useAvatarPicker'
import { AVATAR_SIZE } from '../../utils/avatar'
import { Button, IconButton } from '../../design-system'
import {
  NICKNAME_MAX_WIDTH,
  getNicknameWidth,
  resolveDisplayName,
  truncateNickname
} from '../../utils/nickname'

/**
 * 프로필 설정창
 * - 이미지와 닉네임은 이 창 안에서만 바꿔 두고, [저장]을 누르면 바뀐 항목만 한 번에 저장한다
 * - 닫기·취소·Esc는 저장하지 않고 닫는다 (바깥 클릭으로는 닫히지 않아 편집 중인 내용을 실수로 잃지 않는다)
 */
export default function ProfileEditModal({ onClose }: { onClose: () => void }): React.JSX.Element {
  const { userNickname, userAvatar, setUserProfile } = useSettingsStore(
    useShallow((state) => ({
      userNickname: state.userNickname,
      userAvatar: state.userAvatar,
      setUserProfile: state.setUserProfile
    }))
  )
  const accountEmail = useAuthStore((state) =>
    state.isAuthenticated ? (state.user?.email ?? null) : null
  )

  const [nicknameInput, setNicknameInput] = useState(userNickname)
  const [draftAvatar, setDraftAvatar] = useState(userAvatar)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  // 자르기 창에서 영역을 고르면 미리보기(초안)에만 반영하고, 저장은 [저장]에서 한다
  const {
    openPicker,
    isReading: avatarBusy,
    isCropping,
    pickerElements
  } = useAvatarPicker({ onPicked: setDraftAvatar, onError: setError })

  const nextNickname = truncateNickname(nicknameInput.trim())
  const isDirty = nextNickname !== userNickname || draftAvatar !== userAvatar
  const fallbackName = resolveDisplayName('', accountEmail)

  useEffect(() => {
    // 자르기 창이 열려 있으면 Esc는 자르기 창만 닫는다 (AvatarCropModal이 직접 처리)
    if (isCropping) return
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && !saving) onClose()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isCropping, saving, onClose])

  function pickAvatar(): void {
    setError('')
    openPicker()
  }

  async function handleSave(): Promise<void> {
    // Enter로 저장할 때도 [저장] 버튼과 같은 조건을 지킨다 (이미지를 읽는 중에는 저장하지 않음)
    if (!isDirty || saving || avatarBusy) return

    const patch: UserProfilePatch = {}
    if (nextNickname !== userNickname) patch.userNickname = nextNickname
    if (draftAvatar !== userAvatar) patch.userAvatar = draftAvatar

    setSaving(true)
    setError('')
    try {
      await setUserProfile(patch)
      onClose()
    } catch (err) {
      console.error('[프로필 저장]', err)
      setError('프로필을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.')
      setSaving(false)
    }
  }

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm transition-opacity duration-200 starting:opacity-0">
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="profile-edit-title"
          className="w-full max-w-sm overflow-hidden rounded-2xl border border-slate-700/70 bg-slate-900/95 text-slate-100 shadow-2xl transition duration-200 scale-100 starting:scale-95 starting:opacity-0"
        >
          {/* 헤더 */}
          <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
            <div>
              <h3
                id="profile-edit-title"
                className="flex items-center gap-2 text-sm font-bold text-slate-100"
              >
                <UserPen size={16} className="text-cyan-400" />
                프로필 설정
              </h3>
              <p className="mt-0.5 text-[11px] text-slate-400">
                대시보드에 표시될 프로필 이미지와 닉네임을 정합니다.
              </p>
            </div>
            <IconButton
              icon={X}
              tone="dark"
              size="xs"
              iconSize={16}
              aria-label="닫기"
              onClick={onClose}
              disabled={saving}
            />
          </div>

          <div className="space-y-5 px-5 py-5">
            {/* 프로필 이미지 */}
            <div className="flex flex-col items-center gap-3">
              <button
                type="button"
                onClick={pickAvatar}
                disabled={avatarBusy || saving}
                className="group relative flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border-2 border-slate-700 bg-slate-800 text-slate-500 shadow-lg transition cursor-pointer hover:border-cyan-500/60 disabled:cursor-not-allowed disabled:opacity-60"
                aria-label="프로필 이미지 선택"
              >
                {draftAvatar ? (
                  <img src={draftAvatar} alt="" className="h-full w-full object-cover" />
                ) : (
                  <User size={40} />
                )}
                <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-black/55 text-[11px] font-semibold text-white opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                  <Camera size={18} />
                  {draftAvatar ? '변경' : '선택'}
                </span>
              </button>

              <div className="flex gap-2">
                <Button
                  variant="outline"
                  tone="dark"
                  size="sm"
                  icon={ImagePlus}
                  onClick={pickAvatar}
                  disabled={avatarBusy || saving}
                >
                  {avatarBusy ? '처리 중...' : '이미지 선택'}
                </Button>
                {draftAvatar && (
                  <Button
                    variant="ghost"
                    tone="darkDanger"
                    size="sm"
                    icon={Trash2}
                    onClick={() => {
                      setError('')
                      setDraftAvatar('')
                    }}
                    disabled={avatarBusy || saving}
                  >
                    제거
                  </Button>
                )}
              </div>
              <p className="break-keep text-center text-[11px] leading-relaxed text-slate-400">
                이미지를 고르면 자를 영역을 정할 수 있습니다.
                <br />
                {AVATAR_SIZE}px 크기로 이 PC에만 저장됩니다. (10MB 이하)
              </p>
            </div>

            {/* 닉네임 */}
            <div>
              <label
                htmlFor="profile-edit-nickname"
                className="mb-1.5 block text-xs font-medium text-slate-300"
              >
                닉네임
              </label>
              <div className="relative">
                <input
                  id="profile-edit-nickname"
                  type="text"
                  value={nicknameInput}
                  onChange={(e) => setNicknameInput(truncateNickname(e.target.value))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                      e.preventDefault()
                      void handleSave()
                    }
                  }}
                  placeholder="닉네임을 입력하세요"
                  autoFocus
                  disabled={saving}
                  className="w-full rounded-xl border border-slate-700/80 bg-slate-950/70 px-3.5 py-2.5 pr-16 text-sm text-slate-200 placeholder-slate-500 transition-colors focus:border-cyan-500/70 focus:outline-none focus:ring-1 focus:ring-cyan-500/50 disabled:opacity-60"
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] tabular-nums text-slate-500">
                  {getNicknameWidth(nicknameInput)} / {NICKNAME_MAX_WIDTH}
                </span>
              </div>
              <p className="mt-1.5 break-keep text-[11px] leading-relaxed text-slate-400">
                한글 8글자 또는 영문·숫자 {NICKNAME_MAX_WIDTH}글자까지 입력할 수 있고, 비워 두면
                기본 표시명({fallbackName})이 사용됩니다.
              </p>
            </div>

            {error && (
              <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-300">
                {error}
              </p>
            )}
          </div>

          {/* 푸터 */}
          <div className="flex items-center justify-between gap-2 border-t border-slate-800 px-5 py-4">
            <span className="text-[11px] text-slate-500">
              {isDirty ? '저장하지 않은 변경이 있습니다' : ''}
            </span>
            <div className="flex items-center gap-2">
              <Button variant="ghost" tone="dark" onClick={onClose} disabled={saving}>
                취소
              </Button>
              <Button
                variant="glow"
                tone="cyan"
                weight="bold"
                onClick={() => void handleSave()}
                disabled={!isDirty || saving || avatarBusy}
              >
                {saving && <Loader2 size={13} className="animate-spin" />}
                {saving ? '저장 중...' : '저장'}
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* 자르기 창은 대화상자 밖에 두어 화면 전체를 덮게 한다 */}
      {pickerElements}
    </>
  )
}
