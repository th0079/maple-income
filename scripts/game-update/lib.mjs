// 메이플스토리 업데이트(테스트월드·본섭) 자동 감지·정제·검증 공통 라이브러리
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

export const NEXON_API_BASE = 'https://open.api.nexon.com/maplestory/v1'
export const TESTWORLD_LIST_URL = 'https://maplestory.nexon.com/Testworld/News/Update'
export const MAPLESTORY_WEB_ORIGIN = 'https://maplestory.nexon.com'

// AGENTS.md §5: 재시도 가능 / 금지 넥슨 Open API 에러 코드
export const RETRYABLE_NEXON_CODES = new Set([
  'OPENAPI00001',
  'OPENAPI00007',
  'OPENAPI00009',
  'OPENAPI00010',
  'OPENAPI00011'
])
export const NON_RETRYABLE_NEXON_CODES = new Set([
  'OPENAPI00002',
  'OPENAPI00003',
  'OPENAPI00004',
  'OPENAPI00005',
  'OPENAPI00006'
])

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

export function loadDomainManifest(manifestPath = path.join(__dirname, 'domain-manifest.json')) {
  return JSON.parse(readFileSync(manifestPath, 'utf8'))
}

export function loadBossData(
  bossDataPath = path.resolve(__dirname, '..', '..', 'src', 'shared', 'data', 'boss_data.json')
) {
  const raw = JSON.parse(readFileSync(bossDataPath, 'utf8'))
  const list = []
  for (const [cycle, entries] of Object.entries(raw.boss_data ?? {})) {
    if (!Array.isArray(entries)) continue
    for (const entry of entries) {
      list.push({ ...entry, cycle })
    }
  }
  return list
}

// ─── HTML 정제 및 Markdown 변환 ─────────────────────────────────

export function decodeHtmlEntities(text) {
  if (!text) return ''
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number(code)
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ''
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const n = Number.parseInt(hex, 16)
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ''
    })
}

export function stripHtmlTags(html) {
  if (!html) return ''
  const withoutBlocks = html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
  return decodeHtmlEntities(withoutBlocks.replace(/<\/?[^>]+(>|$)/g, ' '))
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * 시작 마커(`<div class="new_board_con">`)부터 짝이 맞는 닫는 `</div>`까지 균형 추출
 */
export function extractBalancedDiv(html, startMarker) {
  if (!html || !startMarker) return null
  const start = html.indexOf(startMarker)
  if (start === -1) return null

  const tagRe = /<\/?div\b[^>]*>/gi
  tagRe.lastIndex = start
  let depth = 0
  let match
  while ((match = tagRe.exec(html)) !== null) {
    if (match[0].startsWith('</')) depth--
    else if (!match[0].endsWith('/>')) depth++
    if (depth === 0) {
      return html.slice(start, match.index + match[0].length)
    }
  }
  return null
}

/** HTML <table>을 GFM 마크다운 표로 변환 */
export function htmlTableToMarkdown(tableHtml) {
  const rows = []
  const trRe = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi
  let trMatch
  while ((trMatch = trRe.exec(tableHtml)) !== null) {
    const cells = []
    const cellRe = /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi
    let cellMatch
    while ((cellMatch = cellRe.exec(trMatch[1])) !== null) {
      const text = stripHtmlTags(cellMatch[1]).replace(/\|/g, '\\|')
      cells.push(text)
    }
    if (cells.length > 0 && cells.some((c) => c.length > 0)) {
      rows.push(cells)
    }
  }
  if (rows.length === 0) return ''

  const colCount = Math.max(...rows.map((r) => r.length))
  const pad = (row) => Array.from({ length: colCount }, (_, i) => row[i] ?? '')
  const header = pad(rows[0])
  const sep = header.map(() => '---')
  const lines = [
    `| ${header.join(' | ')} |`,
    `| ${sep.join(' | ')} |`,
    ...rows.slice(1).map((r) => `| ${pad(r).join(' | ')} |`)
  ]
  return `\n\n${lines.join('\n')}\n\n`
}

/**
 * 공지 본문 HTML을 에이전트가 읽기 좋은 경량 Markdown으로 변환
 * - 표(table)는 GFM 표로 보존해 수치/가격/확률 오독 방지
 * - 인라인 스타일/스크립트/중복 공백을 제거해 토큰 사용량 절감
 */
export function htmlToReadableMarkdown(html) {
  if (!html) return ''

  let work = html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')

  // 표를 자리표시자로 치환해 내부 태그 정제와 충돌 방지
  const tables = []
  work = work.replace(/<table\b[^>]*>[\s\S]*?<\/table>/gi, (tableHtml) => {
    const md = htmlTableToMarkdown(tableHtml)
    const idx = tables.push(md) - 1
    return `\n\n@@TABLE_${idx}@@\n\n`
  })

  work = work
    .replace(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi, (_, inner) => `\n\n# ${stripHtmlTags(inner)}\n\n`)
    .replace(/<h2\b[^>]*>([\s\S]*?)<\/h2>/gi, (_, inner) => `\n\n## ${stripHtmlTags(inner)}\n\n`)
    .replace(/<h3\b[^>]*>([\s\S]*?)<\/h3>/gi, (_, inner) => `\n\n### ${stripHtmlTags(inner)}\n\n`)
    .replace(/<h4\b[^>]*>([\s\S]*?)<\/h4>/gi, (_, inner) => `\n\n#### ${stripHtmlTags(inner)}\n\n`)
    .replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, (_, inner) => {
      const cleaned = stripHtmlTags(inner)
      return cleaned ? `\n- ${cleaned}` : ''
    })
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|section|article|tr)>/gi, '\n')
    .replace(/<\/?[^>]+(>|$)/g, '')

  work = decodeHtmlEntities(work)

  work = work.replace(/@@TABLE_(\d+)@@/g, (_, idx) => tables[Number(idx)] ?? '')

  return work
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export function normalizeDateStr(raw) {
  if (!raw) return ''
  const match = String(raw).match(/(20\d{2})[.-](\d{1,2})[.-](\d{1,2})/)
  if (!match) return String(raw).slice(0, 10)
  return `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`
}

