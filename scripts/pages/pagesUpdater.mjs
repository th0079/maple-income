import { createHash } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'

const FORBIDDEN_LITERALS = [
  '카카오페이',
  '후원 QR',
  'donation-kakaopay-qr',
  'kakaopay',
  'DevAdmin',
  'NoticeFetcher',
  'ImpactAnalyzer'
]

// 앱 자체를 넥슨 공식·정식 프로그램처럼 오인하게 만드는 표현만 차단한다.
// ("넥슨 공식 프로그램이 아닙니다", "메이플스토리 공식 홈페이지" 등 정상 맥락은 허용)
const FORBIDDEN_PATTERNS = [
  {
    label: '공식 앱/프로그램 오인 표현',
    regex:
      /(?<!메이플스토리\s+)공식\s+(프로그램|앱|애플리케이션|클라이언트|도구|배포)(?![^\n.]*아닙니다)/
  },
  {
    label: '넥슨 공식 오인 표현',
    regex: /넥슨\s+공식(?!\s+(?:프로그램이\s+아닙니다|안내|홈페이지|문서|API|데이터))/
  },
  {
    label: '정식 버전/출시 오인 표현',
    regex: /정식\s+(버전|프로그램|앱|클라이언트|출시|지원)/
  }
]

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

export function normalizeTag(tag) {
  const trimmed = String(tag ?? '').trim()
  if (!trimmed) return ''
  return trimmed.startsWith('v') ? trimmed : `v${trimmed}`
}

export function stripVersion(tag) {
  return String(tag ?? '')
    .trim()
    .replace(/^v/i, '')
}

export function compareSemver(a, b) {
  const pa = stripVersion(a)
    .split('.')
    .map((n) => Number.parseInt(n, 10) || 0)
  const pb = stripVersion(b)
    .split('.')
    .map((n) => Number.parseInt(n, 10) || 0)
  const len = Math.max(pa.length, pb.length, 3)
  for (let i = 0; i < len; i += 1) {
    const da = pa[i] ?? 0
    const db = pb[i] ?? 0
    if (da !== db) return da - db
  }
  return 0
}

function isRestrictedLine(text) {
  const lower = text.toLowerCase()
  return (
    FORBIDDEN_LITERALS.some((term) => lower.includes(term.toLowerCase())) ||
    /\bnpm run\b/i.test(text)
  )
}

function parseBulletText(raw) {
  const boldPrefixMatch = raw.match(/^\*\*(.+?)\*\*:\s*(.+)$/)
  if (boldPrefixMatch) {
    return {
      title: boldPrefixMatch[1].trim(),
      description: boldPrefixMatch[2].trim(),
      raw: raw.trim()
    }
  }
  const boldOnlyMatch = raw.match(/^\*\*(.+?)\*\*$/)
  if (boldOnlyMatch) {
    return {
      title: boldOnlyMatch[1].trim(),
      description: '',
      raw: raw.trim()
    }
  }
  return {
    title: '',
    description: raw.trim(),
    raw: raw.trim()
  }
}

