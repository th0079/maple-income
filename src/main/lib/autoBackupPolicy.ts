import { toKstDateStr } from '@shared/kstTime'
import type { AutoBackupKind } from '@shared/types'

/**
 * 자동 백업 파일 이름과 보관 규칙 (파일을 읽고 쓰는 일은 ./autoBackup.ts).
 * 파일 이름: auto-<종류>-<UTC 시각, ':'·'.'을 '-'로>.json — 이름만으로 종류와 만든 시각을 안다
 */

const AUTO_BACKUP_KINDS: readonly AutoBackupKind[] = ['change', 'weekly', 'restore', 'migration']

const FILE_NAME_PATTERN =
  /^auto-(change|weekly|restore|migration)-(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z\.json$/

/** 변경 후·종료 시 백업: 최근 며칠 동안 하루에 하나(그날 마지막 것)씩 남긴다 */
export const CHANGE_KEEP_DAYS = 7
/** 변경 후·종료 시 백업: 날짜와 관계없이 가장 최근 몇 개는 남긴다 (같은 날 실수를 되돌릴 수 있게) */
export const CHANGE_KEEP_LATEST = 3

const KEEP_COUNT: Record<Exclude<AutoBackupKind, 'change'>, number> = {
  weekly: 8,
  restore: 3,
  migration: 3
}

export interface ParsedAutoBackupName {
  fileName: string
  kind: AutoBackupKind
  createdAt: Date
}

export function buildAutoBackupFileName(kind: AutoBackupKind, now: Date): string {
  return `auto-${kind}-${now.toISOString().replace(/[:.]/g, '-')}.json`
}

/** 자동 백업 파일 이름이 아니면 null (복원 요청의 이름 검사에도 쓴다 — 경로 구분자가 들어갈 수 없다) */
export function parseAutoBackupFileName(fileName: unknown): ParsedAutoBackupName | null {
  if (typeof fileName !== 'string') return null
  const match = FILE_NAME_PATTERN.exec(fileName)
  if (!match) return null
  const [, kind, date, hh, mm, ss, ms] = match
  const createdAt = new Date(`${date}T${hh}:${mm}:${ss}.${ms}Z`)
  if (Number.isNaN(createdAt.getTime()) || !AUTO_BACKUP_KINDS.includes(kind as AutoBackupKind)) {
    return null
  }
  return { fileName, kind: kind as AutoBackupKind, createdAt }
}

/** 보관 규칙을 넘어 지울 파일 이름. 자동 백업 이름이 아닌 파일은 건드리지 않는다 */
export function selectExpiredAutoBackups(fileNames: readonly string[]): string[] {
  const parsed = fileNames
    .map(parseAutoBackupFileName)
    .filter((entry): entry is ParsedAutoBackupName => entry !== null)
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())

  const keep = new Set<string>()
  const changeDays = new Set<string>()
  const seenByKind = new Map<AutoBackupKind, number>()
  for (const entry of parsed) {
    const order = seenByKind.get(entry.kind) ?? 0
    if (entry.kind === 'change') {
      const day = toKstDateStr(entry.createdAt)
      const isDailyLatest = !changeDays.has(day) && changeDays.size < CHANGE_KEEP_DAYS
      if (isDailyLatest) changeDays.add(day)
      if (order < CHANGE_KEEP_LATEST || isDailyLatest) keep.add(entry.fileName)
    } else if (order < KEEP_COUNT[entry.kind]) {
      keep.add(entry.fileName)
    }
    seenByKind.set(entry.kind, order + 1)
  }
  return parsed.filter((entry) => !keep.has(entry.fileName)).map((entry) => entry.fileName)
}