export function computeContentHash(title, normalizedMarkdown) {
  const canonical = `${(title ?? '').trim()}\n${(normalizedMarkdown ?? '').replace(/\s+/g, ' ').trim()}`
  return createHash('sha256').update(canonical, 'utf8').digest('hex').slice(0, 12)
}

// ─── 테스트월드(KMST) HTML 파싱 ──────────────────────────────────

/**
 * https://maplestory.nexon.com/Testworld/News/Update 목록 HTML 파싱
 */
export function parseTestworldListHtml(html) {
  if (!html) return []
  const items = []
  const seen = new Set()

  const liRe = /<li\b[^>]*>([\s\S]*?)<\/li>/gi
  let match
  while ((match = liRe.exec(html)) !== null) {
    const block = match[1]
    const hrefMatch = block.match(/href="(\/[Tt]estworld\/[Nn]ews\/[Uu]pdate\/(\d+)[^"]*)"/i)
    if (!hrefMatch) continue

    const noticeId = Number.parseInt(hrefMatch[2], 10)
    if (!Number.isFinite(noticeId) || seen.has(noticeId)) continue
    seen.add(noticeId)

    const spanMatch = block.match(
      /<a\b[^>]*href="[^"]*\/[Tt]estworld\/[Nn]ews\/[Uu]pdate\/\d+[^"]*"[^>]*>[\s\S]*?<span[^>]*>([\s\S]*?)<\/span>/i
    )
    const linkMatch = block.match(
      /<a\b[^>]*href="[^"]*\/[Tt]estworld\/[Nn]ews\/[Uu]pdate\/\d+[^"]*"[^>]*>([\s\S]*?)<\/a>/i
    )
    const title = stripHtmlTags(spanMatch?.[1] ?? linkMatch?.[1] ?? '')

    const dateMatch =
      block.match(/<dd[^>]*>\s*(20\d{2}[.-]\d{2}[.-]\d{2})\s*<\/dd>/i) ||
      block.match(/(20\d{2}[.-]\d{2}[.-]\d{2})/)
    const date = normalizeDateStr(dateMatch?.[1] ?? '')

    const url = new URL(hrefMatch[1], MAPLESTORY_WEB_ORIGIN).href
    items.push({
      server: 'testworld',
      noticeId,
      title,
      date,
      url
    })
  }

  return items
}

/**
 * https://maplestory.nexon.com/testworld/news/update/{id} 상세 HTML 파싱
 */
export function parseTestworldDetailHtml(html, fallbackMeta = {}) {
  const titleMatch =
    html.match(/<p[^>]*class="[^"]*qs_title[^"]*"[^>]*>[\s\S]*?<span[^>]*>([\s\S]*?)<\/span>/i) ||
    html.match(/<p[^>]*class="[^"]*qs_title[^"]*"[^>]*>([\s\S]*?)<\/p>/i)
  const title = stripHtmlTags(titleMatch?.[1] ?? '') || fallbackMeta.title || ''

  const dateMatch =
    html.match(/<p[^>]*class="[^"]*last[^"]*"[^>]*>[\s\S]*?(20\d{2}[.-]\d{2}[.-]\d{2})/i) ||
    html.match(/<div[^>]*class="[^"]*qs_info[^"]*"[^>]*>[\s\S]*?(20\d{2}[.-]\d{2}[.-]\d{2})/i)
  const date = normalizeDateStr(dateMatch?.[1] ?? fallbackMeta.date ?? '')

  const bodyHtml =
    extractBalancedDiv(html, '<div class="new_board_con">') ||
    extractBalancedDiv(html, '<div class="qs_text">') ||
    ''

  return {
    server: 'testworld',
    noticeId: fallbackMeta.noticeId,
    title,
    date,
    url:
      fallbackMeta.url ?? `${MAPLESTORY_WEB_ORIGIN}/testworld/news/update/${fallbackMeta.noticeId}`,
    contents: bodyHtml
  }
}

