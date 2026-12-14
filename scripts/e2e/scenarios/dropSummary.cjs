// 드롭 아이템 화면 배치·아이템 요약 시나리오: 등록 폼 아래에 보기 전환·정렬 바와 요약 줄이 오고,
// 목록 아래 아이템 요약표가 고른 기간의 아이템 종류별로 묶이며, 줄을 누르면 목록을 그 아이템만 보이게 거른다.
// 여러 아이템·주차가 필요해 드롭 데이터를 새로 넣고 화면을 다시 불러온다 (이전 시나리오의 드롭 데이터는 덮어쓴다).

const CURRENT_WEEK = '2026-10-08'
const SUMMARY = 'section[aria-label="아이템 요약"]'
const VIEW_TABS = '[role="group"][aria-label="드롭 기록 보기"]'

function kstPlusDays(weekKey, days) {
  const date = new Date(`${weekKey}T00:00:00+09:00`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString()
}

function buildData(f) {
  const C1 = 'e2e-character-1'
  const C2 = 'e2e-character-2'
  const items = [
    { id: 'belt', name: '몽환의 벨트', price: 20_0000_0000 },
    { id: 'eye', name: '마력이 깃든 안대', price: 45_0000_0000 },
    { id: 'mark', name: '루즈 컨트롤 머신 마크', price: 30_0000_0000 },
    { id: 'ring', name: '거대한 공포', price: 60_0000_0000 },
    { id: 'book', name: '저주받은 적의 마도서', price: 12_0000_0000 }
  ]
  const settled = (weekKey, dropItems) => ({
    id: weekKey,
    weekKey,
    weekEnd: kstPlusDays(weekKey, 7),
    crystalIncome: 0,
    dropIncome: dropItems.reduce((sum, item) => sum + item.totalPrice, 0),
    characterIncomes: [],
    dropItems
  })
  const history = [
    settled('2026-10-01', [
      {
        dropItemId: 'ring',
        dropItemName: '거대한 공포',
        characterId: C1,
        quantity: 1,
        totalPrice: 57_0000_0000,
        partySize: 1,
        recordedAt: kstPlusDays('2026-10-01', 2)
      },
      {
        dropItemId: 'mark',
        dropItemName: '루즈 컨트롤 머신 마크',
        characterId: C2,
        quantity: 2,
        totalPrice: 28_5000_0000,
        partySize: 2,
        recordedAt: kstPlusDays('2026-10-01', 4)
      },
      {
        dropItemId: 'belt',
        dropItemName: '몽환의 벨트',
        characterId: C1,
        quantity: 1,
        totalPrice: 0,
        partySize: 1,
        storage: 'acquired',
        recordedAt: kstPlusDays('2026-10-01', 5)
      }
    ]),
    settled('2026-09-24', [
      {
        dropItemId: 'eye',
        dropItemName: '마력이 깃든 안대',
        characterId: C1,
        quantity: 1,
        totalPrice: 42_7500_0000,
        partySize: 1,
        recordedAt: kstPlusDays('2026-09-24', 1)
      }
    ])
  ]
  const records = [
    {
      id: 'r1',
      characterId: C1,
      dropItemId: 'eye',
      dropItemName: '마력이 깃든 안대',
      quantity: 1,
      snapshotPrice: 42_7500_0000,
      salePrice: 45_0000_0000,
      feeRate: 0.05,
      partySize: 1,
      recordedAt: f.VIRTUAL_NOW,
      weekKey: CURRENT_WEEK
    },
    {
      id: 'r2',
      characterId: C2,
      dropItemId: 'book',
      dropItemName: '저주받은 적의 마도서',
      quantity: 1,
      snapshotPrice: 11_4000_0000,
      partySize: 3,
      recordedAt: f.VIRTUAL_NOW,
      weekKey: CURRENT_WEEK
    }
  ]
  return { items, history, records }
}

module.exports = async function dropSummary(h) {
  const { items, history, records } = buildData(h.fixtures)
  await h.evaluate(`window.storeApi.setDropItems(${JSON.stringify(items)})`)
  await h.evaluate(
    `window.storeApi.setDropState(${JSON.stringify(records)}, ${JSON.stringify(history)}, undefined, [])`
  )
  // 결과를 먼저 돌려준 뒤 다시 불러온다 (그 자리에서 reload하면 응답 전에 페이지가 사라져 영원히 기다릴 수 있다)
  await h.evaluate('setTimeout(() => location.reload(), 50); true')
  await h.sleep(1000)
  await h.waitFor('nav after reload', () =>
    h.evaluate(`!!window.storeApi && !!document.querySelector('button[aria-label="드롭 아이템"]')`)
  )
  await h.evaluate(`document.querySelector('button[aria-label="드롭 아이템"]').click()`)
  await h.waitFor('records tabs', () => h.evaluate(`!!document.querySelector('[role="tablist"]')`))

  const summaryNames = () =>
    h.evaluate(
      `[...document.querySelectorAll('${SUMMARY} li button span[title]')].map((el) => el.title)`
    )
  const summaryHeader = () =>
    h.evaluate(`document.querySelector('${SUMMARY} p:last-of-type').textContent`)
  const listNames = () =>
    h.evaluate(
      `[...document.querySelectorAll('section:not([aria-label]) li p[title]')].filter((el) => el.offsetParent).map((el) => el.title)`
    )
  const chipText = () =>
    h.evaluate(
      `[...document.querySelectorAll('span')].find((el) => el.textContent.endsWith('만 보는 중'))?.textContent ?? null`
    )
  const clickSummary = (name) =>
    h.evaluate(`(() => {
      const label = [...document.querySelectorAll('${SUMMARY} li button span[title]')].find((el) => el.title === ${JSON.stringify(name)})
      if (!label) return false
      label.closest('button').click()
      return true
    })()`)
  const setView = (label) => h.clickButtonExact(label, VIEW_TABS)
  const clickTab = (name) =>
    h.evaluate(`(() => {
      const tab = [...document.querySelectorAll('[role="tab"]')].find((el) => el.textContent.startsWith(${JSON.stringify(name)}))
      if (!tab) return false
      tab.click()
      return true
    })()`)
  const openSummaryTab = async () => {
    await clickTab('아이템 요약')
    await h.waitFor('summary tab', () => h.evaluate(`!!document.querySelector('${SUMMARY}')`))
  }

  // ── 1. 배치: 도구 줄(보기 전환) → 통계 카드 → 등록 폼 → 기록 보기 탭 ───────────────────
  const layout = await h.evaluate(`(() => {
    const top = (el) => el ? el.getBoundingClientRect().top : null
    const byText = (selector, text) => [...document.querySelectorAll(selector)].find((el) => el.textContent.trim() === text)
    return {
      viewTabs: top(document.querySelector('${VIEW_TABS}')),
      stats: top(byText('p', '기간 총 실수령액')),
      form: top(byText('p', '+ 드롭 기록 등록')),
      tabs: top(document.querySelector('[role="tablist"]'))
    }
  })()`)
  h.check(
    'I1 도구 줄 → 통계 카드 → 등록 폼 → 기록 보기 탭 순서',
    layout.viewTabs < layout.stats && layout.stats < layout.form && layout.form < layout.tabs,
    layout
  )

  // ── 1-1. 통계 카드: 이번 주 안대(45억, 수수료 5%) + 마도서(3인, 판매 금액 없음) ──────────
  const statsText = await h.evaluate(`(() => {
    const card = (title) => [...document.querySelectorAll('p')].find((el) => el.textContent.trim() === title)?.closest('.rounded-2xl')?.innerText ?? null
    return { net: card('기간 총 실수령액'), count: card('수익 등록 건수'), top: card('최고 수익 아이템') }
  })()`)
  h.check(
    'I1b 기간 총 실수령액 46.55억 (판매가·수수료는 카드에 넣지 않는다)',
    statsText.net?.includes('46.55억') &&
      !statsText.net.includes('판매가') &&
      !statsText.net.includes('수수료'),
    statsText.net
  )
  h.check(
    'I1c 정산 완료 2건 (신규 드롭 2 · 보관함 판매 0) · 보관 중 0개',
    statsText.count?.includes('2건') &&
      statsText.count.includes('(신규 드롭 2 · 보관함 판매 0)') &&
      statsText.count.includes('보관 중 0개'),
    statsText.count
  )
  h.check(
    'I1d 최고 수익 아이템은 마력이 깃든 안대 42.75억',
    statsText.top?.includes('마력이 깃든 안대') && statsText.top.includes('42.75억'),
    statsText.top
  )
  const eyeRow = await h.evaluate(`(() => {
    const name = [...document.querySelectorAll('section:not([aria-label]) li p[title]')].find((el) => el.title === '마력이 깃든 안대')
    return name ? name.closest('li').innerText : null
  })()`)
  h.check(
    'I1e 수익 내역 줄: +실수령액 · 판매가 · 수수료 5%',
    eyeRow?.includes('+42.75억') && eyeRow.includes('판매가 45억') && eyeRow.includes('수수료 5%'),
    eyeRow
  )
  await h.shot('I-week-overview')

  // ── 1-2. 건별 나열: 캐릭터로 묶지 않고 한 줄씩, 캐릭터 이름을 함께 ─────────────────────
  h.check(
    'I1f [건별 나열] 클릭',
    await h.clickButtonExact('건별 나열', '[role="group"][aria-label="드롭 목록 묶기"]')
  )
  await h.sleep(300)
  const flat = await h.evaluate(`(() => {
    const rows = [...document.querySelectorAll('section:not([aria-label]) > ul > li')]
    return { rows: rows.map((li) => li.innerText.replace(/\\s+/g, ' ')), groupHeaders: document.querySelectorAll('section:not([aria-label]) > button').length }
  })()`)
  h.check(
    'I1g 건별 나열은 묶음 머리 없이 두 줄, 줄마다 캐릭터 이름',
    flat.groupHeaders === 0 &&
      flat.rows.length === 2 &&
      flat.rows.some(
        (row) => row.includes('마력이 깃든 안대') && row.includes(h.fixtures.NAMES.full)
      ) &&
      flat.rows.some((row) => row.includes('저주받은 적의 마도서')),
    flat
  )
  h.check(
    'I1h 고른 묶기 방식을 기억한다',
    (await h.evaluate(`localStorage.getItem('dropList.grouping')`)) === 'flat'
  )
  await h.clickButtonExact('캐릭터별', '[role="group"][aria-label="드롭 목록 묶기"]')
  await h.sleep(200)

  // ── 2. 월간: 아이템 종류별로 한 줄, 합계 큰 순 ─────────────────────────────────
  h.check('I2 [월간] 클릭', await setView('월간'))
  await h.sleep(300)
  await openSummaryTab()
  const monthNames = await summaryNames()
  h.check(
    'I3 월간 요약은 이번 달 아이템 종류별 한 줄, 합계 큰 순 (보관만 있는 벨트는 맨 아래)',
    JSON.stringify(monthNames) ===
      JSON.stringify([
        '거대한 공포',
        '마력이 깃든 안대',
        '루즈 컨트롤 머신 마크',
        '저주받은 적의 마도서',
        '몽환의 벨트'
      ]),
    monthNames
  )
  const monthHeader = await summaryHeader()
  h.check(
    'I4 요약 머리에 실제 종류 수와 획득 개수',
    monthHeader.startsWith('5종 · 6개'),
    monthHeader
  )
  // 줄의 칸(이름 묶음·개수·합계·최근 획득)을 읽는다
  const summaryCells = (name) =>
    h.evaluate(`(() => {
      const label = [...document.querySelectorAll('${SUMMARY} li button span[title]')].find((el) => el.title === ${JSON.stringify(name)})
      return label ? [...label.closest('button').children].map((cell) => cell.textContent.trim()) : null
    })()`)
  const beltCells = await summaryCells('몽환의 벨트')
  h.check(
    'I5 보관만 있는 아이템 줄: [보관 1] · 1개 · 합계 – · 보관한 날짜',
    JSON.stringify(beltCells) === JSON.stringify(['몽환의 벨트보관 1', '1개', '–', '10/6 (화)']),
    beltCells
  )
  const markCells = await summaryCells('루즈 컨트롤 머신 마크')
  h.check(
    'I5b 결산 묶음 2개(2인)는 개수 2개 · 1인 몫 합계',
    JSON.stringify(markCells) ===
      JSON.stringify(['루즈 컨트롤 머신 마크', '2개', '28.5억', '10/5 (월)']),
    markCells
  )
  await h.shot('I-month-summary', { scrollToText: '최근 획득' })

  // ── 2-1. 획득 내역: 보관·판매와 상관없이 이번 달에 얻은 아이템 전부 ─────────────────
  h.check('I5c [획득 내역] 탭 클릭', await clickTab('획득 내역'))
  await h.waitFor('acquisition tab', () =>
    h.evaluate(`!!document.querySelector('section[aria-label="획득 내역"]')`)
  )
  const acquisitionGroups = await h.evaluate(
    `[...document.querySelectorAll('section[aria-label="획득 내역"] > section > button')].map((el) => el.getAttribute('aria-expanded'))`
  )
  h.check(
    'I5c-1 획득 내역도 캐릭터별로 묶고, 월간은 접힌 상태가 기본',
    acquisitionGroups.length > 0 && acquisitionGroups.every((expanded) => expanded === 'false'),
    acquisitionGroups
  )
  h.check(
    'I5c-2 [건별 나열] 클릭',
    await h.clickButtonExact('건별 나열', '[role="group"][aria-label="드롭 목록 묶기"]')
  )
  await h.sleep(300)
  const acquisitions =
    await h.evaluate(`[...document.querySelectorAll('section[aria-label="획득 내역"] li')].map((li) => ({
      name: li.querySelector('p[title]')?.title,
      status: li.querySelector('p[title]')?.nextElementSibling?.textContent.trim()
    }))`)
  h.check(
    'I5d 월간 획득 내역은 6건 (마크 2개 포함), 보관만 한 벨트는 [보관], 나머지는 [수익 등록]',
    acquisitions.length === 6 &&
      acquisitions.filter((row) => row.name === '루즈 컨트롤 머신 마크').length === 2 &&
      acquisitions.find((row) => row.name === '몽환의 벨트')?.status === '보관' &&
      acquisitions.filter((row) => row.status === '수익 등록').length === 5,
    acquisitions
  )
  await h.shot('I-month-acquisitions')
  await h.clickButtonExact('캐릭터별', '[role="group"][aria-label="드롭 목록 묶기"]')
  await h.sleep(200)
  await openSummaryTab()

  // ── 3. 줄을 누르면 목록·요약 줄이 그 아이템만 (월간이라도 펼쳐서) ────────────────────
  h.check('I6 [마력이 깃든 안대] 줄 클릭', await clickSummary('마력이 깃든 안대'))
  await h.sleep(300)
  h.check('I7 목록 위에 거르기 표시', (await chipText()) === '마력이 깃든 안대만 보는 중')
  const filteredMonth = await listNames()
  h.check(
    'I8 목록은 그 아이템만, 월간이라도 펼쳐서 보인다',
    filteredMonth.length === 1 && filteredMonth[0] === '마력이 깃든 안대',
    filteredMonth
  )
  h.check(
    'I9a 줄을 누르면 수익 내역 탭으로 넘어간다',
    await h.evaluate(
      `[...document.querySelectorAll('[role="tab"]')].find((el) => el.getAttribute('aria-selected') === 'true')?.textContent.startsWith('수익 내역')`
    )
  )
  await openSummaryTab()
  h.check(
    'I9 아이템 요약에서 고른 줄이 눌린 상태',
    await h.evaluate(
      `[...document.querySelectorAll('${SUMMARY} li button[aria-pressed="true"]')].map((b) => b.querySelector('span[title]').title).join() === '마력이 깃든 안대'`
    )
  )
  await clickTab('수익 내역')
  await h.sleep(200)
  await h.shot('I-month-filtered', { scrollToText: '마력이 깃든 안대만 보는 중' })

  // ── 4. 기간을 바꿔도 거르기는 유지 ────────────────────────────────────────────
  h.check('I10 [전체] 클릭', await setView('전체'))
  await h.sleep(300)
  const filteredAll = await listNames()
  h.check(
    'I11 전체 기간으로 바꿔도 거르기가 유지되어 안대 2개',
    (await chipText()) === '마력이 깃든 안대만 보는 중' &&
      filteredAll.length === 2 &&
      filteredAll.every((name) => name === '마력이 깃든 안대'),
    filteredAll
  )

  // ── 5. 그 기간에 없는 아이템이면 안내 ──────────────────────────────────────────
  await openSummaryTab()
  h.check('I12 [거대한 공포] 줄 클릭 (전체 기간)', await clickSummary('거대한 공포'))
  h.check('I13 [주간] 클릭 (이번 주)', await setView('주간'))
  await h.sleep(300)
  h.check(
    'I14 이번 주에 없는 아이템을 골라 두면 안내 문구',
    await h.evaluate(
      `document.body.innerText.includes('이 기간에는 거대한 공포 수익 기록이 없습니다.')`
    )
  )

  // ── 6. 해제 ────────────────────────────────────────────────────────────────
  h.check(
    'I15 거르기 해제 버튼 클릭',
    await h.evaluate(`(() => {
      const button = document.querySelector('button[aria-label="아이템 거르기 해제"]')
      if (!button) return false
      button.click()
      return true
    })()`)
  )
  await h.sleep(300)
  const unfiltered = await listNames()
  h.check(
    'I16 해제하면 이번 주 기록이 모두 보인다',
    (await chipText()) === null && unfiltered.length === 2,
    unfiltered
  )
}
