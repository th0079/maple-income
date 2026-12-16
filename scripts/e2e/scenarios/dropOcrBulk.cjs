// 드롭 경매장 정산 스샷 시나리오: 한 줄 [입력란 채우기] · 여러 개 판 줄(소비·기타)은 수량만큼 · 보관함 등록 수량 ·
// 여러 줄 한 번에 등록 · 파티를 바꿔 나눠서 등록 · 되돌리기.
// Windows OCR은 대역으로 바꾼다 (줄 배치는 ocrParsers.test.ts의 경매장 정산 예시와 같은 모양).
// 가상 시각은 2026-10-08 01:18 KST(목)라 기록할 수 있는 날짜는 오늘 하루뿐이다.
const { ipcMain } = require('electron')

// 스샷 창 (가계부 구간에서 가계부 창으로 바꾼다 — 도우미 함수가 부를 때마다 이 값을 읽는다)
let DIALOG = '[role="dialog"][aria-label="경매장 스샷 입력"]'
const LEDGER_DIALOG = '[role="dialog"][aria-label="경매장 정산 스샷 입력"]'
const TODAY = '2026-10-08'
const ETHER = '2단계 소울 에테르'
const STONE = '생명의 연마석'
const BELT = '몽환의 벨트'

const word = (text, x, y) => ({ text, box: { x, y, width: 40, height: 24 } })
const line = (...words) => ({ text: words.map((w) => w.text).join(' '), words })

/** 경매장 정산 한 줄 (이름·합계·판매 완료 / 수량·개당·날짜) */
function auctionRow(index, { name, total, quantity, unit }) {
  const y = 50 + index * 170
  const nameWords = name.split(' ').map((part, i) => word(part, 200 + i * 70, y))
  const totalWords = total.split(' ').map((part, i) => word(part, 1000 + i * 60, y))
  const lines = [
    line(...nameWords),
    line(...totalWords),
    line(word('판매', 1500, y), word('완료', 1560, y))
  ]
  const second = [word(`${quantity}개`, 200, y + 50)]
  if (unit) {
    lines.push(line(...second))
    lines.push(
      line(
        word('개당', 1000, y + 50),
        ...unit.split(' ').map((p, i) => word(p, 1060 + i * 60, y + 50))
      )
    )
  } else {
    lines.push(line(...second))
  }
  lines.push(line(word(TODAY, 1500, y + 50)))
  return lines
}

const ROWS = {
  belt: { name: BELT, total: '19억 5000만', quantity: 1 },
  ether: { name: ETHER, total: '5억', quantity: 5, unit: '1억' },
  stone: { name: STONE, total: '3억', quantity: 3, unit: '1억' },
  unknown: { name: '부티크 티켓', total: '4500만', quantity: 1 }
}

