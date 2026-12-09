// [4단계] 자동 패치 적용기 (PatchApplier)
import * as fs from 'fs'
import * as path from 'path'
import type {
  AppliedChangeDetail,
  GameUpdateChange,
  GameUpdateDiffSpec,
  PatchOptions,
  PatchResult,
  RollbackResult
} from '@shared/types'
import { loadDiffSpecFromFile, validateDiffSpec } from './diffSpecExporter'

interface BossEntry {
  name: string
  difficulty: string
  price: number
  multiplier?: number
  [key: string]: unknown
}

interface BossDataRoot {
  boss_data: {
    daily?: BossEntry[]
    weekly?: BossEntry[]
    monthly?: BossEntry[]
    seasonal?: BossEntry[]
    [key: string]: BossEntry[] | undefined
  }
}

// ─── 1. 기본 경로 헬퍼 ──────────────────────────────────────────

/**
 * 기본 boss_data.json 파일 경로
 */
export function getDefaultBossDataPath(): string {
  return path.resolve(process.cwd(), 'src', 'shared', 'data', 'boss_data.json')
}

/**
 * 기본 백업 디렉터리 경로
 */
export function getDefaultBackupDir(): string {
  return path.resolve(process.cwd(), 'updates', 'backups')
}

// ─── 2. 백업 및 롤백 ────────────────────────────────────────────

/**
 * 패치 적용 전 원본 boss_data.json 자동 백업
 */
export async function backupBossData(
  targetPath: string,
  noticeId: number,
  backupDir?: string
): Promise<string> {
  const dir = backupDir || getDefaultBackupDir()
  await fs.promises.mkdir(dir, { recursive: true })

  const now = new Date()
  const timestamp = now.toISOString().replace(/[-:]/g, '').replace('T', '_').slice(0, 15)

  const backupFileName = `boss_data_backup_${noticeId}_${timestamp}.json`
  const backupPath = path.join(dir, backupFileName)

  await fs.promises.copyFile(targetPath, backupPath)
  return backupPath
}

/**
 * 백업 파일로부터 원본 boss_data.json 롤백 복원
 */
export async function rollbackPatch(
  backupPath: string,
  targetPath?: string
): Promise<RollbackResult> {
  const dest = targetPath || getDefaultBossDataPath()

  if (!fs.existsSync(backupPath)) {
    throw new Error(`백업 파일을 찾을 수 없습니다: ${backupPath}`)
  }

  await fs.promises.copyFile(backupPath, dest)

  return {
    success: true,
    targetPath: dest,
    restoredFrom: backupPath,
    message: `백업 파일(${path.basename(backupPath)})로부터 복원이 완료되었습니다.`
  }
}

// ─── 3. 보스 데이터 패치 로직 ────────────────────────────────────

/**
 * boss_data 구조에 결정석 변경 사항 적용
 */
