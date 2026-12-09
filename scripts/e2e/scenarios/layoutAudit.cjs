// 창 크기별 화면 배치 점검: 모든 페이지를 여러 창 폭으로 열어 가로로 넘치지 않는지 재고 찍는다.
// 가장 작은 창(960px)부터 넓은 창까지 페이지 내용이 창 폭을 따라 펼쳐지는지 눈으로 보는 스크린샷도 남긴다.

const PAGES = [
  ['대시보드', 'dashboard'],
  ['수익 현황', 'income'],
  ['드롭 아이템', 'drop'],
  ['가계부', 'ledger'],
  ['사냥 기록', 'potion'],
  ['활동 달력', 'calendar'],
  ['스케줄러 컨텐츠', 'homework'],
  ['장비 확인', 'equipment'],
  ['캐릭터 스펙', 'spec'],
  ['캐릭터 히스토리', 'history'],
  ['강화 기록', 'enhance'],
  ['설정', 'settings']
]
const SIZES = [
  [960, 700],
  [1280, 876],
  [1600, 900],
  [1920, 1040]
]

// 페이지 영역(main)이 가로로 넘치는지, 내용이 차지하는 폭이 얼마인지 잰다
const MEASURE = `(() => {
  const main = document.querySelector('main')
  const box = main.getBoundingClientRect()
  let left = Infinity
  let right = -Infinity
  for (const el of main.querySelectorAll('*')) {
    const r = el.getBoundingClientRect()
    if (r.width === 0 || r.height === 0) continue
    if (getComputedStyle(el).position === 'fixed') continue
    left = Math.min(left, r.left)
    right = Math.max(right, r.right)
  }
  return {
    mainWidth: Math.round(main.clientWidth),
    overflowX: main.scrollWidth - main.clientWidth,
    contentLeft: Math.round(left - box.left),
    contentRight: Math.round(box.right - right)
  }
})()`

module.exports = async function layoutAudit(h) {
  const main = h.findWindow(/index\.html$/)
  const original = main.getSize()
  for (const [width, height] of SIZES) {
    main.setSize(width, height)
    await h.sleep(400)
    for (const [label, key] of PAGES) {
      const opened = await h.evaluate(`(() => {
        const button = document.querySelector('nav button[aria-label=${JSON.stringify(label)}]')
        if (!button) return false
        button.click()
        return true
      })()`)
      if (!opened) {
        h.check(`LA ${width} ${label} 페이지 열기`, false)
        continue
      }
      await h.sleep(900)
      const layout = await h.evaluate(MEASURE)
      h.check(`LA ${width} ${label} 가로로 넘치지 않는다`, layout.overflowX <= 1, layout)
      await h.shot(`layout-${width}-${key}`)
      // 페이지 아래쪽도 찍는다 (위쪽만 찍으면 목록·표 배치를 볼 수 없다)
      const scrolled = await h.evaluate(`(() => {
        const main = document.querySelector('main')
        if (main.scrollHeight - main.clientHeight < 40) return false
        main.scrollTop = main.scrollHeight
        return true
      })()`)
      if (scrolled) {
        await h.shot(`layout-${width}-${key}-bottom`)
        await h.evaluate(`document.querySelector('main').scrollTop = 0`)
      }
    }
  }
  // 대시보드 2열에서 첫 캐릭터 카드를 펼쳐도 옆 열 카드 아래가 비지 않는지 (넓은 창)
  {
    const [width, height] = SIZES[SIZES.length - 1]
    main.setSize(width, height)
    await h.sleep(400)
    await h.evaluate(`document.querySelector('nav button[aria-label="대시보드"]').click()`)
    await h.sleep(800)
    const toggleFirstCard = `(() => {
      const header = document.querySelector('main [data-character-column="0"] > div .cursor-pointer')
      if (!header) return false
      header.click()
      return true
    })()`
    h.check(`LA ${width} 대시보드 첫 카드 펼치기`, await h.evaluate(toggleFirstCard))
    await h.sleep(700)
    await h.shot(`layout-${width}-dashboard-expanded`)
    await h.evaluate(toggleFirstCard)
    await h.sleep(400)
  }
  // 팝업 창: 작은 창·넓은 창에서 열어 찍는다 (창 크기를 따라 커지는지)
  for (const [width, height] of [SIZES[0], SIZES[SIZES.length - 1]]) {
    main.setSize(width, height)
    await h.sleep(400)
    for (const [page, opener, key] of POPUPS) {
      await h.evaluate(
        `document.querySelector('nav button[aria-label=${JSON.stringify(page)}]').click()`
      )
      await h.sleep(800)
      const opened = await h.evaluate(opener)
      if (!opened) {
        h.check(`LA ${width} 팝업 ${key} 열기`, false)
        continue
      }
      await h.sleep(700)
      await h.shot(`popup-${width}-${key}`, { keepPopup: true })
      await closePopup(h, main)
    }
  }
  main.setSize(original[0], original[1])
  await h.sleep(300)
}

// [페이지, 여는 식(성공하면 true), 이름]
const POPUPS = [
  [
    '대시보드',
    `(() => { const b = [...document.querySelectorAll('main button')].find((x) => x.textContent.trim() === '보스 설정'); if (!b) return false; b.click(); return true })()`,
    'boss-config'
  ],
  [
    '대시보드',
    `(() => { const b = [...document.querySelectorAll('main button')].find((x) => x.textContent.includes('캐릭터 추가')); if (!b) return false; b.click(); return true })()`,
    'add-character'
  ],
  [
    '대시보드',
    `(() => { const b = [...document.querySelectorAll('main button')].find((x) => x.textContent.includes('업적')); if (!b) return false; b.click(); return true })()`,
    'achievements'
  ],
  [
    '활동 달력',
    `(() => { const slot = document.querySelector('main [data-day-character-slot]'); const b = slot && slot.closest('button'); if (!b) return false; b.click(); return true })()`,
    'day-detail'
  ]
]

async function closePopup(h, main) {
  main.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' })
  main.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Escape' })
  await h.sleep(300)
  // Esc로 닫히지 않는 팝업은 닫기 단추로
  await h.evaluate(`(() => {
    const b = [...document.querySelectorAll('button')].find((x) => x.getAttribute('aria-label') === '닫기' || x.title === '닫기')
    if (b) b.click()
  })()`)
  await h.sleep(300)
}