// ─── 1차 도메인 필터링 및 발췌 ──────────────────────────────────

export function filterNoticeByManifest(notice, markdownText, manifest) {
  const title = notice.title ?? ''
  const fullContent = `${title}\n${markdownText ?? ''}`

  const matchedDomains = []
  for (const domain of manifest.domains ?? []) {
    // 일반 공지는 점검·이벤트 안내에도 게임 용어가 많아, 일반 공지로도 바뀌는 분야만 본다
    if (notice.board === 'notice' && !domain.generalNotice) continue
    const hits = (domain.keywords ?? []).filter((kw) => fullContent.includes(kw))
    if (hits.length > 0) {
      matchedDomains.push({
        id: domain.id,
        name: domain.name,
        defaultBump: domain.defaultBump ?? 'patch',
        minorWhen: domain.minorWhen ?? '',
        matchedKeywords: hits,
        files: domain.files ?? [],
        invariants: domain.invariants ?? []
      })
    }
  }

  const hasFastDrop = (manifest.fastDropTitleKeywords ?? []).some((kw) => title.includes(kw))
  if (hasFastDrop && matchedDomains.length === 0) {
    return { isRelevant: false, matchedDomains: [] }
  }

  return {
    isRelevant: matchedDomains.length > 0,
    matchedDomains
  }
}

/**
 * 대용량 패치노트(800KB+)에서도 Pro 구독 토큰을 아끼기 위해
 * 키워드가 등장한 문단·표와 주변 문맥만 추출해 요약본을 구성한다.
 */
export function extractRelevantExcerpts(markdownText, matchedKeywords, options = {}) {
  const maxChars = options.maxChars ?? 28000
  const contextBlocks = options.contextBlocks ?? 1
  if (!markdownText) return ''

  if (markdownText.length <= maxChars) {
    return markdownText
  }

  const blocks = markdownText.split(/\n{2,}/)
  const keywords = [...new Set(matchedKeywords)].filter(Boolean)
  const keepIndices = new Set()

  // 앞부분 목차/머리말 5개 블록은 항상 보존
  for (let i = 0; i < Math.min(5, blocks.length); i++) {
    keepIndices.add(i)
  }

  for (let i = 0; i < blocks.length; i++) {
    if (keywords.some((kw) => blocks[i].includes(kw))) {
      for (
        let j = Math.max(0, i - contextBlocks);
        j <= Math.min(blocks.length - 1, i + contextBlocks);
        j++
      ) {
        keepIndices.add(j)
      }
    }
  }

  const sorted = [...keepIndices].sort((a, b) => a - b)
  const parts = []
  let prev = -1
  let total = 0

  for (const idx of sorted) {
    const gap =
      prev !== -1 && idx > prev + 1 ? '\n\n...(무관 구간 생략)...\n\n' : prev === -1 ? '' : '\n\n'
    const chunk = gap + blocks[idx]
    if (total + chunk.length > maxChars) {
      parts.push('\n\n...(이하 분량 초과 생략 — 전체 원문은 full-notice.md 참조)...')
      break
    }
    parts.push(chunk)
    total += chunk.length
    prev = idx
  }

  return parts.join('')
}

// ─── 보스 결정석 가격 정형 힌트 추출 (Analyzer 교차 검증용) ─────

