// [SOLID 리팩터링] S, O 원칙 적용: 메인 엔트리는 앱 조립만 담당하고 윈도우/업데이터 책임은 lib로 분리
import { app, BrowserWindow, dialog, powerMonitor, shell } from 'electron'
import { electronApp, optimizer } from '@electron-toolkit/utils'
import { dirname, join } from 'path'
import { registerStoreHandlers } from './ipc/storeHandlers'
import { registerApiHandlers } from './ipc/apiHandlers'
import { scheduleProgressSnapshotRefresh } from './lib/progressRefresh'
import { registerBackupHandlers } from './ipc/backupHandlers'
import { registerProfileHandlers } from './ipc/profileHandlers'
import { registerDesktopHandlers } from './ipc/desktopHandlers'
import { registerOcrHandlers } from './ipc/ocrHandlers'
import { disposeOcrWorker } from './lib/windowsOcr'
import { createMainWindow, markQuitRequested, showMainWindow } from './lib/mainWindow'
import { closeHuntingPip, registerHuntingPipHandlers } from './lib/huntingPipWindow'
import {
  checkForUpdatesOnReady,
  configureAutoUpdater,
  handleManualUpdateCheck,
  showChangelogWindow,
  startUpdateDownload,
  installDownloadedUpdate,
  setupAutoUpdater,
  getChangelog,
  getFullChangelog
} from './lib/updater'
import { initResetScheduler } from './resetScheduler'
import { startDailyResetSignal } from './lib/dailyResetSignal'
import { runStartupMigrations } from './lib/startupMigrations'
import { backupBeforeQuit } from './lib/autoBackup'
import { removeLegacyCloudSession } from './lib/legacyCloudSession'
import { getRepositoryWarning } from './repository/repositoryResolver'
import { createLogger, getLogFilePath } from './lib/logger'
import { handleTrusted } from './ipc/trustedIpc'

const logger = createLogger('main')

// 처리하지 않은 오류는 기본 오류 대화상자 대신 로그 파일에 남긴다
process.on('uncaughtException', (error) => logger.error('uncaughtException:', error))
process.on('unhandledRejection', (reason) => logger.error('unhandledRejection:', reason))
app.on('render-process-gone', (_event, webContents, details) =>
  logger.error('render-process-gone:', webContents.getURL(), details)
)
app.on('child-process-gone', (_event, details) => logger.error('child-process-gone:', details))

function bindAppLifecycle(): void {
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) {
      openMainWindow()
    }
  })
}

function registerGlobalIpcHandlers(): void {
  handleTrusted('updater:check', () => {
    return handleManualUpdateCheck()
  })

  handleTrusted('updater:show-changelog', (event, themeOptions) => {
    const targetWindow = BrowserWindow.fromWebContents(event.sender)
    if (!targetWindow) return
    showChangelogWindow(targetWindow, themeOptions)
  })

  handleTrusted('updater:get-changelog', (_event, version?: string) => {
    return getChangelog(version)
  })

  handleTrusted('updater:get-full-changelog', () => {
    return getFullChangelog()
  })

  handleTrusted('updater:download', (event) => {
    const targetWindow = BrowserWindow.fromWebContents(event.sender)
    if (!targetWindow) return
    startUpdateDownload(targetWindow)
  })

  // 창을 다시 불러올 때(계정 전환) 흰 화면이 번쩍이지 않게, 화면이 테마 바탕색을 창 바탕색으로 알려 준다 (사냥 위젯)
  handleTrusted('app:set-window-background', (event, color: unknown) => {
    if (typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color)) return
    BrowserWindow.fromWebContents(event.sender)?.setBackgroundColor(color)
  })

  handleTrusted('app:open-logs-folder', async () => {
    await shell.openPath(dirname(getLogFilePath()))
  })

  handleTrusted('updater:install', () => {
    installDownloadedUpdate()
  })
}

