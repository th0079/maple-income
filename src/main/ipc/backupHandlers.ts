import { BrowserWindow, dialog, shell } from 'electron'
import { readFile, writeFile } from 'fs/promises'
import type { AutoBackupActionResult, AutoBackupStatus, BackupFileResult } from '@shared/types'
import { applySnapshotData, buildSnapshotFile, parseSnapshotFile } from '../repository/snapshotData'
import { createLogger } from '../lib/logger'
import { getActiveProfile } from '../lib/profiles'
import { assertNotSwitchingProfile } from '../lib/profileSwitch'
import { settleAfterDataReplaced } from '../resetScheduler'
import { handleTrusted } from './trustedIpc'
import {
  getAutoBackupOpenPath,
  getAutoBackupStatus,
  readAutoBackupFile,
  setAutoBackupDirectory,
  setAutoBackupEnabled,
  writeAutoBackup
} from '../lib/autoBackup'

const logger = createLogger('backup')

const BACKUP_FILE_FILTERS = [{ name: '메이플 수익 백업 파일', extensions: ['json'] }]

function formatFileTimestamp(date: Date): string {
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`
}

/** 파일 이름에 쓸 수 있게 다듬은 지금 계정 이름 */
function backupFileLabel(): string {
  return getActiveProfile().label.replace(/[\\/:*?"<>|\s]+/g, '_') || 'account'
}

export function registerBackupHandlers(): void {
  handleTrusted('backup:export', async (event): Promise<BackupFileResult> => {
    try {
      const now = new Date()
      const parent = BrowserWindow.fromWebContents(event.sender)
      const options: Electron.SaveDialogOptions = {
        title: '백업 파일로 내보내기',
        // 백업은 지금 계정의 데이터만 담으므로 파일 이름에 계정 이름을 넣는다
        defaultPath: `maplestory-income-backup-${backupFileLabel()}-${formatFileTimestamp(now)}.json`,
        filters: BACKUP_FILE_FILTERS
      }
      const { canceled, filePath } = parent
        ? await dialog.showSaveDialog(parent, options)
        : await dialog.showSaveDialog(options)
      if (canceled || !filePath) return { success: false, canceled: true }

      const backup = buildSnapshotFile(now.toISOString())
      await writeFile(filePath, JSON.stringify(backup, null, 2), 'utf-8')
      return { success: true, filePath, exportedAt: backup.exportedAt }
    } catch (err) {
      logger.error('[Backup] export failed:', err)
      return { success: false, error: err instanceof Error ? err.message : '백업 파일 저장 실패' }
    }
  })

  // 주간 수익 카드 이미지 저장 (렌더러에서 만든 PNG data URL을 파일로 쓴다)
  handleTrusted(
    'backup:save-image',
    async (event, dataUrl: string, defaultFileName: string): Promise<BackupFileResult> => {
      try {
        const parent = BrowserWindow.fromWebContents(event.sender)
        const options: Electron.SaveDialogOptions = {
          title: '주간 수익 이미지 저장',
          defaultPath: defaultFileName,
          filters: [{ name: 'PNG 이미지', extensions: ['png'] }]
        }
        const { canceled, filePath } = parent
          ? await dialog.showSaveDialog(parent, options)
          : await dialog.showSaveDialog(options)
        if (canceled || !filePath) return { success: false, canceled: true }

        const base64 = dataUrl.replace(/^data:image\/\w+;base64,/, '')
        await writeFile(filePath, Buffer.from(base64, 'base64'))
        return { success: true, filePath }
      } catch (err) {
        logger.error('[Backup] image save failed:', err)
        return { success: false, error: err instanceof Error ? err.message : '이미지 저장 실패' }
      }
    }
  )

  handleTrusted('backup:import', async (event): Promise<BackupFileResult> => {
    try {
      const parent = BrowserWindow.fromWebContents(event.sender)
      const options: Electron.OpenDialogOptions = {
        title: '백업 파일에서 가져오기',
        filters: BACKUP_FILE_FILTERS,
        properties: ['openFile']
      }
      const { canceled, filePaths } = parent
        ? await dialog.showOpenDialog(parent, options)
        : await dialog.showOpenDialog(options)
      const filePath = filePaths[0]
      if (canceled || !filePath) return { success: false, canceled: true }

      let parsed: unknown
      try {
        parsed = JSON.parse((await readFile(filePath, 'utf-8')).replace(/^\uFEFF/, ''))
      } catch {
        return { success: false, error: '백업 파일을 읽을 수 없습니다. (JSON 형식 오류)' }
      }

      const validated = parseSnapshotFile(parsed)
      if ('error' in validated) return { success: false, error: validated.error }

      assertNotSwitchingProfile()
      // 덮어쓰기 직전 데이터를 자동 백업에 남긴다 (남기지 못하면 덮어쓰지 않는다)
      writeAutoBackup('restore')
      applySnapshotData(validated.file.data)
      // 불러온 데이터에서 지난 주간 초기화를 결산한다 (지난 주 백업이면 그 주를 결산)
      await settleAfterDataReplaced()
      return { success: true, filePath, exportedAt: validated.file.exportedAt }
    } catch (err) {
      logger.error('[Backup] import failed:', err)
      return {
        success: false,
        error: err instanceof Error ? err.message : '백업 파일 불러오기 실패'
      }
    }
  })

  handleTrusted('backup:auto-status', (): AutoBackupStatus => getAutoBackupStatus())

  handleTrusted('backup:auto-set-enabled', (_event, enabled: unknown): AutoBackupStatus => {
    if (typeof enabled !== 'boolean') throw new Error('잘못된 요청입니다.')
    setAutoBackupEnabled(enabled)
    return getAutoBackupStatus()
  })

  handleTrusted('backup:auto-choose-directory', async (event): Promise<AutoBackupActionResult> => {
    const parent = BrowserWindow.fromWebContents(event.sender)
    const options: Electron.OpenDialogOptions = {
      title: '자동 백업 폴더 선택',
      properties: ['openDirectory', 'createDirectory']
    }
    const { canceled, filePaths } = parent
      ? await dialog.showOpenDialog(parent, options)
      : await dialog.showOpenDialog(options)
    const directory = filePaths[0]
    if (canceled || !directory) {
      return { success: false, canceled: true, status: getAutoBackupStatus() }
    }
    try {
      setAutoBackupDirectory(directory)
      return { success: true, status: getAutoBackupStatus() }
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : '폴더를 바꾸지 못했습니다.',
        status: getAutoBackupStatus()
      }
    }
  })

  handleTrusted('backup:auto-reset-directory', (): AutoBackupStatus => {
    setAutoBackupDirectory(null)
    return getAutoBackupStatus()
  })

  handleTrusted('backup:auto-open-directory', async (): Promise<void> => {
    await shell.openPath(getAutoBackupOpenPath())
  })

  handleTrusted(
    'backup:auto-restore',
    async (_event, fileName: unknown): Promise<BackupFileResult> => {
      try {
        const validated = parseSnapshotFile(readAutoBackupFile(fileName))
        if ('error' in validated) return { success: false, error: validated.error }

        assertNotSwitchingProfile()
        writeAutoBackup('restore')
        applySnapshotData(validated.file.data)
        await settleAfterDataReplaced()
        return { success: true, exportedAt: validated.file.exportedAt }
      } catch (err) {
        logger.error('[Backup] auto restore failed:', err)
        return {
          success: false,
          error: err instanceof Error ? err.message : '자동 백업을 불러오지 못했습니다.'
        }
      }
    }
  )
}
