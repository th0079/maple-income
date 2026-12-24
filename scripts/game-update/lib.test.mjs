import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  buildPatchBranchName,
  computeContentHash,
  extractBalancedDiv,
  extractBossPriceHints,
  extractRelevantExcerpts,
  fetchJsonWithRetry,
  fetchLiveGeneralNotices,
  fetchLiveUpdateNotices,
  filterNoticeByManifest,
  getKstCutoffDate,
  htmlToReadableMarkdown,
  isGeneralNoticeId,
  loadDomainManifest,
  makeNoticeTrackingKey,
  parseBriefMarkdown,
  parseMesoAmount,
  parseTestworldDetailHtml,
  parseTestworldListHtml,
  planNoticeAction,
  resolveReleaseBumpFromLabels,
  validateBriefMetadata
} from './lib.mjs'

describe('Testworld HTML 파싱', () => {
  it('목록 HTML에서 공지 ID·제목·날짜·URL을 추출하고 중복 링크를 제거한다', () => {
    const html = `
      <div class="news_board">
        <ul>
          <li>
            <p>
              <a href="/testworld/news/update/206">
                <em><img src="icon.png" /></em>
                <span> 클라이언트 1.2.208 릴리즈</span>
              </a>
            </p>
            <div class="heart_date"><dl><dd>2026.11.12</dd></dl></div>
          </li>
          <li>
            <p><a href="/testworld/news/update/206"><span>중복</span></a></p>
          </li>
          <li>
            <p><a href="/testworld/news/update/202"><span>수정2 클라이언트 1.2.207 릴리즈</span></a></p>
            <div class="heart_date"><dl><dd>2026.10.22</dd></dl></div>
          </li>
        </ul>
      </div>
    `
    const items = parseTestworldListHtml(html)
    assert.equal(items.length, 2)
    assert.deepEqual(items[0], {
      server: 'testworld',
      noticeId: 206,
      title: '클라이언트 1.2.208 릴리즈',
      date: '2026-11-12',
      url: 'https://maplestory.nexon.com/testworld/news/update/206'
    })
    assert.equal(items[1].noticeId, 202)
    assert.equal(items[1].date, '2026-10-22')
  })

  it('상세 HTML에서 중첩된 div를 포함해 new_board_con 본문만 균형 추출한다', () => {
    const html = `
      <p class="qs_title"><span>클라이언트 1.2.208 릴리즈</span></p>
      <div class="qs_info"><p class="last">2026.11.12</p></div>
      <div class="qs_text">
        <div class="new_board_con">
          <div class="se-contents"><p>본문 시작</p><div>중첩</div></div>
        </div>
      </div>
      <div class="footer">푸터 제외</div>
    `
    const div = extractBalancedDiv(html, '<div class="new_board_con">')
    assert.ok(div?.includes('본문 시작'))
    assert.ok(div?.includes('중첩'))
    assert.ok(!div?.includes('푸터 제외'))

    const parsed = parseTestworldDetailHtml(html, { noticeId: 206 })
    assert.equal(parsed.title, '클라이언트 1.2.208 릴리즈')
    assert.equal(parsed.date, '2026-11-12')
    assert.ok(parsed.contents.includes('본문 시작'))
    assert.ok(!parsed.contents.includes('푸터 제외'))
  })
})

describe('HTML → Markdown 변환 및 대용량 발췌', () => {
  it('HTML 표를 GFM 마크다운 표로 보존한다', () => {
    const html = `
      <h3>결정석 가격 개편</h3>
      <table>
        <tr><th>보스</th><th>기존</th><th>변경</th></tr>
        <tr><td>스우 (노멀)</td><td>17,600,000</td><td>18,500,000</td></tr>
      </table>
      <script>alert(1)</script>
    `
    const md = htmlToReadableMarkdown(html)
    assert.ok(md.includes('### 결정석 가격 개편'))
    assert.ok(md.includes('| 보스 | 기존 | 변경 |'))
    assert.ok(md.includes('| 스우 (노멀) | 17,600,000 | 18,500,000 |'))
    assert.ok(!md.includes('alert(1)'))
  })

  it('긴 패치노트에서 매칭 키워드 구간만 발췌해 크기를 제한한다', () => {
    const filler = Array.from({ length: 40 }, (_, i) =>
      `무관한 스킬 밸런스 항목 ${i} `.repeat(30)
    ).join('\n\n')
    const target = '강렬한 힘의 결정 판매 한도가 메이플 ID당 90개로 개편됩니다.'
    const full = `목차 안내\n\n${filler}\n\n${target}\n\n${filler}`

    const excerpt = extractRelevantExcerpts(full, ['강렬한 힘의 결정'], { maxChars: 4000 })
    assert.ok(excerpt.includes('목차 안내'))
    assert.ok(excerpt.includes(target))
    assert.ok(excerpt.length <= 4200)
  })
})

