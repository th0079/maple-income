// 메인 창 제목 표시줄(L자 틀) 시나리오: Windows 제목 표시줄을 숨기고 화면이 맨 위 띠를 사이드바 색으로 그리며,
// 오른쪽 위 창 버튼 영역(titleBarOverlay)도 같은 색으로 칠한다. 창 버튼은 capturePage에 찍히지 않으므로 칠한 값을 가로채 비교한다.
const { nativeTheme } = require('electron')

/** 창 버튼 영역 높이 (Main TITLE_BAR_HEIGHT) */
const HEIGHT = 36

/** 지정 요소의 계산된 바탕·글자색을 #rrggbb로 (앱과 같은 방식: 캔버스에 칠해 읽는다) */
const readColorsExpr = (selector) => `(() => {
  const el = document.querySelector(${JSON.stringify(selector)})
  if (!el) return null
  const canvas = document.createElement('canvas')
  canvas.width = 1
  canvas.height = 1
  const context = canvas.getContext('2d', { willReadFrequently: true })
  const hex = (color) => {
    context.clearRect(0, 0, 1, 1)
    context.fillStyle = color
    context.fillRect(0, 0, 1, 1)
    const [r, g, b] = context.getImageData(0, 0, 1, 1).data
    return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')
  }
  const style = getComputedStyle(el)
  return { color: hex(style.backgroundColor), symbolColor: hex(style.color) }
})()`

const SIDEBAR_COLORS = readColorsExpr('nav')
const SPLASH_COLORS = readColorsExpr('[data-covers-title-bar]')

const LAYOUT = `(() => {
  const root = document.querySelector('nav').parentElement
  const probe = document.createElement('div')
  probe.className = 'fixed inset-0'
  document.body.appendChild(probe)
  const probeTop = probe.getBoundingClientRect().top
  probe.remove()
  return {
    titleBar: parseFloat(getComputedStyle(root).paddingTop),
    probeTop,
    mainTop: document.querySelector('main').getBoundingClientRect().top,
    overlayVisible: navigator.windowControlsOverlay?.visible ?? null,
    overlayHeight: navigator.windowControlsOverlay?.getTitlebarAreaRect().height ?? null
  }
})()`

module.exports = async function titleBar(h) {
  const win = h.findWindow(/index\.html$/)
  const calls = []
  const original = win.setTitleBarOverlay.bind(win)
  win.setTitleBarOverlay = (options) => {
    calls.push(options)
    return original(options)
  }

  const base = await h.evaluate(LAYOUT)
  h.check(
    `TB1 제목 표시줄(${HEIGHT}px) 아래에서 콘텐츠와 모달 배경이 시작한다`,
    base.titleBar === HEIGHT && base.probeTop === HEIGHT && base.mainTop === HEIGHT,
    base
  )

  // 테마를 바꿔 다시 불러오면: 시작 화면·창 버튼 영역·nativeTheme 모두 그 테마 색을 즉시 따른다(검은 시작 화면으로 되돌리지 않음)
  const previousTheme = await h.evaluate(`localStorage.getItem('theme')`)
  for (const { theme, expectedThemeSource } of [
    { theme: 'light', expectedThemeSource: 'light' },
    { theme: 'midnight', expectedThemeSource: 'dark' }
  ]) {
    calls.length = 0
    await h.evaluate(`localStorage.setItem('theme', '${theme}'); location.reload(); true`)
    const splashColors = await h.waitFor(
      `splash visible (${theme})`,
      () => h.evaluate(SPLASH_COLORS),
      15000
    )
    await h.waitFor(
      `title bar synced (${theme})`,
      () =>
        h.evaluate(
          `!!document.querySelector('nav') && !document.querySelector('[data-covers-title-bar]')`
        ),
      30000
    )
    await h.sleep(300)
    const expected = await h.evaluate(SIDEBAR_COLORS)
    const last = calls[calls.length - 1]
    h.check(
      `TB2 ${theme}: 시작 화면·창 버튼 영역·nativeTheme이 검은 깜빡임 없이 테마 색으로 맞는다`,
      splashColors?.color === expected.color &&
        calls.every((c) => c.color !== '#0d1117') &&
        last?.color === expected.color &&
        last?.symbolColor === expected.symbolColor &&
        nativeTheme.themeSource === expectedThemeSource,
      {
        splashColors,
        calls: [...calls],
        expected,
        themeSource: nativeTheme.themeSource,
        expectedThemeSource
      }
    )
  }

  // 확대하면 제목 표시줄(CSS px)이 창 버튼 영역 높이(HEIGHT DIP)를 따라 줄어든다
  win.webContents.setZoomFactor(1.5)
  await h.sleep(600)
  const zoomed = await h.evaluate(LAYOUT)
  win.webContents.setZoomFactor(1)
  await h.sleep(400)
  h.check(
    'TB3 확대해도 제목 표시줄이 창 버튼 영역 높이와 맞는다',
    Math.abs(zoomed.titleBar * 1.5 - HEIGHT) <= 1.5 &&
      Math.abs(zoomed.probeTop - zoomed.titleBar) < 0.5,
    zoomed
  )

  // 전체 화면에서는 창 버튼만 사라지고 창 버튼 영역 높이는 그대로라 제목 표시줄(L자 틀)이 유지된다
  win.setFullScreen(true)
  await h.waitFor('full screen', () => win.isFullScreen(), 5000)
  await h.sleep(800)
  const fullScreen = await h.evaluate(LAYOUT)
  win.setFullScreen(false)
  await h.waitFor('leave full screen', () => !win.isFullScreen(), 5000)
  await h.sleep(800)
  const restored = await h.evaluate(LAYOUT)
  h.check(
    'TB4 전체 화면을 오가도 제목 표시줄이 창 버튼 영역 높이와 맞는다',
    fullScreen.overlayVisible === true &&
      fullScreen.titleBar === HEIGHT &&
      fullScreen.overlayHeight === HEIGHT &&
      restored.titleBar === HEIGHT,
    { fullScreen, restored }
  )

  win.setTitleBarOverlay = original
  await h.evaluate(
    previousTheme === null
      ? `localStorage.removeItem('theme'); location.reload(); true`
      : `localStorage.setItem('theme', ${JSON.stringify(previousTheme)}); location.reload(); true`
  )
  await h.sleep(500)
  await h.waitFor(
    'restore theme',
    () =>
      h.evaluate(
        `!!document.querySelector('nav') && !document.querySelector('[data-covers-title-bar]')`
      ),
    30000
  )
}
