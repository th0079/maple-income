// [2단계] 메이플스토리 공지 영향도 분석 및 필터링 엔진 (ImpactAnalyzer)
import { ALL_BOSSES } from '@shared/bossRegistry'
import type {
  GameUpdateChange,
  GameUpdateDiffSpec,
  NoticeFilterResult,
  NoticeListItem,
  NoticeWithDetail,
  UpdateCategory
} from '@shared/types'
import { fetchRecentUpdateNotices } from './noticeFetcher'

// ─── 1. 키워드 사전 정의 ─────────────────────────────────────────

/**
 * 고속 탈락(Fast-Drop) 키워드
 * 공지에 이 키워드가 포함되어 있고, 화이트리스트 키워드가 전혀 없으면 즉시 스킵
 */
export const FAST_DROP_KEYWORDS = [
  // 캐시샵 및 뷰티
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
  '뷰티룸',

  // 단순 웹/출석/PC방 이벤트
  '출석체크',
  'PC방 이벤트',
  '선물 지급',
  '넥슨플레이',
  '뷰티 어워즈',
  '댓글 이벤트',
  '스크린샷 이벤트',
  '팬아트 콘테스트',

  // 사운드 및 비주얼 단순 개선
  '배경음악',
  'BGM',
  '보이스',
  '이펙트 연출',
  '일러스트 개선',

  // 단순 텍스트/표기 오타 수정
  '오탈자 수정',
  '도움말 문구 수정'
]

/**
 * 6대 카테고리별 화이트리스트 키워드
 */
export const CATEGORY_KEYWORDS: Record<UpdateCategory, string[]> = {
  boss_price: [
    '강렬한 힘의 결정',
    '결정석',
    '결정 가격',
    '판매 가격',
    '결정 판매',
    '결정석 가격',
    '보스 몬스터',
    '보스 처치',
    '입장 횟수',
    '클리어 제한',
    '주간 보스',
    '월간 보스',
    '일일 보스',
    '시즌 보스'
  ],
  boss_drop: [
    '보스 리워드',
    '드롭 아이템',
    '드롭률',
    '보상 개편',
    '전리품',
    '개인 보상',
    '공용 보상',
    '파티 분배',
    '창세의 뱃지',
    '마력이 깃든 안대',
    '루즈 컨트롤 머신 마크',
    '몽환의 벨트',
    '거대한 공포',
    '고통의 근원',
    '커맨더 포스 이어링',
    '미트라의 분노',
    '저주받은 마도서',
    '컴플리트 언더컨트롤',
    '트와일라이트 마크',
    '에스텔라 이어링',
    '데이브레이크 펜던트',
    '가디언 엔젤 링',
    '에테르넬',
    '생명의 연마석',
    '신념의 연마석',
    '익셉셔널 해머',
    '보스 반지 상자',
    '놀라운 긍정의 혼돈 주문서',
    '환생의 불꽃',
    '물방울석'
  ],
  symbol_spec: [
    '아케인심볼',
    '어센틱심볼',
    '그랜드 어센틱',
    '심볼 레벨',
    '심볼 성장',
    '심볼 강화',
    '레벨업 비용',
    '성장 비용',
    '필요 성장치',
    '추가 데미지',
    '공격 시 데미지',
    '세르니움',
    '아르크스',
    '오디움',
    '도원경',
    '아르테리아',
    '카르시온',
    '탈라하트',
    '기어드락',
    '울티마 폴리스'
  ],
  union_spec: [
    '최대 레벨',
    '레벨 제한 확장',
    '최고 레벨',
    '유니온',
    '공격대원',
    '공격대원 수',
    '유니온 등급',
    'HEXA 매트릭스',
    '헥사 스탯',
    '솔 에르다',
    'V 매트릭스',
    '코어 젬스톤'
  ],
  starforce: [
    '스타포스',
    '스타포스 강화',
    '성공 확률',
    '파괴 확률',
    '강화 비용',
    '스타포스 비용',
    '파괴 방지',
    '샤이닝 스타포스'
  ],
  openapi: ['Open API', '오픈 API', 'API 점검', 'API 변경', '엔드포인트', '파라미터']
}

const ALL_WHITELIST_KEYWORDS = Object.values(CATEGORY_KEYWORDS).flat()

// ─── 2. 텍스트 및 금액 파싱 헬퍼 ──────────────────────────────────

