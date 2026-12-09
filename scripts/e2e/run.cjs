// E2E 실행기 (Electron 메인 프로세스에서 돈다. 직접 실행하지 말고 `npm run test:e2e`로 실행한다).
// 빌드된 앱(out/)을 격리된 userData로 띄우고, 가짜 데이터·가상 시각·넥슨 API 대역으로 화면을 조작해 검증한다.
// 외부 네트워크는 모두 막는다 (넥슨 API는 대역 응답, 그 밖의 요청은 차단).
const { app, BrowserWindow, session } = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const fixtures = require('./fixtures.cjs')

const REPO = path.resolve(__dirname, '../..')
const OUTPUT = process.env.E2E_OUTPUT_DIR || path.join(__dirname, '.output')
const SHOTS = path.join(OUTPUT, 'shots')
const USER_DATA = path.join(OUTPUT, 'userdata')
// 빌드된 앱은 개발 모드(패키징 전)라 userData 아래 dev/에 app-data.dev.db와 virtual-time.json을 둔다
const APP_DATA = path.join(USER_DATA, 'dev')
const NEXON_API = 'https://open.api.nexon.com/'
const TIMEOUT_MS = Number(process.env.E2E_TIMEOUT_MS || 240000)

fs.mkdirSync(SHOTS, { recursive: true })
app.setPath('userData', USER_DATA)

const characters = fixtures.buildCharacters()
const schedulerFixtures = fixtures.buildSchedulerFixtures(characters)
const schedulerOverrides = new Map()
const schedulerCalls = new Map()
const ocidOf = (name) => characters.find((c) => c.name === name).ocid

function seedAppData() {
  fs.mkdirSync(APP_DATA, { recursive: true })
  const Database = require('better-sqlite3')
  const db = new Database(path.join(APP_DATA, 'app-data.dev.db'))
  // 앱의 SqliteRepository와 같은 테이블. 넣지 않은 키는 앱이 처음 열 때 기본값으로 채운다
  db.exec(`
    CREATE TABLE IF NOT EXISTS app_state (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `)
  const put = db.prepare('INSERT INTO app_state (key, value) VALUES (?, ?)')
  put.run('characters', JSON.stringify(characters))
  put.run('dropItems', JSON.stringify(fixtures.DROP_ITEMS))
  put.run(
    'settings',
    JSON.stringify({
    apiKey: 'e2e-dummy-key',
    seasonBossPrices: { byBoss: { 메이린: { normal: 0, hard: 0 }, 카이: { normal: 0, hard: 0 } } }
  })
  )
  put.run(
    'resetTimestamps',
    JSON.stringify({
      lastDailyReset: '2026-10-06T15:00:00.000Z',
      lastWeeklyReset: fixtures.LAST_WEEKLY_RESET,
      lastMonthlyReset: '2026-09-30T15:00:00.000Z'
    })
  )
  db.close()
  fs.writeFileSync(
    path.join(APP_DATA, 'virtual-time.json'),
    JSON.stringify({ iso: fixtures.VIRTUAL_NOW })
  )
}

function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' }
  })
}

function mockNexon(url) {
  const ocid = url.searchParams.get('ocid')
  if (url.pathname === '/maplestory/v1/scheduler/character-state') {
    schedulerCalls.set(ocid, (schedulerCalls.get(ocid) ?? 0) + 1)
    const body = schedulerOverrides.has(ocid)
      ? schedulerOverrides.get(ocid)
      : schedulerFixtures[ocid]
    if (!body || body.error) {
      return jsonResponse(400, {
        error: { name: 'OPENAPI00004', message: 'e2e: invalid identifier' }
      })
    }
    return jsonResponse(200, body)
  }
  const target = characters.find((c) => c.ocid === ocid)
  if (url.pathname === '/maplestory/v1/character/basic' && target) {
    return jsonResponse(200, fixtures.basicResponse(target))
  }
  return jsonResponse(404, { error: { name: 'OPENAPI00004', message: 'e2e: not mocked' } })
}

