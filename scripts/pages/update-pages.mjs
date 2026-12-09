import { spawnSync } from 'node:child_process'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  unlinkSync,
  writeFileSync
} from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  extractChangelogReleases,
  extractReferencedScreenshots,
  normalizeTag,
  parseReleaseSections,
  resolvePagesTemplatePath,
  stripVersion,
  updatePagesHtml,
  updateReleasesReadme,
  validatePagesOutput
} from './pagesUpdater.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(__dirname, '../..')

function parseArgs(argv) {
  const opts = {
    tag: process.env.RELEASE_TAG || process.env.GITHUB_REF_NAME || '',
    targetDir: process.env.PAGES_TARGET_DIR || '',
    template: process.env.PAGES_TEMPLATE_PATH || '',
    shotsDir: process.env.CAPTURE_SHOTS_DIR || '',
    capture: false,
    skipScreenshots: false,
    dryRun: false
  }

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--tag' && argv[i + 1]) {
      opts.tag = argv[++i]
    } else if (arg === '--target-dir' && argv[i + 1]) {
      opts.targetDir = argv[++i]
    } else if (arg === '--template' && argv[i + 1]) {
      opts.template = argv[++i]
    } else if (arg === '--shots-dir' && argv[i + 1]) {
      opts.shotsDir = argv[++i]
    } else if (arg === '--capture') {
      opts.capture = true
    } else if (arg === '--skip-screenshots') {
      opts.skipScreenshots = true
    } else if (arg === '--dry-run') {
      opts.dryRun = true
    }
  }

  return opts
}

function resolvePublishRepoSlug() {
  const pkg = JSON.parse(readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'))
  const targets = [pkg.build?.publish ?? []].flat()
  const githubTarget = targets.find((t) => t?.provider === 'github' && t.owner && t.repo)
  if (!githubTarget) {
    throw new Error('package.json#build.publish does not define a GitHub repository')
  }
  return `${githubTarget.owner}/${githubTarget.repo}`
}

async function fetchGitHubJson(url, token) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'maplestory-income-pages-updater'
  }
  if (token) headers.Authorization = `Bearer ${token}`
  const res = await fetch(url, { headers })
  if (!res.ok) {
    const body = await res.text()
    throw new Error(`GitHub API ${res.status} (${url}): ${body}`)
  }
  return res.json()
}

async function resolveReleaseMetadata({ repoSlug, requestedTag, token }) {
  const cleanTag =
    requestedTag && /^v?\d+\.\d+\.\d+/i.test(requestedTag) ? normalizeTag(requestedTag) : ''
  let release = null

  try {
    const endpoint = cleanTag
      ? `https://api.github.com/repos/${repoSlug}/releases/tags/${encodeURIComponent(cleanTag)}`
      : `https://api.github.com/repos/${repoSlug}/releases/latest`
    release = await fetchGitHubJson(endpoint, token)
  } catch (err) {
    if (!cleanTag) throw err
    console.warn(`⚠️ GitHub Release API 조회 건너뜀 (${cleanTag}): ${err.message}`)
  }

  const tag = normalizeTag(release?.tag_name || cleanTag)
  if (!tag) {
    throw new Error('Could not resolve release tag from --tag or GitHub Releases latest')
  }

  const version = stripVersion(tag)
  const exeAsset = Array.isArray(release?.assets)
    ? release.assets.find(
        (a) => typeof a?.name === 'string' && a.name.toLowerCase().endsWith('.exe')
      )
    : null
  const exeUrl =
    exeAsset?.browser_download_url ||
    `https://github.com/${repoSlug}/releases/download/${encodeURIComponent(tag)}/Maple-Income-Setup-${version}.exe`

  const releaseDate = release?.published_at ? String(release.published_at).slice(0, 10) : ''
  return { tag, version, exeUrl, releaseDate, release }
}

async function resolveReleasesForPages({ repoSlug, tag, token }) {
  const changelogPath = path.join(REPO_ROOT, 'CHANGELOG.md')
  const changelog = readFileSync(changelogPath, 'utf8')
  const fromChangelog = extractChangelogReleases(changelog, { limit: 3, maxTag: tag })

  if (fromChangelog.length > 0 && fromChangelog[0].tag === tag) {
    return fromChangelog
  }

  // CHANGELOG에 해당 태그 섹션이 아직 없을 경우 GitHub Releases API 본문으로 보완
  try {
    const apiReleases = await fetchGitHubJson(
      `https://api.github.com/repos/${repoSlug}/releases?per_page=10`,
      token
    )
    const published = apiReleases
      .filter((r) => !r.draft && !r.prerelease && r.body && String(r.body).trim())
      .slice(0, 3)
      .map((r) => ({
        tag: normalizeTag(r.tag_name),
        version: stripVersion(r.tag_name),
        date: r.published_at ? String(r.published_at).slice(0, 10) : '',
        body: String(r.body),
        sections: parseReleaseSections(String(r.body))
      }))
      .filter((r) => r.sections.length > 0)

    if (published.length > 0) return published
  } catch (err) {
    console.warn(`⚠️ GitHub Releases 목록 보완 실패: ${err.message}`)
  }

  return fromChangelog
}

function runScreenshotCapture(shotsDir) {
  const launchScript = path.join(__dirname, 'capture-launch.cjs')
  console.log(`📸 Electron 스크린샷 캡처 시작 -> ${shotsDir}`)
  const res = spawnSync(process.execPath, [launchScript], {
    cwd: REPO_ROOT,
    stdio: 'inherit',
    env: {
      ...process.env,
      CAPTURE_SHOTS_DIR: shotsDir
    }
  })
  if (res.status !== 0) {
    throw new Error(`Screenshot capture exited with code ${res.status ?? 'null'}`)
  }
}

