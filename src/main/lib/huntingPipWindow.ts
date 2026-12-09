import { BrowserWindow, screen, shell } from 'electron'
import { join } from 'path'
import { is } from '@electron-toolkit/utils'
import { getAppIcon } from './appIcon'
import { isAllowedInAppNavigation, isSafeExternalUrl } from './externalLinks'
import { handleTrusted } from '../ipc/trustedIpc'
import { computePipBounds } from './pipPlacement'

/** 사냥 위젯: 게임 위에 항상 떠 있는 작은 사냥 기록 창 */

export const HUNTING_PIP_VIEW = 'hunting-pip'

const PIP_WIDTH = 360
const PIP_HEIGHT = 720
const PIP_MIN_WIDTH = 320
const PIP_MIN_HEIGHT = 420

let pipWindow: BrowserWindow | null = null
/** 축소 직전 창 크기 (복원할 때 되돌린다) */
let expandedSize: { width: number; height: number } | null = null

/** 위젯을 연 앱 창(parent) 옆에 놓는다. 앱 창이 있는 모니터 기준, 앱 창을 모르면 주 모니터 오른쪽 위 */
function createHuntingPipWindow(parent: BrowserWindow | null): BrowserWindow {
  const parentBounds = parent && !parent.isDestroyed() ? parent.getBounds() : null
  const { workArea } = parentBounds
    ? screen.getDisplayMatching(parentBounds)
    : screen.getPrimaryDisplay()
  const bounds = computePipBounds(parentBounds, workArea, { width: PIP_WIDTH, height: PIP_HEIGHT })
  const window = new BrowserWindow({
    ...bounds,
    minWidth: PIP_MIN_WIDTH,
    minHeight: Math.min(PIP_MIN_HEIGHT, bounds.height),
    title: '사냥 위젯',
    frame: false,
    alwaysOnTop: true,
    maximizable: false,
    fullscreenable: false,
    show: false,
    icon: getAppIcon(),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      // preload는 electron 모듈만 쓰므로 샌드박스에서 동작한다 (Renderer가 Node API에 닿지 못하게 한다)
      sandbox: true,
      // 게임에 가려지거나 최소화돼도 알람·타이머가 늦어지지 않게 한다
      backgroundThrottling: false
    }
  })
  // 전체 화면 게임 위에서도 보이도록 가장 높은 단계로 띄운다
  window.setAlwaysOnTop(true, 'screen-saver')

  window.on('ready-to-show', () => window.show())
  window.on('closed', () => {
    pipWindow = null
    expandedSize = null
  })
  // 외부 링크는 https만 기본 브라우저로 열고, 앱 창은 다른 페이지로 이동하지 않는다
  window.webContents.setWindowOpenHandler((details) => {
    if (isSafeExternalUrl(details.url)) void shell.openExternal(details.url)
    return { action: 'deny' }
  })
  window.webContents.on('will-navigate', (event, url) => {
    if (
      !isAllowedInAppNavigation(
        url,
        is.dev ? process.env['ELECTRON_RENDERER_URL'] : undefined,
        window.webContents.getURL()
      )
    ) {
      event.preventDefault()
    }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    window.loadURL(`${process.env['ELECTRON_RENDERER_URL']}?view=${HUNTING_PIP_VIEW}`)
  } else {
    window.loadFile(join(__dirname, '../renderer/index.html'), {
      query: { view: HUNTING_PIP_VIEW }
    })
  }
  return window
}

/** 사냥 위젯 창을 열거나, 이미 열려 있으면(위치는 그대로) 앞으로 가져온다. parent는 위젯을 연 앱 창 */
export function openHuntingPip(parent: BrowserWindow | null = null): void {
  if (pipWindow && !pipWindow.isDestroyed()) {
    if (pipWindow.isMinimized()) pipWindow.restore()
    pipWindow.show()
    pipWindow.focus()
    return
  }
  pipWindow = createHuntingPipWindow(parent)
}

export function closeHuntingPip(): void {
  if (pipWindow && !pipWindow.isDestroyed()) pipWindow.close()
  pipWindow = null
}

export function registerHuntingPipHandlers(): void {
  handleTrusted('pip:open-hunting', (event) =>
    openHuntingPip(BrowserWindow.fromWebContents(event.sender))
  )
  handleTrusted('pip:set-always-on-top', (event, alwaysOnTop: unknown) => {
    const window = BrowserWindow.fromWebContents(event.sender)
    if (!window || window !== pipWindow) return false
    window.setAlwaysOnTop(Boolean(alwaysOnTop), 'screen-saver')
    return window.isAlwaysOnTop()
  })
  // 타이머만 보이도록 창을 축소하거나 원래 크기로 되돌린다
  handleTrusted('pip:set-compact', (event, compact: unknown, height: unknown) => {
    const window = BrowserWindow.fromWebContents(event.sender)
    if (!window || window !== pipWindow) return false

    const isCompact = Boolean(compact)
    const [currentWidth, currentHeight] = window.getSize()

    if (isCompact) {
      const compactHeight = Math.max(Math.round(Number(height) || 0), 80)
      if (!expandedSize) expandedSize = { width: currentWidth, height: currentHeight }
      // 최소/최대 높이를 먼저 풀어야 축소 높이로 줄어든다
      window.setMinimumSize(PIP_MIN_WIDTH, compactHeight)
      window.setMaximumSize(0, compactHeight)
      window.setSize(currentWidth, compactHeight)
    } else {
      window.setMaximumSize(0, 0)
      window.setMinimumSize(PIP_MIN_WIDTH, PIP_MIN_HEIGHT)
      window.setSize(currentWidth, expandedSize?.height ?? PIP_HEIGHT)
      expandedSize = null
    }
    return isCompact
  })
}
