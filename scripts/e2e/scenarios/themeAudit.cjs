// 테마별 화면 점검 (E2E_SCENARIO=themeAudit 로만 돌린다): 테마마다 주요 페이지를 찍어 색 조화를 눈으로 비교한다.
// 가계부 도넛·막대가 보이도록 이번 달 가계부 기록(수입·지출 모든 카테고리 + 만든 카테고리 2개씩)을 넣고 시작한다. 결과: theme-<테마>-<페이지>.png

const THEMES = ['light', 'dark', 'sage', 'coral', 'midnight', 'linen']
const PAGES = [
  ['대시보드', 'dashboard'],
  ['수익 현황', 'income'],
  ['드롭 아이템', 'drop'],
  ['가계부', 'ledger'],
  ['사냥 기록', 'potion'],
  ['활동 달력', 'calendar'],
  ['캐릭터 히스토리', 'history'],
  ['강화 기록', 'enhance']
]

// 가계부 화면은 실제 이번 달을 열므로 실제 시각 기준으로 넣는다 (앱의 가상 시각은 주간 결산에만 쓰인다)
function ledgerEntries(characterId) {
  const now = Date.now()
  const day = (offset) => new Date(now - offset * 86_400_000).toISOString()
  const entry = (id, type, category, amount, offset) => ({
    id: `e2e-theme-${id}`,
    type,
    category,
    amount,
    characterId,
    date: day(offset)
  })
  return [
    entry('i1', 'income', '사냥', 3_2000_0000, 0),
    entry('i2', 'income', '아이템 판매', 12_0000_0000, 1),
    entry('i3', 'income', '주화 판매', 1_5000_0000, 2),
    entry('i4', 'income', '솔 에르다 조각 판매', 4_0000_0000, 3),
    entry('i5', 'income', '메이플포인트 환전', 2_5000_0000, 3),
    entry('i6', 'income', '레이드 보상', 2_0000_0000, 4),
    entry('i7', 'income', '이벤트 상자', 1_2000_0000, 4),
    entry('i8', 'income', '기타', 8000_0000, 4),
    entry('e1', 'expense', '스타포스 강화', 9_0000_0000, 0),
    entry('e2', 'expense', '잠재능력 재설정', 4_5000_0000, 1),
    entry('e3', 'expense', '어빌리티 재설정', 1_2000_0000, 2),
    entry('e4', 'expense', '주문서 강화', 1_6000_0000, 2),
    entry('e5', 'expense', '아이템 구매', 2_0000_0000, 3),
    entry('e6', 'expense', '심볼 업그레이드', 1_4000_0000, 3),
    entry('e7', 'expense', '스킬코어 강화', 1_0000_0000, 4),
    entry('e8', 'expense', '메이플포인트 환전', 1_8000_0000, 4),
    entry('e9', 'expense', '코인샵', 9000_0000, 5),
    entry('e10', 'expense', '펫 먹이', 7000_0000, 5),
    entry('e11', 'expense', '기타', 5000_0000, 5)
  ]
}

async function reloadApp(h) {
  // 결과를 먼저 돌려준 뒤 다시 불러온다 (그 자리에서 reload하면 응답 전에 페이지가 사라진다)
  await h.evaluate('setTimeout(() => location.reload(), 50); true')
  await h.sleep(1200)
  await h.waitFor('nav after reload', () =>
    h.evaluate(`!!window.storeApi && !!document.querySelector('nav button[aria-label="대시보드"]')`)
  )
  await h.sleep(800)
}

module.exports = async function themeAudit(h) {
  const main = h.findWindow(/index\.html$/)
  const original = main.getSize()
  main.setSize(1280, 900)
  const characters = await h.getCharacters()
  await h.evaluate(
    `window.storeApi.setLedgerEntries(${JSON.stringify(ledgerEntries(characters[0].id))})`
  )
  // 만든 카테고리 (도넛 색이 기본 카테고리와 겹치지 않는지 보려고)
  await h.evaluate(
    `window.storeApi.patchSettings(${JSON.stringify({ ledgerCategories: { income: ['레이드 보상', '이벤트 상자'], expense: ['코인샵', '펫 먹이'] } })})`
  )
  for (const theme of THEMES) {
    await h.evaluate(`localStorage.setItem('theme', ${JSON.stringify(theme)}); true`)
    await reloadApp(h)
    const applied = await h.evaluate(`document.documentElement.dataset.theme`)
    h.check(`TA ${theme} 테마 적용`, applied === theme, applied)
    for (const [label, key] of PAGES) {
      await h.evaluate(
        `document.querySelector('nav button[aria-label=${JSON.stringify(label)}]').click()`
      )
      await h.sleep(1000)
      await h.shot(`theme-${theme}-${key}`)
    }
  }
  await h.evaluate(`localStorage.removeItem('theme'); true`)
  main.setSize(original[0], original[1])
}
