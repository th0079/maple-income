// 릴리스 스크립트(cut-release.mjs)의 순수 로직. 파일·git을 건드리지 않아 node:test로 바로 검사한다.

const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/

function parseVersion(version) {
  const match = SEMVER.exec(version)
  if (!match) throw new Error(`버전 형식이 X.Y.Z가 아닙니다: ${version}`)
  return match.slice(1).map(Number)
}

function compareVersions(a, b) {
  const [pa, pb] = [parseVersion(a), parseVersion(b)]
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] - pb[i]
  }
  return 0
}

/** patch|minor|major 또는 X.Y.Z(현재보다 커야 함)를 받아 다음 버전을 돌려준다. */
export function nextVersion(current, bump) {
  const [major, minor, patch] = parseVersion(current)
  if (bump === 'patch') return `${major}.${minor}.${patch + 1}`
  if (bump === 'minor') return `${major}.${minor + 1}.0`
  if (bump === 'major') return `${major + 1}.0.0`
  const explicit = bump.replace(/^v/, '')
  if (compareVersions(explicit, current) <= 0) {
    throw new Error(`새 버전(${explicit})이 현재 버전(${current})보다 커야 합니다.`)
  }
  return explicit
}

/** 게임 기준 시간대(KST)의 오늘 날짜 YYYY-MM-DD */
export function kstDate(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(now)
}

const HEADING = /^## \[([^\]]+)\][^\n]*$/gm

/**
 * CHANGELOG의 [Unreleased] 내용을 새 버전 섹션으로 옮긴다. [Unreleased] 제목은 빈 채로 남긴다.
 * [Unreleased]가 비었거나 같은 버전 섹션이 이미 있으면 오류.
 */
export function promoteUnreleased(changelog, version, date) {
  const text = changelog.replace(/\r\n/g, '\n')
  const headings = [...text.matchAll(HEADING)]
  const index = headings.findIndex((h) => h[1].toLowerCase() === 'unreleased')
  if (index === -1) throw new Error('CHANGELOG.md에 ## [Unreleased] 제목이 없습니다.')
  if (headings.some((h) => h[1] === version)) {
    throw new Error(`CHANGELOG.md에 ## [${version}] 섹션이 이미 있습니다.`)
  }

  const unreleased = headings[index]
  const bodyStart = unreleased.index + unreleased[0].length
  const bodyEnd = headings[index + 1]?.index ?? text.length
  const body = text.slice(bodyStart, bodyEnd).trim()
  if (!body) {
    throw new Error(
      'CHANGELOG.md의 [Unreleased]가 비어 있습니다. 이번 릴리스 내용을 먼저 적어 주세요.'
    )
  }

  const rest = text.slice(bodyEnd)
  return (
    `${text.slice(0, bodyStart)}\n\n## [${version}] - ${date}\n\n${body}\n` +
    (rest ? `\n${rest}` : '')
  )
}

/** package.json 원문에서 최상위 version 값만 바꾼다(나머지 서식은 그대로). */
export function setPackageVersion(packageJsonText, version) {
  let replaced = false
  const next = packageJsonText.replace(/^(\s*"version":\s*")[^"]*(")/m, (_, head, tail) => {
    replaced = true
    return `${head}${version}${tail}`
  })
  if (!replaced) throw new Error('package.json에서 "version"을 찾지 못했습니다.')
  return next
}

/** package-lock.json의 루트 버전 두 곳(version, packages[""].version)을 바꾼다. */
export function setLockVersion(lockText, version) {
  const lock = JSON.parse(lockText)
  lock.version = version
  if (lock.packages?.['']) lock.packages[''].version = version
  return `${JSON.stringify(lock, null, 2)}\n`
}