export function parseMesoAmount(raw) {
  if (!raw) return null
  const clean = String(raw).replace(/메소/g, '').replace(/,/g, '').trim()
  if (!clean) return null

  if (/^\d+$/.test(clean)) {
    const num = Number(clean)
    return Number.isSafeInteger(num) && num > 0 ? num : null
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

export function extractBossPriceHints(html, bossList) {
  if (!html || !Array.isArray(bossList) || bossList.length === 0) return []
  const hints = []
  const seen = new Set()

  const addHint = (boss, newPrice, oldPriceInNotice = null) => {
    const key = `${boss.name}__${boss.difficulty}`
    if (seen.has(key)) return
    seen.add(key)
    hints.push({
      name: boss.name,
      difficulty: boss.difficulty,
      currentPrice: boss.price,
      noticePrice: newPrice,
      oldPriceInNotice,
      changed: boss.price !== newPrice
    })
  }

  // 1. HTML 테이블 우선 파싱
  const tableRe = /<table\b[^>]*>([\s\S]*?)<\/table>/gi
  let tableMatch
  while ((tableMatch = tableRe.exec(html)) !== null) {
    const rows = []
    const trRe = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi
    let trMatch
    while ((trMatch = trRe.exec(tableMatch[1])) !== null) {
      const cells = []
      const cellRe = /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi
      let cellMatch
      while ((cellMatch = cellRe.exec(trMatch[1])) !== null) {
        cells.push(stripHtmlTags(cellMatch[1]))
      }
      if (cells.length > 0) rows.push(cells)
    }
    if (rows.length < 2) continue

    const header = rows[0]
    const headerStr = header.join(' ')
    if (
      !headerStr.includes('보스') ||
      !(headerStr.includes('가격') || headerStr.includes('결정') || headerStr.includes('메소'))
    ) {
      continue
    }

    const bossCol = header.findIndex((h) => h.includes('보스'))
    const prevCol = header.findIndex(
      (h) => h.includes('기존') || h.includes('변경 전') || h.includes('이전')
    )
    const nextCol = header.findIndex(
      (h) =>
        (h.includes('변경') && !h.includes('기존') && !h.includes('전')) ||
        h.includes('조정') ||
        h.includes('수정') ||
        h.includes('판매')
    )
    if (bossCol === -1) continue
    const targetCol = nextCol !== -1 ? nextCol : header.length > 1 ? 1 : -1
    if (targetCol === -1) continue

    for (let i = 1; i < rows.length; i++) {
      const row = rows[i]
      if (row.length <= Math.max(bossCol, targetCol)) continue
      const bossRaw = row[bossCol]
      const nameDiffMatch = bossRaw.match(/^([^(（]+)(?:[(（]([^)）]+)[)）])?/)
      if (!nameDiffMatch) continue

      const parsedName = nameDiffMatch[1].replace(/\s+/g, '')
      const parsedDiff = (nameDiffMatch[2] || '').trim()
      const newPrice = parseMesoAmount(row[targetCol])
      if (!newPrice) continue
      const prevPrice =
        prevCol !== -1 && prevCol < row.length ? parseMesoAmount(row[prevCol]) : null

      const matched = bossList.find((b) => {
        if (b.name.replace(/\s+/g, '') !== parsedName) return false
        return parsedDiff ? b.difficulty === parsedDiff : true
      })
      if (matched) addHint(matched, newPrice, prevPrice)
    }
  }

  if (hints.length > 0) return hints

  // 2. 테이블이 없을 때 텍스트 패턴 폴백 (긴 보스명 우선 + '진 힐라' 오매칭 차단)
  const sortedBosses = [...bossList].sort((a, b) => b.name.length - a.name.length)
  let workingText = stripHtmlTags(html)
  for (const boss of sortedBosses) {
    const escapedName = boss.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const escapedDiff = boss.difficulty.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const prefix = boss.name === '힐라' ? '(?<!진\\s*)' : ''

    const arrowRe = new RegExp(
      `${prefix}(?:^|[^가-힣])${escapedName}[^a-zA-Z0-9가-힣]*${escapedDiff}[^a-zA-Z0-9가-힣]*([0-9,]+(?:\\s*(?:억|천만|만))*|\\d+)[^0-9a-zA-Z가-힣]*(?:->|→)[^0-9a-zA-Z가-힣]*([0-9,]+(?:\\s*(?:억|천만|만))*|\\d+)`,
      'g'
    )
    let m
    while ((m = arrowRe.exec(workingText)) !== null) {
      const prevPrice = parseMesoAmount(m[1])
      const newPrice = parseMesoAmount(m[2])
      if (newPrice) {
        workingText =
          workingText.slice(0, m.index) +
          ' '.repeat(m[0].length) +
          workingText.slice(m.index + m[0].length)
        addHint(boss, newPrice, prevPrice)
      }
    }

    const colonRe = new RegExp(
      `${prefix}(?:^|[^가-힣])${escapedName}[^a-zA-Z0-9가-힣]*${escapedDiff}[^a-zA-Z0-9가-힣]*[:=]\\s*([0-9,]+(?:\\s*(?:억|천만|만))*|\\d+)`,
      'g'
    )
    while ((m = colonRe.exec(workingText)) !== null) {
      const newPrice = parseMesoAmount(m[1])
      if (newPrice) {
        workingText =
          workingText.slice(0, m.index) +
          ' '.repeat(m[0].length) +
          workingText.slice(m.index + m[0].length)
        addHint(boss, newPrice, null)
      }
    }
  }

  return hints
}

// ─── 네트워크 호출 (AGENTS.md §5 넥슨 Open API 규칙 준수) ────────

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function backoffWithJitter(attempt, baseMs = 500) {
  const exp = baseMs * 2 ** attempt
  const jitter = Math.floor(Math.random() * 250)
  return exp + jitter
}

export async function fetchJsonWithRetry(url, apiKey, options = {}) {
  const fetchImpl = options.fetchImpl ?? fetch
  const maxRetries = options.maxRetries ?? 3
  const timeoutMs = options.timeoutMs ?? 15000
  const baseDelayMs = options.baseDelayMs ?? 500
  let prep00009Retried = false

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    try {
      const res = await fetchImpl(url, {
        method: 'GET',
        headers: {
          'x-nxopen-api-key': apiKey,
          Accept: 'application/json'
        },
        signal: controller.signal
      })

      if (res.ok) {
        return await res.json()
      }

      let errorCode = ''
      let errorName = ''
      try {
        const errBody = await res.json()
        errorCode = errBody?.error?.name ?? ''
        errorName = errBody?.error?.message ?? ''
      } catch {
        // JSON이 아닌 에러 응답
      }

      if (NON_RETRYABLE_NEXON_CODES.has(errorCode)) {
        throw new Error(`Nexon Open API 호출 실패 [${res.status} ${errorCode}] (재시도 금지)`)
      }

      if (errorCode === 'OPENAPI00009') {
        if (prep00009Retried) {
          throw new Error('Nexon Open API 데이터 준비 중 (OPENAPI00009 재시도 1회 후 중단)')
        }
        prep00009Retried = true
      }

      const canRetry =
        attempt < maxRetries &&
        (RETRYABLE_NEXON_CODES.has(errorCode) || res.status >= 500 || res.status === 429)
      if (!canRetry) {
        throw new Error(
          `Nexon Open API 호출 실패 [${res.status}${errorCode ? ` ${errorCode}` : ''}]${errorName ? `: ${errorName}` : ''}`
        )
      }
      await sleep(backoffWithJitter(attempt, baseDelayMs))
    } catch (err) {
      if (err?.message?.includes('재시도 금지') || err?.message?.includes('재시도 1회 후 중단')) {
        throw err
      }
      if (attempt >= maxRetries) {
        throw new Error(`Nexon Open API 요청 실패 (${url}): ${err.message}`)
      }
      await sleep(backoffWithJitter(attempt, baseDelayMs))
    } finally {
      clearTimeout(timer)
    }
  }
  throw new Error(`Nexon Open API 요청 실패 (${url})`)
}

export async function fetchTextWithRetry(url, options = {}) {
  const fetchImpl = options.fetchImpl ?? fetch
  const maxRetries = options.maxRetries ?? 2
  const timeoutMs = options.timeoutMs ?? 15000
  const baseDelayMs = options.baseDelayMs ?? 500

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    try {
      const res = await fetchImpl(url, {
        method: 'GET',
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'text/html,application/xhtml+xml'
        },
        signal: controller.signal
      })
      if (res.ok) {
        return await res.text()
      }
      if (attempt >= maxRetries || (res.status >= 400 && res.status < 500 && res.status !== 429)) {
        throw new Error(`HTTP ${res.status} (${url})`)
      }
      await sleep(backoffWithJitter(attempt, baseDelayMs))
    } catch (err) {
      if (attempt >= maxRetries) {
        throw new Error(`웹 요청 실패 (${url}): ${err.message}`)
      }
      await sleep(backoffWithJitter(attempt, baseDelayMs))
    } finally {
      clearTimeout(timer)
    }
  }
  throw new Error(`웹 요청 실패 (${url})`)
}

