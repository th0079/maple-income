import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import {
  compareSemver,
  computeReleaseNotesHash,
  extractChangelogReleases,
  extractReferencedScreenshots,
  findForbiddenMatches,
  findMissingReferencedScreenshots,
  parseReleaseSections,
  readPagesMetadata,
  resolvePagesTemplatePath,
  updatePagesHtml,
  updateReleasesReadme,
  validatePagesOutput
} from './pagesUpdater.mjs'

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

const VALID_PNG_BYTES = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(1200, 1)
])

const SAMPLE_CHANGELOG = `# Changelog

## [Unreleased]

## [2.67.2] - 2026-11-12

### 버그 수정

- **스케줄러 컨텐츠 표시**: 미접속 캐릭터도 지난주 등록 컨텐츠를 유지합니다

## [2.67.1] - 2026-11-09

### 개선

- **프리셋 구간 개편**: 16개 구간으로 정리했습니다
  - 솔격과 파티 구성을 함께 보여 줍니다

## [2.67.0] - 2026-11-08

### 신규 기능

- **사용 내역 별도 메모**: \`usedMemo\` 기록을 남길 수 있습니다
- **내부 개발 항목**: NoticeFetcher 모듈 및 npm run devAdmin 정리
`

const SAMPLE_HTML = `<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8" />
  <meta name="maple-release-version" content="v2.65.0" />
  <meta name="maple-release-notes-hash" content="oldhash" />
</head>
<body>
  <header>
    <span><!-- RELEASE_VERSION_START -->v2.65.0<!-- RELEASE_VERSION_END --></span>
    <a href="https://example.com/old.exe" data-direct-exe-download>
      <span data-exe-label>최신 버전 다운로드 (.exe)</span>
    </a>
  </header>
  <section>
    <a data-direct-exe-download href="https://example.com/old.exe">
      <span data-exe-hero-label>Windows 설치 파일 다운로드 (.exe)</span>
    </a>
    <img src="./screenshots/p01-dashboard-main.png" alt="main" />
    <img src="./screenshots/p03-drop-storage.png" alt="storage" />
  </section>
  <section id="changelog">
    <!-- RELEASE_NOTES_START -->
    <p>old notes</p>
    <!-- RELEASE_NOTES_END -->
  </section>
  <footer>Data based on NEXON Open API</footer>
</body>
</html>
`

const SAMPLE_README = `# Maple Income Releases

![Dashboard](./docs/screenshots/p01-dashboard-main.png)

<!-- LATEST_RELEASE_START -->
old
<!-- LATEST_RELEASE_END -->

- **Data based on NEXON Open API**
`

test('compareSemver orders versions numerically', () => {
  assert.ok(compareSemver('v2.67.2', 'v2.67.1') > 0)
  assert.ok(compareSemver('v2.67.10', 'v2.67.2') > 0)
  assert.equal(compareSemver('2.67.2', 'v2.67.2'), 0)
})

test('extractChangelogReleases skips Unreleased, filters restricted lines, preserves sub-items', () => {
  const releases = extractChangelogReleases(SAMPLE_CHANGELOG, { limit: 3 })
  assert.equal(releases.length, 3)
  assert.equal(releases[0].tag, 'v2.67.2')
  assert.equal(releases[1].sections[0].items[0].subItems.length, 1)
  assert.equal(releases[2].sections[0].items.length, 1)
  assert.match(releases[2].sections[0].items[0].raw, /usedMemo/)

  const capped = extractChangelogReleases(SAMPLE_CHANGELOG, { limit: 2, maxTag: 'v2.67.1' })
  assert.deepEqual(
    capped.map((r) => r.tag),
    ['v2.67.1', 'v2.67.0']
  )
})