export function applyBossPricePatch(
  bossDataRoot: BossDataRoot,
  changes: GameUpdateChange[]
): { updatedBossData: BossDataRoot; details: AppliedChangeDetail[] } {
  // 깊은 복사로 불변성 유지
  const cloned: BossDataRoot = JSON.parse(JSON.stringify(bossDataRoot))
  const details: AppliedChangeDetail[] = []

  for (const change of changes) {
    if (change.category !== 'boss_price') {
      details.push({
        category: change.category,
        target: { name: change.target.name, difficulty: change.target.difficulty },
        action: change.action,
        oldValue: change.currentValue,
        newValue: change.newValue,
        status: 'skipped',
        message: '현재 자동 패치 지원 외 카테고리 (수동 검토 필요)'
      })
      continue
    }

    const { name, difficulty } = change.target
    let found = false

    // daily, weekly, monthly, seasonal 모든 주기 순회
    for (const [cycleName, entries] of Object.entries(cloned.boss_data)) {
      if (!Array.isArray(entries)) continue

      const index = entries.findIndex(
        (b) => b.name === name && (!difficulty || b.difficulty === difficulty)
      )

      if (index !== -1) {
        found = true
        const targetEntry = entries[index]
        const oldPrice = targetEntry.price
        const newPrice = Number(change.newValue)

        if (change.action === 'update') {
          if (oldPrice === newPrice) {
            details.push({
              category: 'boss_price',
              target: { name, difficulty: targetEntry.difficulty },
              action: 'update',
              oldValue: oldPrice,
              newValue: newPrice,
              status: 'skipped',
              message: `[${cycleName}] ${name}(${targetEntry.difficulty}) 이미 동일한 가격(${newPrice.toLocaleString()} 메소)이 적용되어 있음`
            })
          } else {
            targetEntry.price = newPrice
            details.push({
              category: 'boss_price',
              target: { name, difficulty: targetEntry.difficulty },
              action: 'update',
              oldValue: oldPrice,
              newValue: newPrice,
              status: 'applied',
              message: `[${cycleName}] ${name}(${targetEntry.difficulty}) 결정석 가격 갱신 (${oldPrice.toLocaleString()} -> ${newPrice.toLocaleString()})`
            })
          }
        } else if (change.action === 'remove') {
          entries.splice(index, 1)
          details.push({
            category: 'boss_price',
            target: { name, difficulty: targetEntry.difficulty },
            action: 'remove',
            oldValue: oldPrice,
            newValue: newPrice,
            status: 'applied',
            message: `[${cycleName}] ${name}(${targetEntry.difficulty}) 결정석 제거 완료`
          })
        }
        break
      }
    }

    if (!found) {
      if (change.action === 'add') {
        const newEntry: BossEntry = {
          name,
          difficulty: difficulty || '노멀',
          price: Number(change.newValue)
        }
        if (!cloned.boss_data.weekly) cloned.boss_data.weekly = []
        cloned.boss_data.weekly.push(newEntry)

        details.push({
          category: 'boss_price',
          target: { name, difficulty: newEntry.difficulty },
          action: 'add',
          newValue: change.newValue,
          status: 'applied',
          message: `신규 보스 ${name}(${newEntry.difficulty}) 주간 보스로 등록 완료`
        })
      } else {
        details.push({
          category: 'boss_price',
          target: { name, difficulty },
          action: change.action,
          oldValue: change.currentValue,
          newValue: change.newValue,
          status: 'failed',
          message: `일치하는 보스/난이도를 찾지 못했습니다 (${name}${difficulty ? ` ${difficulty}` : ''})`
        })
      }
    }
  }

  return { updatedBossData: cloned, details }
}

// ─── 4. 종합 패치 실행기 ─────────────────────────────────────────

/**
 * GameUpdateDiffSpec을 실제 파일에 적용
 */
export async function applyDiffSpec(
  spec: GameUpdateDiffSpec,
  options?: PatchOptions
): Promise<PatchResult> {
  validateDiffSpec(spec)

  const targetPath = options?.bossDataPath || getDefaultBossDataPath()
  if (!fs.existsSync(targetPath)) {
    throw new Error(`패치 대상 파일을 찾을 수 없습니다: ${targetPath}`)
  }

  const raw = await fs.promises.readFile(targetPath, 'utf-8')
  let root: BossDataRoot
  try {
    root = JSON.parse(raw)
  } catch (err) {
    throw new Error(`대상 파일 JSON 파싱 실패: ${(err as Error).message}`)
  }

  if (!root.boss_data) {
    throw new Error('유효하지 않은 boss_data 구조입니다.')
  }

  const { updatedBossData, details } = applyBossPricePatch(root, spec.changes)

  const appliedCount = details.filter((d) => d.status === 'applied').length
  const skippedCount = details.filter((d) => d.status === 'skipped').length
  const failedCount = details.filter((d) => d.status === 'failed').length

  let backupPath: string | undefined

  if (!options?.dryRun && appliedCount > 0) {
    // 1. 패치 전 백업
    if (options?.createBackup !== false) {
      backupPath = await backupBossData(targetPath, spec.noticeId, options?.backupDir)
    }

    // 2. 파일 쓰기
    const jsonOutput = JSON.stringify(updatedBossData, null, 2)
    await fs.promises.writeFile(targetPath, jsonOutput, 'utf-8')
  }

  const isDry = !!options?.dryRun
  const prefix = isDry ? '[시뮬레이션 (Dry-Run)] ' : ''
  const message = `${prefix}패치 결과: 총 ${spec.changes.length}건 중 ${appliedCount}건 적용, ${skippedCount}건 건너뜀, ${failedCount}건 실패`

  return {
    success: failedCount === 0 && appliedCount > 0,
    noticeId: spec.noticeId,
    totalChanges: spec.changes.length,
    appliedCount,
    skippedCount,
    failedCount,
    backupPath,
    details,
    message
  }
}

/**
 * 저장된 game-update-diff.json 파일 경로로부터 직접 패치 적용
 */
export async function applyDiffSpecFile(
  diffFilePath: string,
  options?: PatchOptions
): Promise<PatchResult> {
  const spec = await loadDiffSpecFromFile(diffFilePath)
  return applyDiffSpec(spec, options)
}
