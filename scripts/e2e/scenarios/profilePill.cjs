// 대시보드 프로필 알약 배치 시나리오: 가장 긴 표시명(한글 8글자)으로 창 폭을 바꿔 가며
// 알약(사진·이름·계정 레벨)과 퀘스트·업적 단추, 오른쪽 조작 단추가 잘리거나 겹치지 않는지 본다.
// 공간이 모자라면 오른쪽 단추가 다음 줄로 내려가야 한다 (알약을 줄여 이름을 자르지 않는다).
// E2E는 가상 시각이라 칭호·연속 출석이 없으므로, 마지막에 가장 긴 칭호·연속 365일·업적 329개를
// 화면에 직접 넣어 가장 넓은 경우도 잰다 (끝나면 다시 불러와 되돌린다).

const LONG_NAME = '메이플최고모험가'
const LONG_TITLE = '익셉셔널 해머 완전 수집'
const WIDTHS = [960, 1100, 1440]

const MEASURE = `(() => {
  const pill = document.querySelector('[data-profile-pill]')
  const name = pill.querySelector('[data-profile-name]')
  const level = pill.querySelector('[data-account-level]')
  const main = document.querySelector('main')
  const box = (el) => {
    const r = el.getBoundingClientRect()
    return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom) }
  }
  const controls = [
    ['pill', pill],
    ['streak', document.querySelector('[data-progress-shortcuts] [aria-label^="연속 출석"]')],
    ['quest', document.querySelector('button[aria-label^="오늘의 퀘스트"]')],
    ['trophy', document.querySelector('button[aria-label^="업적 "]')],
    ['refresh', document.querySelector('button[aria-label="새로고침·동기화"]')],
    ['add', [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === '캐릭터 추가')],
    ['help', document.querySelector('button[aria-label="보스 추적 모드 안내"]')]
  ].filter(([, el]) => el)
  const boxes = controls.map(([key, el]) => ({ key, ...box(el) }))
  const overlaps = []
  for (let i = 0; i < boxes.length; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) {
      const a = boxes[i]
      const b = boxes[j]
      if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) {
        overlaps.push(a.key + '/' + b.key)
      }
    }
  }
  const content = box(main)
  const outside = boxes.filter((b) => b.right > content.right || b.left < content.left).map((b) => b.key)
  // 알약 안 요소가 알약 밖으로 넘치지 않는지 (사진은 위·아래로만 튀어나온다)
  const pillBox = box(pill)
  const spill = [...pill.querySelectorAll('*')].filter((el) => {
    const r = el.getBoundingClientRect()
    return r.width > 0 && (r.right > pillBox.right + 1 || r.left < pillBox.left - 1)
  }).length
  return {
    controls: boxes.map((b) => b.key),
    overlaps,
    outside,
    spill,
    nameTruncated: name.scrollWidth > name.clientWidth + 1,
    levelOverflow: level.scrollWidth > level.clientWidth + 1,
    titleTruncated: (() => {
      const title = pill.querySelector('[data-account-title]')
      return title.scrollWidth > title.clientWidth + 1
    })(),
    pillWidth: pillBox.right - pillBox.left,
    rows: new Set(boxes.map((b) => Math.round((b.top + b.bottom) / 2 / 20))).size
  }
})()`

const ok = (layout) =>
  layout.controls.length >= 6 &&
  layout.overlaps.length === 0 &&
  layout.outside.length === 0 &&
  layout.spill === 0 &&
  !layout.nameTruncated &&
  !layout.levelOverflow &&
  !layout.titleTruncated