globalThis.fetch = async (input) => {
  const url = String(typeof input === 'string' ? input : input.url)
  if (url.startsWith(NEXON_API)) return mockNexon(new URL(url))
  throw new Error(`[e2e] 외부 네트워크 차단: ${url}`)
}

// ─── 검증 도구 ─────────────────────────────────────────────────────────────

const results = []
let win = null
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
// 창이 가려지거나 화면이 꺼져 렌더러가 응답하지 않으면 영원히 기다리지 않고 오류로 바꾼다 (waitFor는 다시 시도한다)
const EVAL_TIMEOUT_MS = 15000
function evalIn(target, code) {
  let timer
  return Promise.race([
    target.webContents.executeJavaScript(code, true),
    new Promise((_, reject) => {
      timer = setTimeout(
        () =>
          reject(new Error(`[e2e] 화면 응답 없음 (${EVAL_TIMEOUT_MS}ms): ${code.slice(0, 80)}`)),
        EVAL_TIMEOUT_MS
      )
    })
  ]).finally(() => clearTimeout(timer))
}
const js = (code) => evalIn(win, code)
// 두 프레임을 기다린다. 창이 가려져 프레임이 멈춰 있으면 잠깐 뒤 그냥 넘어간다
const TWO_FRAMES =
  'new Promise((resolve) => { const fallback = setTimeout(resolve, 500); requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(fallback); resolve() })) })'

