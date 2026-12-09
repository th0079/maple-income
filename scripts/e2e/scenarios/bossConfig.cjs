// 보스 설정 팝업 시나리오: 대시보드 캐릭터 카드의 [보스 설정]을 열면 보스가 한 줄에 하나씩, 입장 레벨이 높은
// 보스부터 놓이고(이름 아래 Lv.N), 선택한 보스 줄에는 1인 수익이 보인다.

module.exports = async function bossConfig(h) {
  const f = h.fixtures
  // 대시보드 캐릭터 카드: 카드 이름(p) → 모드 스위치가 하나만 든 가장 가까운 조상 (앞 시나리오가 화면을 다시 불러와
  // 실행기가 넣어 둔 찾기 함수가 사라질 수 있어 여기서 다시 정의한다)
  const CARD = `((name) => {
    const labels = [...document.querySelectorAll('p')].filter((p) => p.className.includes('text-[15px]') && p.textContent.trim() === name)
    for (const label of labels) {
      let el = label
      while (el && el.querySelectorAll('[role="switch"]').length === 0) el = el.parentElement
      if (el && el.querySelectorAll('[role="switch"]').length === 1) return el
    }
    return null
  })(${JSON.stringify(f.NAMES.full)})`
  await h.evaluate(`document.querySelector('button[aria-label="대시보드"]')?.click()`)
  await h.waitFor('dashboard cards', () => h.evaluate(`!!${CARD}`))

  // [이미지로 저장]은 실현 수익 카드 제목 옆에 있다 (예상 수익 카드에는 없다)
  const exportPlace = await h.evaluate(`(() => {
    document.querySelector('main')?.scrollTo(0, 0)
    const button = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === '이미지로 저장')
    const card = button?.closest('.rounded-2xl')
    return card ? card.querySelector('p')?.textContent.trim() ?? null : null
  })()`)
  h.check(
    'K0 [이미지로 저장]은 실현 수익 카드에 있다',
    exportPlace === '이번 주 실현 수익 (클리어 보스 기준)',
    exportPlace
  )
  await h.shot('K0-dashboard-top')

  // 카드의 [보스 설정] (접혀 있으면 펼친 뒤 누른다)
  const openConfig = () =>
    h.evaluate(`(() => {
      const card = ${CARD}
      if (!card) return false
      let button = card.querySelector('button[title="보스 설정"]')
      if (!button) {
        card.querySelector('.cursor-pointer')?.click()
        button = card.querySelector('button[title="보스 설정"]')
      }
      if (!button) return false
      button.click()
      return true
    })()`)
  h.check(
    'K1 [보스 설정] 열기',
    await h.waitFor('open boss config', openConfig, 5000).catch(() => false)
  )
  await h.waitFor('boss config modal', () =>
    h.evaluate(
      `[...document.querySelectorAll('h3')].some((el) => el.textContent.includes('보스 설정'))`
    )
  )
  await h.sleep(300)

  // 줄마다 이름·가장 비싼 난이도 가격·1인 수익
  const rows = await h.evaluate(`(() => {
    const units = { 조: 1e12, 억: 1e8, 만: 1e4 }
    const parse = (text) => {
      let sum = 0
      for (const [, num, unit] of (text ?? '').matchAll(/([0-9][0-9.,]*)(조|억|만)?/g)) {
        sum += Number(num.replace(/,/g, '')) * (units[unit] ?? 1)
      }
      return sum
    }
    const modal = [...document.querySelectorAll('h3')].find((el) => el.textContent.includes('보스 설정')).closest('.shadow-2xl')
    return [...modal.querySelectorAll('ul > li')].map((li) => {
      const prices = [...li.querySelectorAll('button[aria-pressed]')].map((b) => parse(b.lastElementChild?.textContent))
      return {
        name: li.querySelector('p[title]')?.title,
        lowest: prices.length ? Math.min(...prices) : 0,
        highest: prices.length ? Math.max(...prices) : 0,
        level: Number((li.querySelector('[title="입장 레벨"]')?.textContent ?? '').replace(/[^0-9]/g, '')) || 0,
        selected: li.querySelector('button[aria-pressed="true"]') !== null,
        income: li.lastElementChild?.textContent.trim()
      }
    })
  })()`)
  // 처음 정렬은 기본 순 = 게임 보스 목록의 거꾸로 (주간 탭: 유피테르가 맨 위, 데미안이 스우보다 위)
  const rowIndex = (name) => rows.findIndex((row) => row.name === name)
  h.check(
    'K2 보스가 한 줄에 하나씩, 기본 순 (최신 보스가 위)',
    rows.length > 3 &&
      new Set(rows.map((row) => row.name)).size === rows.length &&
      rows[0]?.name === '유피테르' &&
      rowIndex('데미안') !== -1 &&
      rowIndex('데미안') < rowIndex('스우'),
    rows.map((row) => `${row.name}:Lv.${row.level}:${row.lowest}`)
  )
  h.check(
    'K3 선택한 보스 줄에는 1인 수익, 고르지 않은 줄은 –',
    rows.some((row) => row.selected) &&
      rows.every((row) =>
        row.selected ? row.income !== '–' && row.income.length > 0 : row.income === '–'
      ),
    rows.filter((row) => row.selected).map((row) => `${row.name}:${row.income}`)
  )
  await h.shot('K-boss-config')

  // ── 시즌 탭: 보스별 가격 입력은 콤마·조억만 힌트와 함께 바로 저장되고, 아래 시즌 보스 줄 가격에 반영된다 ──
  h.check(
    'K4 [시즌] 탭 클릭',
    await h.clickButtonExact('시즌', '[role="group"][aria-label="보스 주기"]')
  )
  const NORMAL_INPUT = 'input[aria-label="메이린 노멀 결정 가격"]'
  await h.waitFor('season price input', () =>
    h.evaluate(`!!document.querySelector('${NORMAL_INPUT}')`)
  )
  const typeSeasonPrice = (raw) =>
    h.evaluate(`(() => {
      const input = document.querySelector('${NORMAL_INPUT}')
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
      setter.call(input, ${JSON.stringify(raw)})
      input.dispatchEvent(new Event('input', { bubbles: true }))
      return true
    })()`)
  await typeSeasonPrice('1234567890')
  await h.sleep(300)
  const season = await h.evaluate(`(() => {
    const input = document.querySelector('${NORMAL_INPUT}')
    const box = input.parentElement
    const meilinRow = [...document.querySelectorAll('ul > li')].find((li) => li.textContent.includes('메이린'))
    const chip = meilinRow
      ? [...meilinRow.querySelectorAll('button[aria-pressed]')].find((b) => b.textContent.startsWith('노멀'))
      : null
    return { value: input.value, hint: box.textContent.replace('메소', '').trim(), chip: chip?.textContent.trim() ?? null }
  })()`)
  const savedSeason = (await h.evaluate('window.storeApi.getSettings()'))?.seasonBossPrices
  h.check(
    'K5 시즌 보스(메이린) 노멀 가격: 콤마 표시·조억만 힌트·바로 저장·아래 줄에 반영',
    season.value === '1,234,567,890' &&
      season.hint.includes('12억') &&
      savedSeason?.byBoss?.['메이린']?.normal === 1234567890 &&
      season.chip?.includes('12.35억'),
    { season, savedSeason }
  )
  await h.shot('K-season-price')
  await typeSeasonPrice('')
  await h.sleep(200)
  await h.clickButtonExact('주간', '[role="group"][aria-label="보스 주기"]')

  // ── 결정 가격 직접 수정: 카링 이지(선택됨)를 4.2억으로 → 저장(앱 가격 함께)·예상 수익 반영·[수정] 표시·되돌리기 ──
  await h.sleep(200)
  const incomeBadge = () =>
    h.evaluate(
      `document.querySelector('[title="선택한 보스 전체의 예상 수익 (파티원 수 반영)"]')?.textContent.trim() ?? null`
    )
  const parseMeso = (text) => {
    const units = { 조: 1e12, 억: 1e8, 만: 1e4 }
    let sum = 0
    for (const [, num, unit] of (text ?? '').matchAll(/([0-9][0-9.,]*)(조|억|만)?/g)) {
      sum += Number(num.replace(/,/g, '')) * (units[unit] ?? 1)
    }
    return sum
  }
  const incomeBefore = parseMeso(await incomeBadge())
  h.check(
    'K6 [가격 수정] 클릭',
    await h.evaluate(`(() => {
      const button = [...document.querySelectorAll('button[aria-pressed]')].find((b) => b.textContent.trim().startsWith('가격 수정'))
      if (!button) return false
      button.click()
      return true
    })()`)
  )
  const KARING = 'input[aria-label="카링 이지 결정 가격"]'
  await h.waitFor('price edit inputs', () => h.evaluate(`!!document.querySelector('${KARING}')`))
  await h.evaluate(`(() => {
    const input = document.querySelector('${KARING}')
    input.focus()
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    setter.call(input, '420000000')
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.blur()
    return true
  })()`)
  const saved = await h.waitFor('override saved', async () => {
    const settings = await h.evaluate('window.storeApi.getSettings()')
    return settings?.bossPriceOverrides?.['카링__이지'] ?? null
  })
  h.check(
    'K7 직접 넣은 가격은 그때의 앱 가격과 함께 저장된다',
    saved.price === 420000000 && saved.basePrice === 320000000,
    saved
  )
  const incomeAfter = parseMeso(await incomeBadge())
  h.check(
    'K8 선택한 보스의 예상 수익 합계가 1억 늘어난다 (수익 계산에 반영)',
    Math.round((incomeAfter - incomeBefore) / 1e6) === 100,
    { incomeBefore, incomeAfter }
  )
  await h.shot('K-price-edit')
  await h.evaluate(
    `[...document.querySelectorAll('button[aria-pressed]')].find((b) => b.textContent.trim().startsWith('가격 수정'))?.click()`
  )
  await h.sleep(200)
  const karingChip = await h.evaluate(
    `[...document.querySelectorAll('ul > li button[aria-pressed]')].find((b) => b.closest('li').querySelector('p[title]')?.title === '카링' && b.textContent.startsWith('이지'))?.textContent.trim() ?? null`
  )
  h.check(
    'K9 수정 모드를 끄면 고친 버튼에 [수정] 표시',
    karingChip?.includes('4.2억') && karingChip.includes('수정'),
    karingChip
  )

  // 되돌리기
  await h.evaluate(
    `[...document.querySelectorAll('button[aria-pressed]')].find((b) => b.textContent.trim().startsWith('가격 수정'))?.click()`
  )
  h.check('K10 [모두 앱 가격으로] 클릭', await h.clickButtonExact('모두 앱 가격으로'))
  const cleared = await h.waitFor('overrides cleared', async () => {
    const settings = await h.evaluate('window.storeApi.getSettings()')
    return Object.keys(settings?.bossPriceOverrides ?? {}).length === 0 ? true : null
  })
  h.check(
    'K11 모두 되돌리면 저장값이 비고 예상 수익도 원래대로',
    cleared === true &&
      Math.round(parseMeso(await incomeBadge()) / 1e6) === Math.round(incomeBefore / 1e6)
  )

  // 닫기 (바꾼 것이 없으니 바로 닫힌다)
  await h.evaluate(`document.querySelector('button[aria-label="닫기"]')?.click()`)
  await h.sleep(300)
}