export function parseReleaseSections(markdownBody) {
  const lines = String(markdownBody ?? '')
    .replace(/\r\n/g, '\n')
    .split('\n')

  const sections = []
  let currentSection = null
  let lastItem = null

  const ensureSection = (heading) => {
    const clean = heading.trim()
    if (!currentSection || currentSection.heading !== clean) {
      currentSection = { heading: clean, items: [] }
      sections.push(currentSection)
      lastItem = null
    }
    return currentSection
  }

  for (const line of lines) {
    const headingMatch = line.match(/^###\s+(.+?)\s*$/)
    if (headingMatch) {
      ensureSection(headingMatch[1])
      continue
    }

    const subBulletMatch = line.match(/^\s{2,}[-*]\s+(.+?)\s*$/)
    if (subBulletMatch && lastItem) {
      const text = subBulletMatch[1].trim()
      if (!isRestrictedLine(text)) {
        lastItem.subItems.push(text)
      }
      continue
    }

    const topBulletMatch = line.match(/^[-*]\s+(.+?)\s*$/)
    if (topBulletMatch) {
      const text = topBulletMatch[1].trim()
      if (isRestrictedLine(text)) {
        lastItem = null
        continue
      }
      const section = currentSection ?? ensureSection('변경 사항')
      const parsed = { ...parseBulletText(text), subItems: [] }
      section.items.push(parsed)
      lastItem = parsed
    }
  }

  return sections.filter((section) => section.items.length > 0)
}

export function extractChangelogReleases(changelogMarkdown, { limit = 3, maxTag } = {}) {
  const normalized = String(changelogMarkdown ?? '').replace(/\r\n/g, '\n')
  const headerRegex = /^## \[([^\]]+)\](?:\s*-\s*([^\n]+))?\s*$/gm
  const matches = [...normalized.matchAll(headerRegex)]
  const releases = []

  for (let i = 0; i < matches.length; i += 1) {
    const match = matches[i]
    const rawVersion = match[1].trim()
    if (rawVersion.toLowerCase() === 'unreleased') continue

    const tag = normalizeTag(rawVersion)
    if (maxTag && compareSemver(tag, normalizeTag(maxTag)) > 0) continue

    const startIdx = match.index + match[0].length
    const endIdx = i + 1 < matches.length ? matches[i + 1].index : normalized.length
    const body = normalized.slice(startIdx, endIdx).trim()
    if (!body) continue

    const sections = parseReleaseSections(body)
    if (sections.length === 0) continue

    releases.push({
      version: stripVersion(rawVersion),
      tag,
      date: (match[2] ?? '').trim(),
      body,
      sections
    })

    if (releases.length >= limit) break
  }

  return releases
}

export function computeReleaseNotesHash(releases) {
  const canonical = (Array.isArray(releases) ? releases : []).map((release) => ({
    tag: normalizeTag(release.tag ?? release.version),
    sections: (release.sections ?? parseReleaseSections(release.body ?? '')).map((section) => ({
      heading: String(section.heading ?? '').trim(),
      items: (section.items ?? []).map((item) => ({
        raw: String(item.raw ?? '').trim(),
        subItems: (item.subItems ?? []).map((sub) => String(sub).trim())
      }))
    }))
  }))
  return createHash('sha256').update(JSON.stringify(canonical), 'utf8').digest('hex').slice(0, 16)
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function formatInlineMarkdownHtml(text) {
  const escaped = escapeHtml(text)
  return escaped
    .replace(
      /`([^`]+)`/g,
      '<code class="px-1.5 py-0.5 rounded bg-slate-800 text-sky-300 text-xs font-mono">$1</code>'
    )
    .replace(/\*\*([^*]+)\*\*/g, '<strong class="text-white font-semibold">$1</strong>')
}

function getSectionBadgeClass(heading) {
  if (heading.includes('신규')) {
    return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
  }
  if (heading.includes('개선')) {
    return 'bg-sky-500/15 text-sky-300 border-sky-500/30'
  }
  if (heading.includes('버그') || heading.includes('수정')) {
    return 'bg-amber-500/15 text-amber-300 border-amber-500/30'
  }
  return 'bg-slate-700/60 text-slate-200 border-slate-600'
}

export function formatReleaseNotesHtml(
  releases,
  { repoSlug = 'th0079/maplestory-income-releases' } = {}
) {
  const items = Array.isArray(releases) ? releases : []
  if (items.length === 0) {
    return [
      '        <div class="page-card rounded-2xl p-6 text-sm text-slate-300">',
      `          최신 업데이트 내역은 <a href="https://github.com/${escapeHtml(repoSlug)}/releases" target="_blank" rel="noopener noreferrer" class="text-sky-400 hover:underline">GitHub Releases</a>에서 확인할 수 있습니다.`,
      '        </div>'
    ].join('\n')
  }

  return items
    .map((release, index) => {
      const vTag = normalizeTag(release.tag ?? release.version)
      const sections = release.sections ?? parseReleaseSections(release.body ?? '')
      const dateStr = release.date ? escapeHtml(String(release.date).slice(0, 10)) : ''
      const releaseUrl = `https://github.com/${repoSlug}/releases/tag/${encodeURIComponent(vTag)}`
      const latestBadge =
        index === 0
          ? '<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/35">LATEST</span>'
          : ''
      const dateBadge = dateStr ? `<span class="text-xs text-slate-400">${dateStr}</span>` : ''

      const sectionsHtml = sections
        .map((section) => {
          const badgeClass = getSectionBadgeClass(section.heading)
          const listHtml = section.items
            .map((item) => {
              const titlePart = item.title
                ? `<strong class="text-white font-semibold">${formatInlineMarkdownHtml(item.title)}</strong>${item.description ? `: ${formatInlineMarkdownHtml(item.description)}` : ''}`
                : formatInlineMarkdownHtml(item.description || item.raw)
              const subHtml =
                item.subItems && item.subItems.length > 0
                  ? `\n                  <ul class="mt-1.5 ml-4 space-y-1 text-xs text-slate-400 list-disc">${item.subItems
                      .map(
                        (sub) => `\n                    <li>${formatInlineMarkdownHtml(sub)}</li>`
                      )
                      .join('')}\n                  </ul>`
                  : ''
              return `                <li class="leading-relaxed">${titlePart}${subHtml}\n                </li>`
            })
            .join('\n')

          return [
            '            <div class="space-y-2">',
            `              <span class="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-bold border ${badgeClass}">${escapeHtml(section.heading)}</span>`,
            '              <ul class="space-y-1.5 text-sm text-slate-300 pl-1">',
            listHtml,
            '              </ul>',
            '            </div>'
          ].join('\n')
        })
        .join('\n')

      return [
        '        <article class="page-card rounded-2xl p-6 space-y-4">',
        '          <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800">',
        '            <div class="flex items-center gap-2.5">',
        `              <a href="${escapeHtml(releaseUrl)}" target="_blank" rel="noopener noreferrer" class="text-lg font-extrabold text-white hover:text-sky-300 transition">${escapeHtml(vTag)}</a>`,
        latestBadge ? `              ${latestBadge}` : '',
        dateBadge ? `              ${dateBadge}` : '',
        '            </div>',
        `            <a href="${escapeHtml(releaseUrl)}" target="_blank" rel="noopener noreferrer" class="text-xs font-semibold text-sky-400 hover:underline">릴리스 보기 →</a>`,
        '          </div>',
        '          <div class="space-y-4">',
        sectionsHtml,
        '          </div>',
        '        </article>'
      ]
        .filter(Boolean)
        .join('\n')
    })
    .join('\n')
}

