import React, { useEffect, useState } from 'react'
import { useAuthStore } from '../../stores/authStore'
import { useShallow } from 'zustand/react/shallow'
import { useCharacterStore } from '../../stores/characterStore'
import { syncApi } from '../../services/bridge'
import { Button, IconButton } from '../../design-system'
import {
  CloudUpload,
  CloudDownload,
  X,
  Loader2,
  MonitorSmartphone,
  TriangleAlert
} from 'lucide-react'

type CloudInfo =
  | { status: 'checking' }
  | { status: 'ready'; savedAt: string | null }
  | { status: 'error'; message: string }

function formatSavedAt(iso: string): string {
  return new Date(iso).toLocaleString('ko-KR')
}

/** 로그인/회원가입 직후 "다른 기기에서 이어하기" 선택 팝업 */
export default function MigrationConfirmModal(): React.ReactElement | null {
  const {
    isMigrationModalOpen,
    closeMigrationModal,
    uploadLocalDataToCloud,
    pullCloudDataToLocal,
    user
  } = useAuthStore(
    useShallow((state) => ({
      isMigrationModalOpen: state.isMigrationModalOpen,
      closeMigrationModal: state.closeMigrationModal,
      uploadLocalDataToCloud: state.uploadLocalDataToCloud,
      pullCloudDataToLocal: state.pullCloudDataToLocal,
      user: state.user
    }))
  )
  const localCharacterCount = useCharacterStore((s) => s.characters.length)

  const [isLoading, setIsLoading] = useState<'upload' | 'pull' | null>(null)
  const [cloudInfo, setCloudInfo] = useState<CloudInfo>({ status: 'checking' })
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    if (!isMigrationModalOpen) return
    let cancelled = false
    setCloudInfo({ status: 'checking' })
    setErrorMessage(null)
    syncApi
      .getCloudSavedAt()
      .then((res) => {
        if (cancelled) return
        setCloudInfo(
          res.success
            ? { status: 'ready', savedAt: res.savedAt }
            : { status: 'error', message: res.error ?? '클라우드 저장 정보를 확인하지 못했습니다.' }
        )
      })
      .catch(() => {
        if (!cancelled) {
          setCloudInfo({ status: 'error', message: '클라우드 저장 정보를 확인하지 못했습니다.' })
        }
      })
    return () => {
      cancelled = true
    }
  }, [isMigrationModalOpen])

  if (!isMigrationModalOpen) return null

  const cloudSavedAt = cloudInfo.status === 'ready' ? cloudInfo.savedAt : null
  const canPull = cloudSavedAt !== null
  // 클라우드가 비어 있으면 저장, 이 기기가 비어 있고 클라우드에 데이터가 있으면 불러오기를 추천
  const recommended: 'upload' | 'pull' | null =
    cloudInfo.status !== 'ready'
      ? null
      : !cloudSavedAt
        ? 'upload'
        : localCharacterCount === 0
          ? 'pull'
          : null

  const handleUpload = async (): Promise<void> => {
    setIsLoading('upload')
    setErrorMessage(null)
    const res = await uploadLocalDataToCloud()
    setIsLoading(null)
    if (!res.success || res.skipped) {
      setErrorMessage(res.error ?? '클라우드 저장에 실패했습니다.')
    }
  }

  const handlePull = async (): Promise<void> => {
    setIsLoading('pull')
    setErrorMessage(null)
    const res = await pullCloudDataToLocal()
    setIsLoading(null)
    if (!res.success || res.skipped) {
      setErrorMessage(res.error ?? '클라우드에서 불러오지 못했습니다.')
    }
  }

  const recommendedBadge = (
    <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-amber-500 text-slate-950">
      추천
    </span>
  )

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-in fade-in duration-200">
      <div
        className="relative w-full max-w-lg bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden p-6 sm:p-7"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/30">
              <MonitorSmartphone className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-100">다른 기기에서 이어하기</h2>
              <p className="text-xs text-slate-400">{user?.email} 계정 연결됨</p>
            </div>
          </div>
          <IconButton
            icon={X}
            tone="dark"
            iconSize={20}
            aria-label="닫기"
            onClick={closeMigrationModal}
            disabled={isLoading !== null}
          />
        </div>

        {/* Content */}
        <div className="my-5 space-y-4">
          <p className="text-xs text-slate-300 leading-relaxed">
            클라우드에는 이 계정으로 마지막에 저장한 데이터가 보관됩니다. 이 기기 데이터를 저장할지,
            클라우드에 저장된 데이터를 불러와 이어서 사용할지 선택하세요.
            <br />
            <span className="text-slate-400">넥슨 API 키는 클라우드에 저장되지 않습니다.</span>
          </p>

          <div className="grid grid-cols-1 gap-3">
            {/* Option 1: 이 기기 데이터를 클라우드에 저장 */}
            <button
              onClick={handleUpload}
              disabled={isLoading !== null || cloudInfo.status === 'checking'}
              className="p-4 rounded-xl bg-gradient-to-r from-amber-500/10 to-amber-600/5 hover:from-amber-500/20 hover:to-amber-600/10 border border-amber-500/30 hover:border-amber-500/50 text-left transition-all group flex items-start gap-3.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <div className="p-2 rounded-lg bg-amber-500/20 text-amber-400 group-hover:scale-105 transition-transform mt-0.5">
                {isLoading === 'upload' ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <CloudUpload className="w-5 h-5" />
                )}
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-slate-100 group-hover:text-amber-300 transition-colors">
                    이 기기 데이터를 클라우드에 저장
                  </span>
                  {recommended === 'upload' && recommendedBadge}
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  {cloudSavedAt
                    ? `클라우드에 저장된 데이터(${formatSavedAt(cloudSavedAt)})가 이 기기 데이터로 교체됩니다.`
                    : '이 기기의 데이터를 클라우드에 저장해 다른 기기에서 불러올 수 있게 합니다.'}
                </p>
              </div>
            </button>

            {/* Option 2: 클라우드에서 불러오기 */}
            <button
              onClick={handlePull}
              disabled={isLoading !== null || !canPull}
              className="p-4 rounded-xl bg-slate-800/40 hover:bg-slate-800/80 border border-slate-700/60 hover:border-slate-600 text-left transition-all group flex items-start gap-3.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <div className="p-2 rounded-lg bg-indigo-500/20 text-indigo-400 group-hover:scale-105 transition-transform mt-0.5">
                {isLoading === 'pull' ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <CloudDownload className="w-5 h-5" />
                )}
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-slate-200 group-hover:text-indigo-300 transition-colors">
                    클라우드에서 불러오기
                  </span>
                  {recommended === 'pull' && recommendedBadge}
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  {cloudInfo.status === 'checking' && '클라우드 저장 정보를 확인하는 중...'}
                  {cloudInfo.status === 'error' && cloudInfo.message}
                  {cloudInfo.status === 'ready' &&
                    (cloudSavedAt ? (
                      <>
                        클라우드 저장 시간:{' '}
                        <span className="font-semibold text-amber-300">
                          {formatSavedAt(cloudSavedAt)}
                        </span>
                      </>
                    ) : (
                      '클라우드에 저장된 데이터가 없습니다.'
                    ))}
                </p>
                {canPull && (
                  <p className="mt-1.5 flex items-center gap-1 text-[11px] text-rose-300">
                    <TriangleAlert className="w-3 h-3 shrink-0" />
                    현재 기기의 데이터는 사라질 수 있습니다.
                  </p>
                )}
              </div>
            </button>
          </div>

          {errorMessage && <p className="text-xs text-rose-400">{errorMessage}</p>}
        </div>

        {/* Footer */}
        <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-3">
          <p className="text-[11px] text-slate-500">
            나중에 설정 &gt; 클라우드 계정에서도 할 수 있습니다.
          </p>
          <Button
            variant="ghost"
            tone="dark"
            onClick={closeMigrationModal}
            disabled={isLoading !== null}
            className="shrink-0"
          >
            나중에 하기
          </Button>
        </div>
      </div>
    </div>
  )
}
