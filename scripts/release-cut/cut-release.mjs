// 릴리스 자르기: 버전 올림 → CHANGELOG [Unreleased]를 새 버전으로 → 검증 → 커밋·태그 → main과 태그 푸시.
// 태그가 올라가면 .github/workflows/release.yml이 빌드·게시·Pages·릴리스 노트를 이어서 처리한다.
//
// 사용법:
//   npm run release:cut -- <patch|minor|major|X.Y.Z> [-m "feat: 작업 요약"] [--dry-run] [--no-push]
//
// 조건: main 브랜치, origin/main과 같은 커밋, CHANGELOG.md 외 변경 없음, [Unreleased]에 내용이 있음.
import { execFileSync, spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  kstDate,
  nextVersion,
  promoteUnreleased,
  setLockVersion,
  setPackageVersion
} from './releaseLib.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const FILES = ['package.json', 'package-lock.json', 'CHANGELOG.md']

function parseArgs(argv) {
  const args = { bump: null, message: null, dryRun: false, push: true }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--dry-run') args.dryRun = true
    else if (arg === '--no-push') args.push = false
    else if (arg === '-m' || arg === '--message') args.message = argv[++i]
    else if (!args.bump) args.bump = arg
    else throw new Error(`알 수 없는 인자: ${arg}`)
  }
  if (!args.bump) {
    throw new Error(
      '올릴 버전을 지정하세요: npm run release:cut -- <patch|minor|major|X.Y.Z> [-m "feat: 요약"]'
    )
  }
  if (args.message !== null && !args.message?.trim())
    throw new Error('-m 뒤에 커밋 메시지가 없습니다.')
  return args
}

// 앞 공백은 남긴다: git status --porcelain의 첫 줄 " M file"이 잘리지 않게
function git(...args) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trimEnd()
}

function step(title) {
  console.log(`\n▶ ${title}`)
}

function run(command) {
  console.log(`  $ ${command}`)
  const result = spawnSync(command, { cwd: root, stdio: 'inherit', shell: true })
  if (result.status !== 0) throw new Error(`실패: ${command}`)
}

function checkRepoState(version) {
  const branch = git('rev-parse', '--abbrev-ref', 'HEAD')
  if (branch !== 'main') throw new Error(`main 브랜치에서 실행하세요 (지금: ${branch}).`)

  git('fetch', 'origin', 'main', '--tags')
  const [local, remote] = [git('rev-parse', 'HEAD'), git('rev-parse', 'origin/main')]
  if (local !== remote) {
    throw new Error('main이 origin/main과 다릅니다. git pull 또는 푸시로 먼저 맞춰 주세요.')
  }

  const dirty = git('status', '--porcelain')
    .split('\n')
    .filter(Boolean)
    .map((line) => line.slice(3))
    .filter((file) => file !== 'CHANGELOG.md')
  if (dirty.length > 0) {
    throw new Error(`CHANGELOG.md 외에 커밋하지 않은 변경이 있습니다:\n  ${dirty.join('\n  ')}`)
  }

  if (git('tag', '--list', `v${version}`)) throw new Error(`태그 v${version}가 이미 있습니다.`)
}

function main() {
  const args = parseArgs(process.argv.slice(2))
  const read = (file) => readFileSync(path.join(root, file), 'utf8')
  const original = Object.fromEntries(FILES.map((file) => [file, read(file)]))

  const current = JSON.parse(original['package.json']).version
  const version = nextVersion(current, args.bump)
  const tag = `v${version}`
  const date = kstDate()
  const type = args.bump === 'patch' ? 'fix' : 'feat'
  const message = `${args.message?.trim() ?? `${type}: 릴리스`} (${tag})`

  const next = {
    'package.json': setPackageVersion(original['package.json'], version),
    'package-lock.json': setLockVersion(original['package-lock.json'], version),
    'CHANGELOG.md': promoteUnreleased(original['CHANGELOG.md'], version, date)
  }

  console.log(`릴리스 ${current} → ${version} (${date} KST)`)
  console.log(`커밋 메시지: ${message}`)

  if (args.dryRun) {
    const section = next['CHANGELOG.md'].match(
      new RegExp(`## \\[${version.replace(/\./g, '\\.')}\\][\\s\\S]*?(?=\\n## \\[|$)`)
    )
    console.log(`\n--- CHANGELOG 미리보기 ---\n${section?.[0].trim()}\n`)
    console.log('--dry-run: 파일·git은 바꾸지 않았습니다.')
    return
  }

  step('저장소 상태 확인')
  checkRepoState(version)

  // 검증은 파일을 바꾸기 전에 돌려서, 실패하면 작업 트리가 그대로 남게 한다
  step('타입 검사 · 린트 · 단위 테스트')
  run('npm run typecheck')
  run('npm run lint:app')
  run('npm test')

  step('버전·CHANGELOG 반영')
  try {
    for (const file of FILES) writeFileSync(path.join(root, file), next[file], 'utf8')
    git('add', ...FILES)
    git('commit', '-m', message)
  } catch (error) {
    // 커밋 전 실패: 파일을 원래대로 돌리고 스테이징도 푼다
    for (const file of FILES) writeFileSync(path.join(root, file), original[file], 'utf8')
    try {
      git('reset', '--quiet', '--', ...FILES)
    } catch {
      // 스테이징 해제 실패는 무시한다 (파일 내용은 이미 원래대로다)
    }
    throw error
  }
  git('tag', tag)
  console.log(`  커밋·태그 완료: ${tag}`)

  if (!args.push) {
    console.log(`\n--no-push: 푸시하지 않았습니다. 올릴 때: git push --atomic origin main ${tag}`)
    return
  }

  step('main과 태그 푸시')
  try {
    git('push', '--atomic', 'origin', 'main', tag)
  } catch (error) {
    console.error(
      `\n푸시하지 못했습니다. 커밋과 태그는 로컬에 있습니다.\n` +
        `  다시 올리기: git push --atomic origin main ${tag}\n` +
        `  취소하기:   git tag -d ${tag} && git reset --soft HEAD~1   (바뀐 파일은 스테이징에 남음)`
    )
    throw error
  }

  console.log(`\n✅ ${tag} 푸시 완료. GitHub Actions의 Release 워크플로가 빌드·배포를 이어 갑니다.`)
}

try {
  main()
} catch (error) {
  console.error(`\n❌ ${error.message}`)
  process.exit(1)
}
