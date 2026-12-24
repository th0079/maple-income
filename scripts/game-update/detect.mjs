#!/usr/bin/env node
/**
 * scripts/game-update/detect.mjs
 *
 * [Stage 1] 메이플스토리 테스트월드(KMST)·본섭(KMS) 업데이트 공지와 본섭 일반 공지(옥션)를 수집하고
 * 10대 게임 도메인 기준으로 1차 필터링·중복 제거 후,
 * Agent 1(Analyzer)에 전달할 컨텍스트 패키지를 생성한다.
 *
 * 사용법:
 *   node scripts/game-update/detect.mjs [options]
 *
 * 옵션:
 *   --source <all|testworld|live>  수집 대상 (기본: all)
 *   --notice-id <id>               특정 공지 ID만 조회 (--source testworld|live와 함께 사용)
 *   --max <number>                 소스당 최대 스캔 공지 수 (기본: 5)
 *   --max-process <number>         1회 실행당 최대 큐 등록 수 (기본: 2)
 *   --since-date <YYYY-MM-DD>      지정 날짜 이후 공지만 스캔
 *   --ignored-ids <json>           영향 없음으로 기록된 키 목록 JSON 배열
 *   --open-prs <path>              열려 있는 PR 목록 JSON 파일 경로 (gh pr list 결과)
 *   --out-dir <path>               컨텍스트 패키지 저장 경로 (기본: updates/.tmp)
 *   --summary-json <path>          실행 큐 요약 JSON 저장 경로
 *   --force                        중복 방지를 무시하고 강제 재분석
 *   --dry-run                      파일 생성 없이 콘솔 요약만 출력
 *   --sample[=testworld|live]      네트워크·API 키 없이 샘플 공지로 동작 테스트
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  computeContentHash,
  extractBossPriceHints,
  extractRelevantExcerpts,
  fetchLiveGeneralNotices,
  fetchLiveUpdateNotices,
  fetchTestworldUpdateNotices,
  filterNoticeByManifest,
  getKstCutoffDate,
  htmlToReadableMarkdown,
  isGeneralNoticeId,
  loadBossData,
  loadDomainManifest,
  makeNoticeTrackingKey,
  parseBriefMarkdown,
  planNoticeAction
} from './lib.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..', '..')

function parseArgs(argv) {
  const opts = {
    source: 'all',
    noticeId: null,
    max: 5,
    maxProcess: 2,
    sinceDate: null,
    lookbackDays: 0,
    ignoredIdsRaw: process.env.GAME_UPDATE_IGNORED_IDS || '[]',
    openPrsPath: null,
    outDir: path.join(ROOT, 'updates', '.tmp'),
    summaryJson: null,
    force: false,
    dryRun: false,
    sample: null,
    apiKey: process.env.NEXON_API_KEY || ''
  }

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--help' || arg === '-h') {
      console.log(
        '사용법: node scripts/game-update/detect.mjs [--source all|testworld|live] [--notice-id N] [--sample[=testworld|live]] [--dry-run]'
      )
      process.exit(0)
    } else if (arg === '--source') opts.source = argv[++i]
    else if (arg === '--notice-id') opts.noticeId = Number.parseInt(argv[++i], 10)
    else if (arg === '--max') opts.max = Number.parseInt(argv[++i], 10)
    else if (arg === '--max-process') opts.maxProcess = Number.parseInt(argv[++i], 10)
    else if (arg === '--since-date') opts.sinceDate = argv[++i]
    else if (arg === '--lookback-days') opts.lookbackDays = Number.parseInt(argv[++i], 10)
    else if (arg === '--ignored-ids') opts.ignoredIdsRaw = argv[++i]
    else if (arg === '--open-prs') opts.openPrsPath = argv[++i]
    else if (arg === '--out-dir') opts.outDir = path.resolve(argv[++i])
    else if (arg === '--summary-json') opts.summaryJson = path.resolve(argv[++i])
    else if (arg === '--api-key') opts.apiKey = argv[++i]
    else if (arg === '--force') opts.force = true
    else if (arg === '--dry-run') opts.dryRun = true
    else if (arg === '--sample') opts.sample = 'testworld'
    else if (arg.startsWith('--sample=')) opts.sample = arg.split('=')[1] || 'testworld'
    else throw new Error(`알 수 없는 옵션: ${arg}`)
  }

  if (!['all', 'testworld', 'live'].includes(opts.source)) {
    throw new Error(`--source는 all, testworld, live 중 하나여야 합니다: ${opts.source}`)
  }
  if (opts.noticeId !== null && (!Number.isInteger(opts.noticeId) || opts.noticeId <= 0)) {
    throw new Error('--notice-id는 양의 정수여야 합니다.')
  }
  return opts
}

function loadExistingBriefKeys(briefsDir = path.join(ROOT, 'updates', 'briefs')) {
  const keys = new Set()
  if (!existsSync(briefsDir)) return keys

  for (const name of readdirSync(briefsDir)) {
    if (!name.endsWith('.md')) continue
    try {
      const content = readFileSync(path.join(briefsDir, name), 'utf8')
      const { meta } = parseBriefMarkdown(content)
      if (meta.server && meta.notice_id) {
        keys.add(makeNoticeTrackingKey(meta.server, meta.notice_id))
        if (meta.content_hash) {
          keys.add(makeNoticeTrackingKey(meta.server, meta.notice_id, meta.content_hash))
        }
      }
    } catch {
      // 파일명 폴백: <server>-<id>-<date>.md
      const m = name.match(/^(testworld|live)-(\d+)/)
      if (m) keys.add(makeNoticeTrackingKey(m[1], Number.parseInt(m[2], 10)))
    }
  }
  return keys
}

function parseJsonArraySafe(raw) {
  try {
    const parsed = JSON.parse(raw || '[]')
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function loadOpenPrs(openPrsPath) {
  if (!openPrsPath || !existsSync(openPrsPath)) return []
  try {
    const parsed = JSON.parse(readFileSync(openPrsPath, 'utf8'))
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function buildSampleNotices(mode) {
  if (mode === 'live') {
    return [
      {
        server: 'live',
        noticeId: 99902,
        title: '[업데이트] 클라이언트 1.2.999 릴리즈(보스 리워드 개편)',
        date: '2026-12-10',
        url: 'https://maplestory.nexon.com/News/Update/99902',
        contents: `
          <h3>강렬한 힘의 결정 개편</h3>
          <p>보스 몬스터 처치 시 획득하는 강렬한 힘의 결정 판매 가격이 조정됩니다.</p>
          <table>
            <tr><th>보스</th><th>기존 가격</th><th>변경 가격</th></tr>
            <tr><td>스우 (노멀)</td><td>17,600,000 메소</td><td>18,500,000 메소</td></tr>
            <tr><td>검은 마법사 (하드)</td><td>465,000,000 메소</td><td>500,000,000 메소</td></tr>
          </table>
        `
      }
    ]
  }
  return [
    {
      server: 'testworld',
      noticeId: 99901,
      title: '클라이언트 1.2.999 릴리즈',
      date: '2026-12-03',
      url: 'https://maplestory.nexon.com/testworld/news/update/99901',
      contents: `
        <h3>강렬한 힘의 결정 개편</h3>
        <p>테스트월드에서 보스 몬스터 강렬한 힘의 결정 판매 가격이 조정됩니다.</p>
        <table>
          <tr><th>보스</th><th>기존 가격</th><th>변경 가격</th></tr>
          <tr><td>스우 (노멀)</td><td>17,600,000 메소</td><td>18,000,000 메소</td></tr>
        </table>
      `
    }
  ]
}

function renderContextMarkdown({
  notice,
  contentHash,
  filter,
  actionPlan,
  priceHints,
  fullPath,
  excerptsPath
}) {
  const lines = [
    `# 패치 분석 컨텍스트 (${notice.server.toUpperCase()} #${notice.noticeId})`,
    '',
    `- **서버 구분**: \`${notice.server}\` (${notice.server === 'testworld' ? '테스트월드 선행 작업' : '본섭 정식 패치'})`,
    `- **공지 ID**: \`${notice.noticeId}\``,
    `- **제목**: ${notice.title}`,
    `- **작성일**: ${notice.date || '미상'}`,
    `- **URL**: ${notice.url}`,
    `- **본문 해시**: \`${contentHash}\``,
    `- **실행 모드**: \`${actionPlan.action}\` (${actionPlan.reason})`,
    `- **발췌 본문 파일**: \`${excerptsPath}\``,
    `- **전체 본문 파일**: \`${fullPath}\``,
    ''
  ]

  if (actionPlan.targetPr) {
    lines.push('## 기존 테스트월드 선행 PR (수정 공지 증분 반영 대상)')
    lines.push(`- PR #${actionPlan.targetPr.number}: ${actionPlan.targetPr.title}`)
    lines.push(`- 브랜치: \`${actionPlan.targetPr.headRefName}\``)
    lines.push('')
  }

  if (notice.server === 'live' && actionPlan.openTestworldPrs.length > 0) {
    lines.push('## 열려 있는 테스트월드 선행 PR 목록 (본섭 차분 대조 후보)')
    for (const pr of actionPlan.openTestworldPrs) {
      lines.push(`- PR #${pr.number} (\`${pr.headRefName}\`): ${pr.title}`)
    }
    lines.push(
      '',
      '> 본섭 공지가 위 테스트월드 선행 PR 중 하나에 해당하면 frontmatter에 `target_testworld_pr: <PR번호>`와 `delta_mode: live_delta`를 설정하고, 선행 PR 브랜치 대비 **변경된 부분(Delta)만** 브리프에 작성하세요.'
    )
    lines.push('')
  }

  lines.push('## 1차 매칭된 앱 도메인 및 연관 파일')
  for (const d of filter.matchedDomains) {
    lines.push(`### ${d.id} — ${d.name}`)
    lines.push(`- 매칭 키워드: ${d.matchedKeywords.join(', ')}`)
    lines.push(`- 기본 SemVer: \`${d.defaultBump}\` (minor 기준: ${d.minorWhen})`)
    lines.push(`- 점검할 파일:`)
    for (const f of d.files) lines.push(`  - \`${f}\``)
    if (d.invariants.length > 0) {
      lines.push(`- 불변 규칙:`)
      for (const inv of d.invariants) lines.push(`  - ${inv}`)
    }
    lines.push('')
  }

  if (priceHints.length > 0) {
    lines.push('## 1차 정형 파서 힌트 (보스 결정석 가격 — 참고용, 원문 표 재검증 필수)')
    lines.push('| 보스 | 난이도 | 현재 앱 가격 | 공지 감지 가격 | 변경 여부 |')
    lines.push('| --- | --- | ---: | ---: | --- |')
    for (const h of priceHints) {
      lines.push(
        `| ${h.name} | ${h.difficulty} | ${h.currentPrice.toLocaleString()} | ${h.noticePrice.toLocaleString()} | ${h.changed ? '변경' : '동일'} |`
      )
    }
    lines.push('')
  }

  return lines.join('\n')
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  const manifest = loadDomainManifest()
  const bossList = loadBossData()
  const existingBriefKeys = loadExistingBriefKeys()
  const ignoredKeys = new Set(parseJsonArraySafe(opts.ignoredIdsRaw))
  const openPrs = loadOpenPrs(opts.openPrsPath)

  const effectiveSinceDate =
    opts.sinceDate || (opts.noticeId === null ? getKstCutoffDate(opts.lookbackDays) : null)

  const notices = []

  if (opts.sample) {
    console.log(`🧪 샘플 모드(${opts.sample}) 실행`)
    notices.push(...buildSampleNotices(opts.sample))
  } else {
    // 1. 테스트월드 공지 수집 (네트워크 접근만 필요, API 키 불필요)
    if (opts.source === 'all' || opts.source === 'testworld') {
      try {
        const twNotices = await fetchTestworldUpdateNotices({
          maxCount: opts.max,
          noticeId: opts.source === 'testworld' ? opts.noticeId : null,
          sinceDate: effectiveSinceDate
        })
        console.log(`📡 테스트월드 공지 ${twNotices.length}건 수집`)
        notices.push(...twNotices)
      } catch (err) {
        console.warn(`⚠️ 테스트월드 공지 수집 실패: ${err.message}`)
        if (opts.source === 'testworld') throw err
      }
    }

    // 2. 본섭 업데이트 공지·일반 공지 수집 (Nexon Open API)
    if (opts.source === 'all' || opts.source === 'live') {
      if (!opts.apiKey) {
        if (opts.source === 'live') {
          throw new Error('NEXON_API_KEY 환경변수 또는 --api-key가 필요합니다.')
        }
        console.warn('⚠️ NEXON_API_KEY가 없어 본섭 공지 수집을 건너뜁니다.')
      } else {
        const liveNoticeId = opts.source === 'live' ? opts.noticeId : null
        const liveOptions = {
          maxCount: opts.max,
          noticeId: liveNoticeId,
          sinceDate: effectiveSinceDate
        }
        const generalOnly = liveNoticeId !== null && isGeneralNoticeId(liveNoticeId)
        if (!generalOnly) {
          const liveNotices = await fetchLiveUpdateNotices(opts.apiKey, liveOptions)
          console.log(`📡 본섭 업데이트 공지 ${liveNotices.length}건 수집`)
          notices.push(...liveNotices)
        }
        if (generalOnly || liveNoticeId === null) {
          try {
            const generalNotices = await fetchLiveGeneralNotices(opts.apiKey, {
              ...liveOptions,
              titleKeywords: manifest.generalNoticeTitleKeywords
            })
            console.log(`📡 본섭 일반 공지 ${generalNotices.length}건 수집`)
            notices.push(...generalNotices)
          } catch (err) {
            // 일반 공지를 못 받아도 업데이트 공지 분석은 계속한다
            if (generalOnly) throw err
            console.warn(`⚠️ 본섭 일반 공지 수집 실패: ${err.message}`)
          }
        }
      }
    }
  }

  const queue = []
  const skipped = []

  for (const notice of notices) {
    const markdown = htmlToReadableMarkdown(notice.contents)
    const contentHash = computeContentHash(notice.title, markdown)
    const actionPlan = planNoticeAction(notice, contentHash, {
      force: opts.force,
      existingBriefKeys,
      ignoredKeys,
      openPrs
    })

    if (actionPlan.action === 'skip') {
      skipped.push({
        server: notice.server,
        noticeId: notice.noticeId,
        title: notice.title,
        reason: actionPlan.reason
      })
      continue
    }

    const filter = filterNoticeByManifest(notice, markdown, manifest)
    if (!filter.isRelevant) {
      skipped.push({
        server: notice.server,
        noticeId: notice.noticeId,
        title: notice.title,
        reason: 'no-domain-keyword-match'
      })
      continue
    }

    if (queue.length >= opts.maxProcess) {
      skipped.push({
        server: notice.server,
        noticeId: notice.noticeId,
        title: notice.title,
        reason: `max-process-limit(${opts.maxProcess})`
      })
      continue
    }

    const matchedKeywords = filter.matchedDomains.flatMap((d) => d.matchedKeywords)
    const excerpts = extractRelevantExcerpts(markdown, matchedKeywords)
    const priceHints = filter.matchedDomains.some((d) => d.id === 'boss_crystal')
      ? extractBossPriceHints(notice.contents, bossList)
      : []

    const dateCompact = (notice.date || new Date().toISOString().slice(0, 10)).replace(/-/g, '')
    const jobId = `${notice.server}-${notice.noticeId}`
    const jobDir = path.join(opts.outDir, jobId)
    const fullPath = path.join(jobDir, 'full-notice.md')
    const excerptsPath = path.join(jobDir, 'matched-excerpts.md')
    const contextPath = path.join(jobDir, 'context.md')
    const briefRelativePath = `updates/briefs/${notice.server}-${notice.noticeId}-${dateCompact}.md`

    const contextMd = renderContextMarkdown({
      notice,
      contentHash,
      filter,
      actionPlan,
      priceHints,
      fullPath: path.relative(ROOT, fullPath).replace(/\\/g, '/'),
      excerptsPath: path.relative(ROOT, excerptsPath).replace(/\\/g, '/')
    })

    if (!opts.dryRun) {
      mkdirSync(jobDir, { recursive: true })
      writeFileSync(fullPath, `# ${notice.title}\n\n${markdown}\n`, 'utf8')
      writeFileSync(excerptsPath, `# ${notice.title} (관련 구간 발췌)\n\n${excerpts}\n`, 'utf8')
      writeFileSync(contextPath, `${contextMd}\n`, 'utf8')
    }

    queue.push({
      jobId,
      server: notice.server,
      noticeId: notice.noticeId,
      title: notice.title,
      date: notice.date,
      url: notice.url,
      contentHash,
      trackingKey: makeNoticeTrackingKey(notice.server, notice.noticeId, contentHash),
      idKey: makeNoticeTrackingKey(notice.server, notice.noticeId),
      action: actionPlan.action,
      reason: actionPlan.reason,
      targetPrNumber: actionPlan.targetPr?.number ?? null,
      targetPrBranch: actionPlan.targetPr?.headRefName ?? null,
      openTestworldPrs: actionPlan.openTestworldPrs.map((p) => ({
        number: p.number,
        title: p.title,
        headRefName: p.headRefName
      })),
      matchedDomains: filter.matchedDomains.map((d) => d.id),
      priceHintChanges: priceHints.filter((h) => h.changed).length,
      briefRelativePath,
      contextPath: path.relative(ROOT, contextPath).replace(/\\/g, '/'),
      excerptsPath: path.relative(ROOT, excerptsPath).replace(/\\/g, '/'),
      fullPath: path.relative(ROOT, fullPath).replace(/\\/g, '/')
    })
  }

  console.log(`\n📊 스캔 결과: 분석 대상 ${queue.length}건 / 스킵 ${skipped.length}건`)
  for (const item of queue) {
    console.log(
      `  ▶ [${item.server}] #${item.noticeId} (${item.action}) ${item.title} → 도메인: ${item.matchedDomains.join(', ')}`
    )
  }
  for (const item of skipped) {
    console.log(`  · [skip:${item.reason}] [${item.server}] #${item.noticeId} ${item.title}`)
  }

  const summary = {
    generatedAt: new Date().toISOString(),
    dryRun: opts.dryRun,
    queue,
    skipped
  }

  if (opts.summaryJson && !opts.dryRun) {
    mkdirSync(path.dirname(opts.summaryJson), { recursive: true })
    writeFileSync(opts.summaryJson, `${JSON.stringify(summary, null, 2)}\n`, 'utf8')
    console.log(`💾 요약 JSON 저장: ${opts.summaryJson}`)
  }
}

main().catch((err) => {
  console.error(`❌ detect 실패: ${err.message}`)
  process.exit(1)
})
