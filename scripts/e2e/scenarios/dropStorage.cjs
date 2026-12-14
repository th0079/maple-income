// 드롭 보관함 시나리오: 보관함 등록(수익 제외) → 보관함 팝업 → 판매(이번 주 수익) / 사용(획득 기록만).
// 가상 시각이 멈춰 있어 기록 시각은 모두 VIRTUAL_NOW다. 이번 주차는 2026-10-08.

// 드롭 보관함은 기록 보기의 `드롭 보관함` 탭 안에 있다 (이름은 예전 팝업 시절 그대로)
const STORAGE_DIALOG = 'section[aria-label="드롭 보관함"]'
const SALE_DIALOG = '[role="dialog"][aria-label="아이템 판매 등록"]'
const USE_DIALOG = '[role="dialog"][aria-label="아이템 사용"]'
const CURRENT_WEEK = '2026-10-08'
const SETTLED_WEEK = '2026-10-01'

module.exports = async function dropStorage(h) {
  const f = h.fixtures
  const [belt] = f.DROP_ITEMS
  const getStorage = () => h.evaluate('window.storeApi.getDropStorage()')
  const getRecords = () => h.evaluate('window.storeApi.getDropRecords()')
  const exists = (selector) => h.evaluate(`!!document.querySelector(${JSON.stringify(selector)})`)
  // 오른쪽 아래 완료 알림: 문구와 화면 오른쪽 아래에 붙어 있는지
  const successToast = (text) =>
    h.evaluate(`(() => {
      const toast = [...document.querySelectorAll('[role="status"]')].find((el) => el.textContent.includes(${JSON.stringify(text)}))
      if (!toast) return null
      const rect = toast.getBoundingClientRect()
      return { text: toast.textContent.trim(), rightGap: Math.round(innerWidth - rect.right), bottomGap: Math.round(innerHeight - rect.bottom) }
    })()`)
  const toastAtBottomRight = (toast) =>
    toast !== null && toast.rightGap <= 40 && toast.bottomGap <= 40

  /** 기록 보기 탭을 누른다 (탭 글자는 `이름 + 개수`) */
  const clickTab = (name) =>
    h.evaluate(`(() => {
      const tab = [...document.querySelectorAll('[role="tab"]')].find((el) => el.textContent.startsWith(${JSON.stringify(name)}))
      if (!tab) return false
      tab.click()
      return true
    })()`)

  /** 통계 카드의 [보관 중 N개]와 탭의 개수가 맞고, `드롭 보관함` 탭을 누르면 보관함이 보인다 */
  async function openStorage(label) {
    const count = (await getStorage()).length
    const counts = await h.evaluate(`(() => ({
      badge: [...document.querySelectorAll('button')].find((b) => b.textContent.trim().startsWith('보관 중'))?.textContent.trim() ?? null,
      tab: [...document.querySelectorAll('[role="tab"]')].find((el) => el.textContent.startsWith('드롭 보관함'))?.textContent ?? null
    }))()`)
    h.check(
      `${label} 통계 카드·탭에 보관 개수 표시`,
      counts.badge === `보관 중 ${count}개` && counts.tab === `드롭 보관함${count}`,
      counts
    )
    h.check(`${label} [드롭 보관함] 탭 클릭`, await clickTab('드롭 보관함'))
    await h.waitFor('storage tab', () => exists(STORAGE_DIALOG))
  }

  async function selectFirstStorageItem() {
    return h.evaluate(`(() => {
      const button = document.querySelector('${STORAGE_DIALOG} button[aria-pressed]')
      if (!button) return false
      button.click()
      return true
    })()`)
  }

  async function closeStorage() {
    await clickTab('수익 내역')
    await h.waitFor('storage tab closed', async () => !(await exists(STORAGE_DIALOG)))
  }

  // ── 드롭 아이템 페이지로 이동 ────────────────────────────────────────────
  h.check(
    'S0 드롭 아이템 페이지로 이동',
    await h.evaluate(`(() => {
      const nav = document.querySelector('button[aria-label="드롭 아이템"]')
      if (!nav) return false
      nav.click()
      return true
    })()`)
  )
  await h.waitFor('drop page', () =>
    h.evaluate(
      `[...document.querySelectorAll('button')].some((b) => b.textContent.trim() === '보관함 등록')`
    )
  )

  // ── 1. 보관함 등록: 드롭 기록에는 획득으로 남고 수익에는 넣지 않는다 ─────────────
  // 등록 폼의 드롭 아이템은 처음에 비어 있으므로 먼저 고른다
  h.check(
    'S1-0 드롭 아이템은 처음에 비어 있어 [보관함 등록]이 꺼져 있다',
    await h.evaluate(
      `[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === '보관함 등록')?.disabled === true`
    )
  )
  const beltOption = `[data-drop-item-option=${JSON.stringify(belt.name)}]`
  await h.evaluate(`document.querySelector('[data-drop-item-trigger]').click()`)
  await h.waitFor('drop item option', () =>
    h.evaluate(`!!document.querySelector(${JSON.stringify(beltOption)})`)
  )
  h.check(
    'S1-1 드롭 아이템 고르기',
    await h.evaluate(`(() => {
      const option = document.querySelector(${JSON.stringify(beltOption)})
      if (!option) return false
      option.click()
      return true
    })()`)
  )
  // 메모를 적고 보관함에 넣는다 (보관함 격자에 메모가 보여야 한다)
  await h.evaluate(`(() => {
    const input = document.querySelector('input[aria-label="드롭 메모"]')
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    setter.call(input, '강화용 보관')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })()`)
  h.check('S1 [보관함 등록] 클릭', await h.clickButtonExact('보관함 등록'))
  const stored = await h.waitFor('storage has 1', async () => {
    const storage = await getStorage()
    return storage.length === 1 ? storage : null
  })
  const storageToast = await h
    .waitFor('storage toast', () => successToast('보관함 등록'), 2000)
    .catch(() => null)
  h.check(
    'S1b 보관함 등록하면 오른쪽 아래에 완료 알림',
    toastAtBottomRight(storageToast) && storageToast.text.includes(`${belt.name} 보관함 등록`),
    storageToast
  )
  const acquired = (await getRecords()).filter((record) => record.storage === 'acquired')
  h.check(
    'S2 드롭 기록에 수익 0인 보관함 획득 기록이 남고 보관함과 이어진다',
    acquired.length === 1 &&
      acquired[0].snapshotPrice === 0 &&
      acquired[0].dropItemId === belt.id &&
      acquired[0].weekKey === CURRENT_WEEK &&
      stored[0].acquisitionRecordId === acquired[0].id,
    acquired[0]
  )
  const incomeRowNames = () =>
    h.evaluate(
      `[...document.querySelectorAll('section:not([aria-label]) li p[title]')].map((el) => el.title)`
    )
  const recordsTabText = () =>
    h.evaluate(
      `[...document.querySelectorAll('[role="tab"]')].find((el) => el.textContent.startsWith('수익 내역'))?.textContent ?? null`
    )
  h.check(
    'S3 보관함 등록 기록은 수익 내역에 보이지 않는다',
    (await incomeRowNames()).length === 0 && (await recordsTabText()) === '수익 내역0',
    { rows: await incomeRowNames(), tab: await recordsTabText() }
  )
  await h.shot('S1-registered')

  // ── 2. 보관함 팝업 → 판매 ──────────────────────────────────────────────
  await openStorage('S4')
  h.check(
    'S5 보관함 격자에 아이템 이름·캐릭터·획득 날짜와 시각·메모',
    await h.evaluate(`(() => {
    const text = document.querySelector('${STORAGE_DIALOG}').innerText
    return text.includes(${JSON.stringify(belt.name)}) && text.includes(${JSON.stringify(f.NAMES.full)}) && /\\d{2}:\\d{2} 획득/.test(text) && text.includes('강화용 보관')
  })()`)
  )
  h.check('S6 아이템 클릭', await selectFirstStorageItem())

  // ── 2-0. 보관함에서 메모 수정: 이어진 드롭 기록 메모도 함께 바뀐다 ──────────────────
  h.check('S6a 보관함 카드 [메모] 클릭', await h.clickButtonExact('메모', STORAGE_DIALOG))
  await h.waitFor('storage memo editor', () => exists('input[aria-label="보관함 메모"]'))
  await h.evaluate(`(() => {
    const input = document.querySelector('input[aria-label="보관함 메모"]')
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    setter.call(input, '바꾼 메모')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })()`)
  h.check('S6b 메모 [저장] 클릭', await h.clickButtonExact('저장', STORAGE_DIALOG))
  const memoSynced = await h.waitFor('memo synced', async () => {
    const [record] = await getRecords()
    const [entry] = await getStorage()
    return record?.memo === '바꾼 메모' && entry?.memo === '바꾼 메모' ? { record, entry } : null
  })
  h.check(
    'S6c 보관함 메모를 바꾸면 드롭 기록 메모도 함께 바뀐다 (기록·연결 그대로)',
    memoSynced.record.id === acquired[0].id &&
      memoSynced.entry.acquisitionRecordId === acquired[0].id &&
      memoSynced.record.storage === 'acquired' &&
      (await h.evaluate(
        `document.querySelector('${STORAGE_DIALOG}').innerText.includes('바꾼 메모')`
      )),
    memoSynced
  )
  await h.shot('S2-storage-selected', { keepPopup: true })
  h.check('S7 [판매] 클릭', await h.clickButtonExact('판매', STORAGE_DIALOG))
  await h.waitFor('sale dialog', () => exists(SALE_DIALOG))
  const prefilled = await h.evaluate(
    `document.querySelector('${SALE_DIALOG} input[inputmode="numeric"]').value`
  )
  h.check(
    'S8 판매 금액에 지금 시세가 미리 채워진다',
    prefilled.replace(/[^0-9]/g, '') === String(belt.price),
    prefilled
  )
  // 판매 금액을 21억으로 바꾼다 (React 제어 입력이라 값 설정 후 input 이벤트를 보낸다)
  await h.evaluate(`(() => {
    const input = document.querySelector('${SALE_DIALOG} input[inputmode="numeric"]')
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    setter.call(input, '2100000000')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })()`)
  h.check(
    'S8b [판매 금액을 현재 시세로 등록] 체크박스가 기본으로 켜져 있다',
    await h.evaluate(`(() => {
      const text = document.querySelector('${SALE_DIALOG}').innerText
      return text.includes('판매 금액을 현재 시세로 등록')
    })()`)
  )
  await h.shot('S3-sale-dialog', { keepPopup: true })
  h.check('S9 [판매 등록] 클릭', await h.clickButtonExact('판매 등록', SALE_DIALOG))
  // 수익 내역으로 넘어오면 방금 판매한 줄이 새 줄로 미끄러져 들어온다 (새 줄 표시는 잠깐만 남는다)
  const saleRowAnimated = await h
    .waitFor(
      'sale row enter',
      () =>
        h.evaluate(
          `!!document.querySelector('section:not([aria-label]) li.animate-row-enter p[title=${JSON.stringify(belt.name)}]')`
        ),
      1000
    )
    .catch(() => false)
  h.check('S9b 판매한 줄이 수익 내역에 미끄러져 들어온다', saleRowAnimated)
  const saleToast = await h
    .waitFor('sale toast', () => successToast('판매 등록'), 2000)
    .catch(() => null)
  h.check(
    'S9c 판매 등록하면 오른쪽 아래에 완료 알림 (1인 실수령액)',
    toastAtBottomRight(saleToast) && saleToast.text.includes(`${belt.name} 판매 등록 · 19.95억`),
    saleToast
  )
  const sold = await h.waitFor('sold record', async () => {
    const record = (await getRecords()).find((candidate) => candidate.storage === 'sold')
    return record && (await getStorage()).length === 0 ? record : null
  })
  h.check(
    'S10 보관함 등록 기록이 그대로 판매 기록이 되어 수수료 5%를 뗀 19.95억으로 남는다',
    sold.id === acquired[0].id &&
      (await getRecords()).length === 1 &&
      sold.weekKey === CURRENT_WEEK &&
      sold.snapshotPrice === 1_995_000_000 &&
      sold.salePrice === 2_100_000_000 &&
      sold.recordedAt === f.VIRTUAL_NOW,
    { weekKey: sold.weekKey, snapshotPrice: sold.snapshotPrice }
  )
  const pricedItem = (await h.evaluate('window.storeApi.getDropItems()')).find(
    (item) => item.id === belt.id
  )
  h.check(
    'S10b 판매 금액이 지금 시세로 반영된다',
    pricedItem?.price === 2_100_000_000,
    pricedItem?.price
  )
  const afterSale = await h.waitFor('records tab after sale', async () => {
    const tab = await h.evaluate(
      `[...document.querySelectorAll('[role="tab"]')].find((el) => el.getAttribute('aria-selected') === 'true')?.textContent ?? null`
    )
    return tab?.startsWith('수익 내역') ? { tab, rows: await incomeRowNames() } : null
  })
  h.check(
    'S10f 판매를 등록하면 수익 내역 탭으로 넘어가 판매 기록이 보인다',
    afterSale.rows.length === 1 && afterSale.rows[0] === belt.name,
    afterSale
  )
  h.check(
    'S10g 수익 내역 줄에 등록 날짜·시각이 보인다',
    await h.evaluate(
      `[...document.querySelectorAll('span[title="등록 시각"]')].some((el) => /^\\d+\\/\\d+ \\(.\\) \\d{2}:\\d{2}$/.test(el.textContent.trim()))`
    )
  )
  await closeStorage()

  // ── 2-1. 판매 기록 수정: 그 자리에서 판매 금액을 고친다 ─────────────────────
  h.check(
    'S10c 판매 기록 행의 [수정] 클릭',
    await h.evaluate(`(() => {
      const row = [...document.querySelectorAll('li')].find((li) => li.innerText.includes('보관함 판매'))
      const button = row && row.querySelector('button[aria-label="드롭 아이템 수정"]')
      if (!button) return false
      button.click()
      return true
    })()`)
  )
  await h.waitFor('sale edit modal', () =>
    h.evaluate(`document.body.innerText.includes('판매 기록 수정')`)
  )
  await h.evaluate(`(() => {
    const input = [...document.querySelectorAll('input[placeholder="판매 금액"]')].find((el) =>
      el.closest('.fixed')
    )
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    setter.call(input, '2200000000')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })()`)
  await h.shot('S3b-sale-edit', { keepPopup: true })
  h.check('S10d 수정 [저장] 클릭', await h.clickButtonExact('저장', '.fixed'))
  const edited = await h.waitFor('sale edited', async () => {
    const records = await getRecords()
    return records.length === 1 && records[0].snapshotPrice === 2_090_000_000 ? records[0] : null
  })
  h.check(
    'S10e 판매 기록이 같은 기록 그대로 22억(수수료 뒤 20.9억)으로 바뀐다',
    edited.id === sold.id && edited.storage === 'sold' && edited.salePrice === 2_200_000_000,
    { id: edited.id === sold.id, snapshotPrice: edited.snapshotPrice }
  )

  // ── 3. 다시 넣고 사용 처리: 획득 기록만 남는다 ────────────────────────────────
  h.check('S11 [보관함 등록] 다시 클릭', await h.clickButtonExact('보관함 등록'))
  await h.waitFor('storage has 1 again', async () => (await getStorage()).length === 1)
  await openStorage('S12')
  h.check('S13 아이템 클릭', await selectFirstStorageItem())
  h.check('S14 [사용] 클릭', await h.clickButtonExact('사용', STORAGE_DIALOG))
  await h.waitFor('use dialog', () => exists(USE_DIALOG))
  h.check('S15 사용 확인 [사용] 클릭', await h.clickButtonExact('사용', USE_DIALOG))
  await h.waitFor('storage empty', async () => (await getStorage()).length === 0)
  const finalRecords = await getRecords()
  h.check(
    'S16 사용하면 그 획득 기록이 `사용`(수익 0)으로 바뀌고 판매 기록 1개와 함께 남는다',
    finalRecords.filter((record) => record.storage === 'used').length === 1 &&
      finalRecords.filter((record) => record.storage === 'acquired').length === 0 &&
      finalRecords.filter((record) => record.storage === 'sold').length === 1,
    finalRecords.map((record) => record.storage ?? 'normal')
  )
  // 이번 주 드롭 수익 = 판매 19억뿐 (획득 기록은 수익 아님)
  const weekIncome = finalRecords
    .filter((record) => record.weekKey === CURRENT_WEEK && record.storage === 'sold')
    .reduce(
      (sum, record) =>
        sum +
        Math.floor(record.snapshotPrice / Math.max(1, record.partySize ?? 1)) * record.quantity,
      0
    )
  h.check('S17 이번 주 드롭 수익은 판매 금액만', weekIncome === 2_090_000_000, weekIncome)
  await closeStorage()
  const rowsAfterUse = await incomeRowNames()
  h.check(
    'S17b 사용한 기록은 수익 내역에 보이지 않고 판매 기록만 남는다',
    rowsAfterUse.length === 1 &&
      !(await h.evaluate(
        `[...document.querySelectorAll('span')].some((el) => /^사용함 · .+/.test(el.textContent.trim()))`
      )),
    rowsAfterUse
  )
  // ── 3-1. 획득 내역 [사용]: 사용한 보관함 아이템만 보이고, 되돌리면 드롭 보관함으로 돌아간다 ─────────
  h.check('S17c [획득 내역] 탭 클릭', await clickTab('획득 내역'))
  await h.waitFor('acquisition filter', () => exists('[aria-label="획득 내역 거르기"]'))
  h.check(
    'S17c-1 [사용] 거르기 클릭',
    await h.clickButtonExact('사용', '[aria-label="획득 내역 거르기"]')
  )
  await h.sleep(200)
  const usedRows = () =>
    h.evaluate(
      `[...document.querySelectorAll('section[aria-label="획득 내역"] li')].map((li) => li.querySelector('p')?.textContent.trim())`
    )
  const usedBefore = await usedRows()
  h.check(
    'S17d [사용]으로 거르면 사용한 아이템만 보인다 (수익 0)',
    usedBefore.length === 1 && usedBefore[0] === '몽환의 벨트',
    usedBefore
  )
  h.check(
    'S17e [보관함으로 되돌리기] 클릭',
    await h.evaluate(`(() => {
      const button = document.querySelector(
        'section[aria-label="획득 내역"] button[aria-label="보관함으로 되돌리기"]'
      )
      if (!button) return false
      button.click()
      return true
    })()`)
  )
  const RESTORE_DIALOG = '[role="dialog"][aria-label="보관함으로 되돌리기"]'
  await h.waitFor('restore dialog', () => exists(RESTORE_DIALOG))
  h.check('S17e-1 [되돌리기] 확인', await h.clickButtonExact('되돌리기', RESTORE_DIALOG))
  await h.waitFor('storage back after restore', async () => (await getStorage()).length === 1)
  await h.shot('S17k-used-tab')
  const restored = await getRecords()
  h.check(
    'S17f 되돌리면 드롭 기록이 다시 보관함 획득이 되고 [사용] 목록에서 빠진다',
    restored.filter((record) => record.storage === 'acquired').length === 1 &&
      restored.filter((record) => record.storage === 'used').length === 0 &&
      (await usedRows()).length === 0,
    restored.map((record) => record.storage ?? 'normal')
  )
  await h.clickButtonExact('전체', '[aria-label="획득 내역 거르기"]')
  // 뒤 시나리오의 보관함 상태를 맞추려고 다시 사용 처리한다
  await openStorage('S17g')
  h.check('S17h 아이템 클릭', await selectFirstStorageItem())
  h.check('S17i [사용] 클릭', await h.clickButtonExact('사용', STORAGE_DIALOG))
  await h.waitFor('use dialog 2', () => exists(USE_DIALOG))
  h.check('S17j 사용 확인 [사용] 클릭', await h.clickButtonExact('사용', USE_DIALOG))
  await h.waitFor('storage empty again', async () => (await getStorage()).length === 0)
  await closeStorage()
  await h.shot('S5-drop-list', { scrollToText: '보관함 판매' })

  // ── 4. 지난 결산 주에 넣은 아이템을 이번 주에 판매: 지난주 기록은 `판매됨`으로 남고 수익은 이번 주 ─────
  const selectRecordWeek = (weekKey) =>
    h.evaluate(`(() => {
      const select = [...document.querySelectorAll('select')].find((el) =>
        [...el.options].some((option) => option.value === ${JSON.stringify(SETTLED_WEEK)})
      )
      if (!select) return false
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set
      setter.call(select, ${JSON.stringify(weekKey)})
      select.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
  const settledDropItems = async () =>
    (await h.evaluate('window.storeApi.getIncomeHistory()')).find(
      (record) => record.weekKey === SETTLED_WEEK
    )?.dropItems ?? []

  h.check('S18 기록할 주차를 지난 결산 주(10/1)로 변경', await selectRecordWeek(SETTLED_WEEK))
  await h.sleep(300)
  h.check('S19 [보관함 등록] 클릭 (지난 결산 주)', await h.clickButtonExact('보관함 등록'))
  await h.waitFor('settled acquisition', async () =>
    (await settledDropItems()).some((item) => item.storage === 'acquired')
  )
  await openStorage('S20')
  h.check('S21 아이템 클릭', await selectFirstStorageItem())
  h.check('S22 [판매] 클릭', await h.clickButtonExact('판매', STORAGE_DIALOG))
  await h.waitFor('sale dialog 2', () => exists(SALE_DIALOG))
  // 정렬 확인에 두 판매 금액이 달라야 하므로 10억에 판다
  await h.evaluate(`(() => {
    const input = document.querySelector('${SALE_DIALOG} input[inputmode="numeric"]')
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    setter.call(input, '1000000000')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })()`)
  h.check('S23 [판매 등록] 클릭', await h.clickButtonExact('판매 등록', SALE_DIALOG))
  await h.waitFor('past sale', async () =>
    (await getRecords()).some((record) => record.storage === 'pastSale')
  )
  await closeStorage()
  const settledItems = await settledDropItems()
  const settledStorage = settledItems.filter((item) => item.storage)
  h.check(
    'S24 지난주 기록은 지워지지 않고 `판매됨`(수익 0, 판매일 연결)으로 바뀐다',
    settledStorage.length === 1 &&
      settledStorage[0].storage === 'soldLater' &&
      settledStorage[0].quantity === 1 &&
      settledStorage[0].totalPrice === 0 &&
      settledStorage[0].storageLinkedAt === f.VIRTUAL_NOW,
    settledStorage
  )
  const pastSale = (await getRecords()).find((record) => record.storage === 'pastSale')
  h.check(
    'S25 판매 수익은 이번 주 판매 기록에 들어가고 획득일이 연결된다',
    pastSale.weekKey === CURRENT_WEEK &&
      pastSale.snapshotPrice > 0 &&
      Boolean(pastSale.storageLinkedAt),
    { weekKey: pastSale.weekKey, linked: pastSale.storageLinkedAt }
  )
  h.check(
    'S26 지난주 수익 내역에는 `판매됨`(수익 0) 기록이 보이지 않는다',
    await h.evaluate(
      `![...document.querySelectorAll('span')].some((el) => /^판매됨/.test(el.textContent.trim()) || el.textContent.trim() === '판매 주 반영')`
    )
  )
  await h.shot('S6-settled-week-sold-later')
  // 그 주 획득 내역에서는 나중에 판 아이템에 판매한 주의 수익(10억 판매, 수수료 5% → 9.5억)이 보인다
  h.check('S26a 지난주 [획득 내역] 탭 클릭', await clickTab('획득 내역'))
  await h.waitFor('settled acquisition tab', () => exists('section[aria-label="획득 내역"]'))
  const soldLaterRow = await h.evaluate(`(() => {
    const row = [...document.querySelectorAll('section[aria-label="획득 내역"] li')].find((li) =>
      /^판매됨/.test(li.querySelector('p[title]')?.nextElementSibling?.textContent.trim() ?? '')
    )
    return row ? row.querySelector('.text-right')?.textContent.trim() ?? null : null
  })()`)
  h.check(
    'S26b 나중에 판 아이템은 [판매 주 반영] 대신 판매 수익 +9.5억',
    soldLaterRow === '+9.5억',
    soldLaterRow
  )
  await clickTab('수익 내역')
  await selectRecordWeek(CURRENT_WEEK)
  await h.sleep(400)
  h.check(
    'S27 이번 주 목록에 [보관함 판매 · 획득일] 표시',
    await h
      .waitFor(
        'past sale badge',
        () =>
          h.evaluate(
            `[...document.querySelectorAll('span')].some((el) => /^보관함 판매 · .+ 획득$/.test(el.textContent.trim()))`
          ),
        5000
      )
      .catch(() => false)
  )
  await h.shot('S7-current-week-past-sale', { scrollToText: '보관함 판매' })

  // ── 4-0. 획득 내역: 이번 주에 얻은 것은 판매·사용 상태로 남고, 지난주에 얻어 판 것은 넣지 않는다 ─────
  h.check('S27g [획득 내역] 탭 클릭', await clickTab('획득 내역'))
  await h.waitFor('acquisition tab', () => exists('section[aria-label="획득 내역"]'))
  const currentAcquisitions =
    await h.evaluate(`[...document.querySelectorAll('section[aria-label="획득 내역"] li')].map((li) => ({
      name: li.querySelector('p[title]')?.title,
      status: li.querySelector('p[title]')?.nextElementSibling?.textContent.trim()
    }))`)
  h.check(
    'S27h 이번 주 획득 내역은 [보관함 판매]·[사용] 두 건 (지난주에 얻어 판 기록은 빠진다)',
    currentAcquisitions.length === 2 &&
      currentAcquisitions
        .map((row) => row.status)
        .sort()
        .join() === ['보관함 판매', '사용'].sort().join(),
    currentAcquisitions
  )
  await clickTab('수익 내역')
  await h.sleep(200)

  // ── 4-1. 드롭 목록 정렬: 높은 금액순 ↔ 낮은 순, 고른 정렬은 기억한다 ──────────────
  // 첫 캐릭터 묶음의 행 금액(보관·판매 주 반영 등 금액이 아닌 행은 0)을 위에서부터 읽는다
  const rowAmounts = () =>
    h.evaluate(`(() => {
      const units = { 조: 1e12, 억: 1e8, 만: 1e4 }
      const list = document.querySelector('section ul')
      if (!list) return null
      return [...list.children].map((row) => {
        // 금액 칸의 첫 줄(실수령액)만 읽는다 (둘째 줄은 경매장 판매가)
        const cell = row.querySelector('.text-right')
        const text = (cell?.firstElementChild ?? cell)?.textContent ?? ''
        let sum = 0
        for (const [, num, unit] of text.matchAll(/([0-9][0-9.,]*)(조|억|만)?/g)) {
          sum += Number(num.replace(/,/g, '')) * (units[unit] ?? 1)
        }
        return sum
      })
    })()`)
  const isSorted = (values, asc) =>
    values.every((value, i) => i === 0 || (asc ? values[i - 1] <= value : values[i - 1] >= value))
  // 정렬은 선택 상자다: 글자가 같은 항목을 골라 change 이벤트를 보낸다
  const clickSort = (label) =>
    h.evaluate(`(() => {
      const select = document.querySelector('select[aria-label="드롭 목록 정렬"]')
      const option = select && [...select.options].find((o) => o.textContent.trim() === ${JSON.stringify(label)})
      if (!option) return false
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set
      setter.call(select, option.value)
      select.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
  h.check('S27a [낮은 금액순] 클릭', await clickSort('낮은 금액순'))
  await h.sleep(200)
  const ascAmounts = await rowAmounts()
  h.check(
    'S27b 낮은 금액순이면 행 금액이 작은 것부터',
    ascAmounts?.length > 1 && isSorted(ascAmounts, true) && ascAmounts[0] < ascAmounts.at(-1),
    ascAmounts
  )
  h.check('S27c [높은 금액순] 클릭', await clickSort('높은 금액순'))
  await h.sleep(200)
  const descAmounts = await rowAmounts()
  h.check(
    'S27d 높은 금액순이면 행 금액이 큰 것부터',
    isSorted(descAmounts, false) && descAmounts[0] > descAmounts.at(-1),
    descAmounts
  )
  h.check('S27e [최신순] 클릭', await clickSort('최신순'))
  h.check(
    'S27f 고른 정렬을 기억한다',
    (await h.evaluate(`localStorage.getItem('dropList.sort')`)) === 'recent'
  )
  await h.shot('S7b-sorted-recent', { scrollToText: '보관함 판매' })
  await clickSort('높은 금액순')

  // ── 5. 수익 현황: 이번 주 드롭 아이템별 목록에 보관 아이템은 금액 대신 `보관` ──────────────
  h.check(
    'S28 수익 현황 페이지로 이동',
    await h.evaluate(`(() => {
      const nav = document.querySelector('button[aria-label="수익 현황"]')
      if (!nav) return false
      nav.click()
      return true
    })()`)
  )
  await h.waitFor('income page', () =>
    h.evaluate(
      `[...document.querySelectorAll('p')].some((p) => p.textContent.trim().startsWith('드롭 아이템'))`
    )
  )
  h.check(
    'S29 드롭 아이템 카드를 눌러 아이템별 목록 열기',
    await h.evaluate(`(() => {
      const label = [...document.querySelectorAll('p')].find((p) => p.textContent.trim().startsWith('드롭 아이템'))
      const card = label && label.closest('.cursor-pointer')
      if (!card) return false
      card.click()
      return true
    })()`)
  )
  const incomeLabel = await h
    .waitFor(
      'used label on income page',
      () =>
        h.evaluate(`(() => {
          const heading = [...document.querySelectorAll('p')].find((p) => p.textContent.trim() === '아이템별')
          const list = heading && heading.parentElement
          if (!list) return null
          const texts = [...list.querySelectorAll('span')].map((el) => el.textContent.trim())
          return texts.includes('사용') ? texts : null
        })()`),
      8000
    )
    .catch(() => null)
  h.check(
    'S30 수익 현황 아이템별 목록에 보관함에서 사용한 아이템은 금액 대신 `사용`으로 표시',
    Boolean(incomeLabel),
    incomeLabel
  )
  await h.shot('S8-income-page-stored', { scrollToText: '아이템별' })
}
