// 사냥 위젯 알람 시나리오: 버프 리필(30분)·반복 알람(분·초)을 켜고, 짧은 간격 알람이 실제로 울리는지,
// 창을 다시 불러와도 켠 상태가 이어지는지, 축소해도 알람 줄이 보이는지 확인한다.
// 알람은 렌더러의 실제 시계(Date.now)를 쓰므로 5초 간격으로 실제로 기다린다.

const PIP_URL = /view=hunting-pip/
const ROW = (id) => `[data-alarm="${id}"]`

module.exports = async function huntingAlarms(h) {
  await h.evaluate('window.pipApi.openHuntingPip()')
  const pip = await h.waitFor('hunting pip window', () => h.findWindow(PIP_URL))
  const inPip = (code) => h.evaluateIn(pip, code)
  await h.waitFor('alarm rows', () => inPip(`!!document.querySelector('${ROW('custom')}')`))

  // ── 0. 위젯은 앱 창 옆(오른쪽, 자리가 없으면 왼쪽, 둘 다 없으면 앱 창 안 오른쪽 위)에 뜬다 ─────
  const main = h.findWindow(/index\.html$/)
  const appBounds = main.getBounds()
  const pipBounds = pip.getBounds()
  const GAP = 8
  const placement =
    pipBounds.x === appBounds.x + appBounds.width + GAP
      ? 'right'
      : pipBounds.x + pipBounds.width === appBounds.x - GAP
        ? 'left'
        : pipBounds.x >= appBounds.x &&
            pipBounds.x + pipBounds.width <= appBounds.x + appBounds.width &&
            pipBounds.y >= appBounds.y
          ? 'inside'
          : 'elsewhere'
  h.check(
    'A0 사냥 위젯이 앱 창 옆에 뜬다 (옆이면 위쪽 끝을 맞춘다)',
    placement !== 'elsewhere' && (placement === 'inside' || pipBounds.y >= appBounds.y - 1),
    { placement, app: appBounds, pip: pipBounds }
  )

  const rowInfo = (id) =>
    inPip(`(() => {
      const row = document.querySelector('${ROW(id)}')
      if (!row) return null
      const toggle = row.querySelector('button[aria-pressed]')
      return {
        on: toggle.getAttribute('aria-pressed') === 'true',
        toggleDisabled: toggle.disabled,
        ringing: row.hasAttribute('data-ringing'),
        countdown: row.querySelector('.font-mono').textContent,
        status: row.querySelector('[role="status"]').textContent,
        inputsDisabled: [...row.querySelectorAll('input')].map((input) => input.disabled)
      }
    })()`)
  const clickToggle = (id) =>
    inPip(`(() => {
      const toggle = document.querySelector('${ROW(id)} button[aria-pressed]')
      if (!toggle || toggle.disabled) return false
      toggle.click()
      return true
    })()`)
  const setInterval = (minutes, seconds) =>
    inPip(`(() => {
      const [m, s] = document.querySelectorAll('${ROW('custom')} input')
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
      setter.call(m, ${JSON.stringify(minutes)})
      m.dispatchEvent(new Event('input', { bubbles: true }))
      setter.call(s, ${JSON.stringify(seconds)})
      s.dispatchEvent(new Event('input', { bubbles: true }))
      return true
    })()`)

  // ── 1. 처음에는 둘 다 꺼져 있고 간격만 보인다 ─────────────────────────────
  const buffOff = await rowInfo('buff')
  h.check(
    'A1 버프 리필 알람은 꺼진 채 30:00 간격을 보여 준다',
    !buffOff.on && buffOff.countdown === '30:00',
    buffOff
  )

  // ── 2. 5초보다 짧은 간격은 켤 수 없다 ────────────────────────────────────
  await setInterval('0', '3')
  await h.sleep(100)
  const tooShort = await rowInfo('custom')
  h.check(
    'A2 3초 간격은 켜기 버튼이 막힌다',
    tooShort.toggleDisabled && tooShort.countdown === '-:--',
    tooShort
  )

  // ── 3. 5초 간격으로 켜면 간격 입력이 잠기고, 5초 뒤 실제로 울린다 ──────────────
  await setInterval('0', '5')
  await h.sleep(100)
  h.check('A3 5초 간격 알람 켜기', await clickToggle('custom'))
  const started = await h.waitFor('custom on', async () => {
    const info = await rowInfo('custom')
    return info.on ? info : null
  })
  h.check(
    'A4 켜진 동안 간격 입력이 잠기고 남은 시간을 센다',
    started.inputsDisabled.every(Boolean) && ['0:05', '0:04'].includes(started.countdown),
    started
  )
  const rang = await h.waitFor(
    'custom ringing',
    async () => {
      const info = await rowInfo('custom')
      return info.ringing ? info : null
    },
    9000
  )
  h.check(
    'A5 5초 뒤 반복 알람이 울리고 화면 낭독기에도 알린다',
    rang.status === '반복 알람 시간입니다',
    rang
  )
  h.check('A6 울린 뒤 다음 주기를 다시 센다', ['0:05', '0:04'].includes(rang.countdown), rang)

  // ── 4. 버프 리필도 켜면 30분부터 센다 ─────────────────────────────────────
  h.check('A7 버프 리필 알람 켜기', await clickToggle('buff'))
  const buffOn = await h.waitFor('buff on', async () => {
    const info = await rowInfo('buff')
    return info.on ? info : null
  })
  h.check('A8 버프 리필은 30분부터 센다', ['30:00', '29:59'].includes(buffOn.countdown), buffOn)
  await h.shotWindow(pip, 'hunting-alarms-on')

  // ── 4-1. 소리 크기: 기본 70%, 0%면 끔(미리 듣기 막힘), 바꾼 값은 기억한다 ────────────
  const VOLUME = 'input[aria-label="알람 소리 크기"]'
  const volumeInfo = () =>
    inPip(`(() => {
      const slider = document.querySelector('${VOLUME}')
      if (!slider) return null
      const row = slider.parentElement
      return {
        value: slider.value,
        label: row.querySelector('span')?.textContent.trim(),
        previewDisabled: row.querySelector('button[aria-label="알람 소리 미리 듣기"]').disabled,
        saved: JSON.parse(localStorage.getItem('huntingPip.alarms') ?? '{}').volume
      }
    })()`)
  const setVolume = (value) =>
    inPip(`(() => {
      const slider = document.querySelector('${VOLUME}')
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
      setter.call(slider, ${JSON.stringify(String(value))})
      slider.dispatchEvent(new Event('input', { bubbles: true }))
      return true
    })()`)
  const defaultVolume = await volumeInfo()
  h.check(
    'A8a 소리 크기는 기본 70%, 미리 듣기를 누를 수 있다',
    defaultVolume?.value === '70' &&
      defaultVolume.label === '70%' &&
      !defaultVolume.previewDisabled,
    defaultVolume
  )
  await setVolume(0)
  await h.sleep(150)
  const muted = await volumeInfo()
  h.check(
    'A8b 0%로 내리면 [끔]으로 보이고 미리 듣기가 막히며 저장된다',
    muted?.label === '끔' && muted.previewDisabled && muted.saved === 0,
    muted
  )
  await setVolume(40)
  await h.sleep(150)
  const forty = await volumeInfo()
  h.check('A8c 40%로 올리면 40%로 저장된다', forty?.label === '40%' && forty.saved === 40, forty)

  // ── 5. 창을 다시 불러와도 켠 상태와 간격이 이어지고, 바로 울리지 않는다 ─────────
  pip.webContents.reload()
  await h.waitFor('pip reloaded', () => inPip(`!!document.querySelector('${ROW('custom')}')`))
  await h.sleep(600)
  const afterReload = { buff: await rowInfo('buff'), custom: await rowInfo('custom') }
  h.check(
    'A9 다시 불러와도 두 알람이 켜진 채 이어진다',
    afterReload.buff.on &&
      afterReload.custom.on &&
      afterReload.custom.inputsDisabled.every(Boolean),
    afterReload
  )
  h.check('A10 다시 불러온 직후에는 울리지 않는다', !afterReload.buff.ringing, afterReload.buff)
  h.check('A10b 다시 불러와도 소리 크기 40%가 이어진다', (await volumeInfo())?.value === '40')

  // ── 6. 접으면 타이머·알림 탭으로 하나만 보이고, 숨긴 알람도 계속 울린다 ─────────────
  const TAB = (name) => `[role="tablist"][aria-label="접은 위젯 보기"] [role="tab"]`
  const clickTab = (name) =>
    inPip(`(() => {
      const tab = [...document.querySelectorAll('${TAB()}')].find((el) => el.textContent.trim().startsWith(${JSON.stringify(name)}))
      if (!tab) return false
      tab.click()
      return true
    })()`)
  const compactInfo = () =>
    inPip(`(() => {
      const visible = (el) => !!el && el.offsetParent !== null
      const tabs = [...document.querySelectorAll('${TAB()}')].map((el) => ({ text: el.textContent.trim(), selected: el.getAttribute('aria-selected') === 'true', alert: el.dataset.alert === 'true' }))
      return {
        tabs,
        timerVisible: visible(document.querySelector('[data-pip-section="timer"]')),
        alarmVisible: visible(document.querySelector('[data-pip-section="alarm"]')),
        height: window.innerHeight
      }
    })()`)
  await inPip(`document.querySelector('button[aria-label="타이머만 보이게 줄이기"]').click()`)
  await h.waitFor('compact', async () => ((await compactInfo()).height < 300 ? true : null))
  await clickTab('타이머')
  await h.sleep(300)
  const timerTab = await compactInfo()
  h.check(
    'A11 접으면 타이머·알림 탭이 생기고, 타이머 탭은 타이머만 보인다 (알림 탭에 켜진 알람 수)',
    timerTab.tabs.length === 2 &&
      timerTab.tabs[0].selected &&
      timerTab.timerVisible &&
      !timerTab.alarmVisible &&
      timerTab.tabs[1].text.includes('2개 켜짐'),
    timerTab
  )
  const alerted = await h.waitFor(
    'alarm tab alert while hidden',
    async () => ((await compactInfo()).tabs[1]?.alert ? true : null),
    8000
  )
  h.check('A11a 타이머 탭을 보는 동안 숨긴 알람이 울리면 알림 탭이 깜빡인다', alerted === true)
  await h.shotWindow(pip, 'hunting-compact-timer-tab')

  await clickTab('알림')
  await h.sleep(300)
  const alarmTab = await compactInfo()
  const alarmBottom = await inPip(
    `document.querySelector('${VOLUME}').parentElement.getBoundingClientRect().bottom`
  )
  h.check(
    'A11b 알림 탭은 알람 두 줄과 소리 크기 줄이 잘리지 않고 보이고, 타이머 탭보다 창이 크다',
    alarmTab.tabs[1].selected &&
      alarmTab.alarmVisible &&
      !alarmTab.timerVisible &&
      alarmBottom <= alarmTab.height &&
      timerTab.height < alarmTab.height,
    { timerHeight: timerTab.height, alarmHeight: alarmTab.height, alarmBottom }
  )
  await h.shotWindow(pip, 'hunting-alarms-compact')
  await clickTab('타이머')
  await inPip(`document.querySelector('button[aria-label="기록 입력 펼치기"]').click()`)

  // ── 7. 끄면 꺼진 상태로 남는다 ─────────────────────────────────────────────
  await clickToggle('buff')
  await clickToggle('custom')
  await h.sleep(200)
  const off = { buff: await rowInfo('buff'), custom: await rowInfo('custom') }
  h.check(
    'A12 끄면 간격 표시로 돌아가고 입력이 다시 열린다',
    !off.buff.on &&
      !off.custom.on &&
      off.custom.countdown === '0:05' &&
      !off.custom.inputsDisabled.some(Boolean),
    off
  )
  pip.close()
}
