import React, { useCallback, useEffect, useState } from 'react'
import { ChevronDown, FolderOpen, History } from 'lucide-react'
import type { AutoBackupFileInfo, AutoBackupKind, AutoBackupStatus } from '@shared/types'
import { backupApi } from '../../services/bridge'
import { Button, Checkbox } from '../../design-system'
import DataOverwriteConfirmModal from '../Common/DataOverwriteConfirmModal'

const KIND_LABEL: Record<AutoBackupKind, string> = {
  change: '변경',
  weekly: '주간 결산 전',
  restore: '복원 전',
  migration: '데이터 보정 전'
}

const BACKUP_TIME_FORMAT = new Intl.DateTimeFormat('ko-KR', {
  year: 'numeric',
  month: 'long',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit'
})

function formatBackupTime(iso: string): string {
  return BACKUP_TIME_FORMAT.format(new Date(iso))
}

function formatSize(bytes: number): string {
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)}MB`
    : `${Math.max(1, Math.round(bytes / 1024))}KB`
}

/**
 * 설정 > 계정 > 데이터 백업의 자동 백업 — 켜기·폴더(이 PC 공통)와 지금 계정의 백업 목록·복원.
 * 복원이 끝나면 onRestored로 스토어를 다시 불러오게 한다
 */
export default function AutoBackupSettings({
  disabled,
  onRestored
}: {
  disabled: boolean
  onRestored: (exportedAt?: string) => Promise<void>
}): React.JSX.Element {
  const [status, setStatus] = useState<AutoBackupStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [restoreTarget, setRestoreTarget] = useState<AutoBackupFileInfo | null>(null)
  const [restoring, setRestoring] = useState(false)

  const refresh = useCallback(async (): Promise<void> => {
    try {
      setStatus(await backupApi.getAutoBackupStatus())
    } catch {
      setNotice('자동 백업 정보를 불러오지 못했습니다.')
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const run = async (action: () => Promise<AutoBackupStatus | null>): Promise<void> => {
    setBusy(true)
    setNotice(null)
    try {
      const next = await action()
      if (next) setStatus(next)
    } catch {
      setNotice('자동 백업 설정을 바꾸지 못했습니다.')
    } finally {
      setBusy(false)
    }
  }

  const chooseDirectory = (): Promise<void> =>
    run(async () => {
      const result = await backupApi.chooseAutoBackupDirectory()
      if (!result.success && !result.canceled)
        setNotice(result.error ?? '폴더를 바꾸지 못했습니다.')
      return result.status
    })

  const handleRestore = async (): Promise<void> => {
    if (!restoreTarget) return
    setRestoring(true)
    setNotice(null)
    try {
      const result = await backupApi.restoreAutoBackup(restoreTarget.fileName)
      if (result.success) {
        await onRestored(result.exportedAt)
      } else {
        setNotice(result.error ?? '자동 백업을 불러오지 못했습니다.')
      }
    } catch {
      setNotice('자동 백업을 불러오지 못했습니다.')
    } finally {
      setRestoring(false)
      setRestoreTarget(null)
      void refresh()
    }
  }

  const controlsDisabled = disabled || busy || !status
  const latest = status?.files[0]
  const errorText = notice ?? status?.lastError ?? null

  return (
    <div className="mt-4 space-y-2 border-t border-slate-200 pt-4 dark:border-slate-700">
      <div className="flex items-center justify-between gap-2">
        <Checkbox
          size="md"
          checked={status?.enabled ?? false}
          disabled={controlsDisabled}
          onChange={(enabled) => void run(() => backupApi.setAutoBackupEnabled(enabled))}
          label={
            <span className="font-semibold text-slate-700 dark:text-slate-200">자동 백업</span>
          }
        />
        {latest && (
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            마지막 백업 {formatBackupTime(latest.createdAt)}
          </span>
        )}
      </div>

      {status && (
        <div className="flex items-center gap-2">
          <FolderOpen size={13} className="shrink-0 text-slate-400" />
          <span
            className="min-w-0 flex-1 truncate text-[11px] text-slate-500 dark:text-slate-400"
            title={status.directory}
          >
            {status.directory}
          </span>
          <Button
            size="xs"
            variant="outline"
            tone="slate"
            disabled={controlsDisabled}
            onClick={() => void chooseDirectory()}
          >
            바꾸기
          </Button>
          {status.isCustomDirectory && (
            <Button
              size="xs"
              variant="outline"
              tone="slate"
              disabled={controlsDisabled}
              onClick={() => void run(() => backupApi.resetAutoBackupDirectory())}
            >
              기본 폴더
            </Button>
          )}
          <Button
            size="xs"
            variant="outline"
            tone="slate"
            disabled={!status}
            onClick={() => void backupApi.openAutoBackupDirectory()}
          >
            열기
          </Button>
        </div>
      )}

      {errorText && <p className="text-[11px] text-rose-500 dark:text-rose-400">{errorText}</p>}

      {status && status.files.length > 0 && (
        <details className="group">
          <summary className="flex cursor-pointer list-none items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200">
            <History size={13} />
            백업 목록 {status.files.length}
            <ChevronDown size={13} className="transition-transform group-open:rotate-180" />
          </summary>
          <ul className="mt-2 max-h-56 divide-y divide-slate-200 overflow-y-auto rounded-xl border border-slate-200 dark:divide-slate-700 dark:border-slate-700">
            {status.files.map((file) => (
              <li key={file.fileName} className="flex items-center gap-2 px-3 py-1.5 text-[11px]">
                <span className="text-slate-700 dark:text-slate-200">
                  {formatBackupTime(file.createdAt)}
                </span>
                <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                  {KIND_LABEL[file.kind]}
                </span>
                <span className="ml-auto text-slate-400 dark:text-slate-500">
                  {formatSize(file.size)}
                </span>
                <Button
                  size="xs"
                  variant="ghost"
                  tone="neutral"
                  disabled={disabled || restoring}
                  onClick={() => setRestoreTarget(file)}
                >
                  복원
                </Button>
              </li>
            ))}
          </ul>
        </details>
      )}

      <DataOverwriteConfirmModal
        isOpen={restoreTarget !== null}
        title="자동 백업에서 복원"
        icon={<History size={20} />}
        confirmLabel={restoring ? '복원하는 중...' : '복원'}
        isProcessing={restoring}
        onConfirm={() => void handleRestore()}
        onClose={() => setRestoreTarget(null)}
      >
        {restoreTarget && (
          <p>
            <span className="font-bold text-amber-300">
              {formatBackupTime(restoreTarget.createdAt)}
            </span>{' '}
            백업으로 현재 기기의 데이터를 교체합니다.
          </p>
        )}
      </DataOverwriteConfirmModal>
    </div>
  )
}