describe('도메인 매니페스트 필터링 및 가격 힌트 추출', () => {
  const manifest = loadDomainManifest()

  it('단순 캐시샵 공지는 Fast-Drop으로 제외한다', () => {
    const res = filterNoticeByManifest(
      { title: '로얄스타일 신규 코디 업데이트' },
      '신규 헤어쿠폰과 마네킹이 추가됩니다.',
      manifest
    )
    assert.equal(res.isRelevant, false)
  })

  it('숙제·포스·강화 등 확장 도메인 키워드를 정확히 매칭한다', () => {
    const res = filterNoticeByManifest(
      { title: '클라이언트 1.2.210 릴리즈' },
      '익스트림 몬스터파크 주간 입장 횟수가 조정되고 어센틱포스 요구치가 완화됩니다.',
      manifest
    )
    assert.equal(res.isRelevant, true)
    const ids = res.matchedDomains.map((d) => d.id)
    assert.ok(ids.includes('homework'))
    assert.ok(ids.includes('boss_force'))
  })

  it('메소 금액 파싱과 보스 결정석 가격 힌트(힐라 vs 진 힐라 구분)가 정확하다', () => {
    assert.equal(parseMesoAmount('56억 8,000만 메소'), 5_680_000_000)
    assert.equal(parseMesoAmount('465,000,000'), 465_000_000)

    const bossList = [
      { name: '힐라', difficulty: '하드', price: 57_500_000 },
      { name: '진 힐라', difficulty: '하드', price: 490_000_000 }
    ]
    const hints = extractBossPriceHints(
      '<p>진 힐라 (하드) 490,000,000 -> 510,000,000 메소</p>',
      bossList
    )
    assert.equal(hints.length, 1)
    assert.equal(hints[0].name, '진 힐라')
    assert.equal(hints[0].noticePrice, 510_000_000)
    assert.equal(hints[0].changed, true)
  })
})

describe('테스트월드 선행 → 수정 공지 → 본섭 차분 액션 결정', () => {
  it('테스트월드 PR이 열려 있고 본문 해시가 같으면 스킵한다', () => {
    const hash = computeContentHash('제목', '본문')
    const plan = planNoticeAction({ server: 'testworld', noticeId: 206 }, hash, {
      openPrs: [
        {
          number: 10,
          headRefName: 'feat-game-update-testworld-206',
          labels: [{ name: 'game-update' }, { name: 'testworld-prep' }],
          body: `<!-- game-update-key:testworld:206 -->\n<!-- game-update-hash:${hash} -->`
        }
      ]
    })
    assert.equal(plan.action, 'skip')
  })

  it('테스트월드 PR이 열려 있는데 본문이 수정(해시 변경)되면 testworld_revision으로 분기한다', () => {
    const oldHash = computeContentHash('클라이언트 1.2.208', '가격 10억')
    const newHash = computeContentHash('수정 클라이언트 1.2.208', '가격 12억')
    const plan = planNoticeAction({ server: 'testworld', noticeId: 206 }, newHash, {
      openPrs: [
        {
          number: 10,
          headRefName: 'feat-game-update-testworld-206',
          labels: [{ name: 'game-update' }, { name: 'testworld-prep' }],
          body: `<!-- game-update-key:testworld:206 -->\n<!-- game-update-hash:${oldHash} -->`
        }
      ]
    })
    assert.equal(plan.action, 'analyze_testworld_revision')
    assert.equal(plan.targetPr.number, 10)
  })

  it('본섭 공지가 떴을 때 열려 있는 testworld-prep PR이 있으면 analyze_live_reconcile로 분기한다', () => {
    const plan = planNoticeAction({ server: 'live', noticeId: 820 }, 'abc123456789', {
      openPrs: [
        {
          number: 10,
          title: 'feat: 12월 보스 개편',
          headRefName: 'feat-game-update-testworld-206',
          labels: [{ name: 'game-update' }, { name: 'testworld-prep' }],
          body: '<!-- game-update-key:testworld:206 -->'
        }
      ]
    })
    assert.equal(plan.action, 'analyze_live_reconcile')
    assert.equal(plan.openTestworldPrs.length, 1)
  })

  it('무시 목록에 기록된 키는 즉시 스킵한다', () => {
    const key = makeNoticeTrackingKey('live', 816, 'deadbeef1234')
    const plan = planNoticeAction({ server: 'live', noticeId: 816 }, 'deadbeef1234', {
      ignoredKeys: new Set([key])
    })
    assert.equal(plan.action, 'skip')
    assert.equal(plan.reason, 'ignored-no-impact')
  })

  it('이미 live-verified로 승격된 PR의 테스트월드 공지는 해시가 달라도 재실행하지 않는다', () => {
    const plan = planNoticeAction({ server: 'testworld', noticeId: 206 }, 'differenthash', {
      openPrs: [
        {
          number: 10,
          headRefName: 'feat-game-update-testworld-206',
          labels: [{ name: 'game-update' }, { name: 'live-verified' }, { name: 'release:minor' }],
          body: '<!-- game-update-key:live:820 -->\n<!-- game-update-hash:livehash1234 -->'
        }
      ]
    })
    assert.equal(plan.action, 'skip')
    assert.equal(plan.reason, 'open-pr-already-live-verified:#10')
  })

  it('KST 기준 lookbackDays 컷오프 날짜를 계산한다', () => {
    // 2026-12-03T16:00:00Z = KST 2026-12-04 01:00 → 14일 전 = 2026-11-20
    const cutoff = getKstCutoffDate(14, new Date('2026-12-03T16:00:00Z'))
    assert.equal(cutoff, '2026-11-20')
    assert.equal(getKstCutoffDate(0), null)
  })
})