/** HTML 태그 제거 */
export function stripHtmlTags(html: string): string {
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

/**
 * 다양한 표기의 메소 금액을 숫자로 파싱
 * 예: "5,680,000,000", "56억 8,000만", "56억 8천만 메소", "465,000,000"
 */
export function parseMesoAmount(raw: string): number | null {
  const clean = raw.replace(/메소/g, '').replace(/,/g, '').trim()
  if (!clean) return null

  // 순수 숫자인 경우
  if (/^\d+$/.test(clean)) {
    const num = Number(clean)
    return Number.isSafeInteger(num) && num > 0 ? num : null
  }

  // 조 / 억 / 만 단위 복합 파싱
  let total = 0
  let matched = false

  // 1. 조 단위
  const joMatch = clean.match(/(\d+)\s*조/)
  if (joMatch) {
    total += Number(joMatch[1]) * 1_0000_0000_0000
    matched = true
  }

  // 2. 억 단위
  const eokMatch = clean.match(/(\d+)\s*억/)
  if (eokMatch) {
    total += Number(eokMatch[1]) * 1_0000_0000
    matched = true
  }

  // 3. 만 단위 (예: "8000만", "8,000만", "6천500만", "6천만", "500만")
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

// ─── 3. 1차 키워드 필터링 (Relevance Filter) ─────────────────────

/**
 * 공지 제목 및 본문을 검사하여 앱과의 연관성 판정
 */
export function filterNoticeRelevance(
  notice: NoticeListItem,
  contents: string
): NoticeFilterResult {
  const fullContent = `${notice.title}\n${stripHtmlTags(contents)}`

  // 1. 빠른 탈락(Fast-Drop) 검사: 제목에 블랙리스트 키워드가 있고 화이트리스트가 없으면 즉시 제외
  const hasBlacklist = FAST_DROP_KEYWORDS.some((kw) => notice.title.includes(kw))
  const hasWhitelist = ALL_WHITELIST_KEYWORDS.some((kw) => fullContent.includes(kw))

  if (hasBlacklist && !hasWhitelist) {
    return {
      isRelevant: false,
      matchedCategories: [],
      noticeId: notice.notice_id,
      title: notice.title,
      date: notice.date,
      url: notice.url
    }
  }

  // 2. 카테고리별 화이트리스트 매칭
  const matchedCategories: NoticeFilterResult['matchedCategories'] = []
  for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    const hits = keywords.filter((kw) => fullContent.includes(kw))
    if (hits.length > 0) {
      matchedCategories.push({
        category: category as UpdateCategory,
        matchedKeywords: hits
      })
    }
  }

  return {
    isRelevant: matchedCategories.length > 0,
    matchedCategories,
    noticeId: notice.notice_id,
    title: notice.title,
    date: notice.date,
    url: notice.url
  }
}

// ─── 4. 2차 정밀 분석 (Diff Extraction) ──────────────────────────

/**
 * HTML 테이블에서 보스 결정석 가격 변경 목록 추출
 */
export function extractBossPricesFromHtmlTables(
  html: string,
  options?: { includeUpToDate?: boolean }
): GameUpdateChange[] {
  const changes: GameUpdateChange[] = []
  const tableRegex = /<table[^>]*>([\s\S]*?)<\/table>/gi
  let match: RegExpExecArray | null

  while ((match = tableRegex.exec(html)) !== null) {
    const tableHtml = match[1]
    const rows: string[][] = []
    const trRegex = /<tr[^>]*>([\s\S]*?)<\/tr>/gi
    let trMatch: RegExpExecArray | null

    while ((trMatch = trRegex.exec(tableHtml)) !== null) {
      const rowHtml = trMatch[1]
      const cells: string[] = []
      const cellRegex = /<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi
      let cellMatch: RegExpExecArray | null
      while ((cellMatch = cellRegex.exec(rowHtml)) !== null) {
        cells.push(stripHtmlTags(cellMatch[1]))
      }
      if (cells.length > 0) rows.push(cells)
    }

    if (rows.length < 2) continue

    // 헤더 분석
    const header = rows[0]
    const headerStr = header.join(' ')
    const isBossPriceTable =
      headerStr.includes('보스') &&
      (headerStr.includes('가격') || headerStr.includes('결정') || headerStr.includes('메소'))

    if (!isBossPriceTable) continue

    const bossCol = header.findIndex((h) => h.includes('보스'))
    const prevPriceCol = header.findIndex(
      (h) => h.includes('기존') || h.includes('변경 전') || h.includes('이전')
    )
    const newPriceCol = header.findIndex(
      (h) =>
        (h.includes('변경') && !h.includes('기존') && !h.includes('전')) ||
        h.includes('조정') ||
        h.includes('수정') ||
        h.includes('판매')
    )

    if (bossCol === -1 || (newPriceCol === -1 && prevPriceCol === -1)) continue

    const targetPriceCol = newPriceCol !== -1 ? newPriceCol : header.length > 1 ? 1 : -1

    for (let i = 1; i < rows.length; i++) {
      const row = rows[i]
      if (row.length <= bossCol) continue
      const bossRaw = row[bossCol]
      if (!bossRaw) continue

      // "보스명 (난이도)" 파싱
      const nameDiffMatch = bossRaw.match(/^([^(（]+)(?:[(（]([^)）]+)[)）])?/)
      if (!nameDiffMatch) continue

      const bossName = nameDiffMatch[1].trim()
      const bossDiff = (nameDiffMatch[2] || '').trim()

      const newPriceRaw =
        targetPriceCol !== -1 && targetPriceCol < row.length ? row[targetPriceCol] : ''
      const prevPriceRaw = prevPriceCol !== -1 && prevPriceCol < row.length ? row[prevPriceCol] : ''

      const newPrice = newPriceRaw ? parseMesoAmount(newPriceRaw) : null
      const prevPrice = prevPriceRaw ? parseMesoAmount(prevPriceRaw) : null

      if (!newPrice) continue

      // 보스 레지스트리에서 정확히 일치하는 보스 찾기 (공백 제거 후 완전 일치로 '힐라' vs '진 힐라' 엄격 구별)
      const cleanParsedName = bossName.replace(/\s+/g, '')
      const matchedBoss = ALL_BOSSES.find((b) => {
        const bClean = b.name.replace(/\s+/g, '')
        if (bClean !== cleanParsedName) return false
        if (bossDiff) return b.difficulty === bossDiff
        return true
      })

      if (matchedBoss) {
        const isUpToDate = matchedBoss.price === newPrice
        if (!options?.includeUpToDate && isUpToDate) {
          continue
        }

        const alreadyAdded = changes.some(
          (c) =>
            c.target.name === matchedBoss.name && c.target.difficulty === matchedBoss.difficulty
        )
        if (!alreadyAdded) {
          changes.push({
            category: 'boss_price',
            action: 'update',
            target: { name: matchedBoss.name, difficulty: matchedBoss.difficulty },
            currentValue: matchedBoss.price,
            newValue: newPrice,
            oldPriceInNotice: prevPrice,
            isUpToDate,
            reason: '결정석 판매 가격 조정'
          })
        }
      }
    }
  }

  return changes
}

/**
 * 텍스트 기반 보스 결정석 가격 변경 추출 (테이블이 없을 때의 대체 파서)
 * - '진 힐라'와 '힐라' 등 접두사가 붙은 보스명을 엄격히 구별하기 위해:
 *   1) 긴 보스명부터 우선 탐색
 *   2) (?<![가-힣]\s*) 부정형 후방탐색으로 앞선 한글 단어(진, 카오스 등)가 붙은 축약 매칭 원천 차단
 *   3) 매칭된 텍스트 영역을 마스킹하여 짧은 보스명에 의한 중복/오인 매칭 방지
 */
export function extractBossPricesFromText(
  text: string,
  options?: { includeUpToDate?: boolean }
): GameUpdateChange[] {
  const changes: GameUpdateChange[] = []

  // 긴 보스 이름부터 정렬하여 "진 힐라"가 "힐라"보다 먼저 매칭되도록 보장
  const sortedBosses = [...ALL_BOSSES].sort((a, b) => b.name.length - a.name.length)
  let workingText = text

  for (const boss of sortedBosses) {
    const { name, difficulty, price: currentPrice } = boss
    const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const escapedDiff = difficulty.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

    // 1. 화살표 패턴 (기존가 -> 변경가): 변경가를 취함
    // '힐라'의 경우 앞에 '진'이 붙어있는 복합 보스명('진 힐라')과의 오인 매칭을 방지
    const prefixLookbehind = name === '힐라' ? '(?<!진\\s*)' : ''
    const arrowRegex = new RegExp(
      `${prefixLookbehind}(?:^|[^가-힣])${escapedName}[^a-zA-Z0-9가-힣]*${escapedDiff}[^a-zA-Z0-9가-힣]*([0-9,]+(?:\\s*(?:억|천만|만))*|\\d+)[^0-9a-zA-Z가-힣]*(?:->|→)[^0-9a-zA-Z가-힣]*([0-9,]+(?:\\s*(?:억|천만|만))*|\\d+)`,
      'g'
    )
    let arrowMatch: RegExpExecArray | null

    while ((arrowMatch = arrowRegex.exec(workingText)) !== null) {
      const prevPrice = parseMesoAmount(arrowMatch[1])
      const newPrice = parseMesoAmount(arrowMatch[2])

      if (newPrice) {
        const isUpToDate = currentPrice === newPrice
        const matchIdx = arrowMatch.index
        const matchLen = arrowMatch[0].length

        // 이미 일치하는 항목이더라도 마스킹하여 후속 짧은 보스명 매칭 방지
        workingText =
          workingText.slice(0, matchIdx) +
          ' '.repeat(matchLen) +
          workingText.slice(matchIdx + matchLen)

        if (!options?.includeUpToDate && isUpToDate) {
          continue
        }

        const alreadyAdded = changes.some(
          (c) => c.target.name === name && c.target.difficulty === difficulty
        )
        if (!alreadyAdded) {
          changes.push({
            category: 'boss_price',
            action: 'update',
            target: { name, difficulty },
            currentValue: currentPrice,
            newValue: newPrice,
            oldPriceInNotice: prevPrice,
            isUpToDate,
            reason: '결정석 판매 가격 조정'
          })
        }
      }
    }

    // 2. 단일 콜론 또는 등호 패턴: "보스 (난이도) : 가격"
    const colonRegex = new RegExp(
      `${prefixLookbehind}(?:^|[^가-힣])${escapedName}[^a-zA-Z0-9가-힣]*${escapedDiff}[^a-zA-Z0-9가-힣]*[:=]\\s*([0-9,]+(?:\\s*(?:억|천만|만))*|\\d+)`,
      'g'
    )
    let colonMatch: RegExpExecArray | null
    while ((colonMatch = colonRegex.exec(workingText)) !== null) {
      const newPrice = parseMesoAmount(colonMatch[1])
      if (newPrice) {
        const isUpToDate = currentPrice === newPrice
        const matchIdx = colonMatch.index
        const matchLen = colonMatch[0].length

        workingText =
          workingText.slice(0, matchIdx) +
          ' '.repeat(matchLen) +
          workingText.slice(matchIdx + matchLen)

        if (!options?.includeUpToDate && isUpToDate) {
          continue
        }

        const alreadyAdded = changes.some(
          (c) => c.target.name === name && c.target.difficulty === difficulty
        )
        if (!alreadyAdded) {
          changes.push({
            category: 'boss_price',
            action: 'update',
            target: { name, difficulty },
            currentValue: currentPrice,
            newValue: newPrice,
            isUpToDate,
            reason: '결정석 판매 가격 조정'
          })
        }
      }
    }
  }

  return changes
}

/**
 * 공지 본문에서 보스 결정석 가격 변경 사항 추출
 * - 기본적으로 현재 앱 데이터와 실제 다른 항목(diff)만 반환
 * - options.includeUpToDate=true 지정 시 이미 일치하는 항목도 포함
 */
export function extractBossPriceChanges(
  content: string,
  options?: { includeUpToDate?: boolean }
): GameUpdateChange[] {
  // 1. HTML 테이블 파서 우선 시도
  const tableChanges = extractBossPricesFromHtmlTables(content, options)
  if (tableChanges.length > 0) {
    return tableChanges
  }

  // 2. 텍스트 파서 대체 시도
  return extractBossPricesFromText(stripHtmlTags(content), options)
}

/**
 * 단일 공지 분석 및 변경 명세서(`GameUpdateDiffSpec`) 생성
 */
export function analyzeNotice(
  notice: NoticeWithDetail,
  options?: { includeUpToDate?: boolean }
): GameUpdateDiffSpec | null {
  const filterResult = filterNoticeRelevance(notice, notice.contents)
  if (!filterResult.isRelevant) {
    return null
  }

  const categories = filterResult.matchedCategories.map((c) => c.category)
  const changes: GameUpdateChange[] = []

  // 결정석 가격 검사 (테이블 또는 텍스트)
  if (categories.includes('boss_price')) {
    // DiffSpec에 공지 상의 모든 결정석 목록을 담고 isUpToDate(일치/불일치)를 보존하여
    // UI에서 '갱신 대상'과 '이미 일치' 탭을 모두 정상 조회할 수 있도록 기본 includeUpToDate=true로 수집
    const shouldIncludeUpToDate = options?.includeUpToDate !== false
    const priceChanges = extractBossPriceChanges(notice.contents, {
      includeUpToDate: shouldIncludeUpToDate
    })
    changes.push(...priceChanges)
  }

  // 2. 심볼 스펙/비용 개편 감지 (단순 오류 수정/교환권 배제)
  if (categories.includes('symbol_spec')) {
    const text = stripHtmlTags(notice.contents)
    const isErrorFixOnly = text.includes('오류 현상이 수정됩니다') || text.includes('교환권')
    if (
      text.includes('아케인심볼 강화 비용') &&
      (text.includes('하향') || text.includes('조정') || text.includes('개편'))
    ) {
      changes.push({
        category: 'symbol_spec',
        action: 'update',
        target: { name: '아케인심볼' },
        newValue: '전 지역 강화 비용 조정',
        reason: '아케인심볼 전 지역 메소 강화 비용 개편 공지'
      })
    } else if (!isErrorFixOnly) {
      const bossDmgMatch = text.match(
        /보스\s+([가-힣]+(?:\s+[가-힣]+)*)\s*(?:공격\s*시\s*데미지|추가\s*데미지)/
      )
      if (bossDmgMatch) {
        const bossName = bossDmgMatch[1].trim()
        changes.push({
          category: 'symbol_spec',
          action: 'update',
          target: { name: bossName },
          newValue: '심볼 추가 데미지 대상',
          reason: '심볼 지역 보스 추가 피해 매핑 변경 의심'
        })
      }
    }
  }

  // 3. 스타포스 비용/확률 개편 감지 (단순 UI/오류 수정 배제)
  if (categories.includes('starforce')) {
    const text = stripHtmlTags(notice.contents)
    const isActualRevamp =
      (text.includes('스타포스 강화 개편') ||
        text.includes('스타포스 비용 조정') ||
        text.includes('스타포스 확률 조정')) &&
      !text.includes('간헐적으로 작동하지 않는 현상이 수정됩니다')
    if (isActualRevamp) {
      changes.push({
        category: 'starforce',
        action: 'update',
        target: { name: '스타포스 강화 시스템' },
        newValue: '확률/비용 개편',
        reason: '스타포스 성공/파괴 확률 또는 메소 비용 규칙 변경'
      })
    }
  }

  // 4. Open API 스펙 변경 감지
  if (categories.includes('openapi')) {
    const text = stripHtmlTags(notice.contents)
    if (text.includes('Open API') || text.includes('오픈 API')) {
      changes.push({
        category: 'openapi',
        action: 'update',
        target: { name: 'Nexon Open API' },
        newValue: '엔드포인트 또는 응답 필드 변경',
        reason: '메이플스토리 오픈 API 사양 업데이트 공지'
      })
    }
  }

  // 요약 생성
  const summaryParts: string[] = []
  const priceUpdates = changes.filter((c) => c.category === 'boss_price')
  const pendingPrices = priceUpdates.filter((c) => !c.isUpToDate)
  const upToDatePrices = priceUpdates.filter((c) => c.isUpToDate)
  const otherChanges = changes.filter((c) => c.category !== 'boss_price')

  const totalPending = pendingPrices.length + otherChanges.length

  if (totalPending > 0) {
    summaryParts.push(`감지된 변경점: ${totalPending}건`)
    if (pendingPrices.length > 0) {
      const names = pendingPrices.map((c) => `${c.target.name}(${c.target.difficulty})`).join(', ')
      summaryParts.push(`결정석 가격 변경: ${names}`)
    }
    for (const c of otherChanges) {
      summaryParts.push(`${c.target.name}: ${c.newValue}`)
    }
  } else if (upToDatePrices.length > 0) {
    summaryParts.push(
      `결정석 가격 안내 ${upToDatePrices.length}건 확인 (현재 앱과 100% 일치/최신 상태)`
    )
  } else {
    summaryParts.push(
      `관련 카테고리 매칭(${categories.join(', ')}), 구체적 수치 변경은 본문 검토 필요`
    )
  }

  return {
    noticeId: notice.notice_id,
    noticeTitle: notice.title,
    noticeDate: notice.date,
    noticeUrl: notice.url,
    generatedAt: new Date().toISOString(),
    matchedCategories: categories,
    changes,
    summary: summaryParts.join(' | ')
  }
}

/**
 * 여러 공지를 일괄 분석
 */
export function analyzeNotices(notices: NoticeWithDetail[]): GameUpdateDiffSpec[] {
  const specs: GameUpdateDiffSpec[] = []
  for (const notice of notices) {
    const spec = analyzeNotice(notice)
    if (spec) {
      specs.push(spec)
    }
  }
  return specs
}

/**
 * 최근 업데이트 공지를 자동으로 수집하고 즉시 분석까지 수행하는 통합 함수
 */
export async function fetchAndAnalyzeRecentNotices(
  options?: Parameters<typeof fetchRecentUpdateNotices>[0],
  apiKey?: string
): Promise<GameUpdateDiffSpec[]> {
  const notices = await fetchRecentUpdateNotices(options, apiKey)
  return analyzeNotices(notices)
}