function syncCapturedScreenshots(
  sourceShotsDir,
  targetShotsDir,
  { keepReferenced = new Set() } = {}
) {
  if (!existsSync(sourceShotsDir)) {
    throw new Error(`Screenshots source directory does not exist: ${sourceShotsDir}`)
  }
  mkdirSync(targetShotsDir, { recursive: true })
  const pngFiles = readdirSync(sourceShotsDir).filter((f) => /^p\d{2}-.+\.png$/i.test(f))
  if (pngFiles.length === 0) {
    throw new Error(`No page screenshots (pXX-*.png) found in ${sourceShotsDir}`)
  }
  const copied = new Set(pngFiles)
  for (const file of pngFiles) {
    copyFileSync(path.join(sourceShotsDir, file), path.join(targetShotsDir, file))
  }
  let removedCount = 0
  for (const existing of readdirSync(targetShotsDir)) {
    if (!/^p\d{2}-.+\.png$/i.test(existing)) continue
    if (copied.has(existing) || keepReferenced.has(existing)) continue
    unlinkSync(path.join(targetShotsDir, existing))
    removedCount += 1
  }
  const cleanupMsg = removedCount > 0 ? ` (미사용 ${removedCount}장 정리)` : ''
  console.log(`🖼️  스크린샷 ${pngFiles.length}장 복사 완료${cleanupMsg} -> ${targetShotsDir}`)
  return pngFiles
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  if (!opts.targetDir) {
    throw new Error('Missing --target-dir <path-to-maplestory-income-releases>')
  }

  const targetDir = path.resolve(opts.targetDir)
  const docsDir = path.join(targetDir, 'docs')
  const indexPath = path.join(docsDir, 'index.html')
  const readmePath = path.join(targetDir, 'README.md')
  const templatePath = resolvePagesTemplatePath({
    templatePath: opts.template,
    repoRoot: REPO_ROOT,
    targetIndexPath: indexPath
  })

  const repoSlug = resolvePublishRepoSlug()
  const token = process.env.GH_TOKEN || process.env.GH_RELEASE_TOKEN || ''
  const meta = await resolveReleaseMetadata({ repoSlug, requestedTag: opts.tag, token })
  const releases = await resolveReleasesForPages({ repoSlug, tag: meta.tag, token })
  const releaseDate = meta.releaseDate || releases[0]?.date || ''

  console.log(`ℹ️  대상 저장소: ${repoSlug}`)
  console.log(`ℹ️  HTML 템플릿: ${templatePath}`)
  console.log(`ℹ️  반영 릴리스: ${meta.tag} (${releaseDate || '날짜 미상'})`)
  console.log(`ℹ️  설치 파일 URL: ${meta.exeUrl}`)
  console.log(`ℹ️  릴리스 노트 수: ${releases.length}개 (${releases.map((r) => r.tag).join(', ')})`)

  const prevHtml = readFileSync(templatePath, 'utf8')
  const nextHtml = updatePagesHtml(prevHtml, {
    tag: meta.tag,
    exeUrl: meta.exeUrl,
    releases,
    repoSlug
  })

  const hasReadme = existsSync(readmePath)
  const prevReadme = hasReadme ? readFileSync(readmePath, 'utf8') : ''
  const nextReadme =
    hasReadme && prevReadme.includes('<!-- LATEST_RELEASE_START -->')
      ? updateReleasesReadme(prevReadme, {
          tag: meta.tag,
          releaseDate,
          exeUrl: meta.exeUrl,
          releases,
          repoSlug
        })
      : prevReadme

  if (opts.dryRun) {
    console.log('🧪 [dry-run] 파일 쓰기 생략 — 변환 결과 길이:', nextHtml.length)
    return
  }

  const keepReferenced = new Set(extractReferencedScreenshots(nextHtml))
  for (const match of nextReadme.matchAll(/\.\/docs\/screenshots\/([A-Za-z0-9_.-]+\.png)/g)) {
    keepReferenced.add(match[1])
  }

  let expectedScreenshots = []
  if (!opts.skipScreenshots) {
    const shotsDir = opts.shotsDir
      ? path.resolve(opts.shotsDir)
      : path.join(__dirname, '.output/screenshots')
    if (opts.capture || !opts.shotsDir) {
      runScreenshotCapture(shotsDir)
    }
    expectedScreenshots = syncCapturedScreenshots(shotsDir, path.join(docsDir, 'screenshots'), {
      keepReferenced
    })
  }

  mkdirSync(docsDir, { recursive: true })
  writeFileSync(indexPath, nextHtml, 'utf8')
  if (hasReadme) {
    writeFileSync(readmePath, nextReadme, 'utf8')
  }

  const issues = validatePagesOutput({
    docsDir,
    readmeContent: hasReadme ? nextReadme : undefined,
    expectedScreenshots
  })
  if (issues.length > 0) {
    console.error('❌ Pages 출력 검증 실패:')
    for (const issue of issues) {
      console.error(`  - ${issue}`)
    }
    process.exit(1)
  }

  console.log(`✅ GitHub Pages 업데이트 및 검증 완료 (${meta.tag})`)
}

main().catch((err) => {
  console.error('❌ Pages 업데이트 실패:', err)
  process.exit(1)
})