// 절전·화면 잠금에서 돌아오면 창에 알려 날짜 경계(일간·월간 초기화)를 다시 확인하게 한다
// (긴 setTimeout은 절전 동안 밀리므로 60초 폴링 대신 이 신호를 쓴다)
// 일간 초기화 직전에도 알려, 날이 바뀌기 전에 잡은 보스를 그날 처치로 동기화하게 한다
function registerSystemEventBroadcasts(): void {
  const broadcast = (channel: string): void => {
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.isDestroyed()) window.webContents.send(channel)
    }
  }
  const notifyResumed = (): void => broadcast('app:resumed')
  powerMonitor.on('resume', notifyResumed)
  powerMonitor.on('unlock-screen', notifyResumed)
  startDailyResetSignal(() => broadcast('app:before-daily-reset'))
}

function registerApplicationServices(): void {
  registerStoreHandlers()
  registerApiHandlers()
  registerBackupHandlers()
  registerProfileHandlers()
  registerHuntingPipHandlers()
  registerDesktopHandlers()
  registerOcrHandlers()

  removeLegacyCloudSession()
  // 저장 데이터 보정은 주간 초기화가 새 결산을 만들기 전에 끝낸다
  runStartupMigrations()
  initResetScheduler().catch((e) => logger.error('[main] resetScheduler init error:', e))
  // 오래된 성장 기록을 넥슨 Open API에서 다시 받는다 (30일 갱신 의무)
  scheduleProgressSnapshotRefresh()
}

let mainWindowRef: BrowserWindow | null = null

// 저장소를 정상적으로 열지 못했으면(읽기 전용 실행) 창이 뜬 뒤 한 번 알린다
function showRepositoryWarning(window: BrowserWindow): void {
  const warning = getRepositoryWarning()
  if (!warning) return
  void dialog.showMessageBox(window, {
    type: 'error',
    title: 'Maple Income',
    message: '저장 파일을 열지 못했습니다',
    detail: `${warning}

로그 파일: ${getLogFilePath()}`
  })
}

function openMainWindow(): BrowserWindow {
  mainWindowRef = createMainWindow((mainWindow) => {
    showRepositoryWarning(mainWindow)
    setupAutoUpdater(mainWindow)
    const updateCheck = checkForUpdatesOnReady()
    if (updateCheck) {
      updateCheck.catch((e) => logger.error('[updater] checkForUpdates error:', e))
    }
  })
  // 메인 창을 닫으면 사냥 위젯도 함께 닫아 앱이 종료되게 한다
  mainWindowRef.on('closed', () => closeHuntingPip())
  return mainWindowRef
}

configureAutoUpdater()

// 개발/테스트 환경에서는 로컬 DB를 별도 경로에 저장하여 프로덕션 데이터 보호
if (!app.isPackaged) {
  app.setPath('userData', join(app.getPath('userData'), 'dev'))
}

// 앱이 동시에 여러 개 실행되지 않도록 단일 인스턴스로 제한
const gotSingleInstanceLock = app.requestSingleInstanceLock()

if (!gotSingleInstanceLock) {
  app.quit()
} else {
  // 트레이에 숨겨 둔 창도 다시 보여 준다
  app.on('second-instance', () => showMainWindow())
  // 앱을 끄는 중(트레이 종료·업데이트 설치)에는 트레이 상주를 켰어도 창을 숨기지 않는다
  app.on('before-quit', markQuitRequested)

  app.whenReady().then(() => {
    // 설치 파일(NSIS)이 바로가기에 쓰는 appId와 같아야 작업 표시줄 고정·알림이 같은 앱으로 묶인다
    electronApp.setAppUserModelId('com.electron.maplestory-income')

    bindAppLifecycle()
    registerGlobalIpcHandlers()
    registerApplicationServices()
    registerSystemEventBroadcasts()
    openMainWindow()
    // 앱을 끌 때(창 닫기·업데이트 설치) 마지막 백업 뒤 바뀐 것이 있으면 남기고 OCR 워커를 정리한다
    app.on('will-quit', () => {
      disposeOcrWorker()
      backupBeforeQuit()
    })
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit()
    }
  })
}
