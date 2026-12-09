#!/usr/bin/env node
/**
 * scripts/apply-patch.mjs
 * 
 * 정형 변경 명세서(game-update-diff.json)를 읽어
 * 앱 데이터(boss_data.json 등)에 자동으로 diff를 반영하는 패치 CLI 도구
 * 
 * 사용법:
 *   node scripts/apply-patch.mjs [path-to-diff.json] [options]
 * 
 * 옵션:
 *   --file <path>       적용할 diff spec 파일 경로 (미지정 시 updates/diffs 내 최신 파일)
 *   --dry-run           실제 파일 수정 없이 적용 시뮬레이션만 수행
 *   --no-backup         패치 전 백업 생성을 건너뜀
 *   --rollback <path>   지정된 백업 파일로부터 boss_data.json 롤백 복원
 *   --target <path>     수정할 boss_data.json 파일 경로 직접 지정
 *   --help              도움말 출력
 */

import { readFileSync, existsSync, readdirSync, statSync, copyFileSync, writeFileSync } from 'fs'
import { resolve, join, basename } from 'path'

const args = process.argv.slice(2)

function printHelp() {
  console.log(`
┌─────────────────────────────────────────────────────────────┐
│  Maple Income - 자동 패치 적용기 CLI (PatchApplier)         │
└─────────────────────────────────────────────────────────────┘

사용법:
  node scripts/apply-patch.mjs [file] [options]

옵션:
  --file <path>       적용할 diff spec JSON 파일 경로
  --dry-run           파일을 수정하지 않고 시뮬레이션만 실행
  --no-backup         패치 전 자동 백업 생성 건너뛰기
  --rollback <path>   지정된 백업 파일로부터 롤백 복원 실행
  --target <path>     대상 boss_data.json 경로 지정
  --help              도움말 표시
`)
}

if (args.includes('--help') || args.includes('-h')) {
  printHelp()
  process.exit(0)
}

function getArgValue(flag) {
  const idx = args.indexOf(flag)
  return idx !== -1 && idx + 1 < args.length ? args[idx + 1] : null
}

const isDryRun = args.includes('--dry-run')
const noBackup = args.includes('--no-backup')
const rollbackFile = getArgValue('--rollback')
const customTarget = getArgValue('--target')
const customFile = getArgValue('--file') || args.find(a => !a.startsWith('--') && a.endsWith('.json'))

const defaultBossDataPath = resolve(process.cwd(), 'src', 'shared', 'data', 'boss_data.json')
const targetPath = customTarget ? resolve(customTarget) : defaultBossDataPath
const defaultDiffsDir = resolve(process.cwd(), 'updates', 'diffs')
const defaultBackupDir = resolve(process.cwd(), 'updates', 'backups')

// ─── 1. 롤백 모드 ────────────────────────────────────────────────

if (rollbackFile) {
  const rollbackPath = resolve(rollbackFile)
  console.log(`\n🔄 [Maple Income] 롤백 복원 실행: ${rollbackPath} ➔ ${targetPath}`)
  if (!existsSync(rollbackPath)) {
    console.error(`❌ 백업 파일을 찾을 수 없습니다: ${rollbackPath}`)
    process.exit(1)
  }
  copyFileSync(rollbackPath, targetPath)
  console.log(`✅ ${basename(targetPath)} 파일이 성공적으로 복원되었습니다.\n`)
  process.exit(0)
}

// ─── 2. Diff 파일 탐색 ──────────────────────────────────────────

let diffFilePath = customFile ? resolve(customFile) : null

if (!diffFilePath) {
  if (existsSync(defaultDiffsDir)) {
    const files = readdirSync(defaultDiffsDir)
      .filter(f => f.endsWith('.json') && !f.includes('combined'))
      .map(f => ({ name: f, time: statSync(join(defaultDiffsDir, f)).mtimeMs }))
      .sort((a, b) => b.time - a.time)

    if (files.length > 0) {
      diffFilePath = join(defaultDiffsDir, files[0].name)
    }
  }
}

if (!diffFilePath || !existsSync(diffFilePath)) {
  console.error('\n❌ 적용할 변경 명세서(diff spec) 파일을 찾지 못했습니다.')
  console.error('   사용법: node scripts/apply-patch.mjs <diff-file.json> 또는 npm run export:diff 로 먼저 명세서를 생성하세요.\n')
  process.exit(1)
}

// ─── 3. 명세서 및 보스 데이터 로드 ────────────────────────────────

console.log('\n🚀 [Maple Income] 자동 패치 적용기 (PatchApplier) 시작')
console.log(`📄 명세서 파일: ${diffFilePath}`)
console.log(`🎯 대상 데이터: ${targetPath}`)
if (isDryRun) console.log('💡 [시뮬레이션 모드] 실제 파일 수정은 수행하지 않습니다.')

