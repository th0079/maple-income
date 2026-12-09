// [3단계] 변경 명세서 파일 저장 및 내보내기 서비스 (DiffSpecExporter)
import * as fs from 'fs'
import * as path from 'path'
import { app, dialog } from 'electron'
import type { BrowserWindow } from 'electron'
import type {
  ExportDialogResult,
  GameUpdateChange,
  GameUpdateDiffSpec,
  SaveBatchOptions,
  SaveBatchResult,
  SaveDiffSpecOptions,
  SaveDiffSpecResult,
  UpdateCategory
} from '@shared/types'

// ─── 1. 유효성 검증 함수 (Validation) ──────────────────────────────

const VALID_CATEGORIES: Set<UpdateCategory> = new Set([
  'boss_price',
  'boss_drop',
  'symbol_spec',
  'union_spec',
  'starforce',
  'openapi'
])

/**
 * 변경점 단일 항목 유효성 검사
 */
function isValidChange(change: unknown): change is GameUpdateChange {
  if (!change || typeof change !== 'object') return false
  const c = change as Record<string, unknown>
  if (!VALID_CATEGORIES.has(c.category as UpdateCategory)) return false
  if (c.action !== 'update' && c.action !== 'add' && c.action !== 'remove') return false
  if (!c.target || typeof c.target !== 'object') return false
  const target = c.target as Record<string, unknown>
  if (typeof target.name !== 'string' || !target.name.trim()) return false
  if (c.newValue === undefined || c.newValue === null) return false
  return true
}

/**
 * GameUpdateDiffSpec 객체 런타임 유효성 검증
 */
export function validateDiffSpec(spec: unknown): asserts spec is GameUpdateDiffSpec {
  if (!spec || typeof spec !== 'object') {
    throw new Error('유효하지 않은 DiffSpec: 객체 형식이 아닙니다.')
  }

  const s = spec as Record<string, unknown>

  if (typeof s.noticeId !== 'number' || Number.isNaN(s.noticeId) || s.noticeId <= 0) {
    throw new Error('유효하지 않은 DiffSpec: noticeId는 양의 정수여야 합니다.')
  }

  if (typeof s.noticeTitle !== 'string' || !s.noticeTitle.trim()) {
    throw new Error('유효하지 않은 DiffSpec: noticeTitle이 비어있습니다.')
  }

  if (typeof s.noticeDate !== 'string' || !s.noticeDate.trim()) {
    throw new Error('유효하지 않은 DiffSpec: noticeDate가 비어있습니다.')
  }

  if (!Array.isArray(s.matchedCategories)) {
    throw new Error('유효하지 않은 DiffSpec: matchedCategories는 배열이어야 합니다.')
  }

  for (const cat of s.matchedCategories) {
    if (!VALID_CATEGORIES.has(cat as UpdateCategory)) {
      throw new Error(`유효하지 않은 DiffSpec: 알 수 없는 카테고리입니다 (${cat}).`)
    }
  }

  if (!Array.isArray(s.changes)) {
    throw new Error('유효하지 않은 DiffSpec: changes는 배열이어야 합니다.')
  }

  for (let i = 0; i < s.changes.length; i++) {
    if (!isValidChange(s.changes[i])) {
      throw new Error(
        `유효하지 않은 DiffSpec: changes[${i}] 항목의 필수 필드(category, action, target.name, newValue)가 누락되었거나 부적합합니다.`
      )
    }
  }
}

// ─── 2. 기본 경로 결정 헬퍼 ──────────────────────────────────────

/**
 * 기본 저장 디렉터리 경로 반환
 * Electron 런타임이면 userData/updates/diffs 또는 작업 디렉터리 내 updates/diffs
 */
export function getDefaultExportDirectory(): string {
  try {
    if (app && typeof app.getPath === 'function') {
      const userData = app.getPath('userData')
      return path.join(userData, 'updates', 'diffs')
    }
  } catch {
    // CLI 또는 Vitest 환경 등 Electron 컨텍스트가 없을 때
  }

  return path.resolve(process.cwd(), 'updates', 'diffs')
}

// ─── 3. 파일 저장 및 내보내기 ─────────────────────────────────────

