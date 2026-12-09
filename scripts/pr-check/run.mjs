// PR 검사 봇 진입점. GitHub Actions(.github/workflows/pr-check.yml)와 로컬에서 같은 스크립트를 쓴다.
//
// 로컬: npm run pr:check                     (origin/main 대비, 커밋된 변경만)
//       npm run pr:check -- --skip-commands  (빠른 규칙만)
//       npm run pr:check -- --title "feat: 요약" --out report.md
//
// Actions에서는 PR_BASE_SHA · PR_HEAD_SHA · PR_HEAD_REF · PR_TITLE 환경 변수로 PR 정보를 받는다.
import { execFileSync } from 'node:child_process'
import { appendFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadRules, parseNameStatus, renderReport, runRules, summarize } from './lib.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '..', '..')

function parseArgs(argv) {
  const args = { skipCommands: false }
  const valued = {
    '--base': 'base',
    '--head': 'head',
    '--title': 'title',
    '--branch': 'branch',
    '--out': 'out'
  }
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--skip-commands') args.skipCommands = true
    else if (valued[argv[i]]) args[valued[argv[i]]] = argv[++i]
    else throw new Error(`알 수 없는 인자: ${argv[i]}`)
  }
  return args
}

function git(args, options = {}) {
  return execFileSync('git', args, { cwd: root, maxBuffer: 64 * 1024 * 1024, ...options })
}
const gitText = (...args) => git(args, { encoding: 'utf8' }).trim()

function createContext(args) {
  const base = args.base ?? process.env.PR_BASE_SHA ?? 'origin/main'
  const head = args.head ?? process.env.PR_HEAD_SHA ?? 'HEAD'
  const branch =
    args.branch ?? process.env.PR_HEAD_REF ?? gitText('rev-parse', '--abbrev-ref', 'HEAD')
  const title = args.title ?? process.env.PR_TITLE ?? gitText('log', '-1', '--format=%s', head)
  const files = parseNameStatus(
    git(['diff', '--name-status', '-z', '-M', `${base}...${head}`], { encoding: 'utf8' })
  )

  /** 리비전의 파일 내용(Buffer). 없으면 null */
  const show = (rev, filePath) => {
    try {
      return git(['show', `${rev}:${filePath}`], { stdio: ['ignore', 'pipe', 'ignore'] })
    } catch {
      return null
    }
  }

  return {
    base,
    head,
    branch,
    title,
    /** 바뀐 파일 [{ status: 'A'|'M'|'D'|'R'|..., path }] */
    files,
    /** PR 쪽(head) 파일 내용 Buffer, 없으면 null */
    readHead: (filePath) => show(head, filePath),
    /** base 쪽 파일 내용 Buffer, 없으면 null */
    readBase: (filePath) => show(base, filePath)
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const ctx = createContext(args)
  console.log(
    `PR 검사: ${ctx.branch} · "${ctx.title}" · 바뀐 파일 ${ctx.files.length}개 (${ctx.base}...${ctx.head})`
  )

  const rules = await loadRules(path.join(here, 'rules'))
  const outcomes = await runRules(rules, ctx, { skipCommands: args.skipCommands, cwd: root })
  const headSha = gitText('rev-parse', ctx.head)
  const report = renderReport(outcomes, { headSha })

  if (args.out) writeFileSync(path.resolve(args.out), report, 'utf8')
  if (process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, report, 'utf8')
  console.log(`\n${report}`)

  process.exit(summarize(outcomes).ok ? 0 : 1)
}

main().catch((error) => {
  console.error(error)
  process.exit(2)
})