/** 본섭 공지 게시판 (Nexon Open API) — 업데이트 공지와 일반 공지는 목록·상세 경로와 번호대가 다르다 */
const LIVE_BOARDS = {
  update: { path: 'notice-update', listKey: 'update_notice', webPath: 'News/Update' },
  notice: { path: 'notice', listKey: 'notice', webPath: 'News/Notice/Notice' }
}

/** 일반 공지 번호는 15만대, 업데이트 공지 번호는 800대라 번호만으로 게시판을 가린다 (2026-12 기준) */
const GENERAL_NOTICE_MIN_ID = 100000

export function isGeneralNoticeId(noticeId) {
  return noticeId >= GENERAL_NOTICE_MIN_ID
}

async function fetchLiveBoardNotices(apiKey, board, options = {}) {
  const maxCount = options.maxCount ?? 5
  const targetNoticeId = options.noticeId ?? null
  const sinceDate = options.sinceDate ?? null
  const titleKeywords = options.titleKeywords ?? null
  const { path: apiPath, listKey, webPath } = LIVE_BOARDS[board]

  const listData = await fetchJsonWithRetry(`${NEXON_API_BASE}/${apiPath}`, apiKey, options)
  let list = (listData[listKey] ?? []).map((item) => ({
    server: 'live',
    board,
    noticeId: item.notice_id,
    title: item.title ?? '',
    date: normalizeDateStr(item.date),
    url: item.url ?? ''
  }))

  if (targetNoticeId !== null) {
    list = list.filter((n) => n.noticeId === targetNoticeId)
    if (list.length === 0) {
      list = [
        {
          server: 'live',
          board,
          noticeId: targetNoticeId,
          title: '',
          date: '',
          url: `${MAPLESTORY_WEB_ORIGIN}/${webPath}/${targetNoticeId}`
        }
      ]
    }
  } else if (titleKeywords) {
    list = list.filter((n) => titleKeywords.some((kw) => n.title.includes(kw)))
  }
  if (sinceDate) {
    list = list.filter((n) => !n.date || n.date >= sinceDate)
  }
  list = list.slice(0, maxCount)

  const notices = []
  for (const item of list) {
    const detail = await fetchJsonWithRetry(
      `${NEXON_API_BASE}/${apiPath}/detail?notice_id=${encodeURIComponent(item.noticeId)}`,
      apiKey,
      options
    )
    notices.push({
      ...item,
      title: detail.title ?? item.title,
      date: normalizeDateStr(detail.date ?? item.date),
      url: detail.url ?? item.url,
      contents: detail.contents ?? ''
    })
  }
  return notices
}

