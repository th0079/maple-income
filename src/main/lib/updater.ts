// [SOLID 리팩터링] S, D 원칙 적용: 자동 업데이트 설정과 이벤트 바인딩 책임을 메인 엔트리에서 분리
import { BrowserWindow, app } from 'electron'
import { is } from '@electron-toolkit/utils'
import { autoUpdater } from 'electron-updater'
import log from './logger'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { releaseNotesToMarkdown } from './releaseNotes'
import { mergeNewerReleases, type RemoteRelease } from './changelogMerge'

autoUpdater.logger = log

let pendingInstallOnQuit = false
let isInstallingUpdate = false

export interface UpdateChangelogResult {
  version: string
  releaseNotes: string
  releaseDate?: string
}

let latestUpdateInfo: {
  version: string
  releaseDate?: string
  releaseNotes?: string | Array<{ version?: string; note?: string | null }> | null
} | null = null

export function configureAutoUpdater(): void {
  // 업데이트 피드는 electron-builder가 package.json#build.publish의 첫 항목(공개 릴리스 저장소)으로 만든
  // resources/app-update.yml을 그대로 쓴다. 공개 저장소라 토큰이 필요 없다.
  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = true

  app.on('before-quit', (event) => {
    if (!pendingInstallOnQuit || isInstallingUpdate) return
    event.preventDefault()
    isInstallingUpdate = true
    setImmediate(() => {
      // 종료 시에는 설치 마법사를 띄우지 않고 조용히 설치만 하고 끝낸다 (재실행 안 함)
      autoUpdater.quitAndInstall(true, false)
    })
  })
}

