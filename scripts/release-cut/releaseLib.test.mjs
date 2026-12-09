import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  kstDate,
  nextVersion,
  promoteUnreleased,
  setLockVersion,
  setPackageVersion
} from './releaseLib.mjs'

test('nextVersion: patch/minor/major', () => {
  assert.equal(nextVersion('2.77.0', 'patch'), '2.77.1')
  assert.equal(nextVersion('2.77.3', 'minor'), '2.78.0')
  assert.equal(nextVersion('2.77.3', 'major'), '3.0.0')
})

test('nextVersion: 직접 지정은 현재보다 커야 한다', () => {
  assert.equal(nextVersion('2.77.0', '2.80.0'), '2.80.0')
  assert.equal(nextVersion('2.77.0', 'v2.77.10'), '2.77.10')
  assert.throws(() => nextVersion('2.77.0', '2.77.0'), /커야/)
  assert.throws(() => nextVersion('2.77.0', '2.9.9'), /커야/)
  assert.throws(() => nextVersion('2.77.0', 'minr'), /X\.Y\.Z/)
})

test('kstDate: UTC 15시 이후는 KST 다음 날', () => {
  assert.equal(kstDate(new Date('2026-12-03T14:59:00Z')), '2026-12-03')
  assert.equal(kstDate(new Date('2026-12-03T15:00:00Z')), '2026-12-04')
})

const CHANGELOG = `# Changelog

소개

---

## [Unreleased]

### 신규 기능

- **새 기능**: 설명

## [2.77.0] - 2026-12-01

### 개선

- 이전 항목
`

test('promoteUnreleased: [Unreleased] 내용을 새 버전 섹션으로 옮긴다', () => {
  const result = promoteUnreleased(CHANGELOG, '2.78.0', '2026-12-03')
  assert.equal(
    result,
    `# Changelog

소개

---

## [Unreleased]

## [2.78.0] - 2026-12-03

### 신규 기능

- **새 기능**: 설명

## [2.77.0] - 2026-12-01

### 개선

- 이전 항목
`
  )
})

test('promoteUnreleased: 뒤에 섹션이 없을 때', () => {
  const result = promoteUnreleased('# C\n\n## [Unreleased]\n\n- 항목\n', '1.0.0', '2026-01-01')
  assert.equal(result, '# C\n\n## [Unreleased]\n\n## [1.0.0] - 2026-01-01\n\n- 항목\n')
})

test('promoteUnreleased: CRLF도 LF로 맞춰 처리한다', () => {
  const result = promoteUnreleased(CHANGELOG.replace(/\n/g, '\r\n'), '2.78.0', '2026-12-03')
  assert.ok(!result.includes('\r'))
  assert.match(result, /## \[2\.78\.0\] - 2026-12-03\n\n### 신규 기능/)
})

test('promoteUnreleased: 비었거나 이미 있으면 오류', () => {
  const empty = CHANGELOG.replace(/### 신규 기능\n\n- \*\*새 기능\*\*: 설명\n\n/, '')
  assert.throws(() => promoteUnreleased(empty, '2.78.0', '2026-12-03'), /비어 있습니다/)
  assert.throws(() => promoteUnreleased(CHANGELOG, '2.77.0', '2026-12-03'), /이미 있습니다/)
  assert.throws(() => promoteUnreleased('# C\n', '1.0.0', '2026-01-01'), /Unreleased/)
})

test('setPackageVersion: 최상위 version만 바꾸고 서식은 그대로', () => {
  const text =
    '{\n  "name": "x",\n  "version": "2.77.0",\n  "dependencies": {\n    "a": "1.0.0"\n  }\n}\n'
  assert.equal(setPackageVersion(text, '2.78.0'), text.replace('2.77.0', '2.78.0'))
  assert.throws(() => setPackageVersion('{}', '1.0.0'), /찾지 못했습니다/)
})

test('setLockVersion: 루트 버전 두 곳을 바꾼다', () => {
  const lock = {
    name: 'x',
    version: '2.77.0',
    packages: { '': { version: '2.77.0' }, 'node_modules/a': { version: '1.0.0' } }
  }
  const result = JSON.parse(setLockVersion(JSON.stringify(lock, null, 2), '2.78.0'))
  assert.equal(result.version, '2.78.0')
  assert.equal(result.packages[''].version, '2.78.0')
  assert.equal(result.packages['node_modules/a'].version, '1.0.0')
})
