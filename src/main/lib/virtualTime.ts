import { app } from 'electron'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { applySnapshotData, buildSnapshotFile, parseSnapshotFile } from '../repository/snapshotData'
import { createLogger } from './logger'

const logger = createLogger('virtualTime')

/**
 * 가상 시간 테스트 모드 (설정 → 테스트 옵션). Main이 가상 시각의 주인이고 파일에 저장하므로,
 * 앱을 다시 시작해도 Main과 Renderer의 시계가 어긋나지 않는다. Renderer는 시작할 때 이 값을 받아 쓴다.
 * 가상 시간을 처음 켤 때 실제 데이터 전체를 백업하고, 끌 때 그대로 되돌린다.
 */
let virtualNowIso: string | null = null

function stateFilePath(): string {
  return join(app.getPath('userData'), 'virtual-time.json')
}

function backupFilePath(): string {
  return join(app.getPath('userData'), 'virtual-time-backup.json')
}

/** 저장된 가상 시각을 불러온다. userData 경로가 정해진 뒤(앱 준비 후) 한 번 부른다 */
export function loadPersistedVirtualTime(): void {
  try {
    if (!existsSync(stateFilePath())) return
    const saved = JSON.parse(readFileSync(stateFilePath(), 'utf8')) as { iso?: unknown }
    const iso = typeof saved.iso === 'string' ? saved.iso : null
    virtualNowIso = iso && !Number.isNaN(new Date(iso).getTime()) ? iso : null
  } catch (error) {
    logger.error('가상 시각을 불러오지 못했습니다:', error)
  }
}

export function getVirtualNowIso(): string | null {
  return virtualNowIso
}

export function isVirtualTimeActive(): boolean {
  return !!virtualNowIso
}

/** 현재 시각 (가상 시간이 켜져 있으면 가상 시각) */
export function getNow(): Date {
  if (virtualNowIso) {
    const parsed = new Date(virtualNowIso)
    if (!Number.isNaN(parsed.getTime())) return parsed
  }
  return new Date()
}

export function setVirtualNow(iso: string | null): void {
  virtualNowIso = iso
  if (iso) writeFileSync(stateFilePath(), JSON.stringify({ iso }), 'utf8')
  else rmSync(stateFilePath(), { force: true })
}

/** 가상 시간을 처음 켤 때 실제 데이터 전체를 백업한다 (이미 켜져 있어 백업이 있으면 그대로 둔다) */
export function ensureRealDataBackup(): void {
  if (existsSync(backupFilePath())) return
  const file = buildSnapshotFile(new Date().toISOString())
  writeFileSync(backupFilePath(), JSON.stringify(file), 'utf8')
  logger.info('가상 시간을 켜기 전 실제 데이터를 백업했습니다')
}

/**
 * 가상 시간을 끌 때 백업한 실제 데이터로 되돌린다 (백업 가져오기와 같은 경로라 모든 키가 한 번에 바뀐다).
 * 되돌렸으면 true. 백업이 없으면 false.
 */
export function restoreRealDataBackup(): boolean {
  if (!existsSync(backupFilePath())) return false
  const parsed = parseSnapshotFile(JSON.parse(readFileSync(backupFilePath(), 'utf8')))
  if ('error' in parsed) {
    // 백업 파일을 지우지 않고 남겨 두어 직접 복구할 수 있게 한다
    logger.error('가상 시간 백업을 되돌리지 못했습니다:', parsed.error)
    return false
  }
  applySnapshotData(parsed.file.data)
  rmSync(backupFilePath(), { force: true })
  logger.info('가상 시간을 끄면서 실제 데이터로 되돌렸습니다')
  return true
}