function resetCursor(mainWindow: BrowserWindow): void {
  mainWindow.webContents.executeJavaScript('document.body.style.cursor = "default"').catch(() => {})
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function renderInlineMarkdown(text: string): string {
  return escapeHtml(text)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
}

function markdownToHtml(content: string): string {
  const lines = content.replace(/\r\n/g, '\n').split('\n')
  const html: string[] = []
  const listStack: string[] = []
  let paragraphLines: string[] = []

  const closeParagraph = (): void => {
    if (paragraphLines.length === 0) return
    html.push(`<p>${paragraphLines.map((line) => renderInlineMarkdown(line)).join('<br />')}</p>`)
    paragraphLines = []
  }

  const closeLists = (targetDepth = 0): void => {
    while (listStack.length > targetDepth) {
      html.push(`</${listStack.pop()}>`)
    }
  }

  for (const line of lines) {
    const trimmed = line.trim()
    const headingMatch = line.match(/^(#{1,6})\s+(.*)$/)
    const unorderedMatch = line.match(/^(\s*)-\s+(.*)$/)
    const orderedMatch = line.match(/^(\s*)\d+\.\s+(.*)$/)

    if (trimmed === '') {
      closeParagraph()
      closeLists()
      continue
    }

    if (trimmed === '---') {
      closeParagraph()
      closeLists()
      html.push('<hr />')
      continue
    }

    if (headingMatch) {
      closeParagraph()
      closeLists()
      const level = headingMatch[1].length
      const title = headingMatch[2].trim()
      let badgeClass = ''
      let idAttr = ''

      if (level === 2) {
        const versionMatch = title.match(/\[(.*?)\]/) || title.match(/(\d+\.\d+\.\d+)/)
        if (versionMatch) {
          const verId = versionMatch[1].replace(/[^a-zA-Z0-9._-]/g, '-')
          idAttr = ` id="v-${verId}"`
        }
      } else if (title.includes('신규') || title.includes('기능') || title.includes('개선')) {
        badgeClass = ' class="badge-feature"'
      } else if (title.includes('버그') || title.includes('수정') || title.includes('오류')) {
        badgeClass = ' class="badge-bug"'
      }
      html.push(`<h${level}${idAttr}${badgeClass}>${renderInlineMarkdown(title)}</h${level}>`)
      continue
    }

    if (unorderedMatch || orderedMatch) {
      closeParagraph()

      const match = unorderedMatch ?? orderedMatch
      const listTag = unorderedMatch ? 'ul' : 'ol'
      const depth = Math.floor((match?.[1].length ?? 0) / 2) + 1

      while (listStack.length < depth) {
        html.push(`<${listTag}>`)
        listStack.push(listTag)
      }

      if (listStack.length > depth) {
        closeLists(depth)
      }

      if (listStack[listStack.length - 1] !== listTag) {
        closeLists(depth - 1)
        html.push(`<${listTag}>`)
        listStack.push(listTag)
      }

      html.push(`<li>${renderInlineMarkdown(match?.[2].trim() ?? '')}</li>`)
      continue
    }

    closeLists()
    paragraphLines.push(trimmed)
  }

  closeParagraph()
  closeLists()

  return html.join('\n')
}

function resolveChangelogPath(): string {
  const appPath = app.getAppPath()
  const candidates = [
    join(appPath, 'CHANGELOG.md'),
    join(process.resourcesPath, 'app.asar', 'CHANGELOG.md'),
    join(process.resourcesPath, 'CHANGELOG.md')
  ]

  for (const filePath of candidates) {
    try {
      readFileSync(filePath, 'utf-8')
      return filePath
    } catch {
      // Try the next candidate.
    }
  }

  throw new Error('CHANGELOG.md 파일을 찾을 수 없습니다.')
}

function loadChangelogContent(): string {
  try {
    return readFileSync(resolveChangelogPath(), 'utf-8')
  } catch (error) {
    log.error('[updater] CHANGELOG load error:', error)
    return '# 변경내역\n\n변경내역을 불러오지 못했습니다.'
  }
}

const RELEASES_API = 'https://api.github.com/repos/th0079/maplestory-income-releases/releases'
const RELEASES_CACHE_MS = 10 * 60 * 1000
let releasesCache: { fetchedAt: number; releases: RemoteRelease[] } | null = null

/** 공개 릴리스 저장소의 최근 릴리스 노트. 실패하면 빈 목록 (성공한 결과만 10분 동안 재사용) */
async function fetchRecentReleases(): Promise<RemoteRelease[]> {
  if (releasesCache && Date.now() - releasesCache.fetchedAt < RELEASES_CACHE_MS) {
    return releasesCache.releases
  }
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), 4000)
  try {
    const res = await fetch(`${RELEASES_API}?per_page=30`, {
      headers: {
        'User-Agent': 'maplestory-income',
        Accept: 'application/vnd.github.v3+json'
      },
      signal: controller.signal
    })
    if (!res.ok) {
      log.warn('[updater] fetchRecentReleases status:', res.status)
      return []
    }
    const data = (await res.json()) as Array<{
      tag_name?: string
      body?: string | null
      draft?: boolean
      prerelease?: boolean
      published_at?: string | null
      created_at?: string | null
    }>
    const releases = (Array.isArray(data) ? data : [])
      .filter((item) => !item.draft && !item.prerelease && item.tag_name && item.body?.trim())
      .map((item) => ({
        version: (item.tag_name as string).replace(/^v/, ''),
        date: item.published_at || item.created_at || undefined,
        notes: releaseNotesToMarkdown((item.body as string).trim())
      }))
    releasesCache = { fetchedAt: Date.now(), releases }
    return releases
  } catch (error) {
    log.warn('[updater] fetchRecentReleases error:', error)
    return []
  } finally {
    clearTimeout(timeoutId)
  }
}

/**
 * 앱 안 전체 패치내역. 설치된 버전의 CHANGELOG.md에 설치 후 나온 릴리스 노트(GitHub 릴리스, 실패 시
 * electron-updater가 받은 최신 업데이트 정보)를 덧붙여 가장 최근 릴리스까지 보여 준다.
 */
export async function getFullChangelog(): Promise<string> {
  const local = loadChangelogContent()
  // 캐시된 목록을 건드리지 않도록 복사해서 쓴다
  const releases = [...(await fetchRecentReleases())]
  if (latestUpdateInfo?.version) {
    const notes = extractNotesFromUpdateInfo(latestUpdateInfo, latestUpdateInfo.version)
    if (notes) {
      releases.push({
        version: latestUpdateInfo.version,
        date: latestUpdateInfo.releaseDate,
        notes
      })
    }
  }
  return mergeNewerReleases(local, releases, app.getVersion())
}

/**
 * electron-updater가 넘긴 릴리스 노트. GitHub 릴리스 노트는 HTML로 오므로 변경 내역 보기가 읽는 마크다운으로 바꾼다
 */
export function extractNotesFromUpdateInfo(
  info: typeof latestUpdateInfo,
  targetVersion?: string
): string | null {
  const raw = pickNotesFromUpdateInfo(info, targetVersion)
  if (!raw) return null
  const markdown = releaseNotesToMarkdown(raw).trim()
  return markdown.length > 0 ? markdown : null
}

function pickNotesFromUpdateInfo(
  info: typeof latestUpdateInfo,
  targetVersion?: string
): string | null {
  if (!info || !info.releaseNotes) return null

  if (typeof info.releaseNotes === 'string') {
    const trimmed = info.releaseNotes.trim()
    return trimmed.length > 0 ? trimmed : null
  }

  if (Array.isArray(info.releaseNotes)) {
    const cleanTarget = targetVersion?.replace(/^v/, '')
    if (cleanTarget) {
      const match = info.releaseNotes.find((n) => n.version?.replace(/^v/, '') === cleanTarget)
      if (match?.note && match.note.trim()) return match.note.trim()
    }
    const first = info.releaseNotes[0]
    if (first?.note && first.note.trim()) return first.note.trim()
  }

  return null
}

export function extractVersionChangelog(content: string, version?: string): string | null {
  if (version && version !== '0.0.0-preview') {
    const clean = version.replace(/^v/, '')
    const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const regex = new RegExp(`## \\[${escaped}\\][^\\n]*\\n([\\s\\S]*?)(?=\\n## \\[|$)`)
    const match = content.match(regex)
    // 요청한 버전의 구간이 없으면 다른 버전 노트를 보여 주지 않는다 (새 버전 업데이트 창에 이전 버전 노트가 뜨던 문제)
    return match && match[1].trim() ? match[1].trim() : null
  }

  // 버전을 정하지 않았으면 가장 최신 릴리스 버전 섹션 (Unreleased 제외)
  const latestMatch = content.match(/## \[(\d+\.\d+\.\d+)\][^\n]*\n([\s\S]*?)(?=\n## \[|$)/)
  if (latestMatch && latestMatch[2].trim()) {
    return latestMatch[2].trim()
  }

  return null
}

async function fetchReleaseNotesFromGitHub(
  version: string
): Promise<{ releaseNotes: string; releaseDate?: string } | null> {
  const clean = version.replace(/^v/, '')
  const tag = `v${clean}`
  const url = `https://api.github.com/repos/th0079/maplestory-income-releases/releases/tags/${tag}`

  try {
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), 4000)
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'maplestory-income',
        Accept: 'application/vnd.github.v3+json'
      },
      signal: controller.signal
    })
    clearTimeout(timeoutId)

    if (res.ok) {
      const data = (await res.json()) as {
        body?: string
        published_at?: string
        created_at?: string
      }
      if (data.body && data.body.trim()) {
        return {
          releaseNotes: releaseNotesToMarkdown(data.body.trim()),
          releaseDate: data.published_at || data.created_at
        }
      }
    }
  } catch (error) {
    log.warn('[updater] fetchReleaseNotesFromGitHub error:', error)
  }
  return null
}

