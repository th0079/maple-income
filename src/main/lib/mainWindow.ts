import { app, BrowserWindow, ipcMain, screen, shell } from 'electron'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'path'
import { is } from '@electron-toolkit/utils'
import { getAppIcon } from './appIcon'
import { isAllowedInAppNavigation, isSafeExternalUrl } from './externalLinks'
import { handleTrusted } from '../ipc/trustedIpc'
import { LAUNCHED_AT_LOGIN_ARG, readDesktopPreferencesFile } from './desktopPreferences'
import { createLogger } from './logger'
import { parseSavedWindowState, resolveWindowBounds, type SavedWindowState } from './windowBounds'
import {
  applyNativeThemeForTitleBar,
  bindTitleBarColors,
  readSavedTitleBarColors,
  TITLE_BAR_HEIGHT
} from './titleBarColors'

const logger = createLogger('mainWindow')

let currentMainWindow: BrowserWindow | null = null
/** 앱을 끄는 중(트레이 종료·업데이트 설치 등) — 트레이 상주를 켰어도 숨기지 않고 닫는다 */
let quitRequested = false
/** 트레이에서 숨긴 채 시작했고 지난번에 최대화로 닫았으면, 처음 열 때 최대화한다 */
let pendingMaximize = false

/** app before-quit에서 부른다 */
export function markQuitRequested(): void {
  quitRequested = true
}

/** 숨기거나 최소화한 메인 창을 보여 준다 (트레이·알림·두 번째 실행) */
export function showMainWindow(): void {
  const window = currentMainWindow
  if (!window || window.isDestroyed()) return
  if (pendingMaximize) {
    pendingMaximize = false
    window.maximize()
  }
  if (window.isMinimized()) window.restore()
  window.show()
  window.focus()
}

/** 처음 여는 크기 — 대시보드 첫 번째 캐릭터 카드 아래가 잘리지 않고 딱 맞는 높이 */
const DEFAULT_SIZE = { width: 960, height: 876 }
const MIN_SIZE = { width: 960, height: 600 }

/** 마지막으로 닫을 때의 창 위치·크기 (이 PC 설정이라 계정 데이터가 아닌 userData에 둔다) */
function windowStatePath(): string {
  return join(app.getPath('userData'), 'window-state.json')
}

function readWindowState(): SavedWindowState | null {
  try {
    return parseSavedWindowState(JSON.parse(readFileSync(windowStatePath(), 'utf8')))
  } catch {
    return null
  }
}

function saveWindowState(window: BrowserWindow): void {
  try {
    // 최대화·최소화 상태에서도 되돌렸을 때의 크기를 남긴다
    const state: SavedWindowState = { ...window.getNormalBounds(), maximized: window.isMaximized() }
    const filePath = windowStatePath()
    writeFileSync(`${filePath}.tmp`, JSON.stringify(state), 'utf8')
    renameSync(`${filePath}.tmp`, filePath)
  } catch (error) {
    logger.warn('[mainWindow] 창 위치를 저장하지 못했습니다:', error)
  }
}

export function createMainWindow(
  onReadyToShow?: (mainWindow: BrowserWindow) => void
): BrowserWindow {
  const saved = readWindowState()
  const bounds = saved
    ? resolveWindowBounds(
        saved,
        [screen.getPrimaryDisplay(), ...screen.getAllDisplays()].map((display) => display.workArea),
        MIN_SIZE
      )
    : DEFAULT_SIZE
  const initialTitleBarColors = readSavedTitleBarColors()
  // 창 생성 전에 nativeTheme을 맞춰 최소화·최대화 버튼 호버 색이 처음부터 테마 바탕과 대비되게 한다
  applyNativeThemeForTitleBar(initialTitleBarColors.color)
  const mainWindow = new BrowserWindow({
    ...bounds,
    minWidth: MIN_SIZE.width,
    minHeight: MIN_SIZE.height,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: initialTitleBarColors.color,
    // Windows 제목 표시줄 대신 화면이 맨 위 띠를 사이드바 색으로 그리고, 창 버튼 영역만 같은 색으로 칠한다
    titleBarStyle: 'hidden',
    titleBarOverlay: { ...initialTitleBarColors, height: TITLE_BAR_HEIGHT },
    icon: getAppIcon(),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      // preload는 electron 모듈만 쓰므로 샌드박스에서 동작한다 (Renderer가 Node API에 닿지 못하게 한다)
      sandbox: true
    }
  })
  currentMainWindow = mainWindow
  // Windows를 끄거나 로그아웃할 때는 트레이로 숨기지 않고 닫는다 (숨기면 종료를 막는다)
  mainWindow.on('query-session-end', markQuitRequested)

  let isForceQuitting = false

  mainWindow.on('close', (event) => {
    saveWindowState(mainWindow)
    if (isForceQuitting) return
    event.preventDefault()
    // 트레이 상주: 앱을 끄는 중이 아니면 창만 숨긴다
    if (!quitRequested && readDesktopPreferencesFile().closeToTray) {
      mainWindow.hide()
      return
    }
    if (!mainWindow.isDestroyed()) {
      // 종료 확인 창이 보이게 숨긴 창은 먼저 보여 준다
      if (!mainWindow.isVisible()) showMainWindow()
      mainWindow.webContents.send('app:request-exit')
    }
  })

  ipcMain.removeHandler('app:confirm-exit')
  handleTrusted('app:confirm-exit', (_event: unknown, shouldQuit: boolean) => {
    if (shouldQuit) {
      isForceQuitting = true
      if (!mainWindow.isDestroyed()) {
        mainWindow.close()
      }
    } else {
      // 종료를 취소했으면 다음 닫기는 다시 트레이로 숨긴다
      quitRequested = false
    }
  })

  // Windows 시작 시 실행으로 켜졌고 트레이 상주를 켰으면 창을 띄우지 않고 트레이에서 시작한다
  const startHidden =
    process.argv.includes(LAUNCHED_AT_LOGIN_ARG) && readDesktopPreferencesFile().closeToTray
  mainWindow.on('ready-to-show', () => {
    if (startHidden) {
      pendingMaximize = saved?.maximized === true
    } else {
      if (saved?.maximized) mainWindow.maximize()
      mainWindow.show()
    }
    onReadyToShow?.(mainWindow)
  })

  bindTitleBarColors(mainWindow, initialTitleBarColors)

  // 외부 링크는 https만 기본 브라우저로 열고, 앱 창은 다른 페이지로 이동하지 않는다
  mainWindow.webContents.setWindowOpenHandler((details) => {
    if (isSafeExternalUrl(details.url)) void shell.openExternal(details.url)
    return { action: 'deny' }
  })
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (
      !isAllowedInAppNavigation(
        url,
        is.dev ? process.env['ELECTRON_RENDERER_URL'] : undefined,
        mainWindow.webContents.getURL()
      )
    ) {
      event.preventDefault()
    }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  return mainWindow
}