module.exports = async function profilePill(h) {
  const main = h.findWindow(/index\.html$/)
  const [originalWidth, originalHeight] = main.getSize()
  const original = await h.evaluate('window.profileApi.getUserProfile()')

  const reloadDashboard = async () => {
    await h.evaluate('setTimeout(() => location.reload(), 50); true')
    await h.sleep(1500)
    await h.waitFor('dashboard after reload', () =>
      h.evaluate(`!!document.querySelector('button[aria-label="대시보드"]')`)
    )
    await h.evaluate(`document.querySelector('button[aria-label="대시보드"]').click()`)
    await h.waitFor('profile pill', () =>
      h.evaluate(`!!document.querySelector('[data-profile-pill] [data-account-level]')`)
    )
  }

  // 가장 높은 배경(메이플 마스터, 2px 흐르는 테두리)의 클래스를 설정의 미리보기에서 가져온다
  await h.evaluate(`document.querySelector('button[aria-label="설정"]').click()`)
  await h.waitFor('settings', () =>
    h.evaluate(`!!document.querySelector('#settings-tab-achievement')`)
  )
  await h.evaluate(`document.querySelector('#settings-tab-achievement').click()`)
  await h.sleep(300)
  const mapleSkin = await h.evaluate(`(() => {
    const preview = document.querySelector('[data-pill-skin-option="maple"] > div')
    const layout = new Set(['flex', 'h-10', 'items-center', 'gap-2', 'rounded-full', 'pr-3', 'opacity-75'])
    return [...preview.classList].filter((name) => !layout.has(name)).join(' ')
  })()`)

  await h.evaluate(`window.profileApi.setUserProfile({ nickname: ${JSON.stringify(LONG_NAME)} })`)
  await reloadDashboard()
  const skin = await h.evaluate(`document.querySelector('[data-profile-pill]').dataset.pillSkin`)
  h.check('PP0 업적이 없으면 프로필 알약은 기본 배경', skin === 'plain', skin)

  for (const width of WIDTHS) {
    main.setSize(width, originalHeight)
    await h.sleep(500)
    const layout = await h.evaluate(MEASURE)
    h.check(
      `PP${width} 창 폭 ${width}px: 알약·퀘스트·업적·조작 단추가 겹치거나 잘리지 않고 이름도 다 보인다`,
      ok(layout),
      layout
    )
    if (width === WIDTHS[0]) await h.shot('profile-pill-960')
  }

  // 가장 넓은 경우: 긴 칭호 · 메이플 마스터 배경 · 연속 출석 365일 · 퀘스트 5/5 · 업적 343개
  await h.evaluate(`(() => {
    const pill = document.querySelector('[data-profile-pill]')
    const title = pill.querySelector('[data-account-title]')
    title.textContent = ${JSON.stringify(LONG_TITLE)}
    pill.querySelector('[data-account-level]').textContent = 'Lv.99'
    pill.querySelector('[data-pill-skin-layer] > span').className =
      'block h-full w-full rounded-full ' + ${JSON.stringify(mapleSkin)}
    const shortcuts = document.querySelector('[data-progress-shortcuts]')
    const quest = shortcuts.querySelector('button[aria-label^="오늘의 퀘스트"]')
    quest.querySelector('[data-shortcut-count]').textContent = '5/5'
    shortcuts.querySelector('button[aria-label^="업적 "] [data-shortcut-count]').textContent = '329'
    if (!shortcuts.querySelector('[aria-label^="연속 출석"]')) {
      const streak = quest.cloneNode(true)
      streak.setAttribute('aria-label', '연속 출석 365일, 출석·펫 보기')
      streak.querySelector('[data-shortcut-count]').textContent = '365일'
      shortcuts.insertBefore(streak, quest)
    }
    return true
  })()`)
  // 2px 흐르는 테두리 배경도 왼쪽 끝이 사진(진행도 원) 안에 숨는다: 배경 층 왼쪽 반원 가운데
  // 사진 가운데보다 왼쪽에 있는 점은 모두 사진 원 안이어야 한다 (예전에는 원 밖으로 비쳤다)
  const capHidden = await h.evaluate(`(() => {
    const pill = document.querySelector('[data-profile-pill]')
    const avatar = pill.querySelector(':scope > button').getBoundingClientRect()
    const layer = pill.querySelector('[data-pill-skin-layer]').getBoundingClientRect()
    const R = avatar.width / 2
    const ax = avatar.left + R
    const ay = avatar.top + avatar.height / 2
    const r = layer.height / 2
    const cx = layer.left + r
    const cy = layer.top + r
    let worst = -Infinity
    for (let degree = 90; degree <= 270; degree += 5) {
      const t = (degree * Math.PI) / 180
      const x = cx + r * Math.cos(t)
      const y = cy + r * Math.sin(t)
      if (x < ax) worst = Math.max(worst, Math.hypot(x - ax, y - ay) - R)
    }
    return { worst: Math.round(worst * 10) / 10, layerLeft: Math.round(layer.left - avatar.left) }
  })()`)
  h.check(
    'PPS 흐르는 테두리 배경도 왼쪽 끝이 진행도 원 밖으로 비치지 않는다',
    capHidden.worst <= 0.5,
    capHidden
  )

  // 링과 사진 사이 빈틈(반지름 24~26px)으로 뒤의 프로필 배경이 비치지 않는다: 배경 층이 깔린 오른쪽 절반의
  // 빈틈 가운데(반지름 25px) 화소가 바닥 원판(앱 바탕)색과 같아야 한다
  const gap = await h.evaluate(`(() => {
    const pill = document.querySelector('[data-profile-pill]')
    const avatar = pill.querySelector(':scope > button')
    const rect = avatar.getBoundingClientRect()
    const backdrop = avatar.querySelector('[data-avatar-backdrop]')
    // oklch 등 어떤 형식이든 캔버스에 칠해 sRGB 값으로 읽는다
    let color = []
    if (backdrop) {
      const canvas = document.createElement('canvas')
      canvas.width = 1
      canvas.height = 1
      const context = canvas.getContext('2d')
      context.fillStyle = getComputedStyle(backdrop).backgroundColor
      context.fillRect(0, 0, 1, 1)
      color = [...context.getImageData(0, 0, 1, 1).data.slice(0, 3)]
    }
    return {
      rect: { x: Math.floor(rect.left), y: Math.floor(rect.top), width: Math.ceil(rect.width), height: Math.ceil(rect.height) },
      center: { x: rect.left + rect.width / 2 - Math.floor(rect.left), y: rect.top + rect.height / 2 - Math.floor(rect.top) },
      color
    }
  })()`)
  const distance = (rgb) => Math.max(...rgb.map((value, k) => Math.abs(value - gap.color[k])))
  /** 빈틈 가운데(반지름 25px) 표본 화소. 빈틈은 화면 배율에 따라 2~3화소라 가장자리 번짐을 피하려고
   *  표본마다 주변 3×3 중 앱 바탕색에 가장 가까운 화소를 본다 (배경이 비치면 빈틈 전체가 물들어 가까운 화소가 없다) */
  const sampleGap = async () => {
    await h.sleep(300)
    main.webContents.invalidate()
    await h.sleep(150)
    const image = await main.webContents.capturePage(gap.rect)
    const size = image.getSize()
    const scale = size.width / gap.rect.width
    const bitmap = image.toBitmap() // BGRA
    const samples = [-60, -30, 0, 30, 60].map((degree) => {
      const t = (degree * Math.PI) / 180
      const cx = Math.round((gap.center.x + 25 * Math.cos(t)) * scale)
      const cy = Math.round((gap.center.y + 25 * Math.sin(t)) * scale)
      let best = null
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const i = ((cy + dy) * size.width + (cx + dx)) * 4
          const rgb = [bitmap[i + 2], bitmap[i + 1], bitmap[i]]
          if (!best || distance(rgb) < distance(best)) best = rgb
        }
      }
      return best
    })
    return { samples, off: samples.filter((rgb) => gap.color.length !== 3 || distance(rgb) > 6) }
  }
  // 대조: 바닥 원판을 숨기면 같은 검사가 비침을 잡아낸다 (검사가 실제로 비침을 볼 수 있는지 확인)
  const setBackdrop = (visible) =>
    h.evaluate(
      `document.querySelector('[data-avatar-backdrop]').style.visibility = '${visible ? '' : 'hidden'}'; true`
    )
  await setBackdrop(false)
  const without = await sampleGap()
  await setBackdrop(true)
  const withBackdrop = await sampleGap()
  h.check(
    'PPG0 (대조) 바닥 원판이 없으면 링과 사진 사이 빈틈으로 프로필 배경이 비친다',
    without.off.length > 0,
    { expected: gap.color, samples: without.samples }
  )
  h.check(
    'PPG 링과 사진 사이 빈틈으로 프로필 배경이 비치지 않는다 (바닥 원판 = 앱 바탕색)',
    withBackdrop.off.length === 0,
    { expected: gap.color, samples: withBackdrop.samples }
  )
  for (const width of WIDTHS) {
    main.setSize(width, originalHeight)
    await h.sleep(500)
    const layout = await h.evaluate(MEASURE)
    h.check(
      `PPW${width} 창 폭 ${width}px, 칭호·연속 출석·업적 수가 길 때도 겹치거나 잘리지 않는다 (칭호도 다 보인다)`,
      ok(layout),
      layout
    )
    if (width === WIDTHS[0]) await h.shot('profile-pill-960-widest')
  }

  main.setSize(originalWidth, originalHeight)
  await h.evaluate(
    `window.profileApi.setUserProfile({ nickname: ${JSON.stringify(original?.nickname ?? '')} })`
  )
  await reloadDashboard()
}