export async function getChangelog(targetVersion?: string): Promise<UpdateChangelogResult> {
  const version = targetVersion || latestUpdateInfo?.version || ''

  // 1. autoUpdater UpdateInfo에서 추출 시도
  const fromUpdateInfo = extractNotesFromUpdateInfo(latestUpdateInfo, version)
  if (fromUpdateInfo) {
    return {
      version: version || latestUpdateInfo?.version || '',
      releaseNotes: fromUpdateInfo,
      releaseDate: latestUpdateInfo?.releaseDate
    }
  }

  // 2. GitHub Release API에서 원격 조회 (버전이 지정되어 있고 preview가 아닌 경우)
  if (version && version !== '0.0.0-preview') {
    const remote = await fetchReleaseNotesFromGitHub(version)
    if (remote && remote.releaseNotes) {
      return {
        version,
        releaseNotes: remote.releaseNotes,
        releaseDate: remote.releaseDate || latestUpdateInfo?.releaseDate
      }
    }
  }

  // 3. 로컬 CHANGELOG.md에서 해당 버전 또는 최신 버전 섹션 추출
  const localContent = loadChangelogContent()
  const localSection = extractVersionChangelog(localContent, version)
  if (localSection) {
    return {
      version: version || '최신',
      releaseNotes: localSection,
      releaseDate: latestUpdateInfo?.releaseDate
    }
  }

  return {
    version: version || '',
    releaseNotes: '변경 내역 정보를 불러오지 못했습니다. 전체 변경 이력 버튼을 통해 확인해주세요.',
    releaseDate: latestUpdateInfo?.releaseDate
  }
}

function normalizeUpdaterErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)

  if (message.includes('latest.yml') && message.includes('404')) {
    return '업데이트 정보를 찾을 수 없습니다. 최신 GitHub 릴리스에 latest.yml 파일이 업로드되어 있는지 확인해 주세요.'
  }

  if (message.includes('releases.atom') && message.includes('404')) {
    return '업데이트 피드를 찾을 수 없습니다. GitHub Releases 설정과 공개 상태를 확인해 주세요.'
  }

  return message
}

export interface ChangelogThemeOptions {
  theme?: string
  customPalette?: {
    background?: string
    panel?: string
    border?: string
    accent?: string
  }
}

export interface ResolvedThemeColors {
  scheme: 'light' | 'dark'
  canvas: string
  surface: string
  border: string
  text: string
  accent: string
  subtext: string
  codeBg: string
  headerBg: string
  headerBorder: string
  badgeFeatureBg: string
  badgeFeatureText: string
  badgeBugBg: string
  badgeBugText: string
}

function isDarkHex(hex?: string): boolean {
  if (!hex) return false
  const clean = hex.replace('#', '')
  if (clean.length !== 6) return false
  const r = parseInt(clean.slice(0, 2), 16)
  const g = parseInt(clean.slice(2, 4), 16)
  const b = parseInt(clean.slice(4, 6), 16)
  return 0.299 * r + 0.587 * g + 0.114 * b < 135
}

export function resolveThemeColors(options?: ChangelogThemeOptions): ResolvedThemeColors {
  const theme = options?.theme || 'dark'

  switch (theme) {
    case 'light':
      return {
        scheme: 'light',
        canvas: '#f9fafb',
        surface: '#ffffff',
        border: '#e5e7eb',
        text: '#101828',
        accent: '#155dfc',
        subtext: '#64748b',
        codeBg: '#f3f4f6',
        headerBg: 'linear-gradient(135deg, #eff6ff, #dbeafe 60%, #ffffff)',
        headerBorder: '#e5e7eb',
        badgeFeatureBg: '#ecfdf5',
        badgeFeatureText: '#059669',
        badgeBugBg: '#fffbeb',
        badgeBugText: '#d97706'
      }

    case 'sage':
      return {
        scheme: 'light',
        canvas: '#f7f2eb',
        surface: '#ffffff',
        border: '#eae2d6',
        text: '#1c1812',
        accent: '#6c7e46',
        subtext: '#797064',
        codeBg: '#eeeeee',
        headerBg: 'linear-gradient(135deg, #eae2d6, #f7f2eb 60%, #ffffff)',
        headerBorder: '#eae2d6',
        badgeFeatureBg: '#e8f5e9',
        badgeFeatureText: '#2e7d32',
        badgeBugBg: '#fff3e0',
        badgeBugText: '#e65100'
      }

    case 'coral':
      return {
        scheme: 'light',
        canvas: '#e0ffff',
        surface: '#ffffff',
        border: '#b1e5e6',
        text: '#0f1b1b',
        accent: '#ce5057',
        subtext: '#4b6666',
        codeBg: '#ccfbfa',
        headerBg: 'linear-gradient(135deg, #ccfbfa, #ebffff 60%, #ffffff)',
        headerBorder: '#b1e5e6',
        badgeFeatureBg: '#e0f7fa',
        badgeFeatureText: '#00838f',
        badgeBugBg: '#ffebee',
        badgeBugText: '#c62828'
      }

    case 'midnight':
      return {
        scheme: 'dark',
        canvas: '#010736',
        surface: '#0d1c42',
        border: '#22396f',
        text: '#fcf1d0',
        accent: '#466ecc',
        subtext: '#8ca4d9',
        codeBg: '#152a5e',
        headerBg: 'linear-gradient(135deg, #010736, #0d1c42 60%, #152a5e)',
        headerBorder: '#22396f',
        badgeFeatureBg: 'rgba(5, 150, 105, 0.2)',
        badgeFeatureText: '#34d399',
        badgeBugBg: 'rgba(217, 119, 6, 0.2)',
        badgeBugText: '#fbbf24'
      }

    case 'linen':
      return {
        scheme: 'light',
        canvas: '#f3f1ee',
        surface: '#ffffff',
        border: '#e5ddd5',
        text: '#1b1815',
        accent: '#8e7657',
        subtext: '#756c62',
        codeBg: '#efe9e3',
        headerBg: 'linear-gradient(135deg, #efe9e3, #f9f8f6 60%, #ffffff)',
        headerBorder: '#e5ddd5',
        badgeFeatureBg: '#f1f8e9',
        badgeFeatureText: '#33691e',
        badgeBugBg: '#fff8e1',
        badgeBugText: '#b78103'
      }

    case 'custom': {
      const palette = options?.customPalette
      const bg = palette?.background || '#f7f2eb'
      const panel = palette?.panel || '#ffffff'
      const border = palette?.border || '#eae2d6'
      const accent = palette?.accent || '#6c7e46'
      const isDark = isDarkHex(bg)

      return {
        scheme: isDark ? 'dark' : 'light',
        canvas: bg,
        surface: isDark ? panel : '#ffffff',
        border: border,
        text: isDark ? '#f3f4f6' : '#1c1812',
        accent: accent,
        subtext: isDark ? '#94a3b8' : '#797064',
        codeBg: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.06)',
        headerBg: `linear-gradient(135deg, ${bg}, ${panel})`,
        headerBorder: border,
        badgeFeatureBg: isDark ? 'rgba(16, 185, 129, 0.2)' : '#ecfdf5',
        badgeFeatureText: isDark ? '#34d399' : '#059669',
        badgeBugBg: isDark ? 'rgba(245, 158, 11, 0.2)' : '#fffbeb',
        badgeBugText: isDark ? '#fbbf24' : '#d97706'
      }
    }

    case 'dark':
    default:
      return {
        scheme: 'dark',
        canvas: '#101828',
        surface: '#1e2939',
        border: '#364153',
        text: '#f3f4f6',
        accent: '#60a5fa',
        subtext: '#94a3b8',
        codeBg: 'rgba(51, 65, 85, 0.65)',
        headerBg: 'linear-gradient(135deg, #101828, #172554 60%, #1e2939)',
        headerBorder: 'rgba(148, 163, 184, 0.2)',
        badgeFeatureBg: 'rgba(16, 185, 129, 0.15)',
        badgeFeatureText: '#34d399',
        badgeBugBg: 'rgba(245, 158, 11, 0.15)',
        badgeBugText: '#fbbf24'
      }
  }
}

