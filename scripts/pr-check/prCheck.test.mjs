import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  COMMENT_MARKER,
  fail,
  loadRules,
  parseNameStatus,
  pass,
  renderReport,
  runRules,
  skip,
  summarize
} from './lib.mjs'

const rulesDir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'rules')
const rules = Object.fromEntries((await loadRules(rulesDir)).map((rule) => [rule.id, rule]))

/** 규칙 테스트용 가짜 컨텍스트. files: { 경로: { status, head, base } } */
function fakeContext({ branch = 'feat-x', title = 'feat: 요약', files = {} } = {}) {
  const buf = (value) => (value === undefined || value === null ? null : Buffer.from(value))
  return {
    branch,
    title,
    files: Object.entries(files).map(([p, f]) => ({ path: p, status: f.status ?? 'M' })),
    readHead: (p) => (Buffer.isBuffer(files[p]?.head) ? files[p].head : buf(files[p]?.head)),
    readBase: (p) => buf(files[p]?.base)
  }
}

test('parseNameStatus: 추가·수정·삭제·이름 바꿈', () => {
  const output = 'A\0a.ts\0M\0dir/b 파일.md\0D\0c.json\0R087\0old.ts\0new.ts\0'
  assert.deepEqual(parseNameStatus(output), [
    { status: 'A', path: 'a.ts' },
    { status: 'M', path: 'dir/b 파일.md' },
    { status: 'D', path: 'c.json' },
    { status: 'R', path: 'new.ts' }
  ])
  assert.deepEqual(parseNameStatus(''), [])
})

test('loadRules: 기본 규칙이 모두 올바르게 정의돼 있다', () => {
  for (const id of [
    'branch-name',
    'pr-title',
    'version-unchanged',
    'utf8-no-bom',
    'forbidden-files',
    'workflow-yaml',
    'typecheck'
  ]) {
    assert.ok(rules[id], `${id} 규칙 없음`)
  }
})

test('branch-name', () => {
  const check = (branch) => rules['branch-name'].check(fakeContext({ branch })).status
  assert.equal(check('feat-release-pr-automation'), 'pass')
  assert.equal(check('fix-a1'), 'pass')
  assert.equal(check('feature/x'), 'fail')
  assert.equal(check('feat-Upper'), 'fail')
  assert.equal(check('chore-x'), 'fail')
  assert.equal(check('feat-'), 'fail')
})

test('pr-title', () => {
  const check = (title) => rules['pr-title'].check(fakeContext({ title })).status
  assert.equal(check('feat: 월간 보스 잠금 추가'), 'pass')
  assert.equal(check('fix(ledger): 합계 오류 수정'), 'pass')
  assert.equal(check('월간 보스 잠금 추가'), 'fail')
  assert.equal(check('feat:붙여씀'), 'fail')
  assert.equal(check('feat: 기능 (v2.78.0)'), 'fail')
})

test('version-unchanged', () => {
  const pkg = (v) => JSON.stringify({ name: 'x', version: v })
  const log = (...versions) => versions.map((v) => `## [${v}] - 2026-01-01\n\n- x\n`).join('\n')
  const check = (files) => rules['version-unchanged'].check(fakeContext({ files })).status

  const same = {
    'package.json': { base: pkg('1.0.0'), head: pkg('1.0.0') },
    'package-lock.json': { base: pkg('1.0.0'), head: pkg('1.0.0') },
    'CHANGELOG.md': {
      base: log('Unreleased', '1.0.0'),
      head: `## [Unreleased]\n\n- 새 항목\n\n${log('1.0.0')}`
    }
  }
  assert.equal(check(same), 'pass')
  assert.equal(
    check({ ...same, 'package.json': { base: pkg('1.0.0'), head: pkg('1.1.0') } }),
    'fail'
  )
  assert.equal(
    check({ ...same, 'CHANGELOG.md': { base: log('1.0.0'), head: log('1.1.0', '1.0.0') } }),
    'fail'
  )
})

test('utf8-no-bom', () => {
  const check = (head, p = 'a.ts', status = 'M') =>
    rules['utf8-no-bom'].check(fakeContext({ files: { [p]: { head, status } } })).status
  assert.equal(check('한글 내용'), 'pass')
  assert.equal(check(Buffer.from([0xef, 0xbb, 0xbf, 0x61])), 'fail')
  assert.equal(check(Buffer.from([0xc7, 0xd1, 0xb1, 0xdb])), 'fail') // CP949 "한글"
  assert.equal(check(Buffer.from([0x89, 0x50]), 'icon.png'), 'skip')
  assert.equal(check(null, 'gone.ts', 'D'), 'skip')
})

