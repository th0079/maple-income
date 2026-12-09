import { BrowserWindow } from 'electron'
import type { ProfileActionResult } from '@shared/types'
import store, { reopenRepository } from '../store'
import { checkMissedResets } from '../resetScheduler'
import { runStartupMigrations } from './startupMigrations'
import { isVirtualTimeActive } from './virtualTime'
import { getActiveProfileId, getProfileRegistry, setActiveProfileRecord } from './profiles'
import { createLogger } from './logger'
import { flushPendingChangeBackup } from './autoBackup'

const logger = createLogger('profileSwitch')

/** 창이 다시 그려지기를 기다리는 최대 시간 — 넘으면 저장 잠금을 풀고 넘어간다 */
const RELOAD_WAIT_MS = 15_000

/**
 * 계정 전환. 저장소를 새 계정 것으로 바꾸고 모든 창을 다시 불러온다.
 * 바꾸는 동안과 창이 다시 그려지기 전까지는 저장을 막는다 — 이전 계정 화면에 남아 있던 비동기 작업
 * (캐릭터 새로고침·스케줄러 동기화 등)이 끝나며 보낸 저장이 새 계정 데이터를 덮지 않게 한다.
 * 창을 다시 불러오면 Renderer의 메모리 상태(스토어·화면별 캐시)가 모두 새 계정 것으로 바뀐다.
 */
let switching = false

/** 계정을 바꾸는 중이면 저장 요청을 거부한다 */
export function assertNotSwitchingProfile(): void {
  if (switching) throw new Error('계정을 바꾸는 중이라 저장하지 않았습니다.')
}

/**
 * 모든 창을 다시 불러오고, 창마다 새 문서로 바뀌는 순간(did-navigate — 이전 화면의 스크립트가 사라진 뒤)을 기다린다.
 * 다 끝날 때까지가 아니라 바뀌는 순간에 풀어야, 새 화면이 시작하며 하는 저장(일간 초기화 시각 등)을 막지 않는다
 */
function reloadAllWindows(): Promise<void> {
  const windows = BrowserWindow.getAllWindows().filter((window) => !window.isDestroyed())
  const reloads = windows.map(
    (window) =>
      new Promise<void>((resolve) => {
        const contents = window.webContents
        const done = (): void => {
          contents.removeListener('did-navigate', done)
          contents.removeListener('did-fail-load', done)
          contents.removeListener('destroyed', done)
          resolve()
        }
        contents.once('did-navigate', done)
        contents.once('did-fail-load', done)
        contents.once('destroyed', done)
        contents.reload()
      })
  )
  const timeout = new Promise<void>((resolve) => setTimeout(resolve, RELOAD_WAIT_MS))
  return Promise.race([Promise.all(reloads).then(() => undefined), timeout])
}

export async function switchProfile(profileId: unknown): Promise<ProfileActionResult> {
  if (switching) return { success: false, error: '이미 계정을 바꾸는 중입니다.' }
  if (isVirtualTimeActive()) {
    return { success: false, error: '가상 시간 테스트 중에는 계정을 바꿀 수 없습니다.' }
  }
  const registry = getProfileRegistry()
  const target = registry.profiles.find((profile) => profile.id === profileId)
  if (!target) return { success: false, error: '계정을 찾을 수 없습니다.' }
  const previousId = getActiveProfileId()
  if (target.id === previousId) return { success: true }

  // 기다리던 변경 백업은 이전 계정 폴더에 남긴다
  flushPendingChangeBackup()
  switching = true
  try {
    setActiveProfileRecord(target.id)
    reopenRepository()
    // 새 계정 저장소를 바로 열어 열리지 않으면 이전 계정으로 되돌린다
    store.getSettings()
    // 앱 시작 때와 같은 보정·지난 주간 초기화를 새 계정에도 적용한다
    runStartupMigrations()
    await checkMissedResets()
  } catch (error) {
    logger.error(`[profileSwitch] ${target.id}로 바꾸지 못해 되돌립니다:`, error)
    try {
      setActiveProfileRecord(previousId)
    } finally {
      reopenRepository()
      switching = false
    }
    return { success: false, error: '계정 데이터를 열지 못했습니다. 로그 파일을 확인해 주세요.' }
  }

  logger.info(`[profileSwitch] ${previousId} → ${target.id} (${target.label})`)
  // 응답을 먼저 돌려준 뒤 창을 다시 불러온다. 다시 그려질 때까지 저장 잠금을 유지한다
  setTimeout(() => {
    reloadAllWindows()
      .catch((error) => logger.error('[profileSwitch] 창을 다시 불러오지 못했습니다:', error))
      .finally(() => {
        switching = false
      })
  }, 0)
  return { success: true }
}