export async function fetchLiveUpdateNotices(apiKey, options = {}) {
  return fetchLiveBoardNotices(apiKey, 'update', options)
}

/**
 * 본섭 일반 공지. 점검·당첨 안내가 대부분이라 제목에 titleKeywords(매니페스트 generalNoticeTitleKeywords)가
 * 있는 공지만 상세를 받는다. 번호를 직접 지정하면 제목은 보지 않는다
 */
export async function fetchLiveGeneralNotices(apiKey, options = {}) {
  return fetchLiveBoardNotices(apiKey, 'notice', {
    ...options,
    titleKeywords: options.titleKeywords ?? []
  })
}

export async function fetchTestworldUpdateNotices(options = {}) {
  const maxCount = options.maxCount ?? 5
  const targetNoticeId = options.noticeId ?? null
  const sinceDate = options.sinceDate ?? null

  let list = []
  if (targetNoticeId !== null) {
    list = [
      {
        server: 'testworld',
        noticeId: targetNoticeId,
        title: '',
        date: '',
        url: `${MAPLESTORY_WEB_ORIGIN}/testworld/news/update/${targetNoticeId}`
      }
    ]
  } else {
    const listHtml = await fetchTextWithRetry(TESTWORLD_LIST_URL, options)
    list = parseTestworldListHtml(listHtml)
  }

  if (sinceDate) {
    list = list.filter((n) => !n.date || n.date >= sinceDate)
  }
  list = list.slice(0, maxCount)

  const notices = []
  for (const item of list) {
    const detailHtml = await fetchTextWithRetry(item.url, options)
    notices.push(parseTestworldDetailHtml(detailHtml, item))
  }
  return notices
}

// ─── 중복 방지 및 테섭→본섭 연계 액션 결정 ───────────────────────

export function makeNoticeTrackingKey(server, noticeId, contentHash) {
  return contentHash ? `${server}:${noticeId}:${contentHash}` : `${server}:${noticeId}`
}

/**
 * 공지 1건에 대해 실행할 작업 유형 결정:
 * - skip: 이미 처리된 브리프/무시 목록/동일 해시 PR 존재
 * - analyze_testworld_revision: 열려 있는 테섭 PR이 있는데 본문 해시가 바뀜(수정 공지)
 * - analyze_live_reconcile: 본섭 공지이며 열려 있는 testworld-prep PR이 존재(차분만 수정 후보)
 * - analyze_fresh: 신규 브리프 및 브랜치 작업
 */
export function getKstCutoffDate(lookbackDays, now = new Date()) {
  const days = Number(lookbackDays)
  if (!Number.isFinite(days) || days <= 0) return null
  const kstMs = now.getTime() + 9 * 60 * 60 * 1000 - days * 24 * 60 * 60 * 1000
  return new Date(kstMs).toISOString().slice(0, 10)
}