test('computeReleaseNotesHash matches between CHANGELOG parse and GitHub Release body', () => {
  const fromChangelog = extractChangelogReleases(SAMPLE_CHANGELOG, { limit: 1 })
  const fromGitHubBody = [
    {
      tag: 'v2.67.2',
      date: '2026-11-11T15:49:33Z',
      sections: parseReleaseSections(
        '### 버그 수정\r\n\r\n- **스케줄러 컨텐츠 표시**: 미접속 캐릭터도 지난주 등록 컨텐츠를 유지합니다\r\n'
      )
    }
  ]

  assert.equal(computeReleaseNotesHash(fromChangelog), computeReleaseNotesHash(fromGitHubBody))
})

test('updatePagesHtml updates metadata, both download links, version badge, and release notes', () => {
  const releases = extractChangelogReleases(SAMPLE_CHANGELOG, { limit: 3 })
  const exeUrl =
    'https://github.com/th0079/maplestory-income-releases/releases/download/v2.67.2/Maple-Income-Setup-2.67.2.exe'
  const updated = updatePagesHtml(SAMPLE_HTML, {
    tag: 'v2.67.2',
    exeUrl,
    releases
  })

  const meta = readPagesMetadata(updated)
  assert.equal(meta.version, 'v2.67.2')
  assert.equal(meta.notesHash, computeReleaseNotesHash(releases))
  assert.equal(meta.exeUrl, exeUrl)
  assert.equal(
    updated.match(new RegExp(exeUrl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')).length,
    2
  )
  assert.match(updated, /최신 버전 다운로드 \(v2\.67\.2\)/)
  assert.match(updated, /Windows 설치 파일 다운로드 \(v2\.67\.2 \.exe\)/)
  assert.match(updated, /<!-- RELEASE_VERSION_START -->\nv2\.67\.2\n<!-- RELEASE_VERSION_END -->/)
  assert.match(updated, /스케줄러 컨텐츠 표시/)
  assert.doesNotMatch(updated, /NoticeFetcher/)
})

test('updatePagesHtml throws when required markers are absent', () => {
  assert.throws(
    () =>
      updatePagesHtml('<html><head></head><body></body></html>', {
        tag: 'v2.67.2',
        exeUrl: 'https://x/a.exe'
      }),
    /Missing required markers/
  )
})

test('updateReleasesReadme updates latest release marker block', () => {
  const releases = extractChangelogReleases(SAMPLE_CHANGELOG, { limit: 1 })
  const exeUrl =
    'https://github.com/th0079/maplestory-income-releases/releases/download/v2.67.2/Maple-Income-Setup-2.67.2.exe'
  const next = updateReleasesReadme(SAMPLE_README, {
    tag: 'v2.67.2',
    releaseDate: '2026-11-12',
    exeUrl,
    releases
  })

  assert.match(next, /## 최신 버전 · `v2\.67\.2`/)
  assert.match(next, /img\.shields\.io\/badge\/Windows.*-v2\.67\.2-0284c7/)
  assert.ok(next.includes(`](${exeUrl})`))
  assert.match(next, /\[!\[웹 가이드\]\(https:\/\/img\.shields\.io\/badge\/.*GitHub%20Pages-2563eb/)
  assert.match(
    next,
    /\[!\[코드 저장소\]\(https:\/\/img\.shields\.io\/badge\/.*-maple--income-0f172a.*\)\]\(https:\/\/github\.com\/th0079\/maple-income\)/
  )
  assert.ok(next.indexOf('[![릴리스 노트]') < next.indexOf('[![코드 저장소]'))
  assert.doesNotMatch(next, /`Maple-Income-Setup-2\.67\.2\.exe`/)
  assert.doesNotMatch(next, /2026-11-12/)
  assert.doesNotMatch(next, /배포/)
  assert.match(
    next,
    /<details>\n<summary><strong>v2\.67\.2 주요 변경 사항 \(1건\)<\/strong><\/summary>/
  )
  assert.match(
    next,
    /#### 버그 수정\n\n- \*\*스케줄러 컨텐츠 표시\*\* — 미접속 캐릭터도 지난주 등록 컨텐츠를 유지합니다/
  )
  assert.doesNotMatch(next, /\*\*\[버그 수정\]/)
})

test('findForbiddenMatches rejects unsafe branding/terms while allowing disclaimers and official Nexon refs', () => {
  assert.equal(
    findForbiddenMatches(
      'Data based on NEXON Open API · 본 프로그램은 넥슨 공식 프로그램이 아닙니다. 확률은 메이플스토리 공식 홈페이지 확률표를 참고합니다.'
    ).length,
    0
  )
  assert.ok(findForbiddenMatches('카카오페이 후원 QR 추가').length >= 2)
  assert.ok(findForbiddenMatches('메이플 공식 앱 정식 버전 출시').length >= 2)
})

test('validatePagesOutput checks referenced PNGs, BOM, attribution, and forbidden content', () => {
  const tmpDir = mkdtempSync(path.join(os.tmpdir(), 'pages-val-'))
  try {
    const docsDir = path.join(tmpDir, 'docs')
    const shotsDir = path.join(docsDir, 'screenshots')
    mkdirSync(shotsDir, { recursive: true })
    writeFileSync(path.join(shotsDir, 'p01-dashboard-main.png'), VALID_PNG_BYTES)
    writeFileSync(path.join(shotsDir, 'p03-drop-storage.png'), VALID_PNG_BYTES)

    const releases = extractChangelogReleases(SAMPLE_CHANGELOG, { limit: 2 })
    const exeUrl =
      'https://github.com/th0079/maplestory-income-releases/releases/download/v2.67.2/Maple-Income-Setup-2.67.2.exe'
    const updatedHtml = updatePagesHtml(SAMPLE_HTML, { tag: 'v2.67.2', exeUrl, releases })
    const updatedReadme = updateReleasesReadme(SAMPLE_README, {
      tag: 'v2.67.2',
      releaseDate: '2026-11-12',
      exeUrl,
      releases
    })
    writeFileSync(path.join(docsDir, 'index.html'), updatedHtml, 'utf8')

    assert.deepEqual(
      validatePagesOutput({
        docsDir,
        readmeContent: updatedReadme,
        expectedScreenshots: ['p01-dashboard-main.png', 'p03-drop-storage.png']
      }),
      []
    )

    rmSync(path.join(shotsDir, 'p03-drop-storage.png'))
    const missingIssues = validatePagesOutput({
      docsDir,
      readmeContent: updatedReadme,
      expectedScreenshots: ['p03-drop-storage.png']
    })
    assert.ok(missingIssues.some((msg) => msg.includes('p03-drop-storage.png')))
  } finally {
    rmSync(tmpDir, { recursive: true, force: true })
  }
})

test('resolvePagesTemplatePath prioritizes explicit path, then repoRoot/docs/index.html, then target', () => {
  const tmpDir = mkdtempSync(path.join(os.tmpdir(), 'pages-tpl-'))
  try {
    const repoRoot = path.join(tmpDir, 'repo')
    const targetIndex = path.join(tmpDir, 'target', 'docs', 'index.html')
    const explicitFile = path.join(tmpDir, 'custom.html')
    mkdirSync(path.join(repoRoot, 'docs'), { recursive: true })
    mkdirSync(path.dirname(targetIndex), { recursive: true })
    writeFileSync(targetIndex, 'target', 'utf8')
    writeFileSync(explicitFile, 'custom', 'utf8')

    // 1. repo docs/index.html이 없으면 targetIndex로 폴백
    assert.equal(resolvePagesTemplatePath({ repoRoot, targetIndexPath: targetIndex }), targetIndex)

    // 2. repo docs/index.html이 있으면 우선 사용
    const repoTemplate = path.join(repoRoot, 'docs', 'index.html')
    writeFileSync(repoTemplate, 'repo', 'utf8')
    assert.equal(resolvePagesTemplatePath({ repoRoot, targetIndexPath: targetIndex }), repoTemplate)

    // 3. 명시 경로가 있으면 최우선
    assert.equal(
      resolvePagesTemplatePath({
        templatePath: explicitFile,
        repoRoot,
        targetIndexPath: targetIndex
      }),
      explicitFile
    )

    // 4. 명시 경로가 없으면 오류
    assert.throws(
      () =>
        resolvePagesTemplatePath({
          templatePath: path.join(tmpDir, 'missing.html'),
          repoRoot,
          targetIndexPath: targetIndex
        }),
      /Missing HTML template file/
    )
  } finally {
    rmSync(tmpDir, { recursive: true, force: true })
  }
})

test('repository docs/index.html template works cleanly with updatePagesHtml and validatePagesOutput', () => {
  const repoTemplate = path.join(REPO_ROOT, 'docs', 'index.html')
  const changelog = readFileSync(path.join(REPO_ROOT, 'CHANGELOG.md'), 'utf8')
  const releases = extractChangelogReleases(changelog, { limit: 3 })
  const latestTag = releases[0].tag
  const version = latestTag.replace(/^v/, '')
  const exeUrl = `https://github.com/th0079/maplestory-income-releases/releases/download/${latestTag}/Maple-Income-Setup-${version}.exe`

  const nextHtml = updatePagesHtml(readFileSync(repoTemplate, 'utf8'), {
    tag: latestTag,
    exeUrl,
    releases
  })

  const tmpDir = mkdtempSync(path.join(os.tmpdir(), 'pages-repo-html-'))
  try {
    const docsDir = path.join(tmpDir, 'docs')
    const shotsDir = path.join(docsDir, 'screenshots')
    mkdirSync(shotsDir, { recursive: true })
    writeFileSync(path.join(docsDir, 'index.html'), nextHtml, 'utf8')
    const refs = new Set(
      [...nextHtml.matchAll(/\.\/screenshots\/([A-Za-z0-9_.-]+\.png)/g)].map((m) => m[1])
    )
    assert.ok(refs.size > 0)
    for (const name of refs) {
      writeFileSync(path.join(shotsDir, name), VALID_PNG_BYTES)
    }
    assert.deepEqual(validatePagesOutput({ docsDir, expectedScreenshots: [...refs] }), [])
  } finally {
    rmSync(tmpDir, { recursive: true, force: true })
  }
})

test('extractReferencedScreenshots and findMissingReferencedScreenshots detect missing or invalid PNGs', () => {
  const tmpDir = mkdtempSync(path.join(os.tmpdir(), 'pages-missing-'))
  try {
    const html =
      '<img src="./screenshots/p01-dashboard-main.png" /><img src="./screenshots/p15-events-event.png" /><img src="./screenshots/p01-dashboard-main.png" />'
    assert.deepEqual(extractReferencedScreenshots(html), [
      'p01-dashboard-main.png',
      'p15-events-event.png'
    ])
    writeFileSync(path.join(tmpDir, 'p01-dashboard-main.png'), VALID_PNG_BYTES)
    assert.deepEqual(findMissingReferencedScreenshots(html, tmpDir), ['p15-events-event.png'])
  } finally {
    rmSync(tmpDir, { recursive: true, force: true })
  }
})

test('docs/index.html page screenshots are all produced by scripts/pages/capture-run.cjs', () => {
  const html = readFileSync(path.join(REPO_ROOT, 'docs', 'index.html'), 'utf8')
  const captureScript = readFileSync(
    path.join(REPO_ROOT, 'scripts', 'pages', 'capture-run.cjs'),
    'utf8'
  )
  const refs = extractReferencedScreenshots(html).filter((name) => /^p\d{2}-.+\.png$/i.test(name))
  assert.ok(refs.length > 0)
  for (const fileName of refs) {
    const shotName = fileName.replace(/\.png$/i, '')
    const hasShotFit = captureScript.includes(`shotFit('${shotName}'`)
    const hasDirectWrite = captureScript.includes(`${shotName}.png`)
    assert.ok(
      hasShotFit || hasDirectWrite,
      `docs/index.html references ${fileName} which is not captured in scripts/pages/capture-run.cjs`
    )
  }
})
