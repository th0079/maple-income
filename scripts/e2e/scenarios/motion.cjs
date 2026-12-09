// 움직임 시나리오: 페이지를 열 때 카드·목록은 움직이지 않고, 가계부에 항목을 추가하면 그 줄만 미끄러져 들어오며
// (잠시 뒤 표시가 빠진다), 순이익 숫자는 움직이지 않고 바로 바뀐다.

const ROW_ANIMATION = '.animate-row-enter'

module.exports = async function motion(h) {
  const goTo = (label) =>
    h.evaluate(`(() => {
      const nav = document.querySelector('button[aria-label="${label}"]')
      if (!nav) return false
      nav.click()
      return true
    })()`)
  const netText = () =>
    h.evaluate(`(() => {
      const label = [...document.querySelectorAll('p')].find((p) => p.textContent.trim() === '가계부 순이익')
      return label?.nextElementSibling?.textContent.trim() ?? null
    })()`)
  const freshRows = () => h.evaluate(`document.querySelectorAll('main ${ROW_ANIMATION}').length`)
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

  h.check('M1 [가계부]로 이동', await goTo('가계부'))
  await h.waitFor('ledger page', async () => (await netText()) !== null)
  h.check(
    'M2 페이지를 열 때 페이지 안 덩어리는 움직이지 않는다',
    await h.evaluate(
      `[...document.querySelector('main > *').children].every((el) => getComputedStyle(el).animationName === 'none')`
    )
  )

  // 10억 수입을 추가한다 (기본 구분은 수입)
  await h.evaluate(`(() => {
    const input = [...document.querySelectorAll('input[inputmode="numeric"]')].find((el) => el.placeholder === '0')
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    setter.call(input, '1000000000')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })()`)
  h.check('M3 [추가] 클릭', await h.clickButtonExact('추가'))

  const reached = await h
    .waitFor('net is 10억', async () => (await netText()) === '10억', 3000)
    .catch(() => false)
  h.check('M4 순이익이 10억으로 바뀐다', reached, await netText())
  const ledgerToast = await h
    .waitFor('ledger toast', () => successToast('사냥 추가'), 2000)
    .catch(() => null)
  h.check(
    'M4b 추가하면 오른쪽 아래에 완료 알림 (카테고리·금액)',
    toastAtBottomRight(ledgerToast) && ledgerToast.text.includes('사냥 추가 · 10억'),
    ledgerToast
  )

  // 줄: 새 줄 하나만 등장 애니메이션
  const freshCount = await h
    .waitFor('fresh row', async () => ((await freshRows()) > 0 ? await freshRows() : null), 1000)
    .catch(() => 0)
  h.check('M6 새로 추가한 줄 하나만 미끄러져 들어온다', freshCount === 1, freshCount)
  // 새 줄 표시는 1.2초 뒤 빠진다 (창이 가려지면 타이머가 늦게 돌 수 있어 3초까지 기다린다)
  const cleared = await h
    .waitFor('fresh row cleared', async () => (await freshRows()) === 0, 3000)
    .catch(() => false)
  h.check('M7 잠시 뒤에는 새 줄 표시가 빠진다', cleared)

  await goTo('대시보드')
  await h.sleep(400)
}
