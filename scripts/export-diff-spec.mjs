#!/usr/bin/env node
/**
 * scripts/export-diff-spec.mjs
 *
 * 메이플스토리 오픈 API 공지사항을 수집하고 영향도를 분석하여
 * 정형 변경 명세서(GameUpdateDiffSpec, game-update-diff.json)로 저장/내보내는 CLI 도구
 *
 * 사용법:
 *   node scripts/export-diff-spec.mjs [options]
 *
 * 옵션:
 *   --api-key <key>       넥슨 오픈 API 키 (기본값: NEXON_API_KEY 환경변수)
 *   --notice-id <id>      특정 공지 ID만 상세 조회 및 분석
 *   --max <number>        수집할 최대 공지 개수 (기본값: 10)
 *   --since-date <date>   특정 날짜(YYYY-MM-DD) 이후 공지만 수집
 *   --out <path>          저장할 파일 또는 디렉터리 경로 (기본값: updates/diffs/)
 *   --combine             여러 공지 명세서를 하나의 합본 파일로 묶어서 추가 저장
 *   --dry-run             파일로 저장하지 않고 분석 결과만 터미널에 출력
 *   --sample              API 키 없이 샘플 공지로 동작 테스트
 *   --help                도움말 출력
 */

import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'fs'
import { resolve, dirname, join } from 'path'

// ─── 1. 도움말 및 옵션 파싱 ──────────────────────────────────────

const args = process.argv.slice(2)

function printHelp() {
  console.log(`
┌─────────────────────────────────────────────────────────────┐
│  Maple Income - 공지 영향도 분석 및 DiffSpec 내보내기 CLI    │
└─────────────────────────────────────────────────────────────┘

사용법:
  node scripts/export-diff-spec.mjs [options]

옵션:
  --api-key <key>       넥슨 오픈 API 키 (기본값: 환경변수 NEXON_API_KEY)
  --notice-id <id>      특정 공지 ID만 정밀 분석
  --max <number>        최대 수집 공지 수 (기본값: 10)
  --since-date <date>   지정 날짜 이후 공지만 수집 (예: 2026-10-01)
  --out <path>          저장할 파일 또는 디렉터리 경로 (기본값: ./updates/diffs/)
  --combine             분석된 모든 공지를 단일 합본 파일로 추가 저장
  --dry-run             파일 생성 없이 터미널에 분석 결과만 출력
  --sample              API 키 없이 샘플 결정석 변경 공지로 테스트
  --help                도움말 표시
`)
}

if (args.includes('--help') || args.includes('-h')) {
  printHelp()
  process.exit(0)
}

function getArgValue(flag) {
  const idx = args.indexOf(flag)
  return idx !== -1 && idx + 1 < args.length ? args[idx + 1] : null
}

const isSample = args.includes('--sample')
const isDryRun = args.includes('--dry-run')
const isCombine = args.includes('--combine')
const maxCount = parseInt(getArgValue('--max') || '10', 10)
const targetNoticeId = getArgValue('--notice-id') ? parseInt(getArgValue('--notice-id'), 10) : null
const sinceDate = getArgValue('--since-date')
const outPath = getArgValue('--out') || resolve(process.cwd(), 'updates', 'diffs')
const apiKey = getArgValue('--api-key') || process.env.NEXON_API_KEY || ''

// ─── 2. 보스 데이터 로드 ─────────────────────────────────────────

let bossList = []
try {
  const bossDataRaw = JSON.parse(
    readFileSync(resolve(process.cwd(), 'src/shared/data/boss_data.json'), 'utf-8')
  )
  const data = bossDataRaw.boss_data
  for (const [cycle, bosses] of Object.entries(data)) {
    for (const b of bosses) {
      bossList.push({ ...b, cycle })
    }
  }
} catch (err) {
  console.warn('⚠️ boss_data.json 로드 실패, 기본 보스 데이터로 fallback:', err.message)
}

// ─── 3. 텍스트 정제 및 분석 유틸 ────────────────────────────────

function stripHtml(html) {
  return html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<\/?[^>]+(>|$)/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()
}

function parseMeso(raw) {
  const clean = raw.replace(/메소/g, '').replace(/,/g, '').trim()
  if (!clean) return null
  if (/^\d+$/.test(clean)) {
    const num = Number(clean)
    return num > 0 ? num : null
  }

  let total = 0
  let matched = false

  const joMatch = clean.match(/(\d+)\s*조/)
  if (joMatch) {
    total += Number(joMatch[1]) * 1_0000_0000_0000
    matched = true
  }

  const eokMatch = clean.match(/(\d+)\s*억/)
  if (eokMatch) {
    total += Number(eokMatch[1]) * 1_0000_0000
    matched = true
  }

  const afterEok = clean.split('억').pop() || clean
  const manPartMatch = afterEok.match(/(.*?)\s*만/)
  if (manPartMatch) {
    const manText = manPartMatch[1].replace(/,/g, '').trim()
    let manValue = 0

    const cheonMatch = manText.match(/(\d+)\s*천/)
    if (cheonMatch) {
      manValue += Number(cheonMatch[1]) * 1000
    }
    const restDigits = cheonMatch ? manText.replace(/(\d+)\s*천/, '').trim() : manText
    if (restDigits && /^\d+$/.test(restDigits)) {
      manValue += Number(restDigits)
    }

    if (manValue > 0) {
      total += manValue * 10_000
      matched = true
    }
  }

  return matched && total > 0 ? total : null
}