/**
 * 단일 DiffSpec을 JSON 파일로 저장
 */
export async function saveDiffSpecToFile(
  spec: GameUpdateDiffSpec,
  options?: SaveDiffSpecOptions
): Promise<SaveDiffSpecResult> {
  validateDiffSpec(spec)

  let targetPath = options?.filePath
  if (!targetPath) {
    const dir = options?.directory || getDefaultExportDirectory()
    const fileName = options?.fileName || `game-update-diff-${spec.noticeId}.json`
    targetPath = path.join(dir, fileName)
  }

  const parentDir = path.dirname(targetPath)
  await fs.promises.mkdir(parentDir, { recursive: true })

  const jsonContent = JSON.stringify(spec, null, 2)
  await fs.promises.writeFile(targetPath, jsonContent, 'utf-8')

  const byteCount = Buffer.byteLength(jsonContent, 'utf-8')
  return {
    filePath: targetPath,
    byteCount
  }
}

/**
 * 복수의 DiffSpec을 일괄 저장 (옵션에 따라 합본 파일 생성 지원)
 */
export async function saveDiffSpecsBatch(
  specs: GameUpdateDiffSpec[],
  options?: SaveBatchOptions
): Promise<SaveBatchResult> {
  const dir = options?.directory || getDefaultExportDirectory()
  await fs.promises.mkdir(dir, { recursive: true })

  const filePaths: string[] = []

  for (const spec of specs) {
    const { filePath } = await saveDiffSpecToFile(spec, { directory: dir })
    filePaths.push(filePath)
  }

  let combinedFilePath: string | undefined
  if (options?.combine && specs.length > 0) {
    const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, '')
    const combinedName = options.combinedFileName || `game-update-diff-combined-${dateStamp}.json`
    combinedFilePath = path.join(dir, combinedName)

    const combinedData = {
      exportedAt: new Date().toISOString(),
      totalSpecs: specs.length,
      specs
    }

    await fs.promises.writeFile(combinedFilePath, JSON.stringify(combinedData, null, 2), 'utf-8')
  }

  return {
    filePaths,
    combinedFilePath
  }
}

/**
 * Electron 시스템 저장 대화상자(Save Dialog)를 띄워 사용자가 선택한 경로에 DiffSpec 저장
 */
export async function exportDiffSpecWithDialog(
  spec: GameUpdateDiffSpec,
  browserWindow?: BrowserWindow
): Promise<ExportDialogResult> {
  validateDiffSpec(spec)

  const defaultFileName = `game-update-diff-${spec.noticeId}.json`
  const defaultPath = path.join(getDefaultExportDirectory(), defaultFileName)

  const dialogOptions = {
    title: '변경 명세서 (Diff Spec) 내보내기',
    defaultPath,
    filters: [
      { name: 'JSON Diff Spec', extensions: ['json'] },
      { name: '모든 파일', extensions: ['*'] }
    ]
  }

  const result = browserWindow
    ? await dialog.showSaveDialog(browserWindow, dialogOptions)
    : await dialog.showSaveDialog(dialogOptions)

  if (result.canceled || !result.filePath) {
    return { canceled: true }
  }

  await saveDiffSpecToFile(spec, { filePath: result.filePath })
  return {
    canceled: false,
    filePath: result.filePath
  }
}

// ─── 4. 파일 불러오기 및 파싱 ────────────────────────────────────

/**
 * 저장된 JSON 파일로부터 DiffSpec을 읽어 파싱 및 유효성 검증 후 반환
 */
export async function loadDiffSpecFromFile(filePath: string): Promise<GameUpdateDiffSpec> {
  const resolved = path.resolve(filePath)
  if (!fs.existsSync(resolved)) {
    throw new Error(`파일을 찾을 수 없습니다: ${resolved}`)
  }

  const content = await fs.promises.readFile(resolved, 'utf-8')
  let parsed: unknown
  try {
    parsed = JSON.parse(content)
  } catch (err) {
    throw new Error(`JSON 파싱 실패: ${(err as Error).message}`)
  }

  validateDiffSpec(parsed)
  return parsed
}