export function planNoticeAction(notice, contentHash, state = {}) {
  const {
    force = false,
    existingBriefKeys = new Set(),
    ignoredKeys = new Set(),
    openPrs = []
  } = state

  const exactKey = makeNoticeTrackingKey(notice.server, notice.noticeId, contentHash)
  const idKey = makeNoticeTrackingKey(notice.server, notice.noticeId)

  const hasLabel = (pr, target) =>
    (pr.labels ?? []).some((l) => (typeof l === 'string' ? l : l?.name) === target)

  const openTestworldPrs = openPrs.filter(
    (pr) => hasLabel(pr, 'testworld-prep') && !hasLabel(pr, 'live-verified')
  )

  const matchingOpenSameNotice = openPrs.find((pr) => {
    const ref = pr.headRefName ?? ''
    const body = pr.body ?? ''
    return (
      ref.endsWith(`-game-update-${notice.server}-${notice.noticeId}`) ||
      (notice.server === 'live' && ref.endsWith(`-game-update-${notice.noticeId}`)) ||
      body.includes(`<!-- game-update-key:${idKey} -->`)
    )
  })

  if (!force) {
    if (ignoredKeys.has(exactKey) || ignoredKeys.has(idKey)) {
      return { action: 'skip', reason: 'ignored-no-impact', openTestworldPrs }
    }
    if (existingBriefKeys.has(exactKey) || existingBriefKeys.has(idKey)) {
      return { action: 'skip', reason: 'brief-already-in-main', openTestworldPrs }
    }
    if (matchingOpenSameNotice) {
      if (notice.server === 'testworld' && hasLabel(matchingOpenSameNotice, 'live-verified')) {
        return {
          action: 'skip',
          reason: `open-pr-already-live-verified:#${matchingOpenSameNotice.number}`,
          openTestworldPrs
        }
      }
      const sameHash = (matchingOpenSameNotice.body ?? '').includes(
        `<!-- game-update-hash:${contentHash} -->`
      )
      if (sameHash) {
        return {
          action: 'skip',
          reason: `open-pr-same-hash:#${matchingOpenSameNotice.number}`,
          openTestworldPrs
        }
      }
      if (notice.server === 'testworld') {
        return {
          action: 'analyze_testworld_revision',
          reason: `testworld-revised:#${matchingOpenSameNotice.number}`,
          targetPr: matchingOpenSameNotice,
          openTestworldPrs
        }
      }
      return {
        action: 'skip',
        reason: `open-pr-exists:#${matchingOpenSameNotice.number}`,
        openTestworldPrs
      }
    }
  } else if (
    matchingOpenSameNotice &&
    notice.server === 'testworld' &&
    !hasLabel(matchingOpenSameNotice, 'live-verified')
  ) {
    return {
      action: 'analyze_testworld_revision',
      reason: `forced-testworld-revision:#${matchingOpenSameNotice.number}`,
      targetPr: matchingOpenSameNotice,
      openTestworldPrs
    }
  }

  if (notice.server === 'live' && openTestworldPrs.length > 0) {
    return {
      action: 'analyze_live_reconcile',
      reason: `open-testworld-prs:${openTestworldPrs.map((p) => `#${p.number}`).join(',')}`,
      openTestworldPrs
    }
  }

  return {
    action: 'analyze_fresh',
    reason: 'new-notice',
    openTestworldPrs
  }
}

// ─── 핸드오프 MD Frontmatter 파싱 · 검증 · 브랜치명 생성 ──────────

function parseYamlScalar(raw) {
  const trimmed = raw.trim()
  if (trimmed === 'true') return true
  if (trimmed === 'false') return false
  if (trimmed === 'null' || trimmed === '~' || trimmed === '') return null
  if (/^-?\d+$/.test(trimmed)) return Number.parseInt(trimmed, 10)
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1)
  }
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    const inner = trimmed.slice(1, -1).trim()
    if (!inner) return []
    return inner.split(',').map((item) => parseYamlScalar(item))
  }
  return trimmed
}

export function parseBriefMarkdown(markdown) {
  if (!markdown) throw new Error('브리프 MD 내용이 비어 있습니다.')
  const normalized = markdown.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n')
  const match = normalized.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/)
  if (!match) {
    throw new Error('브리프 MD 상단에 YAML frontmatter(---)가 없습니다.')
  }

  const meta = {}
  const lines = match[1].split('\n')
  let currentArrayKey = null

  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue

    if (trimmed.startsWith('- ') && currentArrayKey) {
      if (!Array.isArray(meta[currentArrayKey])) meta[currentArrayKey] = []
      meta[currentArrayKey].push(parseYamlScalar(trimmed.slice(2)))
      continue
    }

    currentArrayKey = null
    const sep = line.indexOf(':')
    if (sep === -1) continue
    const key = line.slice(0, sep).trim()
    const rest = line.slice(sep + 1).trim()
    if (rest === '') {
      meta[key] = []
      currentArrayKey = key
    } else {
      meta[key] = parseYamlScalar(rest)
    }
  }

  return { meta, body: match[2].trim() }
}