const FAST_DROP_KEYWORDS = [
  '로얄스타일',
  '마스터피스',
  '원더베리',
  '골든애플',
  '헤어쿠폰',
  '성형쿠폰',
  '마네킹',
  '스페셜 라벨',
  '마스터 라벨',
  '코디',
  '출석체크',
  'PC방 이벤트',
  '오탈자 수정',
  '도움말 문구 수정'
]

const CATEGORY_KEYWORDS = {
  boss_price: [
    '강렬한 힘의 결정',
    '결정석',
    '결정 가격',
    '판매 가격',
    '결정 판매',
    '결정석 가격',
    '보스 처치'
  ],
  boss_drop: [
    '보스 리워드',
    '드롭 아이템',
    '드롭률',
    '보상 개편',
    '전리품',
    '칠흑',
    '에테르넬',
    '연마석'
  ],
  symbol_spec: ['아케인심볼', '어센틱심볼', '그랜드 어센틱', '심볼 레벨', '추가 데미지'],
  union_spec: ['최대 레벨', '레벨 제한 확장', '유니온', '공격대원 수', 'HEXA 매트릭스'],
  starforce: ['스타포스', '강화 비용', '파괴 확률', '성공 확률'],
  openapi: ['Open API', '오픈 API', 'API 점검', 'API 변경']
}

function filterRelevance(title, body) {
  const full = `${title}\n${stripHtml(body)}`
  const hasBlack = FAST_DROP_KEYWORDS.some((kw) => title.includes(kw))
  const allWhite = Object.values(CATEGORY_KEYWORDS).flat()
  const hasWhite = allWhite.some((kw) => full.includes(kw))

  if (hasBlack && !hasWhite) return { isRelevant: false, categories: [] }

  const matched = []
  for (const [cat, kws] of Object.entries(CATEGORY_KEYWORDS)) {
    if (kws.some((kw) => full.includes(kw))) {
      matched.push(cat)
    }
  }
  return { isRelevant: matched.length > 0, categories: matched }
}

function extractDiff(notice) {
  const { isRelevant, categories } = filterRelevance(notice.title, notice.contents)
  if (!isRelevant) return null

  const text = stripHtml(notice.contents)
  const changes = []

  if (categories.includes('boss_price')) {
    for (const boss of bossList) {
      const { name, difficulty, price } = boss
      const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      const regex = new RegExp(
        `${escapedName}[^a-zA-Z0-9가-힣]*${difficulty}[^a-zA-Z0-9가-힣]*([0-9,]+(?:\\s*(?:억|천만|만))*|\\d+)`,
        'g'
      )
      let match
      while ((match = regex.exec(text)) !== null) {
        const parsed = parseMeso(match[1])
        if (parsed && parsed !== price) {
          if (!changes.some((c) => c.target.name === name && c.target.difficulty === difficulty)) {
            changes.push({
              category: 'boss_price',
              action: 'update',
              target: { name, difficulty },
              currentValue: price,
              newValue: parsed,
              reason: '결정석 판매 가격 조정'
            })
          }
        }
      }
    }
  }

  const summary =
    changes.length > 0
      ? `감지된 변경점: ${changes.length}건 (${changes.map((c) => `${c.target.name}(${c.target.difficulty})`).join(', ')})`
      : `관련 카테고리 감지(${categories.join(', ')}), 본문 확인 필요`

  return {
    noticeId: notice.notice_id,
    noticeTitle: notice.title,
    noticeDate: notice.date,
    noticeUrl: notice.url,
    generatedAt: new Date().toISOString(),
    matchedCategories: categories,
    changes,
    summary
  }
}

// ─── 4. 공지 수집 및 실행 ────────────────────────────────────────

async function fetchJson(url) {
  const res = await fetch(url, {
    headers: {
      'x-nxopen-api-key': apiKey,
      Accept: 'application/json'
    }
  })
  if (!res.ok) {
    throw new Error(`API 요청 실패 [${res.status}]: ${await res.text()}`)
  }
  return res.json()
}

