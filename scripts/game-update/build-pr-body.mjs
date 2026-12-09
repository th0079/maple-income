#!/usr/bin/env node
/**
 * scripts/game-update/build-pr-body.mjs
 *
 * 핸드오프 MD 파일과 메타데이터를 바탕으로 PR 본문(또는 업데이트 코멘트) 마크다운을 생성한다.
 * 중복 감지용 숨김 마커(game-update-key, game-update-hash)를 항상 포함한다.
 *
 * 사용법:
 *   node scripts/game-update/build-pr-body.mjs --brief <brief.md> --out <body.md> [--mode pr|comment]
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { makeNoticeTrackingKey, parseBriefMarkdown } from './lib.mjs'

function parseArgs(argv) {
  const opts = { brief: null, out: null, mode: 'pr' }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--brief') opts.brief = argv[++i]
    else if (arg === '--out') opts.out = argv[++i]
    else if (arg === '--mode') opts.mode = argv[++i]
    else throw new Error(`알 수 없는 옵션: ${arg}`)
  }
  if (!opts.brief || !opts.out) throw new Error('--brief와 --out은 필수입니다.')
  return opts
}

const opts = parseArgs(process.argv.slice(2))
const raw = readFileSync(opts.brief, 'utf8')
const { meta, body } = parseBriefMarkdown(raw)
const briefRel = opts.brief.replace(/\\/g, '/').replace(/^.*?(updates\/briefs\/)/, '$1')
const idKey = makeNoticeTrackingKey(meta.server, meta.notice_id)
const hash = meta.content_hash ?? ''

const serverLabel = meta.server === 'testworld' ? '🧪 테스트월드(KMST) 선행 작업' : '🚀 본섭(KMS) 정식 패치'
const deltaLabel =
  meta.delta_mode === 'live_delta'
    ? meta.delta_status === 'no_delta'
      ? '테섭 선행 작업과 100% 동일 (본섭 확정 전환)'
      : '테섭 선행 작업 대비 변경점(Delta)만 반영'
    : meta.delta_mode === 'testworld_revision'
      ? '테스트월드 수정 공지 변경분 반영'
      : '신규 패치 반영'

const releaseNotice =
  meta.server === 'testworld'
    ? '> ⏳ **테스트월드 선행 Draft PR**입니다. 본섭 업데이트 공지가 올라오면 자동으로 변경점(Delta)만 보정하고 Ready PR로 승격됩니다. 본섭 적용 전에는 머지하지 마세요.'
    : meta.requires_manual_assets
      ? '> ⚠️ **수동 확인/에셋 필요 (Draft PR)**: 신규 이미지 에셋 등 수동 작업이 필요합니다. 완료 후 `needs-manual-asset` 라벨을 제거하고 머지하면 자동 배포됩니다.'
      : `> ✅ **머지 시 자동 배포**: PR을 검토하고 머지하면 \`release:${meta.recommended_bump}\` 라벨에 따라 자동으로 버전 업·태그 생성·GitHub Release 배포가 진행됩니다. (배포를 보류하려면 머지 전 \`release:*\` 라벨을 제거하세요.)`

const lines =
  opts.mode === 'comment'
    ? [
        `### ${serverLabel} 업데이트 반영 (#${meta.notice_id})`,
        '',
        `- **반영 방식**: ${deltaLabel}`,
        `- **공지 원문**: ${meta.notice_url || '링크 없음'} (${meta.notice_date || '날짜 미상'})`,
        `- **핸드오프 지시서**: \`${briefRel}\``,
        '',
        releaseNotice,
        '',
        '<details><summary>핸드오프 작업 지시서 전문 보기</summary>',
        '',
        body,
        '',
        '</details>',
        '',
        `<!-- game-update-key:${idKey} -->`,
        `<!-- game-update-hash:${hash} -->`
      ]
    : [
        `<!-- game-update-key:${idKey} -->`,
        `<!-- game-update-hash:${hash} -->`,
        '',
        `## ${serverLabel} (#${meta.notice_id})`,
        '',
        releaseNotice,
        '',
        '| 항목 | 내용 |',
        '| --- | --- |',
        `| 공지 구분 | \`${meta.server}\` (\`${deltaLabel}\`) |`,
        `| 공지 링크 | ${meta.notice_url || '링크 없음'} (${meta.notice_date || '날짜 미상'}) |`,
        `| 영향 도메인 | ${(meta.domains ?? []).map((d) => `\`${d}\``).join(', ') || '-'} |`,
        `| 권장 버전 업 | \`${meta.recommended_bump}\` |`,
        `| 수동 에셋 필요 | ${meta.requires_manual_assets ? '예 (`needs-manual-asset`)' : '아니오'} |`,
        `| 핸드오프 MD | \`${briefRel}\` |`,
        '',
        '---',
        '',
        body
      ]

mkdirSync(path.dirname(opts.out), { recursive: true })
writeFileSync(opts.out, `${lines.join('\n')}\n`, 'utf8')
console.log(`✅ PR 본문 생성 완료: ${opts.out}`)