describe('핸드오프 MD Frontmatter 검증 · 브랜치명 · 릴리스 라벨 판정', () => {
  it('유효한 핸드오프 MD frontmatter를 파싱하고 검증한다', () => {
    const md = `---
server: "live"
notice_id: 820
notice_date: "2026-12-10"
notice_url: "https://maplestory.nexon.com/News/Update/820"
content_hash: "a1b2c3d4e5f6"
impact_level: "data_only"
delta_mode: "live_delta"
delta_status: "delta_changes"
target_testworld_pr: 10
recommended_bump: "patch"
recommended_branch_prefix: "fix"
recommended_pr_title: "fix: 2026년 12월 패치 결정석 가격 반영"
domains: ["boss_crystal", "boss_drop"]
requires_manual_assets: false
---
# 본문`

    const { meta, body } = parseBriefMarkdown(md)
    assert.equal(meta.notice_id, 820)
    assert.equal(meta.target_testworld_pr, 10)
    assert.deepEqual(meta.domains, ['boss_crystal', 'boss_drop'])
    assert.equal(body, '# 본문')
    assert.deepEqual(validateBriefMetadata(meta), { valid: true, errors: [] })
  })

  it('PR 제목에 버전 표기가 들어가면 검증에 실패한다', () => {
    const res = validateBriefMetadata({
      server: 'live',
      notice_id: 820,
      impact_level: 'data_only',
      recommended_bump: 'patch',
      recommended_branch_prefix: 'fix',
      recommended_pr_title: 'fix: 결정석 가격 반영 (v2.78.0)'
    })
    assert.equal(res.valid, false)
  })

  it('pr-check 브랜치 이름 규칙을 만족하는 브랜치명을 만든다', () => {
    const name = buildPatchBranchName({ prefix: 'feat', server: 'testworld', noticeId: 206 })
    assert.equal(name, 'feat-game-update-testworld-206')
    assert.match(name, /^(feat|fix|refactor|docs)-[a-z0-9]+(-[a-z0-9]+)*$/)
  })

  it('머지된 PR 라벨로 자동 배포 자격과 SemVer를 안전하게 판정한다', () => {
    assert.deepEqual(
      resolveReleaseBumpFromLabels([{ name: 'game-update' }, { name: 'release:patch' }]),
      { eligible: true, bump: 'patch', reason: 'release:patch' }
    )
    assert.equal(
      resolveReleaseBumpFromLabels([
        { name: 'game-update' },
        { name: 'testworld-prep' },
        { name: 'release:patch' }
      ]).eligible,
      false
    )
    assert.equal(
      resolveReleaseBumpFromLabels([
        { name: 'game-update' },
        { name: 'needs-manual-asset' },
        { name: 'release:minor' }
      ]).eligible,
      false
    )
    assert.equal(resolveReleaseBumpFromLabels([{ name: 'game-update' }]).eligible, false)
  })
})

