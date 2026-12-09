// 가계부·사냥 기록 편집 시나리오: 일반 항목과 사냥 연동 항목의 편집·삭제 영역이 같은 모양·같은 폭이고,
// 일반 항목 편집은 가계부 항목 편집 팝업(메모 밖의 내역도 고친다), 사냥 연동 항목 편집은 사냥 기록 편집 팝업을 연다.
// 사냥 기록 화면에서도 같은 편집 팝업이 열린다. 사냥·가계부 기록을 바꾸므로 마지막에 원래대로 돌려 둔다.

const LEDGER_ACTION = 'button[aria-label="내역 편집"]'

module.exports = async function ledgerEdit(h) {
  const nav = async (label) => {
    await h.evaluate(`document.querySelector('button[aria-label="${label}"]').click()`)
    await h.sleep(400)
  }
  const dialogOpen = (title) =>
    h.evaluate(`!!document.querySelector('[role="dialog"][aria-label="${title}"]')`)
  const closeDialog = async () => {
    await h.evaluate(`(() => {
      const dialog = document.querySelector('[role="dialog"]')
      const cancel = dialog && [...dialog.querySelectorAll('button')].find((b) => b.textContent.trim() === '취소')
      if (cancel) cancel.click()
    })()`)
    await h.sleep(200)
  }
  /** 메모로 줄을 찾아 편집·삭제 영역의 폭과 단추 수를 읽고, 원하면 편집을 누른다 */
  const rowActions = (memo, click = false) =>
    h.evaluate(`(() => {
      const label = [...document.querySelectorAll('p')].find((el) => el.textContent.trim() === ${JSON.stringify(memo)})
      const row = label?.closest('div.px-4')
      const edit = row?.querySelector('${LEDGER_ACTION}')
      if (!edit) return null
      const box = edit.parentElement
      const info = { width: Math.round(box.getBoundingClientRect().width), buttons: box.querySelectorAll('button').length }
      if (${click}) edit.click()
      return info
    })()`)

  // ── 0. 이번 주 사냥 기록(가계부 연동)과 일반 가계부 항목을 넣는다 ─────────────────────────
  const characters = await h.getCharacters()
  const characterId = characters[0].id
  const originalSessions = await h.evaluate('window.storeApi.getPotionSessionEntries()')
  const originalLedger = await h.evaluate('window.storeApi.getLedgerEntries()')
  const date = h.fixtures.VIRTUAL_NOW
  const huntingLedger = {
    id: 'e2e-hunt-ledger',
    type: 'income',
    category: '사냥',
    amount: 3_0000_0000,
    description: 'E2E 사냥 메모',
    characterId,
    date
  }
  const session = {
    id: 'e2e-hunt',
    characterId,
    durationMinutes: 60,
    mesoEarned: 3_0000_0000,
    solErdaFragmentCount: 2,
    memo: 'E2E 사냥 메모',
    date,
    ledgerEntryId: huntingLedger.id
  }
  const normalLedger = {
    id: 'e2e-normal-ledger',
    type: 'income',
    category: '아이템 판매',
    amount: 9500_0000,
    salePrice: 1_0000_0000,
    feeRate: 0.05,
    description: 'E2E 일반 메모',
    characterId,
    date
  }
  const writeState = async (sessions, ledger) => {
    await h.evaluate(
      `window.storeApi.setPotionSessionState(${JSON.stringify(sessions)}, ${JSON.stringify(ledger)})`
    )
    await h.evaluate('setTimeout(() => location.reload(), 50); true')
    await h.sleep(1000)
    await h.waitFor('app after reload', () =>
      h.evaluate(`!!window.storeApi && !!document.querySelector('button[aria-label="가계부"]')`)
    )
  }
  // 가계부·사냥 기록은 실제 오늘이 든 달을 연다 — 넣은 항목(가상 시각의 날짜)이 든 달까지 이전 달로 넘긴다
  const goToVirtualMonth = async () => {
    const virtualMonth = new Date(Date.parse(date) + 9 * 3600e3).toISOString().slice(0, 7)
    for (let i = 0; i < 24; i += 1) {
      const shown = await h.evaluate(
        `[...document.querySelectorAll('h2, h3, p, span')].map((el) => el.textContent.trim()).find((t) => /^\\d{4}년 \\d{1,2}월$/.test(t)) ?? ''`
      )
      const [y, m] = (shown.match(/\d+/g) ?? []).map(Number)
      if (!y || `${y}-${String(m).padStart(2, '0')}` <= virtualMonth) break
      await h.evaluate(`document.querySelector('button[aria-label="이전 달"]').click()`)
      await h.sleep(150)
    }
  }
  await writeState([session, ...originalSessions], [huntingLedger, normalLedger, ...originalLedger])
  await nav('가계부')
  await goToVirtualMonth()
  await h.waitFor('ledger rows', async () => (await rowActions('E2E 일반 메모')) !== null)

  // ── 1. 일반 항목과 사냥 연동 항목의 편집·삭제가 같은 모양·같은 폭 ───────────────────────
  const normal = await rowActions('E2E 일반 메모')
  const linked = await rowActions('E2E 사냥 메모')
  h.check(
    'LE1 일반 항목과 사냥 연동 항목의 편집·삭제 영역이 같은 폭, 같은 단추 2개',
    normal &&
      linked &&
      normal.width === linked.width &&
      normal.buttons === 2 &&
      linked.buttons === 2,
    { normal, linked }
  )

  await h.shot('ledger-rows', { scrollToText: 'E2E 일반 메모' })

  // ── 2. 사냥 연동 항목 편집은 사냥 기록 편집 팝업 ─────────────────────────────────────
  await rowActions('E2E 사냥 메모', true)
  await h.sleep(200)
  h.check(
    'LE2 사냥 연동 항목을 편집하면 사냥 기록 편집 팝업이 열린다',
    await dialogOpen('사냥 기록 편집')
  )
  await h.shot('ledger-edit-hunting', { keepPopup: true })
  await closeDialog()

  // ── 3. 일반 항목 편집 팝업에서 메모와 금액을 고쳐 저장한다 ─────────────────────────────
  await rowActions('E2E 일반 메모', true)
  await h.sleep(200)
  h.check(
    'LE3 일반 항목을 편집하면 가계부 항목 편집 팝업이 열린다',
    await dialogOpen('가계부 항목 편집')
  )
  await h.shot('ledger-edit-entry', { keepPopup: true })
  const overlap = await h.evaluate(`(() => {
    const dialog = document.querySelector('[role="dialog"]')
    const hint = [...dialog.querySelectorAll('p')].find((el) => el.className.includes('pointer-events-none') && el.textContent.includes('억'))
    const net = [...dialog.querySelectorAll('p')].find((el) => el.textContent.startsWith('실수령액'))
    if (!hint || !net) return { found: false }
    const a = hint.getBoundingClientRect()
    const b = net.getBoundingClientRect()
    return { found: true, hintBottom: Math.round(a.bottom), netTop: Math.round(b.top) }
  })()`)
  h.check(
    'LE3a 판매 금액 아래 한글 금액이 실수령액 줄과 겹치지 않는다',
    overlap.found && overlap.hintBottom <= overlap.netTop,
    overlap
  )
  await h.evaluate(`(() => {
    const dialog = document.querySelector('[role="dialog"]')
    const setValue = (input, value) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    }
    const inputs = [...dialog.querySelectorAll('input[type="text"]')]
    setValue(inputs.find((el) => el.inputMode === 'numeric'), '2,0000,0000')
    setValue(inputs.find((el) => el.value === 'E2E 일반 메모'), 'E2E 고친 메모')
    ;[...dialog.querySelectorAll('button')].find((b) => b.textContent.trim() === '저장').click()
  })()`)
  await h.sleep(500)
  const saved = (await h.evaluate('window.storeApi.getLedgerEntries()')).find(
    (entry) => entry.id === normalLedger.id
  )
  h.check(
    'LE4 저장하면 팝업이 닫히고 메모·판매 금액·실수령액(수수료 5%)이 함께 바뀐다',
    !(await dialogOpen('가계부 항목 편집')) &&
      saved?.description === 'E2E 고친 메모' &&
      saved?.salePrice === 2_0000_0000 &&
      saved?.amount === 1_9000_0000,
    saved
  )

  // ── 4. 사냥 기록 화면에서도 편집 팝업이 열린다 ──────────────────────────────────────────
  await nav('사냥 기록')
  await goToVirtualMonth()
  await h.shot('hunting-rows', { scrollToText: 'E2E 사냥 메모' })
  await h.evaluate(`document.querySelector('button[aria-label="사냥 기록 편집"]')?.click()`)
  await h.sleep(200)
  h.check('LE5 사냥 기록 화면에서도 편집 팝업이 열린다', await dialogOpen('사냥 기록 편집'))
  await closeDialog()

  await writeState(originalSessions, originalLedger)
}
