#!/usr/bin/env node
/**
 * scripts/game-update/brief-meta.mjs
 *
 * GitHub Actions 워크플로에서 핸드오프 MD frontmatter 검증·출력,
 * 무시 목록(GAME_UPDATE_IGNORED_IDS) 갱신, PR 라벨 기반 릴리스 bump 판정을
 * 안전하게 수행하는 보조 CLI.
 *
 * 명령어:
 *   node scripts/game-update/brief-meta.mjs inspect <brief.md> [--github-output <path>]
 *   node scripts/game-update/brief-meta.mjs append-ignored --current '<json>' --key '<key>' [--max 50]
 *   node scripts/game-update/brief-meta.mjs resolve-bump --labels '<json-array>' [--github-output <path>]
 */

import { appendFileSync, readFileSync } from 'node:fs'
import {
  buildPatchBranchName,
  parseBriefMarkdown,
  resolveReleaseBumpFromLabels,
  validateBriefMetadata
} from './lib.mjs'

function writeGithubOutput(outputPath, entries) {
  if (!outputPath) return
  const lines = []
  for (const [key, value] of Object.entries(entries)) {
    const str = value === null || value === undefined ? '' : String(value)
    if (str.includes('\n')) {
      const delimiter = `EOF_${key}_${Date.now()}`
      lines.push(`${key}<<${delimiter}\n${str}\n${delimiter}`)
    } else {
      lines.push(`${key}=${str}`)
    }
  }
  appendFileSync(outputPath, `${lines.join('\n')}\n`, 'utf8')
}

function getFlag(args, flag) {
  const idx = args.indexOf(flag)
  return idx !== -1 && idx + 1 < args.length ? args[idx + 1] : null
}

function main() {
  const [command, ...rest] = process.argv.slice(2)

  if (command === 'inspect') {
    const filePath = rest[0]
    if (!filePath) throw new Error('브리프 MD 경로를 지정하세요.')
    const outPath = getFlag(rest, '--github-output')

    const content = readFileSync(filePath, 'utf8')
    const { meta } = parseBriefMarkdown(content)
    const validation = validateBriefMetadata(meta)
    if (!validation.valid) {
      throw new Error(`브리프 frontmatter 검증 실패:\n- ${validation.errors.join('\n- ')}`)
    }

    const branchName = buildPatchBranchName({
      prefix: meta.recommended_branch_prefix,
      server: meta.server,
      noticeId: meta.notice_id
    })

    const result = {
      server: meta.server,
      notice_id: meta.notice_id,
      notice_date: meta.notice_date ?? '',
      notice_url: meta.notice_url ?? '',
      content_hash: meta.content_hash ?? '',
      impact_level: meta.impact_level,
      delta_mode: meta.delta_mode ?? 'fresh',
      delta_status: meta.delta_status ?? 'none',
      target_testworld_pr: meta.target_testworld_pr ?? '',
      recommended_bump: meta.recommended_bump ?? 'patch',
      recommended_branch_prefix: meta.recommended_branch_prefix ?? 'fix',
      recommended_pr_title: meta.recommended_pr_title ?? '',
      requires_manual_assets: Boolean(meta.requires_manual_assets),
      domains: Array.isArray(meta.domains) ? meta.domains.join(',') : '',
      branch_name: branchName
    }

    writeGithubOutput(outPath, result)
    console.log(JSON.stringify(result, null, 2))
    return
  }

  if (command === 'append-ignored') {
    const currentRaw = getFlag(rest, '--current') ?? process.env.CURRENT_IGNORED ?? '[]'
    const key = getFlag(rest, '--key') ?? process.env.TRACKING_KEY
    const max = Number.parseInt(getFlag(rest, '--max') || '50', 10)
    if (!key) throw new Error('--key 또는 TRACKING_KEY 환경변수를 지정하세요.')

    let list = []
    try {
      const parsed = JSON.parse(currentRaw)
      if (Array.isArray(parsed)) list = parsed.filter((v) => typeof v === 'string')
    } catch {
      list = []
    }

    const next = [...list.filter((item) => item !== key), key].slice(-max)
    process.stdout.write(JSON.stringify(next))
    return
  }

  if (command === 'resolve-bump') {
    const labelsRaw = getFlag(rest, '--labels') ?? process.env.PR_LABELS_JSON ?? '[]'
    const outPath = getFlag(rest, '--github-output')
    const labels = JSON.parse(labelsRaw)
    const decision = resolveReleaseBumpFromLabels(labels)
    writeGithubOutput(outPath, {
      eligible: decision.eligible ? 'true' : 'false',
      bump: decision.bump ?? '',
      reason: decision.reason
    })
    console.log(JSON.stringify(decision, null, 2))
    return
  }

  throw new Error(`알 수 없는 명령어: ${command ?? '(없음)'}`)
}

try {
  main()
} catch (err) {
  console.error(`❌ brief-meta 실패: ${err.message}`)
  process.exit(1)
}