module.exports = async function dropOcrBulk(h) {
  const f = h.fixtures
  let ocrLines = []
  ipcMain.removeHandler('ocr:recognize-image')
  ipcMain.handle('ocr:recognize-image', () => ({
    ok: true,
    text: ocrLines.map((l) => l.text).join('\n'),
    lines: ocrLines,
    language: 'ko',
    durationMs: 1
  }))
  const setScreenshot = (...rows) => {
    ocrLines = rows.flatMap((row, index) => auctionRow(index, row))
  }

  const getRecords = () => h.evaluate('window.storeApi.getDropRecords()')
  const getStorage = () => h.evaluate('window.storeApi.getDropStorage()')
  const getItems = () => h.evaluate('window.storeApi.getDropItems()')
  const itemIdOf = async (name) => (await getItems()).find((item) => item.name === name)?.id
  const exists = (selector) => h.evaluate(`!!document.querySelector(${JSON.stringify(selector)})`)
  const dialogText = () =>
    h.evaluate(`document.querySelector(${JSON.stringify(DIALOG)})?.innerText ?? null`)
  /** 인식 결과 칸(상태·항목·줄 고르기)의 글자만 (유의사항 제외) */
  const resultText = () =>
    h.evaluate(`(() => {
      const status = [...document.querySelectorAll(${JSON.stringify(DIALOG)} + ' span.font-bold')].find((el) => el.textContent.includes('경매장 정산 인식'))
      return status ? status.closest('.rounded-xl').innerText : null
    })()`)
  const buttonTexts = () =>
    h.evaluate(`[...document.querySelectorAll('button')].map((b) => b.textContent.trim())`)
  const toastWith = (text) =>
    h.evaluate(
      `[...document.querySelectorAll('[role="status"]')].map((el) => el.textContent.trim()).find((t) => t.includes(${JSON.stringify(text)})) ?? null`
    )
  const newRecords = async (beforeIds) =>
    (await getRecords()).filter((record) => !beforeIds.has(record.id))
  const idsOf = async () => new Set((await getRecords()).map((record) => record.id))

  async function dismissSettlementIfOpen() {
    for (let i = 0; i < 10 && (await h.settlementOpen()); i += 1) {
      await h.evaluate(`(() => {
        const button = [...document.querySelectorAll('button')].filter((b) => b.textContent.trim() === '확인').pop()
        if (button) button.click()
      })()`)
      await h.sleep(300)
    }
  }

  async function gotoDropPage(label) {
    h.check(
      `${label} 드롭 아이템 페이지로 이동`,
      await h.evaluate(`(() => {
        const nav = document.querySelector('button[aria-label="드롭 아이템"]')
        if (!nav) return false
        nav.click()
        return true
      })()`)
    )
    await h.waitFor('drop page', async () =>
      (await buttonTexts()).some((text) => text.startsWith('보관함 등록'))
    )
  }

  /** 스샷 창을 열고 가짜 이미지를 넣어 인식 결과가 뜰 때까지 기다린다 */
  async function pasteScreenshot(label, ...rows) {
    setScreenshot(...rows)
    if (!(await exists(DIALOG))) {
      h.check(`${label} [스샷 입력] 클릭`, await h.clickButtonExact('스샷 입력'))
      await h.waitFor('ocr dialog', () => exists(DIALOG))
    }
    await h.evaluate(`(async () => {
      const canvas = document.createElement('canvas')
      canvas.width = 320
      canvas.height = 120
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = '#222'
      ctx.fillRect(0, 0, 320, 120)
      ctx.fillStyle = '#fff'
      ctx.fillText('e2e auction', 20, 60)
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
      const input = document.querySelector(${JSON.stringify(DIALOG)} + ' input[type="file"]')
      const transfer = new DataTransfer()
      transfer.items.add(new File([blob], 'auction.png', { type: 'image/png' }))
      input.files = transfer.files
      input.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
    // 드롭은 `경매장 정산 인식`, 가계부는 여러 줄이면 `경매장 정산 N건 인식`
    await h.waitFor(`${label} ocr result`, async () =>
      /경매장 정산 (\d+건 )?인식/.test((await dialogText()) ?? '')
    )
  }

  const bulkChecks = () =>
    h.evaluate(
      `[...document.querySelectorAll(${JSON.stringify(DIALOG)} + ' input[data-ocr-bulk-check]')].map((el) => ({ id: el.dataset.ocrBulkCheck, checked: el.checked, disabled: el.disabled }))`
    )
  const toggleCheck = (namePrefix) =>
    h.evaluate(`(() => {
      const box = [...document.querySelectorAll(${JSON.stringify(DIALOG)} + ' input[data-ocr-bulk-check]')].find((el) => el.dataset.ocrBulkCheck.startsWith(${JSON.stringify(namePrefix)}))
      if (!box || box.disabled) return false
      box.click()
      return true
    })()`)
  const bulkButtonText = () =>
    h.evaluate(
      `document.querySelector(${JSON.stringify(DIALOG)} + ' [data-ocr-bulk-register]')?.textContent.trim() ?? null`
    )
  const clickBulk = () =>
    h.evaluate(`(() => {
      const button = document.querySelector(${JSON.stringify(DIALOG)} + ' [data-ocr-bulk-register]')
      if (!button || button.disabled) return false
      button.click()
      return true
    })()`)
  const bulkTargetText = () =>
    h.evaluate(`(() => {
      const select = document.querySelector('${DIALOG} select[data-ocr-bulk-party]')
      const label = select ? select.previousElementSibling : null
      return { hasSelect: !!select, label: label?.textContent.trim() ?? null, value: select?.value ?? null }
    })()`)
  const selectBulkParty = (partyId) =>
    h.evaluate(`(() => {
      const select = document.querySelector('${DIALOG} select[data-ocr-bulk-party]')
      if (!select) return false
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set
      setter.call(select, ${JSON.stringify(partyId)})
      select.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
  const clickToastUndo = (text) =>
    h.evaluate(`(() => {
      const toast = [...document.querySelectorAll('[role="status"]')].find((el) => el.textContent.includes(${JSON.stringify(text)}))
      const button = toast && [...toast.querySelectorAll('button')].find((b) => b.textContent.trim() === '되돌리기')
      if (!button) return false
      button.click()
      return true
    })()`)
  const SEARCH_INPUT = 'input[placeholder^="아이템명 또는 초성 검색"]'
  /** 등록 폼의 아이템 고르기: 상자를 열고 검색한 뒤 목록에서 누른다 */
  async function pickFormItem(name) {
    const opened = await h.evaluate(`(() => {
      const trigger = [...document.querySelectorAll('div')].find((d) => d.className.includes('h-[34px]') && d.className.includes('cursor-pointer'))
      if (!trigger) return false
      trigger.click()
      return true
    })()`)
    if (!opened) return false
    await h.waitFor('item search', () => exists(SEARCH_INPUT), 3000)
    await h.evaluate(`(() => {
      const input = document.querySelector('${SEARCH_INPUT}')
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
      setter.call(input, ${JSON.stringify(name)})
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })()`)
    await h.sleep(200)
    return h.evaluate(`(() => {
      const panel = document.querySelector('${SEARCH_INPUT}').closest('.absolute')
      const option = [...panel.querySelectorAll('div.cursor-pointer')].find((el) => el.textContent.includes(${JSON.stringify(name)}))
      if (!option) return false
      option.click()
      return true
    })()`)
  }

  await dismissSettlementIfOpen()
  await gotoDropPage('B0')

  // ── 1. 파티가 없을 때: 한 줄 [입력란 채우기] — 장비 1개 줄은 1건 ─────────────────────────
  let before = await idsOf()
  await pasteScreenshot('B1', ROWS.belt)
  const beltFields = await resultText()
  h.check(
    'B1a 장비 1개 줄: 판매 금액만 보이고 수량 표시는 없다',
    beltFields.includes('판매 금액') &&
      !beltFields.includes('개당 판매 금액') &&
      !beltFields.includes('수량'),
    beltFields
  )
  h.check('B1b [입력란 채우기] 클릭', await h.clickButtonExact('입력란 채우기', DIALOG))
  await h.waitFor('dialog closed', async () => !(await exists(DIALOG)))
  h.check(
    'B1c 등록 단추는 [수익 등록]·[보관함 등록] 그대로',
    (await buttonTexts()).includes('수익 등록') && (await buttonTexts()).includes('보관함 등록')
  )
  h.check('B1d [수익 등록] 클릭', await h.clickButtonExact('수익 등록'))
  const beltRecords = await h.waitFor('belt record', async () => {
    const added = await newRecords(before)
    return added.length > 0 ? added : null
  })
  h.check(
    'B1e 장비 1개 줄은 판매 금액(19.5억)으로 드롭 기록 1건',
    beltRecords.length === 1 &&
      beltRecords[0].salePrice === 1_950_000_000 &&
      beltRecords[0].quantity === 1,
    beltRecords.map((r) => ({ salePrice: r.salePrice, quantity: r.quantity }))
  )

  // ── 2. 소비·기타 5개 줄 한 줄 [입력란 채우기] → [수익 등록 · 5개] → 개당 가격 5건 ─────────────────
  before = await idsOf()
  await pasteScreenshot('B2', ROWS.ether)
  const etherFields = await resultText()
  h.check(
    'B2a 여러 개 판 줄: 수량 5개와 개당 판매 금액 1억',
    etherFields.includes('수량') &&
      etherFields.includes('5개') &&
      etherFields.includes('개당 판매 금액') &&
      etherFields.includes('1억'),
    etherFields
  )
  h.check('B2b [입력란 채우기] 클릭', await h.clickButtonExact('입력란 채우기', DIALOG))
  await h.waitFor('dialog closed 2', async () => !(await exists(DIALOG)))
  const formButtons = await buttonTexts()
  h.check(
    'B2c 등록 단추에 수량: [수익 등록 · 5개]·[보관함 등록 · 5개]',
    formButtons.includes('수익 등록 · 5개') && formButtons.includes('보관함 등록 · 5개'),
    formButtons.filter((t) => t.includes('등록'))
  )
  await h.shot('B2-form-quantity')
  h.check('B2d [수익 등록 · 5개] 클릭', await h.clickButtonExact('수익 등록 · 5개'))
  const etherRecords = await h.waitFor('ether records', async () => {
    const added = await newRecords(before)
    return added.length >= 5 ? added : null
  })
  const etherId = await itemIdOf(ETHER)
  h.check(
    'B2e 개당 1억으로 드롭 기록 5건 (수수료 5% 뒤 9500만씩)',
    etherRecords.length === 5 &&
      etherRecords.every(
        (r) =>
          r.dropItemId === etherId &&
          r.quantity === 1 &&
          r.salePrice === 100_000_000 &&
          r.snapshotPrice === 95_000_000 &&
          !r.storage
      ),
    etherRecords.map((r) => ({
      salePrice: r.salePrice,
      snapshotPrice: r.snapshotPrice,
      storage: r.storage
    }))
  )
  const etherToast = await h
    .waitFor('ether toast', () => toastWith(`${ETHER} 5개 수익 등록`), 3000)
    .catch(() => null)
  h.check(
    'B2f 완료 알림에 수량과 합계 (4.75억)',
    Boolean(etherToast?.includes('4.75억')),
    etherToast
  )
  h.check(
    'B2g 등록하면 단추가 [수익 등록]으로 돌아온다',
    (await buttonTexts()).includes('수익 등록')
  )
  h.check('B2h 여러 개 등록 알림 [되돌리기] 클릭', await clickToastUndo(`${ETHER} 5개 수익 등록`))
  h.check(
    'B2i 되돌리면 5건이 한 번에 지워진다',
    await h
      .waitFor('undo 5', async () => ((await newRecords(before)).length === 0 ? true : null), 5000)
      .catch(() => false)
  )

  // ── 3. 같은 줄 [입력란 채우기] → [보관함 등록 · 5개] → 보관함 5개 ──────────────────────────
  const storageBefore = (await getStorage()).length
  before = await idsOf()
  await pasteScreenshot('B3', ROWS.ether)
  h.check('B3a [입력란 채우기] 클릭', await h.clickButtonExact('입력란 채우기', DIALOG))
  await h.waitFor('dialog closed 3', async () => !(await exists(DIALOG)))
  h.check('B3b [보관함 등록 · 5개] 클릭', await h.clickButtonExact('보관함 등록 · 5개'))
  const stored = await h.waitFor('storage 5', async () => {
    const storage = await getStorage()
    return storage.length - storageBefore >= 5 ? storage : null
  })
  const acquired = (await newRecords(before)).filter((r) => r.storage === 'acquired')
  // B2 되돌리기로 에테르 아이템도 지워져 여기서 새로 만들어졌다
  const etherIdB3 = await itemIdOf(ETHER)
  h.check(
    'B3c 보관함에 5개 들어가고 수익 0인 획득 기록 5건',
    stored.length - storageBefore === 5 &&
      acquired.length === 5 &&
      acquired.every((r) => r.snapshotPrice === 0 && r.dropItemId === etherIdB3),
    { storage: stored.length - storageBefore, acquired: acquired.length }
  )
  const storageToast = await h
    .waitFor('storage toast', () => toastWith(`${ETHER} 5개 보관함 등록`), 3000)
    .catch(() => null)
  h.check('B3d 완료 알림에 수량', Boolean(storageToast), storageToast)
  h.check(
    'B3e 보관함 등록 뒤 단추 수량이 1개로 돌아온다',
    (await buttonTexts()).includes('보관함 등록')
  )
  h.check(
    'B3f 보관함 여러 개 알림 [되돌리기] 클릭',
    await clickToastUndo(`${ETHER} 5개 보관함 등록`)
  )
  h.check(
    'B3g 되돌리면 보관함 5개와 획득 기록 5건이 한 번에 지워진다',
    await h
      .waitFor(
        'undo storage 5',
        async () =>
          (await getStorage()).length === storageBefore && (await newRecords(before)).length === 0
            ? true
            : null,
        5000
      )
      .catch(() => false)
  )

  // ── 4. [입력란 채우기] 뒤 알림의 [되돌리기] → 수량도 돌아간다 ─────────────────────────────
  await pasteScreenshot('B4', ROWS.ether)
  h.check('B4a [입력란 채우기] 클릭', await h.clickButtonExact('입력란 채우기', DIALOG))
  await h.waitFor('dialog closed 4', async () => !(await exists(DIALOG)))
  await h.waitFor('fill toast', () => toastWith('정보를 채웠습니다'), 3000)
  h.check('B4b 채움 알림 [되돌리기] 클릭', await clickToastUndo('정보를 채웠습니다'))
  await h.sleep(300)
  h.check(
    'B4c 되돌리면 단추가 [수익 등록]으로 돌아온다',
    (await buttonTexts()).includes('수익 등록') &&
      !(await buttonTexts()).includes('수익 등록 · 5개'),
    (await buttonTexts()).filter((t) => t.includes('등록'))
  )

  // ── 5. [입력란 채우기] 뒤 아이템을 다시 고르면 수량은 1로 ─────────────────────────────────
  await pasteScreenshot('B5', ROWS.ether)
  h.check('B5a [입력란 채우기] 클릭', await h.clickButtonExact('입력란 채우기', DIALOG))
  await h.waitFor('dialog closed 5', async () => !(await exists(DIALOG)))
  h.check('B5b 아이템 상자에서 몽환의 벨트로 다시 고르기', await pickFormItem(BELT))
  await h.sleep(300)
  h.check(
    'B5d 아이템을 다시 고르면 단추가 [수익 등록]으로 돌아온다',
    (await buttonTexts()).includes('수익 등록'),
    (await buttonTexts()).filter((t) => t.includes('등록'))
  )

  // ── 6. 여러 줄 한 번에 등록 (파티 없음): 장비 1 + 에테르 5 + 연마석 3, 미등록 줄은 체크 불가 ─────
  before = await idsOf()
  await pasteScreenshot('B6', ROWS.belt, ROWS.ether, ROWS.stone, ROWS.unknown)
  const checks6 = await bulkChecks()
  h.check(
    'B6a 줄 4개: 등록할 수 있는 3줄은 체크, 미등록 줄은 체크할 수 없다',
    checks6.length === 4 &&
      checks6.filter((c) => c.checked).length === 3 &&
      checks6.find((c) => c.id.startsWith('부티크'))?.disabled === true,
    checks6
  )
  h.check(
    'B6b 단추 [선택한 3건 수익 등록]',
    (await bulkButtonText()) === '선택한 3건 수익 등록',
    await bulkButtonText()
  )
  const target6 = await bulkTargetText()
  h.check('B6c 파티가 없으면 창 아래 파티 선택은 없고 캐릭터 이름만', !target6.hasSelect, target6)
  const dialog6 = (await dialogText()) ?? ''
  h.check(
    'B6d 창 아래에 판매 캐릭터 이름',
    (await h.getCharacters()).some((c) => dialog6.includes(c.name))
  )
  h.check('B6e [선택한 3건 수익 등록] 클릭', await clickBulk())
  await h.waitFor('dialog closed 6', async () => !(await exists(DIALOG)))
  const bulk6 = await newRecords(before)
  const stoneId = await itemIdOf(STONE)
  const etherIdB6 = await itemIdOf(ETHER)
  h.check(
    'B6f 장비 1건 + 에테르 5건 + 연마석 3건 = 9건, 남은 줄(미등록)만 있어 창이 닫힌다',
    bulk6.length === 9 &&
      bulk6.filter((r) => r.dropItemId === etherIdB6).length === 5 &&
      bulk6.filter((r) => r.dropItemId === stoneId).length === 3 &&
      bulk6.filter((r) => r.salePrice === 1_950_000_000).length === 1,
    bulk6.map((r) => ({ item: r.dropItemName, salePrice: r.salePrice }))
  )
  h.check(
    'B6g 한 번에 등록 알림에 기록 수 9건',
    Boolean(
      await h.waitFor('bulk toast', () => toastWith('드롭 9건 수익 등록'), 3000).catch(() => null)
    )
  )

  // ── 7. 한 번에 등록 [되돌리기] → 9건 모두 지워진다 ──────────────────────────────
  h.check('B7a 알림 [되돌리기] 클릭', await clickToastUndo('드롭 9건 수익 등록'))
  const afterUndo = await h
    .waitFor(
      'undo bulk',
      async () => {
        const added = await newRecords(before)
        return added.length === 0 ? true : null
      },
      5000
    )
    .catch(() => false)
  h.check('B7b 되돌리면 한 번에 등록한 9건이 모두 지워진다', afterUndo)

  // ── 8. 파티를 바꿔 나눠서 등록 ──────────────────────────────────────────────
  const characters = await h.getCharacters()
  const own = characters.find((c) => c.name === f.NAMES.full)
  const now = new Date().toISOString()
  const party = (id, title, memberNames) => ({
    id,
    title,
    characterId: own.id,
    characterName: own.name,
    worldName: own.worldName,
    bossKey: 'lucid',
    bossName: '루시드',
    difficulty: 'hard',
    members: memberNames.map((name) => ({ name })),
    createdAt: now,
    updatedAt: now
  })
  const notes = await h.evaluate('window.storeApi.getNotesData()')
  await h.evaluate(
    `window.storeApi.setNotesData(${JSON.stringify({
      ...notes,
      bossParties: [
        party('e2e-party-2', '2인 파티', [own.name, '파티원갑']),
        party('e2e-party-3', '3인 파티', [own.name, '파티원을', '파티원병'])
      ]
    })})`
  )
  await h.evaluate('setTimeout(() => location.reload(), 50); true')
  await h.sleep(500)
  await h.waitFor(
    'reloaded',
    () =>
      h.evaluate(`!!window.storeApi && document.querySelectorAll('[role="switch"]').length > 0`),
    40000
  )
  await dismissSettlementIfOpen()
  await gotoDropPage('B8')

  before = await idsOf()
  await pasteScreenshot('B8a', ROWS.belt, ROWS.ether, ROWS.stone)
  const target8 = await bulkTargetText()
  h.check(
    'B8b 파티가 있으면 창 아래에 파티 선택 (기본 파티 미선택)',
    target8.hasSelect && target8.value === '',
    target8
  )
  h.check('B8c 2인 파티 선택', await selectBulkParty('e2e-party-2'))
  await h.sleep(300)
  const target8b = await bulkTargetText()
  h.check('B8d 파티를 고르면 인원이 2인으로', target8b.label === `${own.name} · 2인`, target8b)
  // 2인 파티는 벨트·에테르, 3인 파티는 연마석
  h.check('B8e 연마석 줄 체크 해제', await toggleCheck(STONE))
  h.check(
    'B8f 단추 [선택한 2건 수익 등록]',
    (await bulkButtonText()) === '선택한 2건 수익 등록',
    await bulkButtonText()
  )
  await h.shot('B8-bulk-party', { keepPopup: true })
  h.check('B8g [선택한 2건 수익 등록] 클릭', await clickBulk())
  const remaining = await h
    .waitFor(
      'remaining rows',
      async () => {
        const checks = await bulkChecks()
        return (await exists(DIALOG)) && checks.length === 0 ? true : null
      },
      5000
    )
    .catch(() => false)
  const party2Records = await newRecords(before)
  h.check(
    'B8h 2인 파티로 벨트 1건 + 에테르 5건, 파티·인원·정산 체크리스트가 기록마다 따로',
    party2Records.length === 6 &&
      party2Records.every(
        (r) =>
          r.partyId === 'e2e-party-2' &&
          r.partySize === 2 &&
          r.distributions?.length === 1 &&
          r.distributions[0].memberName === '파티원갑'
      ),
    party2Records.map((r) => ({
      party: r.partyId,
      size: r.partySize,
      dist: r.distributions?.map((d) => d.memberName)
    }))
  )
  h.check('B8i 등록한 줄은 빠지고 남은 1줄(연마석)로 창이 열려 있다', remaining)
  const remainingText = (await resultText()) ?? ''
  h.check(
    'B8j 남은 줄은 연마석',
    remainingText.includes(STONE) && !remainingText.includes(BELT),
    remainingText
  )
  // 남은 줄이 1개라 한 번에 등록 단추는 없고 [입력란 채우기]으로 폼에 채운 뒤 3인 파티로 등록한다
  h.check(
    'B8k 남은 1줄은 한 번에 등록 단추 없이 [입력란 채우기]',
    (await bulkButtonText()) === null
  )
  h.check('B8l [입력란 채우기] 클릭', await h.clickButtonExact('입력란 채우기', DIALOG))
  await h.waitFor('dialog closed 8', async () => !(await exists(DIALOG)))
  await h.evaluate(`(() => {
    const select = document.querySelector('select[aria-label="내 파티"]')
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set
    setter.call(select, 'e2e-party-3')
    select.dispatchEvent(new Event('change', { bubbles: true }))
  })()`)
  await h.sleep(300)
  before = await idsOf()
  h.check(
    'B8m 폼에서 3인 파티로 [수익 등록 · 3개] 클릭',
    await h.clickButtonExact('수익 등록 · 3개')
  )
  const party3Records = await h.waitFor('party3 records', async () => {
    const added = await newRecords(before)
    return added.length >= 3 ? added : null
  })
  // 되돌리기(B7)는 그때 새로 만든 아이템도 지우므로 연마석 아이템은 새로 만들어졌다
  const stoneIdNow = await itemIdOf(STONE)
  h.check(
    'B8n 3인 파티로 연마석 3건',
    party3Records.length === 3 &&
      party3Records.every(
        (r) => r.partyId === 'e2e-party-3' && r.partySize === 3 && r.dropItemId === stoneIdNow
      ),
    party3Records.map((r) => ({ party: r.partyId, size: r.partySize, name: r.dropItemName }))
  )
  h.check(
    'B7c 되돌리기는 그때 새로 만든 아이템도 지운다 (다시 등록하면 새로 만든다)',
    stoneIdNow !== stoneId && (await getItems()).filter((item) => item.name === STONE).length === 1
  )

  // ── 9. 3줄 이상 남으면 파티를 바꿔 한 번에 이어서 등록 ──────────────────────────────
  before = await idsOf()
  await pasteScreenshot('B9a', ROWS.belt, ROWS.ether, ROWS.stone)
  h.check('B9b 2인 파티 선택', await selectBulkParty('e2e-party-2'))
  await h.sleep(200)
  h.check(
    'B9c 벨트 줄만 남기고 체크 해제',
    (await toggleCheck(ETHER)) && (await toggleCheck(STONE))
  )
  h.check('B9d [선택한 1건 수익 등록] 클릭', await clickBulk())
  await h.waitFor('two rows remain', async () => (await bulkChecks()).length === 2, 5000)
  const checks9 = await bulkChecks()
  h.check(
    'B9e 남은 2줄은 체크가 풀린 채로 남는다',
    checks9.every((c) => !c.checked),
    checks9
  )
  h.check('B9f 3인 파티로 변경', await selectBulkParty('e2e-party-3'))
  await h.sleep(200)
  h.check('B9g 남은 2줄 체크', (await toggleCheck(ETHER)) && (await toggleCheck(STONE)))
  h.check('B9h [선택한 2건 수익 등록] 클릭', await clickBulk())
  await h.waitFor('dialog closed 9', async () => !(await exists(DIALOG)))
  const split9 = await newRecords(before)
  h.check(
    'B9i 벨트 1건은 2인 파티, 에테르 5건·연마석 3건은 3인 파티',
    split9.length === 9 &&
      split9.filter((r) => r.partyId === 'e2e-party-2').length === 1 &&
      split9.filter((r) => r.partyId === 'e2e-party-3' && r.partySize === 3).length === 8,
    split9.map((r) => ({ item: r.dropItemName, party: r.partyId }))
  )
  await h.shot('B9-records')

  // ── 10. 가계부: 창 아래에서 캐릭터를 골라 줄마다 나눠서 추가 ─────────────────────────
  DIALOG = LEDGER_DIALOG
  const getLedger = () => h.evaluate('window.storeApi.getLedgerEntries()')
  const ledgerIds = async () => new Set((await getLedger()).map((entry) => entry.id))
  const newLedger = async (beforeIds) =>
    (await getLedger()).filter((entry) => !beforeIds.has(entry.id))
  h.check(
    'B10 가계부 페이지로 이동',
    await h.evaluate(`(() => {
      const nav = document.querySelector('button[aria-label="가계부"]')
      if (!nav) return false
      nav.click()
      return true
    })()`)
  )
  await h.waitFor('ledger page', async () =>
    (await buttonTexts()).some((text) => text === '스샷 입력')
  )
  const [charA, charB] = characters
  let ledgerBefore = await ledgerIds()
  await pasteScreenshot('B10a', ROWS.belt, ROWS.ether, ROWS.stone)
  h.check(
    'B10b 창 아래에 추가할 캐릭터 선택',
    await exists(`${LEDGER_DIALOG} [data-ocr-bulk-character] button[aria-haspopup="listbox"]`)
  )
  h.check('B10c 캐릭터 A 선택', await setBulkCharacter(charA.id))
  h.check(
    'B10d 벨트 줄만 남기고 체크 해제',
    (await toggleCheck(ETHER)) && (await toggleCheck(STONE))
  )
  h.check(
    'B10e 단추 [선택한 1건 추가]',
    (await bulkButtonText()) === '선택한 1건 추가',
    await bulkButtonText()
  )
  h.check('B10f [선택한 1건 추가] 클릭', await clickBulk())
  await h.waitFor('ledger two rows remain', async () => (await bulkChecks()).length === 2, 5000)
  const ledgerA = await newLedger(ledgerBefore)
  h.check(
    'B10g 캐릭터 A로 1건, 남은 2줄은 체크가 풀린 채 창에 남는다',
    ledgerA.length === 1 &&
      ledgerA[0].characterId === charA.id &&
      (await bulkChecks()).every((c) => !c.checked),
    ledgerA.map((e) => ({
      char: e.characterId === charA.id ? 'A' : e.characterId,
      amount: e.amount
    }))
  )
  h.check('B10h 캐릭터 B로 변경', await setBulkCharacter(charB.id))
  h.check('B10i 남은 2줄 체크', (await toggleCheck(ETHER)) && (await toggleCheck(STONE)))
  ledgerBefore = await ledgerIds()
  h.check('B10j [선택한 2건 추가] 클릭', await clickBulk())
  await h.waitFor('ledger dialog closed', async () => !(await exists(LEDGER_DIALOG)), 5000)
  const ledgerB = await newLedger(ledgerBefore)
  h.check(
    'B10k 남은 2건은 캐릭터 B로 들어가고 창이 닫힌다',
    ledgerB.length === 2 && ledgerB.every((e) => e.characterId === charB.id),
    ledgerB.map((e) => ({
      char: e.characterId === charB.id ? 'B' : e.characterId,
      amount: e.amount
    }))
  )
  async function setBulkCharacter(characterId) {
    const opened = await h.evaluate(`(() => {
      const trigger = document.querySelector('${LEDGER_DIALOG} [data-ocr-bulk-character] button[aria-haspopup="listbox"]')
      if (!trigger) return false
      trigger.click()
      return true
    })()`)
    await h.sleep(200)
    const picked = await h.evaluate(`(() => {
      const option = [...document.querySelectorAll('${LEDGER_DIALOG} [data-ocr-bulk-character] [data-character-option]')]
        .find((button) => button.dataset.characterOption === ${JSON.stringify(characterId)})
      if (!option) return false
      option.click()
      return true
    })()`)
    await h.sleep(200)
    return opened && picked
  }
}
