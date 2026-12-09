import React, { useState, useEffect } from 'react'
import { Download, ExternalLink, FileText, Loader2, RefreshCw, Sparkles, X } from 'lucide-react'
import { Button, IconButton } from '../../design-system'
import ChangelogViewer from './ChangelogViewer'
import { toKstDateStr } from '@shared/kstTime'

export type UpdateModalStage = 'available' | 'downloading' | 'downloaded'

/** 테스트 옵션에서 모달 화면만 확인할 때 쓰는 이벤트 이름 */
export const UPDATE_MODAL_PREVIEW_EVENT = 'msi:preview-update-modal'

export interface UpdateModalProps {
  stage: UpdateModalStage
  version: string
  downloadProgress?: number
  releaseNotes?: string | null
  releaseDate?: string | null
  onDownload: () => void
  onInstall: () => void
  onClose: () => void
  onShowChangelog: () => void
}

function formatKstReleaseDate(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? value.slice(0, 10) : toKstDateStr(parsed)
}

/**
 * 업데이트 안내 모달
 * - 앱 시작 시 새 버전 감지 시 해당 버전의 Changelog를 즉시 확인 가능
 * - 새 버전 발견 → 다운로드 중 → 설치 준비 완료 3단계를 지원
 */
export default function UpdateModal({
  stage,
  version,
  downloadProgress,
  releaseNotes: initialReleaseNotes,
  releaseDate: initialReleaseDate,
  onDownload,
  onInstall,
  onClose,
  onShowChangelog
}: UpdateModalProps): React.JSX.Element {
  const isDownloading = stage === 'downloading'
  const cleanVersion = version.replace(/^v/, '')

  const [notes, setNotes] = useState<string | null>(initialReleaseNotes ?? null)
  const [date, setDate] = useState<string | null>(initialReleaseDate ?? null)
  const [isLoadingNotes, setIsLoadingNotes] = useState<boolean>(!initialReleaseNotes)

  useEffect(() => {
    if (initialReleaseNotes) {
      setNotes(initialReleaseNotes)
      setDate(initialReleaseDate ?? null)
      setIsLoadingNotes(false)
      return
    }

    let isMounted = true
    setIsLoadingNotes(true)

    window.updaterApi
      ?.getChangelog(version)
      .then((res) => {
        if (!isMounted) return
        setNotes(res.releaseNotes)
        if (res.releaseDate) setDate(res.releaseDate)
      })
      .catch((err) => {
        console.error('[UpdateModal] Failed to get changelog:', err)
        if (!isMounted) return
        setNotes(null)
      })
      .finally(() => {
        if (isMounted) setIsLoadingNotes(false)
      })

    return () => {
      isMounted = false
    }
  }, [version, initialReleaseNotes, initialReleaseDate])

  // 릴리스 시각은 UTC로 오므로 CHANGELOG처럼 KST 날짜로 보여 준다 (날짜만 온 값은 그대로)
  const formattedDate = date ? formatKstReleaseDate(date) : null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="dark w-full max-w-lg md:max-w-xl overflow-hidden rounded-2xl border border-slate-700/80 bg-slate-900/95 shadow-2xl">
        {/* 헤더 */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-800/90 px-6 py-4">
          <div className="flex items-center gap-3">
            <div
              className={`rounded-xl p-2.5 shadow-inner ${
                isDownloading
                  ? 'bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/30'
                  : stage === 'downloaded'
                    ? 'bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30'
                    : 'bg-blue-500/15 text-blue-400 ring-1 ring-blue-500/30'
              }`}
            >
              {isDownloading ? (
                <Loader2 size={20} className="animate-spin" />
              ) : stage === 'downloaded' ? (
                <RefreshCw size={20} />
              ) : (
                <Sparkles size={20} />
              )}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-bold text-slate-100">
                  {stage === 'downloaded'
                    ? '업데이트 준비 완료'
                    : stage === 'downloading'
                      ? '새 버전 다운로드 중'
                      : '새로운 업데이트 안내'}
                </h3>
                <span className="rounded-full bg-blue-500/20 border border-blue-500/30 px-2 py-0.5 text-[11px] font-semibold text-blue-300">
                  v{cleanVersion}
                </span>
                {formattedDate && (
                  <span className="text-[11px] text-slate-400 font-normal">
                    {formattedDate} 출시
                  </span>
                )}
              </div>
              <p className="mt-1 text-[11.5px] text-slate-400 leading-snug">
                {stage === 'available' &&
                  '새로운 기능과 개선 사항을 확인하고 업데이트를 진행해보세요.'}
                {isDownloading && '다운로드 중에도 앱을 계속해서 자유롭게 사용하실 수 있습니다.'}
                {stage === 'downloaded' && '재시작하면 다운로드된 새 버전이 자동으로 설치됩니다.'}
              </p>
            </div>
          </div>
          <IconButton
            icon={X}
            tone="dark"
            size="xs"
            iconSize={16}
            aria-label="닫기"
            onClick={onClose}
          />
        </div>

        {/* 다운로드 진행률 바 (다운로드 중일 때 표시) */}
        {isDownloading && (
          <div className="border-b border-slate-800/80 bg-slate-950/60 px-6 py-3">
            <div className="flex items-center gap-3">
              <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-800 border border-slate-700/60 shadow-inner">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-500 to-blue-500 transition-all duration-200 ease-out"
                  style={{ width: `${Math.max(2, Math.min(100, downloadProgress ?? 0))}%` }}
                />
              </div>
              <span className="min-w-[42px] text-right font-mono text-xs font-bold text-amber-300">
                {downloadProgress !== undefined ? `${downloadProgress}%` : '0%'}
              </span>
            </div>
          </div>
        )}

        {/* 이번 업데이트 Changelog 본문 영역 */}
        <div className="px-6 py-4">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-semibold text-slate-300">
              <FileText size={14} className="text-blue-400" />
              주요 변경 사항 (Changelog)
            </span>
            <span className="text-[11px] text-slate-500">
              {stage === 'downloaded'
                ? '설치 대기'
                : isDownloading
                  ? '다운로드 진행 중'
                  : '신규 패치'}
            </span>
          </div>

          <div className="max-h-72 min-h-[140px] overflow-y-auto rounded-xl border border-slate-800 bg-slate-950/70 p-4">
            <ChangelogViewer content={notes} isLoading={isLoadingNotes} />
          </div>
        </div>

        {/* 푸터 버튼 영역 */}
        <div className="flex items-center justify-between gap-3 border-t border-slate-800/90 bg-slate-950/40 px-6 py-3.5">
          <button
            type="button"
            onClick={onShowChangelog}
            className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 transition cursor-pointer underline-offset-4 hover:underline"
          >
            <ExternalLink size={13} />
            전체 변경 이력 보기
          </button>

          <div className="flex items-center gap-2">
            {isDownloading ? (
              <>
                <span className="flex items-center gap-2 rounded-lg bg-slate-800/90 px-3.5 py-1.5 text-xs font-semibold text-amber-300 border border-amber-500/20">
                  <Loader2 size={13} className="animate-spin" />
                  다운로드 중... {downloadProgress !== undefined ? `${downloadProgress}%` : ''}
                </span>
                <Button variant="outline" tone="dark" onClick={onClose}>
                  닫기
                </Button>
              </>
            ) : (
              <>
                <Button variant="outline" tone="dark" onClick={onClose}>
                  나중에
                </Button>
                <Button
                  variant="glow"
                  tone={stage === 'downloaded' ? 'emerald' : 'blue'}
                  weight="bold"
                  onClick={stage === 'downloaded' ? onInstall : onDownload}
                >
                  {stage === 'downloaded' ? (
                    <span className="flex items-center gap-1.5">
                      <RefreshCw size={14} />
                      지금 재시작
                    </span>
                  ) : (
                    <span className="flex items-center gap-1.5">
                      <Download size={14} />
                      업데이트
                    </span>
                  )}
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