describe('본섭 일반 공지 (옥션 수수료)', () => {
  const manifest = loadDomainManifest()
  // 2026-12-22~23 실제 공지 제목·문구
  const boards = {
    'notice-update': {
      update_notice: [
        { notice_id: 819, title: '[업데이트] 12/17(목) 업데이트', date: '2026-12-17T00:00+09:00' }
      ]
    },
    notice: {
      notice: [
        {
          notice_id: 150706,
          title: '[점검완료] 12/23(수) 메이플 옥션 서버점검 (16:00~16:10)',
          date: '2026-12-23T15:30+09:00'
        },
        {
          notice_id: 150701,
          title: '[패치완료] 12/22(화) 마이너버전(4) 패치',
          date: '2026-12-22T21:54+09:00'
        },
        {
          notice_id: 150694,
          title: '메이플 옥션 내 솔 에르다 조각 거래 임시 중단 안내',
          date: '2026-12-22T14:02+09:00'
        }
      ]
    }
  }
  const createFetch = () => {
    const urls = []
    const fetchImpl = async (url) => {
      urls.push(String(url).split('/v1/')[1])
      const [, board, detailId] = String(url).match(
        /\/v1\/([a-z-]+)(?:\/detail\?notice_id=(\d+))?$/
      )
      return {
        ok: true,
        status: 200,
        json: async () => (detailId ? { contents: `<p>본문 ${detailId}</p>` } : boards[board])
      }
    }
    return { urls, fetchImpl }
  }

  it('일반 공지는 제목에 옥션이 있는 것만 상세를 받고, 업데이트 공지와 경로를 나눠 쓴다', async () => {
    const general = createFetch()
    const notices = await fetchLiveGeneralNotices('secret', {
      fetchImpl: general.fetchImpl,
      titleKeywords: manifest.generalNoticeTitleKeywords,
      sinceDate: '2026-12-20'
    })
    assert.deepEqual(
      notices.map((n) => [n.server, n.board, n.noticeId]),
      [
        ['live', 'notice', 150706],
        ['live', 'notice', 150694]
      ]
    )
    assert.deepEqual(general.urls, [
      'notice',
      'notice/detail?notice_id=150706',
      'notice/detail?notice_id=150694'
    ])

    const update = createFetch()
    const updates = await fetchLiveUpdateNotices('secret', { fetchImpl: update.fetchImpl })
    assert.deepEqual(
      updates.map((n) => [n.board, n.noticeId]),
      [['update', 819]]
    )
    assert.deepEqual(update.urls, ['notice-update', 'notice-update/detail?notice_id=819'])
  })

  it('번호를 직접 지정하면 제목과 상관없이 받고, 번호대로 게시판을 가린다', async () => {
    const { fetchImpl } = createFetch()
    const [notice] = await fetchLiveGeneralNotices('secret', { fetchImpl, noticeId: 150701 })
    assert.equal(notice.noticeId, 150701)
    assert.equal(isGeneralNoticeId(150701), true)
    assert.equal(isGeneralNoticeId(819), false)
  })

  it('일반 공지는 옥션 분야만 보고, 다른 게임 용어로는 걸리지 않는다', () => {
    const notice = { board: 'notice', title: '메이플 옥션 서버점검' }
    const fee = filterNoticeByManifest(
      notice,
      '다른 월드의 아이템 구매 시 적용되는 최소 수수료가 1 메이플포인트로 변경됩니다.',
      manifest
    )
    assert.deepEqual(
      fee.matchedDomains.map((d) => d.id),
      ['auction_fee']
    )
    const other = filterNoticeByManifest(notice, '챌린저스 월드 스타포스 강화 오류 안내', manifest)
    assert.equal(other.isRelevant, false)
  })
})

describe('Nexon Open API 재시도 규칙 (AGENTS.md §5)', () => {
  it('재시도 금지 코드(OPENAPI00005)는 재시도 없이 즉시 실패한다', async () => {
    let calls = 0
    const mockFetch = async () => {
      calls++
      return {
        ok: false,
        status: 403,
        json: async () => ({ error: { name: 'OPENAPI00005', message: 'Invalid key' } })
      }
    }
    await assert.rejects(
      fetchJsonWithRetry('https://open.api.nexon.com/maplestory/v1/notice-update', 'secret', {
        fetchImpl: mockFetch,
        baseDelayMs: 1
      }),
      /재시도 금지/
    )
    assert.equal(calls, 1)
  })

  it('OPENAPI00009는 1회 재시도 후 동일하면 중단한다', async () => {
    let calls = 0
    const mockFetch = async () => {
      calls++
      return {
        ok: false,
        status: 400,
        json: async () => ({ error: { name: 'OPENAPI00009', message: 'Preparing' } })
      }
    }
    await assert.rejects(
      fetchJsonWithRetry('https://open.api.nexon.com/maplestory/v1/notice-update', 'secret', {
        fetchImpl: mockFetch,
        baseDelayMs: 1,
        maxRetries: 3
      }),
      /재시도 1회 후 중단/
    )
    assert.equal(calls, 2)
  })
})