export interface TocItem {
  id: string
  label: string
  date?: string
}

export function extractTocItems(content: string): TocItem[] {
  const lines = content.replace(/\r\n/g, '\n').split('\n')
  const items: TocItem[] = []

  for (const line of lines) {
    const headingMatch = line.match(/^##\s+(.*)$/)
    if (!headingMatch) continue
    const raw = headingMatch[1].trim()
    if (raw.toLowerCase().includes('unreleased')) continue

    const versionMatch = raw.match(/\[(.*?)\]/) || raw.match(/(\d+\.\d+\.\d+)/)
    if (versionMatch) {
      const ver = versionMatch[1]
      const verId = `v-${ver.replace(/[^a-zA-Z0-9._-]/g, '-')}`
      const dateMatch = raw.match(/\d{4}-\d{2}-\d{2}/)
      items.push({
        id: verId,
        label: ver.startsWith('v') ? ver : `v${ver}`,
        date: dateMatch ? dateMatch[0] : undefined
      })
    }
  }

  return items
}

function renderTocHtml(items: TocItem[]): string {
  if (items.length === 0) return ''

  const listItems = items
    .map(
      (item) => `
    <li class="toc-item">
      <a href="#${item.id}" class="toc-link" data-target="${item.id}">
        <span class="toc-ver">${escapeHtml(item.label)}</span>
        ${item.date ? `<span class="toc-date">${escapeHtml(item.date)}</span>` : ''}
      </a>
    </li>`
    )
    .join('')

  return `
  <aside class="toc-sidebar">
    <div class="toc-card">
      <div class="toc-header">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <line x1="8" y1="6" x2="21" y2="6"></line>
          <line x1="8" y1="12" x2="21" y2="12"></line>
          <line x1="8" y1="18" x2="21" y2="18"></line>
          <line x1="3" y1="6" x2="3.01" y2="6"></line>
          <line x1="3" y1="12" x2="3.01" y2="12"></line>
          <line x1="3" y1="18" x2="3.01" y2="18"></line>
        </svg>
        <span>버전 목차</span>
        <span class="toc-count">${items.length}</span>
      </div>
      <nav class="toc-nav">
        <ul class="toc-list">
          ${listItems}
        </ul>
      </nav>
    </div>
  </aside>`
}

function createChangelogHtml(content: string, themeOptions?: ChangelogThemeOptions): string {
  const renderedContent = markdownToHtml(content)
  const colors = resolveThemeColors(themeOptions)
  const isDark = colors.scheme === 'dark'
  const tocItems = extractTocItems(content)
  const tocHtml = renderTocHtml(tocItems)

  return `<!doctype html>
<html lang="ko">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>변경내역</title>
    <style>
      :root {
        color-scheme: ${colors.scheme};
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Pretendard", "Malgun Gothic", sans-serif;
      }
      html {
        scroll-behavior: smooth;
      }
      body {
        margin: 0;
        background: ${colors.canvas};
        color: ${colors.text};
        transition: background-color 0.2s ease, color 0.2s ease;
      }
      .wrap {
        max-width: 1140px;
        margin: 0 auto;
        padding: 24px 20px;
        display: flex;
        gap: 22px;
        align-items: flex-start;
      }
      .main-content {
        flex: 1;
        min-width: 0;
      }
      .card {
        background: ${colors.surface};
        border: 1px solid ${colors.border};
        border-radius: 18px;
        box-shadow: 0 16px 36px ${isDark ? 'rgba(0, 0, 0, 0.45)' : 'rgba(0, 0, 0, 0.08)'};
        overflow: hidden;
      }
      .header {
        padding: 22px 26px;
        border-bottom: 1px solid ${colors.headerBorder};
        background: ${colors.headerBg};
      }
      .header h1 {
        margin: 0;
        font-size: 21px;
        font-weight: 700;
        letter-spacing: -0.02em;
        color: ${colors.text};
      }
      .header p {
        margin: 8px 0 0;
        font-size: 13px;
        color: ${colors.subtext};
      }
      .content {
        padding: 26px;
        font-size: 13.5px;
        line-height: 1.7;
        color: ${colors.text};
      }
      .content h1,
      .content h2,
      .content h3,
      .content h4,
      .content h5,
      .content h6 {
        margin: 0 0 12px;
        line-height: 1.35;
        color: ${colors.text};
      }
      .content h1 {
        font-size: 24px;
      }
      .content h2 {
        margin-top: 32px;
        font-size: 18px;
        font-weight: 700;
        border-bottom: 1px solid ${colors.border};
        padding-bottom: 8px;
        scroll-margin-top: 24px;
      }
      .content h3 {
        margin-top: 24px;
        font-size: 14.5px;
        font-weight: 700;
      }
      .content h3.badge-feature {
        display: inline-block;
        padding: 3px 10px;
        border-radius: 6px;
        background: ${colors.badgeFeatureBg};
        color: ${colors.badgeFeatureText};
        font-size: 13px;
        margin-top: 20px;
        margin-bottom: 8px;
      }
      .content h3.badge-bug {
        display: inline-block;
        padding: 3px 10px;
        border-radius: 6px;
        background: ${colors.badgeBugBg};
        color: ${colors.badgeBugText};
        font-size: 13px;
        margin-top: 20px;
        margin-bottom: 8px;
      }
      .content p {
        margin: 0 0 14px;
        color: inherit;
      }
      .content ul,
      .content ol {
        margin: 0 0 16px 0;
        padding-left: 22px;
      }
      .content li {
        margin: 6px 0;
        color: ${colors.text};
      }
      .content code {
        padding: 2px 6px;
        border-radius: 6px;
        background: ${colors.codeBg};
        color: ${colors.accent};
        font-family: "Cascadia Code", "D2Coding", Consolas, monospace;
        font-size: 12px;
        border: 1px solid ${colors.border};
      }
      .content hr {
        margin: 24px 0;
        border: 0;
        border-top: 1px solid ${colors.border};
      }
      .content strong {
        font-weight: 700;
        color: ${colors.text};
      }

      /* TOC 목차 사이드바 */
      .toc-sidebar {
        width: 210px;
        flex-shrink: 0;
        position: sticky;
        top: 24px;
        max-height: calc(100vh - 48px);
        display: flex;
        flex-direction: column;
      }
      .toc-card {
        background: ${colors.surface};
        border: 1px solid ${colors.border};
        border-radius: 14px;
        box-shadow: 0 10px 25px ${isDark ? 'rgba(0, 0, 0, 0.35)' : 'rgba(0, 0, 0, 0.05)'};
        overflow: hidden;
        display: flex;
        flex-direction: column;
        max-height: calc(100vh - 48px);
      }
      .toc-header {
        padding: 11px 14px;
        border-bottom: 1px solid ${colors.border};
        background: ${colors.headerBg};
        font-size: 12px;
        font-weight: 700;
        color: ${colors.text};
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .toc-count {
        margin-left: auto;
        font-size: 10px;
        padding: 1px 6px;
        border-radius: 10px;
        background: ${colors.codeBg};
        color: ${colors.subtext};
        font-weight: 600;
      }
      .toc-nav {
        padding: 8px 6px;
        overflow-y: auto;
        flex: 1;
      }
      .toc-list {
        list-style: none;
        margin: 0;
        padding: 0;
      }
      .toc-item {
        margin: 1px 0;
      }
      .toc-link {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 5.5px 9px;
        border-radius: 7px;
        text-decoration: none;
        color: ${colors.subtext};
        font-size: 11.5px;
        transition: all 0.15s ease;
        border-left: 2px solid transparent;
      }
      .toc-link:hover {
        background: ${colors.codeBg};
        color: ${colors.text};
      }
      .toc-link.active {
        background: ${colors.codeBg};
        color: ${colors.accent};
        font-weight: 700;
        border-left-color: ${colors.accent};
      }
      .toc-ver {
        font-family: "Cascadia Code", "D2Coding", Consolas, monospace;
      }
      .toc-date {
        font-size: 10px;
        opacity: 0.65;
      }

      ::-webkit-scrollbar {
        width: 7px;
        height: 7px;
      }
      ::-webkit-scrollbar-track {
        background: ${colors.canvas};
      }
      ::-webkit-scrollbar-thumb {
        background: ${colors.border};
        border-radius: 4px;
      }

      @media (max-width: 860px) {
        .toc-sidebar {
          display: none;
        }
        .wrap {
          max-width: 920px;
        }
      }
    </style>
  </head>
  <body>
    <div class="wrap">
      <main class="main-content">
        <section class="card">
          <header class="header">
            <h1>변경내역</h1>
            <p>업데이트 전에 이번 버전에서 바뀐 내용을 확인할 수 있습니다.</p>
          </header>
          <article class="content">${renderedContent}</article>
        </section>
      </main>
      ${tocHtml}
    </div>

    <script>
      (function() {
        const links = document.querySelectorAll('.toc-link');
        const sections = [];
        links.forEach(function(link) {
          const id = link.getAttribute('data-target');
          const el = document.getElementById(id);
          if (el) sections.push({ id: id, el: el, link: link });
        });

        if (sections.length === 0) return;

        // 부드러운 스크롤 이동
        links.forEach(function(link) {
          link.addEventListener('click', function(e) {
            e.preventDefault();
            const id = this.getAttribute('data-target');
            const target = document.getElementById(id);
            if (target) {
              target.scrollIntoView({ behavior: 'smooth', block: 'start' });
              history.replaceState(null, null, '#' + id);
            }
          });
        });

        // 스크롤 감지하여 목차 하이라이트
        let ticking = false;
        function updateActiveToc() {
          const scrollY = window.scrollY;
          let currentSection = sections[0];

          for (let i = 0; i < sections.length; i++) {
            const top = sections[i].el.getBoundingClientRect().top + scrollY - 60;
            if (scrollY >= top) {
              currentSection = sections[i];
            } else {
              break;
            }
          }

          links.forEach(function(l) { l.classList.remove('active'); });
          if (currentSection) {
            currentSection.link.classList.add('active');
            currentSection.link.scrollIntoView({ block: 'nearest', behavior: 'auto' });
          }
          ticking = false;
        }

        window.addEventListener('scroll', function() {
          if (!ticking) {
            window.requestAnimationFrame(updateActiveToc);
            ticking = true;
          }
        }, { passive: true });

        updateActiveToc();
      })();
    </script>
  </body>
</html>`
}

export function showChangelogWindow(
  mainWindow: BrowserWindow,
  themeOptions?: ChangelogThemeOptions
): void {
  const resolved = resolveThemeColors(themeOptions)
  const changelogWindow = new BrowserWindow({
    parent: mainWindow,
    modal: true,
    width: 980,
    height: 780,
    minWidth: 740,
    minHeight: 560,
    title: '변경내역',
    backgroundColor: resolved.canvas,
    autoHideMenuBar: true,
    webPreferences: {
      sandbox: true
    }
  })

  let rawContent = loadChangelogContent()
  if (latestUpdateInfo?.version) {
    const cleanVer = latestUpdateInfo.version.replace(/^v/, '')
    if (!rawContent.includes(`[${cleanVer}]`)) {
      const notes = extractNotesFromUpdateInfo(latestUpdateInfo, latestUpdateInfo.version)
      if (notes) {
        const dateStr = latestUpdateInfo.releaseDate
          ? ` - ${latestUpdateInfo.releaseDate.slice(0, 10)}`
          : ''
        const patchBlock = `\n## [${cleanVer}]${dateStr}\n\n${notes}\n`
        if (rawContent.includes('## [Unreleased]')) {
          rawContent = rawContent.replace('## [Unreleased]', `## [Unreleased]\n${patchBlock}`)
        } else {
          rawContent = `# Changelog\n${patchBlock}\n` + rawContent.replace(/^#\s+[^\n]*\n+/, '')
        }
      }
    }
  }

  changelogWindow.loadURL(
    `data:text/html;charset=utf-8,${encodeURIComponent(createChangelogHtml(rawContent, themeOptions))}`
  )
}

/** 앱 안 모달의 [업데이트] 버튼에서 호출한다 */
export function startUpdateDownload(mainWindow: BrowserWindow): void {
  autoUpdater.downloadUpdate()
  mainWindow.webContents.send('update:downloading')
}

/** 앱 안 모달의 [지금 재시작] 버튼에서 호출한다 (조용히 설치 후 새 버전으로 재실행) */
export function installDownloadedUpdate(): void {
  isInstallingUpdate = true
  autoUpdater.quitAndInstall(true, true)
}

export function setupAutoUpdater(mainWindow: BrowserWindow): void {
  autoUpdater.on('update-available', (info) => {
    resetCursor(mainWindow)
    latestUpdateInfo = info
    const initialNotes = extractNotesFromUpdateInfo(info, info.version)
    // 앱 안 모달에서 안내하므로 OS 대화상자는 띄우지 않는다
    mainWindow.webContents.send('update:available', {
      version: info.version,
      releaseDate: info.releaseDate,
      releaseNotes: initialNotes || undefined
    })
    // 다른 창에 가려져 있어도 알아챌 수 있게 작업표시줄을 깜빡인다
    if (!mainWindow.isFocused()) mainWindow.flashFrame(true)
  })

  autoUpdater.on('update-not-available', () => {
    resetCursor(mainWindow)
    log.info('[updater] 최신 버전입니다.')
    mainWindow.webContents.send('update:not-available')
  })

  autoUpdater.on('download-progress', (progress) => {
    mainWindow.webContents.send('update:progress', Math.floor(progress.percent))
  })

  autoUpdater.on('update-downloaded', (info) => {
    pendingInstallOnQuit = true
    latestUpdateInfo = info
    const initialNotes = extractNotesFromUpdateInfo(info, info.version)
    // 재시작 여부도 앱 안 모달에서 고른다
    mainWindow.webContents.send('update:downloaded', {
      version: info.version,
      releaseDate: info.releaseDate,
      releaseNotes: initialNotes || undefined
    })
    if (!mainWindow.isFocused()) mainWindow.flashFrame(true)
  })

  autoUpdater.on('error', (err) => {
    pendingInstallOnQuit = false
    isInstallingUpdate = false
    resetCursor(mainWindow)
    log.error('[updater] 에러:', err)
    mainWindow.webContents.send('update:error', normalizeUpdaterErrorMessage(err))
  })
}

export function checkForUpdatesOnReady(): Promise<unknown> | null {
  if (is.dev) return null
  return autoUpdater.checkForUpdates().catch((error) => {
    log.warn('[updater] startup check failed:', error)
    return null
  })
}

export function handleManualUpdateCheck(): Promise<unknown> | null {
  if (is.dev) return null
  return autoUpdater.checkForUpdates().catch((error) => {
    log.warn('[updater] manual check failed:', error)
    return null
  })
}