const VALID_SERVERS = new Set(['testworld', 'live'])
const VALID_IMPACTS = new Set(['none', 'data_only', 'logic_and_ui'])
const VALID_DELTA_MODES = new Set(['fresh', 'testworld_revision', 'live_delta'])
const VALID_DELTA_STATUSES = new Set(['none', 'no_delta', 'delta_changes'])
const VALID_BUMPS = new Set(['patch', 'minor'])
const VALID_PREFIXES = new Set(['fix', 'feat'])

export function validateBriefMetadata(meta) {
  const errors = []
  if (!VALID_SERVERS.has(meta.server)) errors.push(`server 값이 잘못됨: ${meta.server}`)
  if (!Number.isInteger(meta.notice_id) || meta.notice_id <= 0) {
    errors.push(`notice_id가 양의 정수가 아님: ${meta.notice_id}`)
  }
  if (!VALID_IMPACTS.has(meta.impact_level)) {
    errors.push(`impact_level 값이 잘못됨: ${meta.impact_level}`)
  }
  if (meta.delta_mode && !VALID_DELTA_MODES.has(meta.delta_mode)) {
    errors.push(`delta_mode 값이 잘못됨: ${meta.delta_mode}`)
  }
  if (meta.delta_status && !VALID_DELTA_STATUSES.has(meta.delta_status)) {
    errors.push(`delta_status 값이 잘못됨: ${meta.delta_status}`)
  }

  if (meta.impact_level !== 'none') {
    if (!VALID_BUMPS.has(meta.recommended_bump)) {
      errors.push(`recommended_bump 값이 잘못됨: ${meta.recommended_bump}`)
    }
    if (!VALID_PREFIXES.has(meta.recommended_branch_prefix)) {
      errors.push(`recommended_branch_prefix 값이 잘못됨: ${meta.recommended_branch_prefix}`)
    }
    const title = String(meta.recommended_pr_title ?? '').trim()
    if (!/^(feat|fix|refactor|docs|chore): \S+/.test(title)) {
      errors.push(`recommended_pr_title이 Conventional Commits 형식이 아님: ${title}`)
    }
    if (/\(v\d+\.\d+\.\d+\)\s*$/.test(title)) {
      errors.push('recommended_pr_title에 버전 표기(vX.Y.Z)를 넣을 수 없습니다')
    }
  }

  if (
    meta.target_testworld_pr !== null &&
    meta.target_testworld_pr !== undefined &&
    (!Number.isInteger(meta.target_testworld_pr) || meta.target_testworld_pr <= 0)
  ) {
    errors.push(`target_testworld_pr 값이 잘못됨: ${meta.target_testworld_pr}`)
  }

  return { valid: errors.length === 0, errors }
}

/**
 * scripts/pr-check/rules/10-branch-name.mjs 규칙을 100% 만족하는 브랜치명 생성
 * 형식: <fix|feat>-game-update-<testworld|live>-<noticeId>
 */
export function buildPatchBranchName({ prefix, server, noticeId }) {
  const safePrefix = VALID_PREFIXES.has(prefix) ? prefix : 'fix'
  const safeServer = VALID_SERVERS.has(server) ? server : 'live'
  const safeId = String(noticeId).replace(/[^0-9]/g, '') || '0'
  return `${safePrefix}-game-update-${safeServer}-${safeId}`
}

/**
 * 머지된 PR의 라벨 목록에서 자동 릴리스 여부 및 SemVer bump 결정
 */
export function resolveReleaseBumpFromLabels(rawLabels) {
  const labels = new Set(
    (rawLabels ?? []).map((l) => (typeof l === 'string' ? l : (l?.name ?? ''))).filter(Boolean)
  )

  if (!labels.has('game-update')) {
    return { eligible: false, bump: null, reason: 'game-update 라벨 없음' }
  }
  if (labels.has('testworld-prep')) {
    return { eligible: false, bump: null, reason: 'testworld-prep(본섭 미확정) 라벨이 남아 있음' }
  }
  if (labels.has('needs-manual-asset')) {
    return { eligible: false, bump: null, reason: 'needs-manual-asset 라벨이 남아 있음' }
  }

  if (labels.has('release:major')) return { eligible: true, bump: 'major', reason: 'release:major' }
  if (labels.has('release:minor')) return { eligible: true, bump: 'minor', reason: 'release:minor' }
  if (labels.has('release:patch')) return { eligible: true, bump: 'patch', reason: 'release:patch' }

  return { eligible: false, bump: null, reason: 'release:patch|minor|major 라벨 없음 (배포 보류)' }
}