export function formatReadmeLatestReleaseSection({
  tag,
  exeUrl,
  releases,
  repoSlug = 'th0079/maplestory-income-releases'
}) {
  const vTag = normalizeTag(tag)
  const latest = Array.isArray(releases) && releases.length > 0 ? releases[0] : null
  const sections = latest ? (latest.sections ?? parseReleaseSections(latest.body ?? '')) : []
  const totalCount = sections.reduce((sum, section) => sum + section.items.length, 0)

  const downloadBadge = `https://img.shields.io/badge/${encodeURIComponent('Windows 설치 파일 다운로드')}-${encodeURIComponent(vTag.replace(/-/g, '--'))}-0284c7?style=for-the-badge`
  const guideBadge = `https://img.shields.io/badge/${encodeURIComponent('웹 가이드')}-GitHub%20Pages-2563eb?style=for-the-badge&logo=github`
  const releaseBadge = `https://img.shields.io/badge/${encodeURIComponent('릴리스 노트')}-GitHub-334155?style=for-the-badge&logo=github`
  const sourceBadge = `https://img.shields.io/badge/${encodeURIComponent('코드 저장소')}-maple--income-0f172a?style=for-the-badge&logo=github`
  const sourceUrl = 'https://github.com/th0079/maple-income'
  const guideUrl = 'https://th0079.github.io/maplestory-income-releases/'
  const releaseUrl = `https://github.com/${repoSlug}/releases/tag/${encodeURIComponent(vTag)}`

  const lines = [
    `## 최신 버전 · \`${vTag}\``,
    '',
    `[![Windows 설치 파일 다운로드](${downloadBadge})](${exeUrl})`,
    `[![웹 가이드](${guideBadge})](${guideUrl})`,
    `[![릴리스 노트](${releaseBadge})](${releaseUrl})`,
    `[![코드 저장소](${sourceBadge})](${sourceUrl})`
  ]

  if (totalCount > 0) {
    lines.push(
      '',
      '<details>',
      `<summary><strong>${vTag} 주요 변경 사항 (${totalCount}건)</strong></summary>`
    )
    for (const section of sections) {
      if (section.items.length === 0) continue
      lines.push('', `#### ${section.heading}`, '')
      for (const item of section.items) {
        lines.push(
          item.title
            ? `- **${item.title}**${item.description ? ` — ${item.description}` : ''}`
            : `- ${item.description || item.raw}`
        )
      }
    }
    lines.push('', '</details>')
  }

  return lines.join('\n')
}

