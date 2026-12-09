// PR 검사 봇의 공용 로직: 규칙 불러오기·실행·결과 보고서 만들기.
// 규칙 작성법은 scripts/pr-check/README.md 참고.
import { spawnSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

export const COMMENT_MARKER = '<!-- pr-check-bot -->'
const SEVERITIES = new Set(['error', 'warning'])
const COMMAND_TAIL_LINES = 40

/** 규칙의 check()가 돌려줄 결과 */
export const pass = (message) => ({ status: 'pass', message })
export const fail = (message, details = []) => ({ status: 'fail', message, details })
export const skip = (message) => ({ status: 'skip', message })

/** 경로가 패턴(문자열 접두사 또는 정규식) 중 하나와 맞는지 */
export function matchesAny(filePath, patterns) {
  return patterns.some((p) => (p instanceof RegExp ? p.test(filePath) : filePath.startsWith(p)))
}

/** git diff --name-status -z 출력 → [{ status, path }] (이름 바꿈은 새 경로만) */
export function parseNameStatus(output) {
  const parts = output.split('\0').filter((part) => part !== '')
  const files = []
  for (let i = 0; i < parts.length; i++) {
    const status = parts[i][0]
    if (status === 'R' || status === 'C') {
      files.push({ status, path: parts[i + 2] })
      i += 2
    } else {
      files.push({ status, path: parts[i + 1] })
      i += 1
    }
  }
  return files
}

function validateRule(rule, file) {
  const problems = []
  if (!rule || typeof rule !== 'object') problems.push('default export가 객체가 아닙니다')
  else {
    if (!rule.id) problems.push('id가 없습니다')
    if (!rule.title) problems.push('title이 없습니다')
    if (!SEVERITIES.has(rule.severity))
      problems.push("severity는 'error' 또는 'warning'이어야 합니다")
    if (typeof rule.check !== 'function' && typeof rule.command !== 'string') {
      problems.push('check(ctx) 함수나 command 문자열 중 하나가 있어야 합니다')
    }
  }
  if (problems.length > 0) throw new Error(`규칙 파일 ${file}: ${problems.join(', ')}`)
}

/** rules 폴더의 *.mjs를 파일 이름 순서로 불러온다 (_로 시작하는 파일은 건너뜀) */
export async function loadRules(rulesDir) {
  const files = readdirSync(rulesDir)
    .filter((file) => file.endsWith('.mjs') && !file.startsWith('_') && !file.endsWith('.test.mjs'))
    .sort()
  const rules = []
  for (const file of files) {
    const { default: rule } = await import(pathToFileURL(path.join(rulesDir, file)).href)
    validateRule(rule, file)
    if (rules.some((r) => r.id === rule.id))
      throw new Error(`규칙 id가 겹칩니다: ${rule.id} (${file})`)
    rules.push(rule)
  }
  return rules
}

// 명령 출력의 ANSI 색 코드를 지운다
// eslint-disable-next-line no-control-regex
const ANSI = /\u001b\[[0-9;?]*[ -/]*[@-~]/g

function runCommand(command, cwd) {
  console.log(`  $ ${command}`)
  const result = spawnSync(`${command} 2>&1`, {
    cwd,
    shell: true,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024
  })
  const output = (result.stdout ?? '').replace(ANSI, '')
  process.stdout.write(output)
  if (result.status === 0) return pass()
  const tail = output.trimEnd().split(/\r?\n/).slice(-COMMAND_TAIL_LINES)
  return fail(`\`${command}\` 실패 (종료 코드 ${result.status ?? result.signal})`, tail)
}

/** 규칙을 차례로 실행해 [{ rule, result }]를 돌려준다. 규칙 안의 예외는 그 규칙의 실패로 기록한다. */
export async function runRules(rules, ctx, { skipCommands = false, cwd = process.cwd() } = {}) {
  const outcomes = []
  for (const rule of rules) {
    console.log(`\n▶ [${rule.id}] ${rule.title}`)
    let result
    try {
      if (rule.command) {
        result = skipCommands ? skip('--skip-commands로 건너뜀') : runCommand(rule.command, cwd)
      } else {
        result = (await rule.check(ctx)) ?? pass()
      }
    } catch (error) {
      result = fail('규칙 실행 중 오류가 났습니다.', [String(error?.stack ?? error)])
    }
    console.log(`  → ${result.status}${result.message ? `: ${result.message}` : ''}`)
    outcomes.push({ rule, result })
  }
  return outcomes
}

export function summarize(outcomes) {
  const failed = outcomes.filter((o) => o.result.status === 'fail')
  const errors = failed.filter((o) => o.rule.severity === 'error').length
  return { errors, warnings: failed.length - errors, ok: errors === 0 }
}

function icon({ rule, result }) {
  if (result.status === 'pass') return '✅'
  if (result.status === 'skip') return '⏭️'
  return rule.severity === 'error' ? '❌' : '⚠️'
}

const cell = (text) =>
  String(text ?? '')
    .replace(/\|/g, '\\|')
    .replace(/\r?\n/g, ' ')

// PR 댓글은 65,536자까지라 규칙 하나의 세부 내용은 끝부분만 남긴다
const DETAIL_MAX_CHARS = 6000

function detailText(details) {
  const text = details.join('\n').replace(/```/g, "'''")
  return text.length > DETAIL_MAX_CHARS ? `…(앞부분 생략)\n${text.slice(-DETAIL_MAX_CHARS)}` : text
}

/** PR 댓글·Step Summary용 마크다운 */
export function renderReport(outcomes, { headSha } = {}) {
  const { errors, warnings, ok } = summarize(outcomes)
  const headline = ok
    ? `### ✅ PR 검사 통과${warnings ? ` (경고 ${warnings}건)` : ''}`
    : `### ❌ PR 검사 실패 (오류 ${errors}건${warnings ? `, 경고 ${warnings}건` : ''})`

  const rows = outcomes.map(
    (o) => `| ${icon(o)} | ${cell(o.rule.title)} | ${cell(o.result.message ?? '')} |`
  )

  const detailBlocks = outcomes
    .filter((o) => o.result.status === 'fail' && o.result.details?.length)
    .map(
      (o) =>
        `<details><summary>${icon(o)} ${o.rule.title}</summary>\n\n` +
        '```text\n' +
        detailText(o.result.details) +
        '\n```\n\n</details>'
    )

  return [
    COMMENT_MARKER,
    headline,
    '',
    '| | 규칙 | 결과 |',
    '| :-: | :-- | :-- |',
    ...rows,
    ...(detailBlocks.length ? ['', ...detailBlocks] : []),
    '',
    `<sub>${headSha ? `커밋 ${headSha.slice(0, 7)} · ` : ''}규칙: scripts/pr-check/rules</sub>`,
    ''
  ].join('\n')
}
