/**
 * 전체 패치내역에 설치된 버전 이후의 릴리스 노트 덧붙이기.
 * 앱에 들어 있는 CHANGELOG.md는 설치한 버전까지만 담고 있어, 패치내역을 열면 설치된 버전이 최신으로 보였다.
 * GitHub 릴리스(또는 electron-updater가 받은 업데이트 정보)에서 설치된 버전보다 새 버전의 노트를 받아
 * CHANGELOG와 같은 `## [버전] - 날짜` 블록으로 맨 위(Unreleased 바로 아래)에 끼워 넣는다.
 */
import { toKstDateStr } from '@shared/kstTime'
import { compareVersions } from '@shared/version'

export interface RemoteRelease {
  version: string
  /** YYYY-MM-DD 또는 ISO 날짜 */
  date?: string
  /** 마크다운 본문 */
  notes: string
}

const VERSION_HEADER = /^##\s+\[v?(\d+\.\d+\.\d+)\]/gm

/** 릴리스 날짜를 CHANGELOG처럼 KST 날짜(YYYY-MM-DD)로. GitHub는 UTC 시각을 주므로 하루 밀릴 수 있다 */
function formatReleaseDate(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value.slice(0, 10) : toKstDateStr(date)
}

/** CHANGELOG에 들어 있는 버전 목록 (Unreleased 제외) */
export function listChangelogVersions(markdown: string): string[] {
  return Array.from(markdown.matchAll(VERSION_HEADER), (match) => match[1])
}

/**
 * 설치된 버전보다 새롭고 CHANGELOG에 아직 없는 릴리스를 최신순으로 맨 위에 끼워 넣는다.
 * 넣을 릴리스가 없으면 원본을 그대로 돌려준다.
 */
export function mergeNewerReleases(
  localMarkdown: string,
  releases: RemoteRelease[],
  installedVersion: string
): string {
  const known = new Set(listChangelogVersions(localMarkdown))
  const additions = new Map<string, RemoteRelease>()
  for (const release of releases) {
    const version = release.version.replace(/^v/, '')
    if (!/^\d+\.\d+\.\d+$/.test(version) || known.has(version) || additions.has(version)) continue
    if (!release.notes.trim() || compareVersions(version, installedVersion) <= 0) continue
    additions.set(version, { ...release, version })
  }
  if (additions.size === 0) return localMarkdown

  const blocks = [...additions.values()]
    .sort((a, b) => compareVersions(b.version, a.version))
    .map((release) => {
      const date = release.date ? ` - ${formatReleaseDate(release.date)}` : ''
      return `## [${release.version}]${date}\n\n${release.notes.trim()}\n`
    })
    .join('\n')

  const unreleased = localMarkdown.match(/^##\s+\[Unreleased\][^\n]*\n/im)
  if (unreleased?.index !== undefined) {
    const at = unreleased.index + unreleased[0].length
    return `${localMarkdown.slice(0, at)}\n${blocks}\n${localMarkdown.slice(at).replace(/^\n+/, '')}`
  }
  const firstVersion = localMarkdown.search(/^##\s+\[/m)
  if (firstVersion !== -1) {
    return `${localMarkdown.slice(0, firstVersion)}${blocks}\n${localMarkdown.slice(firstVersion)}`
  }
  return `${localMarkdown.trimEnd()}\n\n${blocks}`
}