function check(name, ok, detail) {
  results.push({ name, ok: Boolean(ok), detail })
  const suffix = detail === undefined ? '' : ` :: ${JSON.stringify(detail)}`
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${suffix}`)
}

async function waitFor(label, fn, timeoutMs = 20000) {
  const start = Date.now()
  let last
  while (Date.now() - start < timeoutMs) {
    try {
      last = await fn()
      if (last) return last
    } catch (error) {
      last = String(error)
    }
    await sleep(250)
  }
  throw new Error(`timeout: ${label} (last=${JSON.stringify(last)})`)
}

const SETTLEMENT_TEXT = '주간 초기화가 완료되어 결산을 집계했습니다'
const settlementOpen = () =>
  js(`document.body.innerText.includes(${JSON.stringify(SETTLEMENT_TEXT)})`)

async function dismissSettlement() {
  for (let i = 0; i < 10 && (await settlementOpen()); i += 1) {
    await js(`(() => {
      const button = [...document.querySelectorAll('button')].filter((b) => b.textContent.trim() === '확인').pop()
      if (button) button.click()
    })()`)
    await sleep(300)
  }
}

// 대시보드 캐릭터 카드: 카드 이름(p) → 모드 스위치가 하나만 든 가장 가까운 조상
const CARD_FINDER = `
  window.__e2eCard = (name) => {
    const labels = [...document.querySelectorAll('p')].filter(
      (p) => p.className.includes('text-[15px]') && p.textContent.trim() === name
    )
    for (const label of labels) {
      let el = label
      while (el && el.querySelectorAll('[role="switch"]').length === 0) el = el.parentElement
      if (el && el.querySelectorAll('[role="switch"]').length === 1) return el
    }
    return null
  };
  true
`
const inCard = (name, body) =>
  js(
    `(() => { const card = window.__e2eCard(${JSON.stringify(name)}); if (!card) return null; ${body} })()`
  )

/**
 * 창을 찍어 저장한다. 창이 가려져 있으면 캡처가 가끔 실패(UnknownVizError)하므로 몇 번 다시 시도하고,
 * 그래도 안 되면 검증을 멈추지 않고 경고만 남긴다 (스크린샷은 눈으로 보는 참고 자료다)
 */
async function saveCapture(target, name) {
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const image = await target.webContents.capturePage()
      fs.writeFileSync(path.join(SHOTS, `${name}.png`), image.toPNG())
      return
    } catch (error) {
      if (attempt === 3) {
        console.warn(`WARN 스크린샷 ${name} 실패: ${error?.message ?? error}`)
        return
      }
      target.webContents.invalidate()
      await sleep(400)
    }
  }
}

async function shot(name, { card = null, keepPopup = false, scrollToText = null } = {}) {
  if (!keepPopup) await dismissSettlement()
  if (card) await inCard(card, `card.scrollIntoView({ block: 'center' }); return true`)
  if (scrollToText) {
    await js(`(() => {
      const text = ${JSON.stringify(scrollToText)}
      const target = [...document.querySelectorAll('body *')].find(
        (el) => el.children.length === 0 && el.textContent.trim() === text
      )
      if (target) target.scrollIntoView({ block: 'center' })
    })()`)
  }
  await sleep(400)
  // 화면이 바뀐 직후에는 이전 프레임이 찍힐 수 있어, 두 프레임을 기다리고 다시 그리게 한 뒤 찍는다
  await js(TWO_FRAMES)
  win.webContents.invalidate()
  await sleep(150)
  await saveCapture(win, name)
}

const harness = {
  fixtures,
  /** 화면(렌더러)에서 식을 평가한다. 결과는 직렬화할 수 있는 값이어야 한다 */
  evaluate: (code) => js(code),
  /** 글자가 정확히 같은 버튼을 누른다 (scope를 주면 그 CSS 선택자 안에서만 찾는다) */
  clickButtonExact: (text, scope = 'body') =>
    js(`(() => {
      const root = document.querySelector(${JSON.stringify(scope)})
      const button = root && [...root.querySelectorAll('button')].find((b) => b.textContent.trim() === ${JSON.stringify(text)})
      if (!button || button.disabled) return false
      button.click()
      return true
    })()`),
  check,
  waitFor,
  sleep,
  shot,
  settlementOpen,
  /** URL이 맞는 다른 창(사냥 위젯 등)을 찾는다 */
  findWindow: (pattern) =>
    BrowserWindow.getAllWindows().find(
      (w) => !w.isDestroyed() && pattern.test(w.webContents.getURL())
    ),
  /** 메인 창이 아닌 창에서 식을 평가한다 */
  evaluateIn: (target, code) => evalIn(target, code),
  /** 메인 창이 아닌 창을 찍는다 */
  shotWindow: async (target, name) => {
    await evalIn(target, TWO_FRAMES)
    target.webContents.invalidate()
    await sleep(150)
    await saveCapture(target, name)
  },
  getCharacters: () => js('window.storeApi.getCharacters()'),
  getResetTimestamps: () => js('window.storeApi.getResetTimestamps()'),
  getIncomeHistory: () => js('window.storeApi.getIncomeHistory()'),
  clickButton: (text) =>
    js(`(() => {
      const button = [...document.querySelectorAll('button')].find((b) => b.textContent.includes(${JSON.stringify(text)}))
      if (!button) return false
      button.click()
      return true
    })()`),
  /** 모드 스위치를 누른다. 자동→수동은 확인 팝업이 뜨므로 [수동으로 전환]까지 누른다 */
  clickModeSwitch: async (name) => {
    const clicked = await inCard(
      name,
      `const s = card.querySelector('[role="switch"]'); if (!s) return false; s.click(); return true`
    )
    if (!clicked) return false
    await sleep(200)
    await js(`(() => {
      const button = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === '수동으로 전환')
      if (button) button.click()
      return true
    })()`)
    return true
  },
  clickBossTile: (name, titlePrefix) =>
    inCard(
      name,
      `const tile = [...card.querySelectorAll('div[title]')].find((d) => d.title.startsWith(${JSON.stringify(titlePrefix)}))
       if (!tile) return false
       tile.click()
       return true`
    ),
  cardText: (name) => inCard(name, 'return card.textContent'),
  schedulerCallCount: (name) => schedulerCalls.get(ocidOf(name)) ?? 0,
  /** 스케줄러 응답을 바꾼다. null이면 고정 응답으로 되돌리고, { error: true }면 400 오류를 준다 */
  setSchedulerResponse: (name, body) => {
    if (body === null) schedulerOverrides.delete(ocidOf(name))
    else schedulerOverrides.set(ocidOf(name), body)
  },
  /** 캐릭터 기본 정보 응답의 월드를 바꾼다 (앱을 켤 때 새로고침해도 그 월드로 남게) */
  setBasicWorld: (name, worldName) => {
    const target = characters.find((c) => c.name === name)
    if (target) target.worldName = worldName
  }
}

function finish(code) {
  const failed = results.filter((r) => !r.ok).length
  fs.writeFileSync(
    path.join(OUTPUT, 'results.json'),
    JSON.stringify({ results, schedulerCalls: Object.fromEntries(schedulerCalls) }, null, 1)
  )
  console.log(`\nE2E: ${results.length - failed}/${results.length} passed (results: ${OUTPUT})`)
  app.exit(code ?? (failed > 0 ? 1 : 0))
}

async function run() {
  win = await waitFor(
    'main window',
    () =>
      BrowserWindow.getAllWindows().find(
        (w) => !w.isDestroyed() && /index\.html$/.test(w.webContents.getURL())
      ),
    30000
  )
  await waitFor(
    'dashboard ready',
    () =>
      js(
        `!!window.storeApi && document.querySelectorAll('[role="switch"]').length >= ${characters.length}`
      ),
    40000
  )
  await js(CARD_FINDER)
  // E2E_SCENARIO=이름 이면 그 시나리오 하나만 돌린다 (예: layoutAudit — 창 크기별 화면 배치 점검)
  if (process.env.E2E_SCENARIO) {
    await dismissSettlement()
    await require(`./scenarios/${process.env.E2E_SCENARIO}.cjs`)(harness)
    return
  }
  await require('./scenarios/bossSync.cjs')(harness)
  await require('./scenarios/dropStorage.cjs')(harness)
  await require('./scenarios/dropSummary.cjs')(harness)
  await require('./scenarios/motion.cjs')(harness)
  await require('./scenarios/bossConfig.cjs')(harness)
  await require('./scenarios/huntingAlarms.cjs')(harness)
  await require('./scenarios/worldFilter.cjs')(harness)
  await require('./scenarios/accountMenu.cjs')(harness)
  await require('./scenarios/ledgerEdit.cjs')(harness)
  await require('./scenarios/questTab.cjs')(harness)
  await require('./scenarios/profilePill.cjs')(harness)
  await require('./scenarios/homeworkPage.cjs')(harness)
  // 파티를 넣으려고 화면을 다시 불러오므로 마지막에 둔다
  await require('./scenarios/dropOcrBulk.cjs')(harness)
  // 테마를 바꿔 화면을 다시 불러오므로 마지막에 둔다
  await require('./scenarios/titleBar.cjs')(harness)
}

seedAppData()

const hardTimeout = setTimeout(() => {
  check('E2E 시간 초과', false, `${TIMEOUT_MS}ms`)
  finish(2)
}, TIMEOUT_MS)

app.whenReady().then(() => {
  // 화면(렌더러)과 Electron net 요청도 외부로 나가지 않게 막는다 (프로필 이미지, 업데이트 확인 등)
  session.defaultSession.webRequest.onBeforeRequest(
    { urls: ['http://*/*', 'https://*/*'] },
    (_details, callback) => callback({ cancel: true })
  )
  run()
    .then(() => {
      clearTimeout(hardTimeout)
      finish()
    })
    .catch(async (error) => {
      clearTimeout(hardTimeout)
      check('E2E 실행 오류', false, String(error?.stack ?? error))
      await shot('error').catch(() => {})
      finish(1)
    })
})

require(path.join(REPO, 'out/main/index.js'))
