// 퀘스트·업적 시나리오: 대시보드 오늘의 퀘스트 단추를 누르면 설정 > 퀘스트 탭(오늘·이번 주 퀘스트)이 열리고,
// 설정 > 업적 탭에는 분야별 업적 요약·칭호·프로필 배경이 있다. 업적 팝업은 분야 탭(요약 + 8분야), 보스 도감,
// 달성 여부 거르기, Esc 닫기, 대시보드 업적 단추로 연다.
// E2E는 가상 시각으로 돌아 Main이 퀘스트·업적을 기록하지 않으므로(실제 기록 보호) 화면 연결과 진행도만 본다.

const QUEST_BUTTON = 'button[aria-label^="오늘의 퀘스트"]'
const TROPHY_BUTTON = 'button[aria-label^="업적 "]'
const PANEL = '#settings-panel-quest'
const ACHIEVEMENT_PANEL = '#settings-panel-achievement'
const DIALOG = '[role="dialog"][aria-labelledby="achievement-modal-title"]'

module.exports = async function questTab(h) {
  const dialogOpen = () => h.evaluate(`!!document.querySelector('${DIALOG}')`)
  const clickTab = async (id) => {
    await h.evaluate(`document.querySelector('#achievement-tab-${id}').click()`)
    await h.sleep(250)
  }
  const pressEscape = async () => {
    const main = h.findWindow(/index\.html$/)
    main.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' })
    main.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Escape' })
    await h.sleep(250)
  }

  await h.evaluate(`document.querySelector('button[aria-label="대시보드"]').click()`)
  await h.waitFor('quest button', () => h.evaluate(`!!document.querySelector('${QUEST_BUTTON}')`))

  const chip = await h.evaluate(
    `document.querySelector('${QUEST_BUTTON} [data-shortcut-count]').textContent.trim()`
  )
  h.check('Q1 계정 레벨 옆에 오늘의 퀘스트 진행 단추 (0/5)', chip === '0/5', chip)

  await h.evaluate(`document.querySelector('${QUEST_BUTTON}').click()`)
  await h.waitFor('quest panel', () =>
    h.evaluate(`(() => {
      const panel = document.querySelector('${PANEL}')
      return !!panel && !panel.hidden
    })()`)
  )

  const view = await h.evaluate(`(() => {
    const panel = document.querySelector('${PANEL}')
    const headings = [...panel.querySelectorAll('h3')].map((el) => el.textContent.trim())
    const rows = [...panel.querySelectorAll('li')].map((el) => el.textContent.trim())
    return {
      tabSelected: document.querySelector('#settings-tab-quest')?.getAttribute('aria-selected'),
      headings,
      rowCount: rows.length
    }
  })()`)
  h.check(
    'Q2 단추를 누르면 설정의 퀘스트 탭이 열리고 오늘·이번 주 퀘스트 두 구역만 보인다',
    view.tabSelected === 'true' && view.headings.join() === '오늘의 퀘스트,이번 주 퀘스트',
    view
  )
  h.check('Q3 일일 퀘스트 5개 + 주간 퀘스트 6개', view.rowCount === 11, view.rowCount)
  await h.shot('quest-tab')

  // 업적 탭: 업적 요약 · 칭호 · 프로필 배경
  await h.evaluate(`document.querySelector('#settings-tab-achievement').click()`)
  await h.waitFor('achievement panel', () =>
    h.evaluate(`(() => {
      const panel = document.querySelector('${ACHIEVEMENT_PANEL}')
      return !!panel && !panel.hidden
    })()`)
  )
  const achievementView = await h.evaluate(`(() => {
    const panel = document.querySelector('${ACHIEVEMENT_PANEL}')
    return {
      headings: [...panel.querySelectorAll('h3')].map((el) => el.textContent.trim()),
      categoryButtons: panel.querySelectorAll('[data-achievement-category]').length,
      titleDisabled: panel.querySelector('select[aria-label="칭호"]')?.disabled
    }
  })()`)
  h.check(
    'Q4 업적 탭: 업적·칭호·프로필 배경 구역, 분야 8개 요약 단추 (계정 레벨 포함)',
    achievementView.headings.join() === '업적,칭호,프로필 배경' &&
      achievementView.categoryButtons === 8,
    achievementView
  )
  h.check(
    'Q5 달성한 업적이 없으면 칭호는 고를 수 없다',
    achievementView.titleDisabled === true,
    achievementView
  )
  // 배포판에는 개발 모드 전용 테스트 탭이 없다. 그 탭을 뺀 폭으로 탭 줄이 넘치지 않는지 본다
  const tabs = await h.evaluate(`(() => {
    const bar = document.querySelector('#settings-tab-quest').parentElement
    const test = document.querySelector('#settings-tab-test')
    const gap = parseFloat(getComputedStyle(bar).columnGap) || 0
    const testWidth = test ? test.getBoundingClientRect().width + gap : 0
    return { scrollWidth: bar.scrollWidth, clientWidth: bar.clientWidth, testWidth }
  })()`)
  h.check(
    'Q6 배포판(테스트 탭 없음)에서 설정 탭 줄이 넘치지 않는다',
    tabs.scrollWidth - tabs.testWidth <= tabs.clientWidth,
    tabs
  )
  await h.shot('achievement-tab')

  // 프로필 배경 (업적 보상): 가상 시각이라 달성이 없어 기본만 열려 있고 자동으로 쓰인다
  const skins = await h.evaluate(`(() => {
    const options = [...document.querySelectorAll('${ACHIEVEMENT_PANEL} [data-pill-skin-option]')]
    return {
      count: options.length,
      unlocked: options.filter((el) => el.dataset.unlocked === 'true').map((el) => el.dataset.pillSkinOption),
      selected: options.filter((el) => el.getAttribute('aria-pressed') === 'true').map((el) => el.dataset.pillSkinOption)
    }
  })()`)
  h.check(
    'Q6a 프로필 배경 17개(업적 10 · 계정 레벨 7), 기본만 열려 있고 자동으로 쓰인다',
    skins.count === 17 && skins.unlocked.join() === 'plain' && skins.selected.join() === 'plain',
    skins
  )
  await h.evaluate(
    `document.querySelector('${ACHIEVEMENT_PANEL} [data-pill-skin-option="plain"]').scrollIntoView({ block: 'start' }); true`
  )
  await h.shot('pill-skin-picker')

  // 업적 팝업
  await h.clickButton('업적 전체 보기')
  await h.waitFor('achievement dialog', dialogOpen)
  const summary = await h.evaluate(`(() => {
    const dialog = document.querySelector('${DIALOG}')
    const tabs = [...dialog.querySelectorAll('[role="tab"]')].map((el) => el.textContent.trim())
    return {
      tabs,
      upcoming: dialog.querySelectorAll('[data-achievement-id]').length,
      selected: dialog.querySelector('[role="tab"][aria-selected="true"]')?.textContent.trim()
    }
  })()`)
  h.check(
    'Q7 업적 팝업은 요약 + 분야 8개 탭, 요약부터 연다',
    summary.tabs.length === 9 && summary.selected === '요약',
    summary
  )
  h.check('Q8 요약의 곧 달성에 진행 중인 업적이 보인다', summary.upcoming > 0, summary)
  const nextReward = await h.evaluate(`(() => {
    const dialog = document.querySelector('${DIALOG}')
    const panel = dialog.querySelector('[data-next-reward]')
    const title = dialog.querySelector('#achievement-modal-title').getBoundingClientRect()
    const box = panel?.getBoundingClientRect()
    const rows = [...(panel?.querySelectorAll('[data-next-skin]') ?? [])].map((row) => ({
      id: row.dataset.nextSkin,
      text: row.textContent.trim(),
      title: row.getAttribute('title') ?? '',
      bar: !!row.querySelector('[role="progressbar"]')
    }))
    return { rows, rightOfTitle: !!box && box.left > title.right }
  })()`)
  const [achievementRow, levelRow] = nextReward.rows
  h.check(
    'Q8a 업적 팝업 머리 오른쪽에 다음 프로필 배경이 한 줄씩(레어 10개 남음, 봄 새싹 N XP 남음) 진행 막대와 함께 보이고 현재 / 목표는 툴팁에 있다',
    nextReward.rightOfTitle &&
      nextReward.rows.length === 2 &&
      achievementRow.id === 'rare' &&
      achievementRow.text.includes('10개') &&
      achievementRow.title.includes('업적 0 / 10개') &&
      levelRow.id === 'spring' &&
      levelRow.text.includes('XP') &&
      levelRow.title.includes('Lv.1 / 5') &&
      nextReward.rows.every((row) => row.bar),
    nextReward
  )
  await h.shot('achievement-modal-summary', { keepPopup: true })

  await clickTab('boss')
  const boss = await h.evaluate(`(() => {
    const dialog = document.querySelector('${DIALOG}')
    const rows = [...dialog.querySelectorAll('[data-boss-dex]')]
    const pills = rows.flatMap((row) => [...row.querySelectorAll('[data-achievement-id]')])
    const groups = [...dialog.querySelectorAll('h4')].map((el) => el.firstChild.textContent.trim())
    return { rows: rows.length, pills: pills.length, groups }
  })()`)
  h.check(
    'Q9 보스 분야: 처치 횟수·난이도·솔로 묶음과 보스 도감 (보스마다 한 줄, 난이도마다 한 칸)',
    boss.rows >= 30 &&
      boss.pills >= 80 &&
      ['처치 횟수', '난이도', '솔로', '보스 도감'].every((g) => boss.groups.includes(g)),
    boss
  )
  await h.evaluate(
    `document.querySelector('${DIALOG} [data-boss-dex]').scrollIntoView({ block: 'start' }); true`
  )
  await h.shot('achievement-modal-boss', { keepPopup: true })

  await h.clickButtonExact('달성', '[role="dialog"]')
  await h.sleep(250)
  const empty = await h.evaluate(
    `document.querySelector('${DIALOG}').textContent.includes('조건에 맞는 업적이 없습니다')`
  )
  h.check('Q10 달성만 거르면 (가상 시각이라 달성 없음) 빈 안내가 보인다', empty)
  await h.clickButtonExact('전체', '[role="dialog"]')

  await clickTab('item')
  const item = await h.evaluate(`(() => {
    const dialog = document.querySelector('${DIALOG}')
    const groups = [...dialog.querySelectorAll('h4')].map((el) => el.firstChild.textContent.trim())
    return { groups, cards: dialog.querySelectorAll('[data-achievement-id]').length }
  })()`)
  h.check(
    'Q11 아이템 분야: 칠흑·광휘·여명 세트와 익셉셔널 해머 묶음',
    ['칠흑의 보스 세트', '광휘의 보스 세트', '여명의 보스 세트', '익셉셔널 해머'].every((g) =>
      item.groups.includes(g)
    ) && item.cards > 50,
    item
  )
  await h.shot('achievement-modal-item', { keepPopup: true })

  await clickTab('record')
  const settle = await h.evaluate(`(() => {
    const bar = [...document.querySelectorAll('${DIALOG} [role="progressbar"]')].find(
      (el) => el.getAttribute('aria-label') === '석 달 결산 진행도'
    )
    return bar ? Number(bar.getAttribute('aria-valuenow')) : null
  })()`)
  h.check('Q12 업적 진행도는 기록에서 센다 (석 달 결산 진행도 > 0)', settle > 0, settle)

  await pressEscape()
  h.check('Q13 Esc로 업적 팝업이 닫힌다', !(await dialogOpen()))

  await h.evaluate(`document.querySelector('button[aria-label="대시보드"]').click()`)
  await h.waitFor('trophy button', () => h.evaluate(`!!document.querySelector('${TROPHY_BUTTON}')`))
  await h.evaluate(`document.querySelector('${TROPHY_BUTTON}').click()`)
  await h.waitFor('achievement dialog from dashboard', dialogOpen)
  h.check('Q14 대시보드 업적 단추로도 업적 팝업이 열린다', await dialogOpen())
  await pressEscape()
}