let spec
try {
  spec = JSON.parse(readFileSync(diffFilePath, 'utf-8'))
} catch (err) {
  console.error('❌ 명세서 파일 파싱 실패:', err.message)
  process.exit(1)
}

if (!spec || !Array.isArray(spec.changes)) {
  console.error('❌ 유효하지 않은 diff spec 구조입니다 (changes 배열 누락).')
  process.exit(1)
}

let bossDataRoot
try {
  bossDataRoot = JSON.parse(readFileSync(targetPath, 'utf-8'))
} catch (err) {
  console.error('❌ 대상 boss_data.json 파싱 실패:', err.message)
  process.exit(1)
}

// ─── 4. 변경점 적용 ──────────────────────────────────────────────

console.log(`\n📌 공지: #${spec.noticeId} ${spec.noticeTitle || '(제목 없음)'}`)
console.log(`📊 변경 요청 건수: ${spec.changes.length}건\n`)

const cloned = JSON.parse(JSON.stringify(bossDataRoot))
const results = []

for (const change of spec.changes) {
  if (change.category !== 'boss_price') {
    results.push({
      change,
      status: 'skipped',
      message: `[${change.category}] 자동 패치 미지원 카테고리 (수동 검토)`
    })
    continue
  }

  const { name, difficulty } = change.target
  let found = false

  for (const [cycleName, entries] of Object.entries(cloned.boss_data || {})) {
    if (!Array.isArray(entries)) continue
    const idx = entries.findIndex(b => b.name === name && (!difficulty || b.difficulty === difficulty))
    if (idx !== -1) {
      found = true
      const targetEntry = entries[idx]
      const oldPrice = targetEntry.price
      const newPrice = Number(change.newValue)

      if (change.action === 'update') {
        targetEntry.price = newPrice
        results.push({
          change,
          status: 'applied',
          message: `[${cycleName}] ${name}(${targetEntry.difficulty}): ${oldPrice.toLocaleString()} ➔ ${newPrice.toLocaleString()} 메소`
        })
      } else if (change.action === 'remove') {
        entries.splice(idx, 1)
        results.push({
          change,
          status: 'applied',
          message: `[${cycleName}] ${name}(${targetEntry.difficulty}): 결정석 제거 완료`
        })
      }
      break
    }
  }

  if (!found) {
    if (change.action === 'add') {
      const newEntry = { name, difficulty: difficulty || '노멀', price: Number(change.newValue) }
      if (!cloned.boss_data.weekly) cloned.boss_data.weekly = []
      cloned.boss_data.weekly.push(newEntry)
      results.push({
        change,
        status: 'applied',
        message: `신규 등록: ${name}(${newEntry.difficulty}) ${newEntry.price.toLocaleString()} 메소`
      })
    } else {
      results.push({
        change,
        status: 'failed',
        message: `보스를 찾지 못함: ${name} (${difficulty || '난이도 미지정'})`
      })
    }
  }
}

// ─── 5. 결과 리포트 출력 ──────────────────────────────────────────

let appliedCount = 0
let skippedCount = 0
let failedCount = 0

for (const r of results) {
  if (r.status === 'applied') {
    appliedCount++
    console.log(`   ✔ [적용] ${r.message}`)
  } else if (r.status === 'skipped') {
    skippedCount++
    console.log(`   ↷ [스킵] ${r.message}`)
  } else {
    failedCount++
    console.log(`   ✖ [실패] ${r.message}`)
  }
}

console.log(`\n📈 요약: ${appliedCount}건 적용, ${skippedCount}건 건너뜀, ${failedCount}건 실패`)

// ─── 6. 파일 저장 및 백업 ────────────────────────────────────────

if (!isDryRun && appliedCount > 0) {
  if (!noBackup) {
    if (!existsSync(defaultBackupDir)) {
      mkdirSync(defaultBackupDir, { recursive: true })
    }
    const timestamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '_').slice(0, 15)
    const backupPath = join(defaultBackupDir, `boss_data_backup_${spec.noticeId}_${timestamp}.json`)
    copyFileSync(targetPath, backupPath)
    console.log(`💾 원본 자동 백업 완료: ${backupPath}`)
  }

  writeFileSync(targetPath, JSON.stringify(cloned, null, 2), 'utf-8')
  console.log(`✨ ${basename(targetPath)} 파일에 패치가 성공적으로 반영되었습니다!\n`)
} else if (isDryRun) {
  console.log('💡 시뮬레이션 모드이므로 파일이 변경되지 않았습니다.\n')
} else {
  console.log('ℹ️ 적용할 변경 사항이 없어 파일이 수정되지 않았습니다.\n')
}