async function main() {
  console.log('\n🚀 [Maple Income] 공지 영향도 분석 & DiffSpec Exporter 시작\n')

  let rawNotices = []

  if (isSample) {
    console.log('🧪 샘플 모드로 실행합니다. (API 호출 건너뜀)')
    rawNotices = [
      {
        notice_id: 99999,
        title: '[업데이트] 2026년 10월 보스 리워드 개편 안내',
        url: 'https://maplestory.nexon.com/News/Notice/99999',
        date: '2026-10-01',
        contents: `
          <p>■ 강렬한 힘의 결정 판매 가격이 아래와 같이 조정됩니다.</p>
          <p>- 스우 (노멀) : 9,000,000 메소</p>
          <p>- 가디언 엔젤 슬라임 (노멀) : 15,000,000 메소</p>
        `
      }
    ]
  } else {
    if (!apiKey) {
      console.error('❌ 넥슨 오픈 API 키가 설정되지 않았습니다.')
      console.error('   --api-key <key> 옵션을 주거나 NEXON_API_KEY 환경변수를 지정하세요.')
      console.error('   또는 --sample 옵션으로 샘플 공지 테스트를 실행할 수 있습니다.\n')
      process.exit(1)
    }

    console.log('📡 넥슨 오픈 API로부터 최신 업데이트 공지 목록을 조회합니다...')
    const listData = await fetchJson('https://open.api.nexon.com/maplestory/v1/notice-update')
    let list = listData.update_notice || []

    if (targetNoticeId) {
      list = list.filter((n) => n.notice_id === targetNoticeId)
    }
    if (sinceDate) {
      list = list.filter((n) => n.date >= sinceDate)
    }
    list = list.slice(0, maxCount)

    console.log(`📋 대상 공지 ${list.length}건 상세 본문 수집 중...`)
    for (const item of list) {
      try {
        const detail = await fetchJson(
          `https://open.api.nexon.com/maplestory/v1/notice-update/detail?notice_id=${item.notice_id}`
        )
        rawNotices.push({
          notice_id: item.notice_id,
          title: item.title,
          url: item.url,
          date: item.date,
          contents: detail.contents
        })
      } catch (err) {
        console.warn(`⚠️ 공지 상세 조회 실패 (ID: ${item.notice_id}):`, err.message)
      }
    }
  }

  console.log(`\n🔍 ${rawNotices.length}개 공지에 대한 영향도 분석 수행 중...`)
  const specs = []

  for (const n of rawNotices) {
    const spec = extractDiff(n)
    if (spec) {
      specs.push(spec)
    }
  }

  console.log(`✨ 영향도 있는 공지 ${specs.length}건 감지됨!\n`)

  if (specs.length === 0) {
    console.log('ℹ️ 앱 데이터에 영향을 미치는 변경점이 발견되지 않았습니다.')
    return
  }

  // ─── 5. 분석 결과 출력 ──────────────────────────────────────────

  for (const s of specs) {
    console.log('─────────────────────────────────────────────────────────────')
    console.log(`📌 [${s.noticeDate}] #${s.noticeId} ${s.noticeTitle}`)
    console.log(`🔗 ${s.noticeUrl}`)
    console.log(`🏷️ 카테고리: ${s.matchedCategories.join(', ')}`)
    console.log(`📝 요약: ${s.summary}`)

    if (s.changes.length > 0) {
      console.log('📊 변경 항목:')
      for (const c of s.changes) {
        const prev =
          c.currentValue !== undefined ? Number(c.currentValue).toLocaleString() : '미등록'
        const next = Number(c.newValue).toLocaleString()
        console.log(
          `   • [${c.category}] ${c.target.name} (${c.target.difficulty || '-'}): ${prev} 메소 ➔ ${next} 메소`
        )
      }
    }
    console.log('─────────────────────────────────────────────────────────────\n')
  }

  // ─── 6. 파일 저장 ──────────────────────────────────────────────

  if (isDryRun) {
    console.log('💡 --dry-run 옵션이 지정되어 파일을 저장하지 않고 종료합니다.')
    return
  }

  const isExplicitFile = outPath.endsWith('.json')
  const targetDir = isExplicitFile ? dirname(outPath) : outPath

  if (!existsSync(targetDir)) {
    mkdirSync(targetDir, { recursive: true })
  }

  const savedFiles = []
  if (isExplicitFile) {
    const content = JSON.stringify(specs.length === 1 ? specs[0] : specs, null, 2)
    writeFileSync(outPath, content, 'utf-8')
    savedFiles.push(outPath)
  } else {
    for (const spec of specs) {
      const fileName = `game-update-diff-${spec.noticeId}.json`
      const filePath = join(targetDir, fileName)
      writeFileSync(filePath, JSON.stringify(spec, null, 2), 'utf-8')
      savedFiles.push(filePath)
    }

    if (isCombine && specs.length > 0) {
      const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, '')
      const combinedPath = join(targetDir, `game-update-diff-combined-${dateStamp}.json`)
      const combinedData = {
        exportedAt: new Date().toISOString(),
        totalSpecs: specs.length,
        specs
      }
      writeFileSync(combinedPath, JSON.stringify(combinedData, null, 2), 'utf-8')
      savedFiles.push(combinedPath)
    }
  }

  console.log('💾 파일 저장 완료:')
  for (const f of savedFiles) {
    console.log(`   ✔ ${f}`)
  }
  console.log('\n🎉 변경 명세서 내보내기가 완료되었습니다.\n')
}

main().catch((err) => {
  console.error('\n❌ 오류 발생:', err.message)
  process.exit(1)
})