test('forbidden-files', () => {
  const check = (p, status = 'A') =>
    rules['forbidden-files'].check(fakeContext({ files: { [p]: { status } } })).status
  assert.equal(check('.env'), 'fail')
  assert.equal(check('config/.env.local'), 'fail')
  assert.equal(check('.env.example'), 'pass')
  assert.equal(check('.claude/settings.local.json'), 'fail')
  assert.equal(check('data/app.sqlite'), 'fail')
  assert.equal(check('.env', 'D'), 'pass')
  assert.equal(check('src/main/env.ts'), 'pass')
})

test('workflow-yaml', () => {
  const check = (files) => rules['workflow-yaml'].check(fakeContext({ files }))
  const checkOne = (head, p = '.github/workflows/sample.yml') => check({ [p]: { head } })

  assert.equal(check({ 'src/main/index.ts': { head: 'export {}' } }).status, 'skip')
  assert.equal(check({ '.github/workflows/gone.yml': { head: null, status: 'D' } }).status, 'skip')
  assert.equal(check({ '.github/workflows/unreadable.yml': { head: null } }).status, 'fail')

  // 정상 케이스: 문자열/배열/매핑 on, 문자열/배열/객체 runs-on, reusable workflow, anchor/alias
  const valid = [
    'name: Sample',
    'on:',
    '  workflow_call:',
    '  workflow_dispatch:',
    'x-common: &env',
    '  NODE_ENV: test',
    'jobs:',
    '  build:',
    '    runs-on: [self-hosted, linux]',
    '    env: *env',
    '    steps:',
    '      - name: "영향 없음(impact: none)"',
    '        run: echo ok',
    '  grouped:',
    '    runs-on:',
    '      group: default',
    '      labels: [ubuntu-latest]',
    '    steps:',
    '      - uses: actions/checkout@v7',
    '  call:',
    '    uses: ./.github/workflows/release.yml'
  ].join('\n')
  assert.equal(checkOne(valid).status, 'pass')
  assert.equal(
    checkOne(
      'on: workflow_call\njobs:\n  j:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo 1'
    ).status,
    'pass'
  )
  assert.equal(
    checkOne(
      'on: [push, pull_request]\njobs:\n  j:\n    runs-on: { group: ci }\n    steps:\n      - run: echo 1'
    ).status,
    'pass'
  )
  assert.equal(
    checkOne(
      Buffer.from(
        '\uFEFFon: push\njobs:\n  j:\n    runs-on: { labels: ubuntu-latest }\n    steps:\n      - run: echo 1',
        'utf8'
      )
    ).status,
    'pass'
  )

  // YAML 문법 오류: 따옴표 없는 콜론+공백, 중복 키, 빈/주석 파일, 다중 문서
  const brokenColon = [
    'name: Broken',
    'on: push',
    'jobs:',
    '  test:',
    '    runs-on: ubuntu-latest',
    '    steps:',
    '      - name: 영향 없음(impact: none) 기록',
    '        run: echo ok'
  ].join('\n')
  const colonRes = checkOne(brokenColon, '.github/workflows/broken.yml')
  assert.equal(colonRes.status, 'fail')
  assert.match(colonRes.details[0], /line 7/)

  assert.equal(
    checkOne('on: push\non: workflow_dispatch\njobs:\n  a:\n    runs-on: x').status,
    'fail'
  )
  assert.equal(checkOne('# comment only\n').status, 'fail')
  assert.equal(checkOne('---\non: push\n---\non: push\n').status, 'fail')

  // on 오형식 차단
  for (const badOn of ['""', '"   "', '[]', '[""]', '{}', '123', 'true']) {
    const y = `on: ${badOn}\njobs:\n  j:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo 1`
    assert.equal(checkOne(y).status, 'fail', `on: ${badOn}은 실패해야 함`)
  }

  // runs-on 오형식 차단
  for (const badRunsOn of [
    '""',
    '[""]',
    '[123]',
    '{}',
    '{ group: "" }',
    '{ labels: [] }',
    '{ labels: [""] }',
    '{ unknown: 1 }'
  ]) {
    const y = `on: push\njobs:\n  j:\n    runs-on: ${badRunsOn}\n    steps:\n      - run: echo 1`
    assert.equal(checkOne(y).status, 'fail', `runs-on: ${badRunsOn}은 실패해야 함`)
  }

  // 상호배타 키 공존 및 빈 uses 차단
  const bothRunAndUses = [
    'on: push',
    'jobs:',
    '  j:',
    '    runs-on: ubuntu-latest',
    '    steps:',
    '      - uses: actions/checkout@v7',
    '        run: echo conflict'
  ].join('\n')
  assert.equal(checkOne(bothRunAndUses).status, 'fail')

  const jobUsesWithSteps = [
    'on: push',
    'jobs:',
    '  call:',
    '    uses: ./.github/workflows/release.yml',
    '    runs-on: ubuntu-latest',
    '    steps:',
    '      - run: echo nope'
  ].join('\n')
  const conflictRes = checkOne(jobUsesWithSteps)
  assert.equal(conflictRes.status, 'fail')
  assert.equal(conflictRes.details.length, 2)

  // 필수 키 누락(on, runs-on/uses, step run/uses) 차단
  const missingKeys = [
    'name: Missing',
    'jobs:',
    '  bad:',
    '    steps:',
    '      - name: empty step'
  ].join('\n')
  const missingRes = checkOne(missingKeys, '.github/workflows/missing.yaml')
  assert.equal(missingRes.status, 'fail')
  assert.equal(missingRes.details.length, 3)

  // 저장소 실제 워크플로 전체가 통과하는지 확인
  const wfDir = path.resolve(rulesDir, '../../../.github/workflows')
  const realFiles = Object.fromEntries(
    readdirSync(wfDir)
      .filter((name) => /\.ya?ml$/i.test(name))
      .map((name) => [`.github/workflows/${name}`, { head: readFileSync(path.join(wfDir, name)) }])
  )
  assert.equal(check(realFiles).status, 'pass')
})

