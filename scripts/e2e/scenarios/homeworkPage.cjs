// 숙제 페이지 시나리오: 스케줄러 응답의 일일·주간 콘텐츠를 캐릭터별 표로 보여 준다.
// 기본은 게임 안 스케줄러에 등록한 숙제만 칸으로 두고, `전체`면 등록하지 않은 숙제도 보인다.
// 일일·주간 콘텐츠가 없는 응답(월간 보스만 오는 캐릭터)과 조회 실패(OPENAPI00004)는 표 아래 안내 목록에 사유를 띄운다.
// 공유 숙제는 캐릭터 표가 아니라 공통 줄로: 에픽 던전은 넥슨 ID 공통(주 3종), 몬스터파크는 월드 공통.

const DAILY = '[data-homework-table="daily"]'
const WEEKLY = '[data-homework-table="weekly"]'

module.exports = async function homeworkPage(h) {
  const f = h.fixtures
  const { full, stale, manualMark, apiFailure } = f.NAMES
  const quest = (content_name, registration_flag, quest_state) => ({
    content_name,
    type: 'quest',
    registration_flag,
    now_count: 0,
    max_count: 0,
    quest_state
  })
  const contents = (content_name, registration_flag, now_count, max_count) => ({
    content_name,
    type: 'contents',
    registration_flag,
    now_count,
    max_count,
    quest_state: null
  })
  // 보스 목록은 고정 응답(월간만)을 그대로 두어 보스 동기화 결과가 바뀌지 않게 한다
  const withHomework = (name, daily, weekly) => ({
    ...f.monthlyOnlyResponse(name),
    daily_contents: daily,
    weekly_contents: weekly
  })
  h.setSchedulerResponse(
    stale,
    withHomework(
      stale,
      [
        contents('몬스터파크', 'true', 2, 14),
        quest('[일일 퀘스트] 세르니움 조사', 'true', '2'),
        quest('[일일 퀘스트] 소멸의 여로 조사', 'false', '0')
      ],
      [
        contents('에픽 던전 : 하이마운틴', 'true', 0, 0),
        contents('에픽 던전 : 악몽선경', 'true', 5, 0),
        contents('무릉도장', 'true', 0, 0),
        contents('[길드] 지하 수로', 'true', 119755, 0)
      ]
    )
  )
  h.setSchedulerResponse(
    manualMark,
    withHomework(manualMark, [quest('[일일 퀘스트] 세르니움 조사', 'true', '1')], [])
  )
  h.setSchedulerResponse(apiFailure, { error: true })

  const headers = (table) =>
    h.evaluate(
      `[...document.querySelectorAll('${table} thead tr:last-child th')].map((th) => th.textContent.trim())`
    )
  // 숙제를 받지 못한 캐릭터는 표가 아니라 두 표 아래 안내 목록에 사유와 함께 나온다
  const missingText = (name) =>
    h.evaluate(
      `document.querySelector('[data-homework-missing="${name}"]')?.textContent.trim() ?? null`
    )
  const cellStatus = (table, name, key) =>
    h.evaluate(`(() => {
      const cell = document.querySelector('${table} [data-homework-row="${name}"] [data-homework-cell="${key}"]')
      if (!cell) return null
      const status = cell.querySelector('[data-homework-status]')
      return status ? status.dataset.homeworkStatus + ':' + status.textContent.trim() : 'none'
    })()`)

  await h.evaluate(`document.querySelector('button[aria-label="스케줄러 컨텐츠"]').click()`)
  await h.waitFor('숙제 표', () =>
    h.evaluate(`(() => {
      const rows = document.querySelectorAll('${DAILY} [data-homework-row]')
      const missing = document.querySelectorAll('[data-homework-missing]')
      return rows.length === 2 && missing.length === 2
    })()`)
  )

  const dailyHeaders = await headers(DAILY)
  h.check(
    'HW1 등록한 숙제만 칸으로 (소멸의 여로는 숨김, 몬스터파크는 표가 아니라 월드 공통 줄)',
    JSON.stringify(dailyHeaders) === JSON.stringify(['세르니움']),
    dailyHeaders
  )
  const monsterPark = await h.evaluate(`(() => {
    const box = document.querySelector('[data-homework-shared-section] [data-homework-shared="world"]')
    const status = box?.querySelector('[data-homework-shared-item="몬스터파크"] [data-homework-status]')
    return box ? box.querySelector('[data-homework-world-name]').textContent.trim() + '|' + (status ? status.dataset.homeworkStatus + ':' + status.textContent.trim() : 'none') : null
  })()`)
  h.check(
    'HW2 몬스터파크는 맨 위 공통 카드의 월드 줄(월드 이름)에 횟수(2 / 14 진행)',
    monsterPark === '스카니아|progress:2 / 14',
    monsterPark
  )
  const cells = [
    await cellStatus(DAILY, stale, 'daily:[일일 퀘스트] 세르니움 조사'),
    await cellStatus(DAILY, manualMark, 'daily:[일일 퀘스트] 세르니움 조사')
  ]
  h.check(
    'HW3 퀘스트는 완료·진행 중 표시',
    cells[0] === 'done:' && cells[1] === 'progress:진행 중',
    cells
  )
  const fullRow = await missingText(full)
  h.check(
    'HW4 일일·주간 콘텐츠가 없는 응답은 표 아래 안내 목록에 사유',
    fullRow?.includes('오늘 스케줄러 기록이 없습니다') === true,
    fullRow
  )
  const failRow = await missingText(apiFailure)
  h.check(
    'HW5 조회 실패(OPENAPI00004)는 받을 수 없다는 안내 (표에는 줄이 없음)',
    failRow?.includes('스케줄러 정보를 받을 수 없습니다') === true &&
      !(await h.evaluate(`!!document.querySelector('[data-homework-row="${apiFailure}"]')`)),
    failRow
  )
  // 표 전체 완료 수는 없고 캐릭터마다 등록한 숙제 완료 수만 보인다
  const rowCounts = (table) =>
    h.evaluate(
      `[...document.querySelectorAll('${table} [data-homework-row]')].map((row) => row.dataset.homeworkRow + ':' + (row.querySelector('[data-homework-row-count]')?.textContent.trim() ?? ''))`
    )
  const dailyCounts = await rowCounts(DAILY)
  h.check(
    'HW6 캐릭터별 등록한 숙제 완료 수 (표 전체 완료 수는 없음)',
    JSON.stringify(dailyCounts) === JSON.stringify([`${stale}:1/1`, `${manualMark}:0/1`]) &&
      !(await h.evaluate(
        `document.querySelector('${DAILY}').textContent.includes('등록한 컨텐츠')`
      )),
    dailyCounts
  )
  const weeklyHeaders = await headers(WEEKLY)
  const weeklyGroups = await h.evaluate(
    `[...document.querySelectorAll('${WEEKLY} thead tr:first-child th')].slice(1).map((th) => th.textContent.trim())`
  )
  h.check(
    'HW7 주간 표에는 에픽 던전 칸이 없고 길드가 맨 앞',
    JSON.stringify(weeklyHeaders) === JSON.stringify(['지하 수로', '무릉도장']) &&
      JSON.stringify(weeklyGroups) === JSON.stringify(['길드', '콘텐츠']),
    { weeklyHeaders, weeklyGroups }
  )
  const epic = await h.evaluate(`(() => {
    const box = document.querySelector('[data-homework-shared-section] > [data-homework-shared]')
    if (!box) return null
    return {
      items: [...box.querySelectorAll('[data-homework-shared-item]')].map((el) => el.dataset.homeworkSharedItem + ':' + el.dataset.homeworkStatus),
      count: box.querySelector('[data-homework-epic-count]').textContent.trim()
    }
  })()`)
  h.check(
    'HW9 맨 위 공통 카드 첫 줄은 에픽 던전 (끝낸 던전은 완료, 주 3종 중 1종)',
    JSON.stringify(epic) ===
      JSON.stringify({ items: ['하이마운틴:todo', '악몽선경:done'], count: '1/3종' }),
    epic
  )
  const culvert = await cellStatus(WEEKLY, stale, 'weekly:[길드] 지하 수로')
  const culvertHasCheck = await h.evaluate(
    `!!document.querySelector('${WEEKLY} [data-homework-row="${stale}"] [data-homework-cell="weekly:[길드] 지하 수로"] svg')`
  )
  h.check('HW10 지하 수로는 체크 없이 점수만', culvert === 'done:119,755' && !culvertHasCheck, {
    culvert,
    culvertHasCheck
  })
  const weeklyCounts = await rowCounts(WEEKLY)
  h.check(
    'HW11 주간 캐릭터별 완료 수에는 공유 숙제를 넣지 않는다 (1/2)',
    JSON.stringify(weeklyCounts) === JSON.stringify([`${stale}:1/2`, `${manualMark}:`]),
    weeklyCounts
  )
  const icons = await h.evaluate(`(() => {
    const headerIcons = [...document.querySelectorAll('[data-homework-table] thead [data-homework-icon]')]
    const shared = [...document.querySelectorAll('[data-homework-shared-item] img')]
    const all = [...headerIcons, ...shared]
    return { header: headerIcons.length, shared: shared.length, loaded: all.every((img) => img.complete && img.naturalWidth > 0) }
  })()`)
  h.check(
    'HW12 칸 머리와 공통 줄(에픽 던전 배너 2·몬스터파크 1)에 그림 (모두 불러옴)',
    icons.header === 3 && icons.shared === 3 && icons.loaded,
    icons
  )
  await h.shot('homework-registered')

  await h.clickButtonExact('전체')
  await h.sleep(250)
  const allHeaders = await headers(DAILY)
  h.check(
    'HW8 전체 보기는 등록하지 않은 숙제도 칸으로',
    allHeaders.includes('소멸의 여로') && allHeaders.length === 2,
    allHeaders
  )
  await h.shot('homework-all')

  await h.clickButtonExact('등록한 컨텐츠')

  // ? 단추: 스케줄러에 등록하라는 안내 팝업, 확인으로 닫힌다
  await h.evaluate(`document.querySelector('button[aria-label="등록한 컨텐츠 안내"]').click()`)
  await h.sleep(200)
  const helpText = await h.evaluate(
    `document.querySelector('[data-homework-register-help]')?.textContent ?? null`
  )
  await h.evaluate(
    `[...document.querySelectorAll('[data-homework-register-help] button')].find((b) => b.textContent.trim() === '확인')?.click()`
  )
  await h.sleep(200)
  const helpClosed = await h.evaluate(
    `document.querySelector('[data-homework-register-help]') === null`
  )
  h.check(
    'HW13 ? 단추는 스케줄러에 컨텐츠를 등록하라는 팝업을 열고, 확인으로 닫힌다',
    typeof helpText === 'string' &&
      helpText.includes('게임 스케줄러에 컨텐츠를 등록하세요') &&
      helpClosed,
    { helpText, helpClosed }
  )

  for (const name of [stale, manualMark, apiFailure]) h.setSchedulerResponse(name, null)
  await h.evaluate(`document.querySelector('button[aria-label="대시보드"]').click()`)
  await h.sleep(300)
}
