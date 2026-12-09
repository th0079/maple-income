// 월드 보기 시나리오: 월드가 하나면 사이드바에 월드 보기 단추가 없고, 캐릭터 하나를 다른 월드(엘리시움)로 옮기면
// 계정 단추 아래에 월드 보기 단추가 나타난다. 누르면 월드마다 이번 주 실현 수익 소계를 단 목록이 열리고,
// 월드를 고르면 대시보드 캐릭터 카드·결정 한도가 그 월드로 걸러지며 다른 수익 화면에도 이어진다.
// 캐릭터 한 명을 보는 화면에서는 단추가 흐려지고 열리지 않는다. 캐릭터와 가계부를 바꾸므로 마지막에 원래대로 돌려 둔다.

const BUTTON = 'nav button[aria-label^="월드 보기:"]'
const MENU = '[role="menu"][aria-label="월드 보기"]'

module.exports = async function worldFilter(h) {
  const nav = async (label) => {
    await h.evaluate(`document.querySelector('button[aria-label="${label}"]').click()`)
    await h.sleep(300)
  }
  const button = () =>
    h.evaluate(`(() => {
      const el = document.querySelector('${BUTTON}')
      return el ? { label: el.textContent.trim(), disabled: el.getAttribute('aria-disabled') === 'true' } : null
    })()`)
  const menuOpen = () => h.evaluate(`!!document.querySelector('${MENU}')`)
  /** 단추를 눌러 목록을 연다 (이미 열려 있으면 그대로) */
  const openMenu = async () => {
    if (!(await menuOpen())) await h.evaluate(`document.querySelector('${BUTTON}').click()`)
    await h.sleep(200)
  }
  const menuItems = () =>
    h.evaluate(
      `[...document.querySelectorAll('${MENU} [role="menuitemradio"]')].map((b) => ({ text: b.textContent.trim(), title: b.title, checked: b.getAttribute('aria-checked') === 'true' }))`
    )
  const chooseWorld = async (name) => {
    await openMenu()
    return h.evaluate(`(() => {
      const item = [...document.querySelectorAll('${MENU} [role="menuitemradio"]')].find((b) => b.textContent.trim().startsWith(${JSON.stringify(name)}))
      if (!item) return false
      item.click()
      return true
    })()`)
  }
  // 캐릭터 카드마다 자동/수동 전환 스위치가 하나씩 있다
  const cardCount = () => h.evaluate(`document.querySelectorAll('[role="switch"]').length`)
  // 대시보드 첫 카드 제목의 위치 (월드 보기가 화면을 밀어 내리지 않는지 본다)
  const firstCardTop = () =>
    h.evaluate(
      `Math.round([...document.querySelectorAll('p')].find((el) => el.textContent.startsWith('이번 주 예상 수익'))?.getBoundingClientRect().top ?? -1)`
    )

  // ── 0. 월드가 하나면 월드 보기 단추가 없다 ─────────────────────────────────────────────
  await nav('대시보드')
  h.check('W0 월드가 하나면 사이드바에 월드 보기 단추가 없다', (await button()) === null)
  const topWithoutButton = await firstCardTop()

  // ── 1. 캐릭터 하나를 엘리시움으로 옮기고, 그 캐릭터의 이번 주 가계부 수입 1억을 넣는다 ─────
  const original = await h.getCharacters()
  const originalLedger = await h.evaluate('window.storeApi.getLedgerEntries()')
  const timestamps = await h.getResetTimestamps()
  const moved = original[original.length - 1]
  const next = original.map((c) => (c.id === moved.id ? { ...c, worldName: '엘리시움' } : c))
  const ledgerEntry = {
    id: 'e2e-world-ledger',
    type: 'income',
    category: '기타',
    amount: 1_0000_0000,
    characterId: moved.id,
    worldName: '엘리시움',
    date: h.fixtures.VIRTUAL_NOW
  }
  const writeState = async (characters, ledger) => {
    // 앱을 켤 때 넥슨 기본 정보로 새로고침하므로, 응답의 월드도 같이 바꿔 둔다
    h.setBasicWorld(moved.name, characters.find((c) => c.id === moved.id).worldName)
    await h.evaluate(
      `window.storeApi.setCharacters(${JSON.stringify(characters)}, { baseWeeklyReset: ${JSON.stringify(timestamps.lastWeeklyReset)} })`
    )
    await h.evaluate(`window.storeApi.setLedgerEntries(${JSON.stringify(ledger)})`)
    await h.evaluate('setTimeout(() => location.reload(), 50); true')
    await h.sleep(1000)
    await h.waitFor('dashboard after reload', () =>
      h.evaluate(
        `!!window.storeApi && document.querySelectorAll('[role="switch"]').length >= ${characters.length}`
      )
    )
  }
  await writeState(next, [ledgerEntry, ...originalLedger])
  await h.waitFor('world button', async () => (await button()) !== null)

  h.check(
    'W1 계정 단추 아래에 월드 보기 단추 (`전체`), 대시보드는 밀리지 않는다',
    (await button()).label === '전체' && (await firstCardTop()) === topWithoutButton,
    { button: await button(), top: await firstCardTop(), topWithoutButton }
  )
  await openMenu()
  const items = await menuItems()
  h.check(
    'W2 누르면 전체 · 스카니아 · 엘리시움 목록이 열린다 (전체에 체크)',
    items.length === 3 &&
      items[0].text.startsWith('전체') &&
      items[0].checked &&
      items[1].text.startsWith('스카니아') &&
      items[2].text.startsWith('엘리시움'),
    items
  )
  h.check(
    'W3 엘리시움 소계에 이번 주 가계부 수입 1억이 들어가고, 스카니아 소계에는 없다',
    items[2]?.title.includes('가계부 1억') && !items[1]?.title.includes('가계부 1억'),
    { scania: items[1]?.title, elysium: items[2]?.title }
  )
  await h.shot('world-switcher-open')
  h.check('W3a 전체 보기는 모든 캐릭터 카드', (await cardCount()) === original.length, {
    cards: await cardCount()
  })

  // ── 2. 엘리시움을 고르면 목록이 닫히고 그 월드 캐릭터 카드와 결정 한도만 보인다 ─────────────
  await chooseWorld('엘리시움')
  await h.sleep(300)
  const movedVisible = await h.evaluate(
    `[...document.querySelectorAll('body *')].some((el) => el.children.length === 0 && el.textContent.trim() === ${JSON.stringify(moved.name)})`
  )
  h.check(
    'W4 엘리시움을 고르면 카드가 옮긴 캐릭터 하나',
    (await cardCount()) === 1 && movedVisible,
    { cards: await cardCount(), movedVisible }
  )
  h.check(
    'W4a 목록이 닫히고 단추에 지금 보는 월드가 적힌다',
    (await button()).label === '엘리시움' && !(await menuOpen()),
    { button: await button() }
  )
  // 결정 판매 한도는 메이플 ID 단위라 툴팁에 월드 이름 대신 그 월드의 캐릭터가 나온다
  const limitTitles = await h.evaluate(
    `[...document.querySelectorAll('[title*="주간 결정 판매 한도"]')].map((el) => el.title)`
  )
  const otherNames = (await h.getCharacters())
    .map((c) => c.name)
    .filter((name) => name !== moved.name)
  h.check(
    'W5 주간 결정 제한도 엘리시움 캐릭터만',
    limitTitles.length === 1 &&
      limitTitles[0].includes(moved.name) &&
      otherNames.every((name) => !limitTitles[0].includes(name)),
    limitTitles
  )
  await h.shot('world-switcher-elysium')

  // ── 3. 다른 수익 화면에도 이어지고, 캐릭터 한 명을 보는 화면에서는 흐려지고 열리지 않는다 ───
  await nav('수익 현황')
  await openMenu()
  const incomeItems = await menuItems()
  h.check(
    'W6 수익 현황에서도 엘리시움이 골라져 있다',
    incomeItems.find((item) => item.checked)?.text.startsWith('엘리시움') === true,
    incomeItems
  )
  await nav('장비 확인')
  await h.evaluate(`document.querySelector('${BUTTON}').click()`)
  await h.sleep(200)
  h.check(
    'W7 장비 확인 화면에서는 월드 보기 단추가 흐려지고 눌러도 열리지 않는다',
    (await button()).disabled && !(await menuOpen()),
    { button: await button() }
  )

  // ── 4. 전체로 돌아가면 모든 카드가 다시 보인다 ─────────────────────────────────────────
  await nav('대시보드')
  await chooseWorld('전체')
  await h.sleep(300)
  h.check('W8 전체로 돌아가면 모든 캐릭터 카드', (await cardCount()) === original.length, {
    cards: await cardCount()
  })

  await writeState(original, originalLedger)
}