function replaceMarkerBlock(content, startMarker, endMarker, innerContent, label) {
  const pattern = new RegExp(`(${escapeRegExp(startMarker)})[\\s\\S]*?(${escapeRegExp(endMarker)})`)
  if (!pattern.test(content)) {
    throw new Error(`Missing required markers for ${label}: ${startMarker} ... ${endMarker}`)
  }
  return content.replace(pattern, () => `${startMarker}\n${innerContent}\n${endMarker}`)
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function upsertMetaTag(html, name, content) {
  const tagHtml = `<meta name="${name}" content="${escapeHtml(content)}" />`
  const existing = new RegExp(
    `<meta\\s+name=["']${escapeRegExp(name)}["']\\s+content=["'][^"']*["']\\s*/?>`,
    'i'
  )
  if (existing.test(html)) {
    return html.replace(existing, tagHtml)
  }
  return html.replace(/<\/head>/i, `  ${tagHtml}\n</head>`)
}

export function readPagesMetadata(html) {
  const normalized = String(html ?? '')
  const versionMatch = normalized.match(
    /<meta\s+name=["']maple-release-version["']\s+content=["']([^"']*)["']/i
  )
  const hashMatch = normalized.match(
    /<meta\s+name=["']maple-release-notes-hash["']\s+content=["']([^"']*)["']/i
  )
  const exeHrefMatch = normalized.match(
    /<a\b[^>]*\bhref=["']([^"']+)["'][^>]*\bdata-direct-exe-download\b/i
  )
  return {
    version: versionMatch ? normalizeTag(versionMatch[1]) : '',
    notesHash: hashMatch ? hashMatch[1].trim() : '',
    exeUrl: exeHrefMatch ? exeHrefMatch[1].trim() : ''
  }
}

export function updatePagesHtml(
  html,
  { tag, exeUrl, releases = [], repoSlug = 'th0079/maplestory-income-releases' }
) {
  const vTag = normalizeTag(tag)
  if (!vTag) throw new Error('updatePagesHtml requires a non-empty release tag')
  if (!exeUrl) throw new Error('updatePagesHtml requires exeUrl')

  let next = String(html ?? '').replace(/\r\n/g, '\n')
  const notesHash = computeReleaseNotesHash(releases)

  next = upsertMetaTag(next, 'maple-release-version', vTag)
  next = upsertMetaTag(next, 'maple-release-notes-hash', notesHash)

  next = next.replace(
    /(<a\b[^>]*\bhref=["'])[^"']*(["'][^>]*\bdata-direct-exe-download\b)/g,
    `$1${escapeHtml(exeUrl)}$2`
  )
  next = next.replace(
    /(<a\b[^>]*\bdata-direct-exe-download\b[^>]*\bhref=["'])[^"']*(["'])/g,
    `$1${escapeHtml(exeUrl)}$2`
  )

  next = next.replace(
    /(<span\b[^>]*\bdata-exe-label\b[^>]*>)[\s\S]*?(<\/span>)/g,
    `$1최신 버전 다운로드 (${escapeHtml(vTag)})$2`
  )
  next = next.replace(
    /(<span\b[^>]*\bdata-exe-hero-label\b[^>]*>)[\s\S]*?(<\/span>)/g,
    `$1Windows 설치 파일 다운로드 (${escapeHtml(vTag)} .exe)$2`
  )

  if (
    next.includes('<!-- RELEASE_VERSION_START -->') &&
    next.includes('<!-- RELEASE_VERSION_END -->')
  ) {
    next = replaceMarkerBlock(
      next,
      '<!-- RELEASE_VERSION_START -->',
      '<!-- RELEASE_VERSION_END -->',
      escapeHtml(vTag),
      'release version pill'
    )
  }

  const releaseNotesHtml = formatReleaseNotesHtml(releases, { repoSlug })
  next = replaceMarkerBlock(
    next,
    '<!-- RELEASE_NOTES_START -->',
    '<!-- RELEASE_NOTES_END -->',
    releaseNotesHtml,
    'release notes'
  )

  return next
}

export function updateReleasesReadme(
  readme,
  { tag, releaseDate, exeUrl, releases = [], repoSlug = 'th0079/maplestory-income-releases' }
) {
  const vTag = normalizeTag(tag)
  if (!vTag) throw new Error('updateReleasesReadme requires a non-empty release tag')
  if (!exeUrl) throw new Error('updateReleasesReadme requires exeUrl')

  const normalized = String(readme ?? '').replace(/\r\n/g, '\n')
  const latestSection = formatReadmeLatestReleaseSection({
    tag: vTag,
    releaseDate,
    exeUrl,
    releases,
    repoSlug
  })

  return replaceMarkerBlock(
    normalized,
    '<!-- LATEST_RELEASE_START -->',
    '<!-- LATEST_RELEASE_END -->',
    latestSection,
    'README latest release section'
  )
}

export function findForbiddenMatches(text, sourceName = 'output') {
  const issues = []
  const content = String(text ?? '')
  for (const term of FORBIDDEN_LITERALS) {
    if (content.toLowerCase().includes(term.toLowerCase())) {
      issues.push(`${sourceName}: forbidden term "${term}" detected`)
    }
  }
  for (const { label, regex } of FORBIDDEN_PATTERNS) {
    if (regex.test(content)) {
      issues.push(`${sourceName}: forbidden phrasing (${label}) detected`)
    }
  }
  return issues
}

function assertValidPng(filePath, issues) {
  if (!existsSync(filePath)) {
    issues.push(`Missing screenshot image: ${filePath}`)
    return
  }
  const size = statSync(filePath).size
  if (size <= 1000) {
    issues.push(`Screenshot image too small (${size} bytes): ${filePath}`)
    return
  }
  const header = readFileSync(filePath).subarray(0, 8)
  if (!header.equals(PNG_MAGIC)) {
    issues.push(`Invalid PNG signature in: ${filePath}`)
  }
}

export function extractReferencedScreenshots(html) {
  const refs = new Set()
  for (const match of String(html ?? '').matchAll(/\.\/screenshots\/([A-Za-z0-9_.-]+\.png)/g)) {
    refs.add(match[1])
  }
  return [...refs]
}

export function findMissingReferencedScreenshots(html, screenshotsDir) {
  const missing = []
  for (const fileName of extractReferencedScreenshots(html)) {
    const checkIssues = []
    assertValidPng(path.join(screenshotsDir, fileName), checkIssues)
    if (checkIssues.length > 0) {
      missing.push(fileName)
    }
  }
  return missing
}

export function validatePagesOutput({ docsDir, readmeContent, expectedScreenshots = [] }) {
  const issues = []
  const indexPath = path.join(docsDir, 'index.html')
  if (!existsSync(indexPath)) {
    return [`Missing docs/index.html at ${indexPath}`]
  }

  const rawHtml = readFileSync(indexPath, 'utf8')
  if (rawHtml.startsWith('\uFEFF')) {
    issues.push('docs/index.html must not contain UTF-8 BOM')
  }
  if (!rawHtml.includes('Data based on NEXON Open API')) {
    issues.push('docs/index.html missing required attribution "Data based on NEXON Open API"')
  }
  issues.push(...findForbiddenMatches(rawHtml, 'docs/index.html'))

  const htmlRefs = extractReferencedScreenshots(rawHtml)
  if (htmlRefs.length === 0) {
    issues.push('docs/index.html references zero screenshot images')
  }
  for (const fileName of htmlRefs) {
    assertValidPng(path.join(docsDir, 'screenshots', fileName), issues)
  }

  for (const requiredFile of expectedScreenshots) {
    assertValidPng(path.join(docsDir, 'screenshots', requiredFile), issues)
  }

  if (typeof readmeContent === 'string') {
    if (readmeContent.startsWith('\uFEFF')) {
      issues.push('README.md must not contain UTF-8 BOM')
    }
    if (!readmeContent.includes('Data based on NEXON Open API')) {
      issues.push('README.md missing required attribution "Data based on NEXON Open API"')
    }
    issues.push(...findForbiddenMatches(readmeContent, 'README.md'))

    for (const match of readmeContent.matchAll(/\.\/docs\/screenshots\/([A-Za-z0-9_.-]+\.png)/g)) {
      assertValidPng(path.join(docsDir, 'screenshots', match[1]), issues)
    }
  }

  return issues
}

export function resolvePagesTemplatePath({ templatePath, repoRoot, targetIndexPath }) {
  const explicit = String(templatePath ?? '').trim()
  if (explicit) {
    const cwdResolved = path.resolve(explicit)
    const repoResolved = repoRoot ? path.resolve(repoRoot, explicit) : cwdResolved
    const resolved = existsSync(cwdResolved) ? cwdResolved : repoResolved
    if (!existsSync(resolved)) {
      throw new Error(`Missing HTML template file: ${resolved}`)
    }
    return resolved
  }

  if (repoRoot) {
    const repoTemplate = path.join(repoRoot, 'docs', 'index.html')
    if (existsSync(repoTemplate)) {
      return repoTemplate
    }
  }

  const fallback = targetIndexPath ? path.resolve(targetIndexPath) : ''
  if (!fallback || !existsSync(fallback)) {
    throw new Error(`Missing target docs/index.html: ${fallback || targetIndexPath}`)
  }
  return fallback
}