test('runRules: 예외는 그 규칙의 실패로, 명령은 --skip-commands로 건너뛴다', async () => {
  const outcomes = await runRules(
    [
      {
        id: 'boom',
        title: '터짐',
        severity: 'error',
        check: () => {
          throw new Error('x')
        }
      },
      { id: 'cmd', title: '명령', severity: 'error', command: 'exit 1' },
      { id: 'none', title: '반환 없음', severity: 'warning', check: () => undefined }
    ],
    fakeContext(),
    { skipCommands: true }
  )
  assert.deepEqual(
    outcomes.map((o) => o.result.status),
    ['fail', 'skip', 'pass']
  )
})

test('summarize·renderReport: 경고만 있으면 통과', () => {
  const error = { id: 'e', title: '오류 규칙', severity: 'error' }
  const warning = { id: 'w', title: '경고 | 규칙', severity: 'warning' }

  const warnOnly = [
    { rule: error, result: pass() },
    { rule: warning, result: fail('문서 없음', ['src/a.ts']) }
  ]
  assert.deepEqual(summarize(warnOnly), { errors: 0, warnings: 1, ok: true })
  const report = renderReport(warnOnly, { headSha: 'abcdef1234' })
  assert.ok(report.startsWith(COMMENT_MARKER))
  assert.match(report, /PR 검사 통과 \(경고 1건\)/)
  assert.match(report, /경고 \\\| 규칙/)
  assert.match(report, /커밋 abcdef1/)
  assert.match(report, /<details><summary>⚠️ 경고 \| 규칙<\/summary>/)

  const failed = [
    { rule: error, result: fail('깨짐', ['```코드```']) },
    { rule: warning, result: skip('없음') }
  ]
  assert.equal(summarize(failed).ok, false)
  const failedReport = renderReport(failed)
  assert.match(failedReport, /PR 검사 실패 \(오류 1건\)/)
  assert.ok(
    !failedReport.includes('```코드```'),
    '세부 내용의 ``` 때문에 코드 블록이 깨지면 안 된다'
  )
})

test('renderReport: 세부 내용이 길면 끝부분만 남긴다', () => {
  const rule = { id: 'e', title: '긴 출력', severity: 'error' }
  const lines = Array.from({ length: 2000 }, (_, i) => `줄 ${i} ${'x'.repeat(20)}`)
  const report = renderReport([{ rule, result: fail('깨짐', lines) }])
  assert.ok(report.length < 7000)
  assert.match(report, /앞부분 생략/)
  assert.match(report, /줄 1999 /)
})
